const express = require('express');
const router = express.Router();
const { getFines, payFine, waiveFine } = require('../controllers/fineController');
const { protect, authorize } = require('../middleware/auth');

router.get('/', protect, getFines);
router.put('/:id/pay', protect, authorize('librarian', 'admin'), payFine);
router.put('/:id/waive', protect, authorize('librarian', 'admin'), waiveFine);

module.exports = router;
