const PDFDocument = require('pdfkit');

// Streams a borrowing receipt PDF directly to the response for a single
// borrow record. Expects `record` to be a populated BorrowHistory document
// (book + user populated).
const streamBorrowReceipt = (record, res) => {
  const doc = new PDFDocument({ margin: 50, size: 'A5' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=receipt-${record._id}.pdf`);
  doc.pipe(res);

  doc.fontSize(16).text('Smart Library Management System', { align: 'center' });
  doc.fontSize(12).fillColor('gray').text('Borrowing Receipt', { align: 'center' });
  doc.moveDown(1.5);

  doc.fillColor('black').fontSize(10);
  doc.text(`Transaction ID: ${record._id}`);
  doc.text(`Student Name: ${record.user?.name || 'N/A'}`);
  doc.text(`Email: ${record.user?.email || 'N/A'}`);
  doc.moveDown();

  doc.text(`Book Title: ${record.book?.title || 'N/A'}`);
  doc.text(`Author: ${record.book?.author || 'N/A'}`);
  doc.text(`ISBN: ${record.book?.isbn || 'N/A'}`);
  doc.moveDown();

  doc.text(`Status: ${record.status}`);
  doc.text(`Borrow Date: ${record.borrowDate ? record.borrowDate.toDateString() : '-'}`);
  doc.text(`Due Date: ${record.dueDate ? record.dueDate.toDateString() : '-'}`);
  if (record.returnDate) {
    doc.text(`Return Date: ${record.returnDate.toDateString()}`);
  }
  doc.moveDown(1.5);

  if (record.qrCode) {
    try {
      const base64Data = record.qrCode.split(',')[1];
      const imgBuffer = Buffer.from(base64Data, 'base64');
      doc.image(imgBuffer, { fit: [120, 120], align: 'center' });
    } catch (e) {
      // If QR image fails to decode, skip silently rather than break the receipt
    }
  }

  doc.moveDown();
  doc.fontSize(8).fillColor('gray').text('Please keep this receipt for your records.', { align: 'center' });

  doc.end();
};

module.exports = streamBorrowReceipt;
