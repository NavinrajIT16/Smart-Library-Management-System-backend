const asyncHandler = require('express-async-handler');
const BorrowHistory = require('../models/BorrowHistory');
const Reservation = require('../models/Reservation');
const Book = require('../models/Book');
const Fine = require('../models/Fine');
const Notification = require('../models/Notification');
const generateQRCode = require('../utils/generateQRCode');
const streamBorrowReceipt = require('../utils/generateReceipt');

const BORROW_PERIOD_DAYS = parseInt(process.env.BORROW_PERIOD_DAYS, 10) || 14;
const MAX_RENEWALS = parseInt(process.env.MAX_RENEWALS, 10) || 2;
const FINE_PER_DAY = parseFloat(process.env.FINE_PER_DAY) || 5;

// @desc    Student requests to borrow a book (creates a pending request)
// @route   POST /api/borrow
// @access  Private (Student)
exports.requestBorrow = asyncHandler(async (req, res) => {
  const { bookId } = req.body;

  const book = await Book.findById(bookId);
  if (!book) {
    res.status(404);
    throw new Error('Book not found');
  }

  if (book.availableCopies < 1) {
    res.status(400);
    throw new Error('No copies of this book are currently available. You can reserve it instead.');
  }

  const alreadyBorrowed = await BorrowHistory.findOne({
    user: req.user._id,
    book: bookId,
    status: { $in: ['pending', 'approved'] },
  });
  if (alreadyBorrowed) {
    res.status(400);
    throw new Error('You already have a pending or active borrow request for this book');
  }

  const borrowRequest = await BorrowHistory.create({
    user: req.user._id,
    book: bookId,
    status: 'pending',
  });

  res.status(201).json({ success: true, borrowRequest });
});

// @desc    Librarian approves a pending borrow request
// @route   PUT /api/borrow/:id/approve
// @access  Private (Librarian, Admin)
exports.approveBorrow = asyncHandler(async (req, res) => {
  const record = await BorrowHistory.findById(req.params.id).populate('book').populate('user', 'name email');

  if (!record) {
    res.status(404);
    throw new Error('Borrow request not found');
  }
  if (record.status !== 'pending') {
    res.status(400);
    throw new Error(`Request has already been ${record.status}`);
  }
  if (record.book.availableCopies < 1) {
    res.status(400);
    throw new Error('No copies available to approve this request');
  }

  const borrowDate = new Date();
  const dueDate = new Date(borrowDate);
  dueDate.setDate(dueDate.getDate() + BORROW_PERIOD_DAYS);

  record.status = 'approved';
  record.borrowDate = borrowDate;
  record.dueDate = dueDate;
  record.approvedBy = req.user._id;
  record.qrCode = await generateQRCode({
    transactionId: record._id.toString(),
    book: record.book.title,
    user: record.user._id.toString(),
    dueDate,
  });
  await record.save();

  record.book.availableCopies -= 1;
  record.book.borrowCount += 1;
  await record.book.save();

  await Notification.create({
    user: record.user._id,
    type: 'borrow_approved',
    title: 'Borrow Request Approved',
    message: `Your request for "${record.book.title}" was approved. Due date: ${dueDate.toDateString()}.`,
    relatedBook: record.book._id,
  });

  res.status(200).json({ success: true, borrowRecord: record });
});

// @desc    Librarian rejects a pending borrow request
// @route   PUT /api/borrow/:id/reject
// @access  Private (Librarian, Admin)
exports.rejectBorrow = asyncHandler(async (req, res) => {
  const record = await BorrowHistory.findById(req.params.id);

  if (!record) {
    res.status(404);
    throw new Error('Borrow request not found');
  }
  if (record.status !== 'pending') {
    res.status(400);
    throw new Error(`Request has already been ${record.status}`);
  }

  record.status = 'rejected';
  await record.save();

  res.status(200).json({ success: true, borrowRecord: record });
});

// @desc    Return a borrowed book (calculates fine if overdue)
// @route   POST /api/return
// @access  Private (Student initiates, Librarian confirms)
exports.returnBook = asyncHandler(async (req, res) => {
  const { borrowId } = req.body;

  const record = await BorrowHistory.findById(borrowId).populate('book').populate('user', 'name email');

  if (!record) {
    res.status(404);
    throw new Error('Borrow record not found');
  }
  if (record.status !== 'approved' && record.status !== 'overdue') {
    res.status(400);
    throw new Error('This book is not currently marked as borrowed');
  }

  const returnDate = new Date();
  record.returnDate = returnDate;
  record.status = 'returned';

  let fineRecord = null;
  if (returnDate > record.dueDate) {
    const daysOverdue = Math.ceil((returnDate - record.dueDate) / (1000 * 60 * 60 * 24));
    const amount = daysOverdue * FINE_PER_DAY;

    fineRecord = await Fine.create({
      user: record.user._id,
      borrowHistory: record._id,
      amount,
      daysOverdue,
      dueDate: record.dueDate,
    });

    record.fine = fineRecord._id;

    await Notification.create({
      user: record.user._id,
      type: 'fine_alert',
      title: 'Overdue Fine Applied',
      message: `A fine of $${amount.toFixed(2)} was applied for returning "${record.book.title}" ${daysOverdue} day(s) late.`,
      relatedBook: record.book._id,
    });
  }

  await record.save();

  record.book.availableCopies += 1;
  await record.book.save();

  await Notification.create({
    user: record.user._id,
    type: 'return_confirmed',
    title: 'Book Returned',
    message: `"${record.book.title}" has been marked as returned. Thank you!`,
    relatedBook: record.book._id,
  });

  // If anyone has this book reserved, notify the next person in line
  const nextReservation = await Reservation.findOne({ book: record.book._id, status: 'waiting' }).sort('reservedAt');
  if (nextReservation) {
    nextReservation.status = 'approved';
    nextReservation.expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours to claim
    await nextReservation.save();

    await Notification.create({
      user: nextReservation.user,
      type: 'book_available',
      title: 'Reserved Book Available',
      message: `"${record.book.title}" is now available for you to borrow. Please claim it within 48 hours.`,
      relatedBook: record.book._id,
    });
  }

  res.status(200).json({ success: true, borrowRecord: record, fine: fineRecord });
});

