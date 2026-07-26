const asyncHandler = require('express-async-handler');
const Category = require('../models/Category');
const Book = require('../models/Book');

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
exports.getCategories = asyncHandler(async (req, res) => {
  const categories = await Category.find().sort('name');
  res.status(200).json({ success: true, count: categories.length, categories });
});

// @desc    Create a category
// @route   POST /api/categories
// @access  Private (Librarian, Admin)
exports.createCategory = asyncHandler(async (req, res) => {
  const category = await Category.create(req.body);
  res.status(201).json({ success: true, category });
});

// @desc    Update a category
// @route   PUT /api/categories/:id
// @access  Private (Librarian, Admin)
exports.updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!category) {
    res.status(404);
    throw new Error('Category not found');
  }

  res.status(200).json({ success: true, category });
});

// @desc    Delete a category (blocked if books still reference it)
// @route   DELETE /api/categories/:id
// @access  Private (Librarian, Admin)
exports.deleteCategory = asyncHandler(async (req, res) => {
  const bookCount = await Book.countDocuments({ category: req.params.id });

  if (bookCount > 0) {
    res.status(400);
    throw new Error(`Cannot delete category - ${bookCount} book(s) still reference it`);
  }

  const category = await Category.findByIdAndDelete(req.params.id);

  if (!category) {
    res.status(404);
    throw new Error('Category not found');
  }

  res.status(200).json({ success: true, message: 'Category deleted successfully' });
});
