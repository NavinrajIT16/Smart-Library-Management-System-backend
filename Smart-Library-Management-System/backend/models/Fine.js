const mongoose = require('mongoose');

const fineSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    borrowHistory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BorrowHistory',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    daysOverdue: {
      type: Number,
      required: true,
      min: 0,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['unpaid', 'paid', 'waived'],
      default: 'unpaid',
    },
    paidAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Fine', fineSchema);
