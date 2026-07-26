const asyncHandler = require('express-async-handler');
const Book = require('../models/Book');
const User = require('../models/User');
const Notification = require('../models/Notification');

// @desc    Get all books (search, filter, paginate)
// @route   GET /api/books
// @access  Public
exports.getBooks = asyncHandler(async (req, res) => {
  const {
    search,
    title,
    author,
    isbn,
    category,
    availability,
    page = 1,
    limit = 12,
    sort = '-createdAt',
  } = req.query;

  const query = {};

  if (search) {
    query.$text = { $search: search };
  }
  if (title) query.title = { $regex: title, $options: 'i' };
  if (author) query.author = { $regex: author, $options: 'i' };
  if (isbn) query.isbn = { $regex: isbn, $options: 'i' };
  if (category) query.category = category;
  if (availability === 'available') query.availableCopies = { $gt: 0 };
  if (availability === 'unavailable') query.availableCopies = 0;

  const skip = (Number(page) - 1) * Number(limit);

  const [books, total] = await Promise.all([
    Book.find(query)
      .populate('category', 'name')
      .sort(sort)
      .skip(skip)
      .limit(Number(limit)),
    Book.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    count: books.length,
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit)),
    books,
  });
});

// @desc    Get single book by id
// @route   GET /api/books/:id
// @access  Public
exports.getBook = asyncHandler(async (req, res) => {
  const book = await Book.findById(req.params.id).populate('category', 'name');

  if (!book) {
    res.status(404);
    throw new Error('Book not found');
  }

  res.status(200).json({ success: true, book });
});

// @desc    Create a new book
// @route   POST /api/books
// @access  Private (Librarian, Admin)
exports.createBook = asyncHandler(async (req, res) => {
  const bookData = { ...req.body, addedBy: req.user._id };

  if (bookData.totalCopies !== undefined && bookData.availableCopies === undefined) {
    bookData.availableCopies = bookData.totalCopies;
  }

  if (req.file) {
    bookData.coverImage = `/uploads/covers/${req.file.filename}`;
  }

  const book = await Book.create(bookData);

  // Notify all students that a new book has been added
  const students = await User.find({ role: 'student', isActive: true }).select('_id');
  if (students.length) {
    await Notification.insertMany(
      students.map((s) => ({
        user: s._id,
        type: 'new_book',
        title: 'New Book Added',
        message: `"${book.title}" by ${book.author} is now available in the library.`,
        relatedBook: book._id,
      }))
    );
  }

  res.status(201).json({ success: true, book });
});

// @desc    Update a book
// @route   PUT /api/books/:id
// @access  Private (Librarian, Admin)
exports.updateBook = asyncHandler(async (req, res) => {
  let book = await Book.findById(req.params.id);

  if (!book) {
    res.status(404);
    throw new Error('Book not found');
  }

  const updates = { ...req.body };
  if (req.file) {
    updates.coverImage = `/uploads/covers/${req.file.filename}`;
  }

  book = await Book.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({ success: true, book });
});

// @desc    Delete a book
// @route   DELETE /api/books/:id
// @access  Private (Librarian, Admin)
exports.deleteBook = asyncHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);

  if (!book) {
    res.status(404);
    throw new Error('Book not found');
  }

  await book.deleteOne();

  res.status(200).json({ success: true, message: 'Book deleted successfully' });
});

// @desc    Toggle a book in the current user's wishlist
// @route   POST /api/books/:id/wishlist
// @access  Private (Student)
exports.toggleWishlist = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const bookId = req.params.id;

  const index = user.wishlist.findIndex((id) => id.toString() === bookId);
  if (index > -1) {
    user.wishlist.splice(index, 1);
  } else {
    user.wishlist.push(bookId);
  }

  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, wishlist: user.wishlist });
});

// @desc    Toggle a book in the current user's favorites
// @route   POST /api/books/:id/favorite
// @access  Private (Student)
exports.toggleFavorite = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const bookId = req.params.id;

  const index = user.favorites.findIndex((id) => id.toString() === bookId);
  if (index > -1) {
    user.favorites.splice(index, 1);
  } else {
    user.favorites.push(bookId);
  }

  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, favorites: user.favorites });
});

// @desc    Get simple book recommendations based on user's most-borrowed categories
// @route   GET /api/books/recommendations
// @access  Private
exports.getRecommendations = asyncHandler(async (req, res) => {
  const BorrowHistory = require('../models/BorrowHistory');

  const history = await BorrowHistory.find({ user: req.user._id }).populate('book', 'category');
  const categoryIds = [...new Set(history.map((h) => h.book?.category?.toString()).filter(Boolean))];

  let books;
  if (categoryIds.length) {
    books = await Book.find({ category: { $in: categoryIds }, availableCopies: { $gt: 0 } })
      .populate('category', 'name')
      .sort('-borrowCount')
      .limit(10);
  } else {
    books = await Book.find({ availableCopies: { $gt: 0 } }).sort('-borrowCount').limit(10);
  }

  res.status(200).json({ success: true, books });
});
