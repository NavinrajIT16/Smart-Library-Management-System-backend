const express = require('express');
const router = express.Router();
const {
  requestBorrow,
  approveBorrow,
  rejectBorrow,
  returnBook,
  renewBorrow,
  reserveBook,
  cancelReservation,
  getHistory,
  getPendingRequests,
  getActiveBorrows,
  downloadReceipt,
} = require('../controllers/borrowController');
const { protect, authorize } = require('../middleware/auth');

// Borrow requests
router.post('/borrow', protect, authorize('student'), requestBorrow);
router.put('/borrow/:id/approve', protect, authorize('librarian', 'admin'), approveBorrow);
router.put('/borrow/:id/reject', protect, authorize('librarian', 'admin'), rejectBorrow);
router.get('/borrow/pending', protect, authorize('librarian', 'admin'), getPendingRequests);
router.get('/borrow/active', protect, authorize('librarian', 'admin'), getActiveBorrows);
router.get('/borrow/:id/receipt', protect, downloadReceipt);

// Return / renew
router.post('/return', protect, returnBook);
router.post('/renew', protect, authorize('student'), renewBorrow);

// Reservations
router.post('/reserve', protect, authorize('student'), reserveBook);
router.delete('/reserve/:id', protect, authorize('student'), cancelReservation);

// History
router.get('/history', protect, getHistory);

module.exports = router;
