const mongoose = require('mongoose');

const borrowHistorySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    book: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Book',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'returned', 'overdue', 'rejected'],
      default: 'pending',
    },
    borrowDate: {
      type: Date,
    },
    dueDate: {
      type: Date,
    },
    returnDate: {
      type: Date,
    },
    renewalCount: {
      type: Number,
      default: 0,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    qrCode: {
      type: String, // data URL for the issue/return QR code
    },
    fine: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Fine',
    },
  },
  { timestamps: true }
);

borrowHistorySchema.index({ user: 1, status: 1 });
borrowHistorySchema.index({ book: 1, status: 1 });
borrowHistorySchema.index({ dueDate: 1 });

module.exports = mongoose.model('BorrowHistory', borrowHistorySchema);
