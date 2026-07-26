const express = require('express');
const router = express.Router();
const {
  getBorrowReport,
  getFineReport,
  getBooksReport,
} = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

router.get('/borrow', protect, authorize('librarian', 'admin'), getBorrowReport);
router.get('/fines', protect, authorize('librarian', 'admin'), getFineReport);
router.get('/books', protect, authorize('librarian', 'admin'), getBooksReport);

module.exports = router;
