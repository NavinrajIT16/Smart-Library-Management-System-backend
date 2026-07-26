const asyncHandler = require('express-async-handler');
const Book = require('../models/Book');
const User = require('../models/User');
const BorrowHistory = require('../models/BorrowHistory');
const Reservation = require('../models/Reservation');
const Category = require('../models/Category');

// @desc    Get dashboard statistics and chart data
// @route   GET /api/dashboard
// @access  Private (Librarian, Admin) - students get a lighter personal version
exports.getDashboard = asyncHandler(async (req, res) => {
  const now = new Date();

  if (req.user.role === 'student') {
    const [activeBorrows, overdueCount, reservations, historyCount] = await Promise.all([
      BorrowHistory.countDocuments({ user: req.user._id, status: 'approved' }),
      BorrowHistory.countDocuments({ user: req.user._id, status: 'overdue' }),
      Reservation.countDocuments({ user: req.user._id, status: { $in: ['waiting', 'approved'] } }),
      BorrowHistory.countDocuments({ user: req.user._id }),
    ]);

    return res.status(200).json({
      success: true,
      stats: { activeBorrows, overdueCount, reservations, totalBorrowedEver: historyCount },
    });
  }

  const [
    totalBooks,
    availableBooksAgg,
    borrowedBooks,
    reservedBooks,
    totalStudents,
    totalLibrarians,
    overdueBooks,
    monthlyBorrowStats,
    categoryDistribution,
    mostBorrowedBooks,
    recentActivities,
  ] = await Promise.all([
    Book.countDocuments(),
    Book.aggregate([{ $group: { _id: null, total: { $sum: '$availableCopies' } } }]),
    BorrowHistory.countDocuments({ status: 'approved' }),
    Reservation.countDocuments({ status: { $in: ['waiting', 'approved'] } }),
    User.countDocuments({ role: 'student' }),
    User.countDocuments({ role: 'librarian' }),
    BorrowHistory.countDocuments({ status: { $in: ['overdue'] } }),
    BorrowHistory.aggregate([
      { $match: { borrowDate: { $gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) } } },
      {
        $group: {
          _id: { year: { $year: '$borrowDate' }, month: { $month: '$borrowDate' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Book.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
      { $unwind: '$category' },
      { $project: { name: '$category.name', count: 1, _id: 0 } },
      { $sort: { count: -1 } },
    ]),
    Book.find().sort('-borrowCount').limit(5).select('title author borrowCount coverImage'),
    BorrowHistory.find()
      .populate('user', 'name')
      .populate('book', 'title')
      .sort('-updatedAt')
      .limit(10),
  ]);

  res.status(200).json({
    success: true,
    stats: {
      totalBooks,
      availableBooks: availableBooksAgg[0]?.total || 0,
      borrowedBooks,
      reservedBooks,
      totalStudents,
      totalLibrarians,
      overdueBooks,
    },
    charts: {
      monthlyBorrowStats,
      categoryDistribution,
      mostBorrowedBooks,
    },
    recentActivities,
  });
});
