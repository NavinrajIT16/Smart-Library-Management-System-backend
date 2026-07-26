const asyncHandler = require('express-async-handler');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const BorrowHistory = require('../models/BorrowHistory');
const Fine = require('../models/Fine');
const Book = require('../models/Book');
const User = require('../models/User');

const parseDateRange = (req) => {
  const { from, to } = req.query;
  const range = {};
  if (from) range.$gte = new Date(from);
  if (to) range.$lte = new Date(to);
  return Object.keys(range).length ? range : null;
};

// @desc    Borrow history report (json, or export as pdf/excel via ?format=)
// @route   GET /api/reports/borrow
// @access  Private (Librarian, Admin)
exports.getBorrowReport = asyncHandler(async (req, res) => {
  const dateRange = parseDateRange(req);
  const query = dateRange ? { createdAt: dateRange } : {};

  const records = await BorrowHistory.find(query)
    .populate('user', 'name email studentId')
    .populate('book', 'title author isbn')
    .sort('-createdAt');

  if (req.query.format === 'excel') {
    return exportBorrowExcel(records, res);
  }
  if (req.query.format === 'pdf') {
    return exportBorrowPDF(records, res);
  }

  res.status(200).json({ success: true, count: records.length, records });
});

// @desc    Fine report
// @route   GET /api/reports/fines
// @access  Private (Librarian, Admin)
exports.getFineReport = asyncHandler(async (req, res) => {
  const dateRange = parseDateRange(req);
  const query = dateRange ? { createdAt: dateRange } : {};

  const fines = await Fine.find(query)
    .populate('user', 'name email studentId')
    .populate({ path: 'borrowHistory', populate: { path: 'book', select: 'title author' } })
    .sort('-createdAt');

  const totalCollected = fines.filter((f) => f.status === 'paid').reduce((s, f) => s + f.amount, 0);
  const totalOutstanding = fines.filter((f) => f.status === 'unpaid').reduce((s, f) => s + f.amount, 0);

  if (req.query.format === 'excel') {
    return exportFinesExcel(fines, res);
  }

  res.status(200).json({ success: true, count: fines.length, totalCollected, totalOutstanding, fines });
});

// @desc    Most borrowed books / active users / monthly transactions report
// @route   GET /api/reports/books
// @access  Private (Librarian, Admin)
exports.getBooksReport = asyncHandler(async (req, res) => {
  const [mostBorrowed, activeUsers, monthlyTransactions] = await Promise.all([
    Book.find().sort('-borrowCount').limit(20).select('title author isbn borrowCount category'),
    BorrowHistory.aggregate([
      { $group: { _id: '$user', totalBorrows: { $sum: 1 } } },
      { $sort: { totalBorrows: -1 } },
      { $limit: 20 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { name: '$user.name', email: '$user.email', totalBorrows: 1, _id: 0 } },
    ]),
    BorrowHistory.aggregate([
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 },
    ]),
  ]);

  res.status(200).json({ success: true, mostBorrowed, activeUsers, monthlyTransactions });
});

// ---- Export helpers ----

async function exportBorrowExcel(records, res) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Borrow History');

  sheet.columns = [
    { header: 'Student Name', key: 'name', width: 25 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Book Title', key: 'book', width: 30 },
    { header: 'ISBN', key: 'isbn', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Borrow Date', key: 'borrowDate', width: 16 },
    { header: 'Due Date', key: 'dueDate', width: 16 },
    { header: 'Return Date', key: 'returnDate', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };

  records.forEach((r) => {
    sheet.addRow({
      name: r.user?.name || 'N/A',
      email: r.user?.email || 'N/A',
      book: r.book?.title || 'N/A',
      isbn: r.book?.isbn || 'N/A',
      status: r.status,
      borrowDate: r.borrowDate ? r.borrowDate.toDateString() : '-',
      dueDate: r.dueDate ? r.dueDate.toDateString() : '-',
      returnDate: r.returnDate ? r.returnDate.toDateString() : '-',
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=borrow-report.xlsx');
  await workbook.xlsx.write(res);
  res.end();
}

async function exportFinesExcel(fines, res) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Fine Report');

  sheet.columns = [
    { header: 'Student Name', key: 'name', width: 25 },
    { header: 'Book Title', key: 'book', width: 30 },
    { header: 'Amount', key: 'amount', width: 12 },
    { header: 'Days Overdue', key: 'daysOverdue', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Due Date', key: 'dueDate', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };

  fines.forEach((f) => {
    sheet.addRow({
      name: f.user?.name || 'N/A',
      book: f.borrowHistory?.book?.title || 'N/A',
      amount: f.amount,
      daysOverdue: f.daysOverdue,
      status: f.status,
      dueDate: f.dueDate ? f.dueDate.toDateString() : '-',
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=fine-report.xlsx');
  await workbook.xlsx.write(res);
  res.end();
}

function exportBorrowPDF(records, res) {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=borrow-report.pdf');
  doc.pipe(res);

  doc.fontSize(18).text('Smart Library - Borrow History Report', { align: 'center' });
  doc.moveDown();
  doc.fontSize(10).fillColor('gray').text(`Generated on ${new Date().toDateString()}`, { align: 'center' });
  doc.moveDown(1.5);

  records.forEach((r, i) => {
    doc
      .fillColor('black')
      .fontSize(11)
      .text(
        `${i + 1}. ${r.book?.title || 'Unknown Book'} — ${r.user?.name || 'Unknown User'} — Status: ${r.status}`
      );
    doc
      .fontSize(9)
      .fillColor('gray')
      .text(
        `   Borrowed: ${r.borrowDate ? r.borrowDate.toDateString() : '-'}   Due: ${
          r.dueDate ? r.dueDate.toDateString() : '-'
        }   Returned: ${r.returnDate ? r.returnDate.toDateString() : '-'}`
      );
    doc.moveDown(0.5);
  });

  doc.end();
}
