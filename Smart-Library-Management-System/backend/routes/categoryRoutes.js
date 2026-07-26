const express = require('express');
const router = express.Router();
const {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { protect, authorize } = require('../middleware/auth');

router.route('/')
  .get(getCategories)
  .post(protect, authorize('librarian', 'admin'), createCategory);

router.route('/:id')
  .put(protect, authorize('librarian', 'admin'), updateCategory)
  .delete(protect, authorize('librarian', 'admin'), deleteCategory);

module.exports = router;