// @desc    Renew a borrowed book's due date
// @route   POST /api/renew
// @access  Private (Student)
exports.renewBorrow = asyncHandler(async (req, res) => {
  const { borrowId } = req.body;

  const record = await BorrowHistory.findOne({ _id: borrowId, user: req.user._id }).populate('book');

  if (!record) {
    res.status(404);
    throw new Error('Borrow record not found');
  }
  if (record.status !== 'approved') {
    res.status(400);
    throw new Error('Only currently borrowed books can be renewed');
  }
  if (record.renewalCount >= MAX_RENEWALS) {
    res.status(400);
    throw new Error(`Maximum renewals (${MAX_RENEWALS}) reached for this book`);
  }

  const hasReservations = await Reservation.exists({ book: record.book._id, status: 'waiting' });
  if (hasReservations) {
    res.status(400);
    throw new Error('Cannot renew - another student is waiting to reserve this book');
  }

  const newDueDate = new Date(record.dueDate);
  newDueDate.setDate(newDueDate.getDate() + BORROW_PERIOD_DAYS);

  record.dueDate = newDueDate;
  record.renewalCount += 1;
  await record.save();

  res.status(200).json({ success: true, borrowRecord: record });
});

// @desc    Reserve a book that is currently unavailable
// @route   POST /api/reserve
// @access  Private (Student)
exports.reserveBook = asyncHandler(async (req, res) => {
  const { bookId } = req.body;

  const book = await Book.findById(bookId);
  if (!book) {
    res.status(404);
    throw new Error('Book not found');
  }

  const existing = await Reservation.findOne({
    user: req.user._id,
    book: bookId,
    status: { $in: ['waiting', 'approved'] },
  });
  if (existing) {
    res.status(400);
    throw new Error('You already have an active reservation for this book');
  }

  const reservation = await Reservation.create({
    user: req.user._id,
    book: bookId,
    status: 'waiting',
  });

  res.status(201).json({ success: true, reservation });
});

// @desc    Cancel a reservation
// @route   DELETE /api/reserve/:id
// @access  Private (Student)
exports.cancelReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findOne({ _id: req.params.id, user: req.user._id });

  if (!reservation) {
    res.status(404);
    throw new Error('Reservation not found');
  }

  reservation.status = 'cancelled';
  await reservation.save();

  res.status(200).json({ success: true, message: 'Reservation cancelled' });
});

// @desc    Get borrow/reservation history for current user (or any user, if librarian/admin)
// @route   GET /api/history
// @access  Private
exports.getHistory = asyncHandler(async (req, res) => {
  const targetUser = req.query.userId && ['librarian', 'admin'].includes(req.user.role)
    ? req.query.userId
    : req.user._id;

  const [borrowHistory, reservations] = await Promise.all([
    BorrowHistory.find({ user: targetUser })
      .populate('book', 'title author coverImage isbn')
      .populate('fine')
      .sort('-createdAt'),
    Reservation.find({ user: targetUser })
      .populate('book', 'title author coverImage')
      .sort('-createdAt'),
  ]);

  res.status(200).json({ success: true, borrowHistory, reservations });
});

// @desc    Get all pending borrow requests (librarian queue)
// @route   GET /api/borrow/pending
// @access  Private (Librarian, Admin)
exports.getPendingRequests = asyncHandler(async (req, res) => {
  const requests = await BorrowHistory.find({ status: 'pending' })
    .populate('book', 'title author coverImage')
    .populate('user', 'name email studentId')
    .sort('createdAt');

  res.status(200).json({ success: true, count: requests.length, requests });
});

// @desc    Get all currently borrowed / overdue books (librarian view)
// @route   GET /api/borrow/active
// @access  Private (Librarian, Admin)
exports.getActiveBorrows = asyncHandler(async (req, res) => {
  const now = new Date();

  // Flag overdue records on read
  await BorrowHistory.updateMany(
    { status: 'approved', dueDate: { $lt: now } },
    { $set: { status: 'overdue' } }
  );

  const records = await BorrowHistory.find({ status: { $in: ['approved', 'overdue'] } })
    .populate('book', 'title author coverImage')
    .populate('user', 'name email studentId')
    .sort('dueDate');

  res.status(200).json({ success: true, count: records.length, records });
});

// @desc    Download a PDF borrowing receipt for a specific transaction
// @route   GET /api/borrow/:id/receipt
// @access  Private (owner student, or Librarian/Admin)
exports.downloadReceipt = asyncHandler(async (req, res) => {
  const record = await BorrowHistory.findById(req.params.id)
    .populate('book', 'title author isbn')
    .populate('user', 'name email');

  if (!record) {
    res.status(404);
    throw new Error('Borrow record not found');
  }

  const isOwner = record.user._id.toString() === req.user._id.toString();
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (!isOwner && !isStaff) {
    res.status(403);
    throw new Error('Not authorized to view this receipt');
  }

  streamBorrowReceipt(record, res);
});
