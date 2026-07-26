const express = require('express');
const router = express.Router();
const {
  getBooks,
  getBook,
  createBook,
  updateBook,
  deleteBook,
  toggleWishlist,
  toggleFavorite,
  getRecommendations,
} = require('../controllers/bookController');
const { protect, authorize } = require('../middleware/auth');
const { uploadBookCover } = require('../middleware/upload');

router.get('/recommendations', protect, getRecommendations);

router.route('/')
  .get(getBooks)
  .post(protect, authorize('librarian', 'admin'), uploadBookCover.single('coverImage'), createBook);

router.route('/:id')
  .get(getBook)
  .put(protect, authorize('librarian', 'admin'), uploadBookCover.single('coverImage'), updateBook)
  .delete(protect, authorize('librarian', 'admin'), deleteBook);

router.post('/:id/wishlist', protect, authorize('student'), toggleWishlist);
router.post('/:id/favorite', protect, authorize('student'), toggleFavorite);

module.exports = router;
