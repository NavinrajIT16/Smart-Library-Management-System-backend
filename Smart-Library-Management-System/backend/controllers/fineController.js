const asyncHandler = require('express-async-handler');
const Fine = require('../models/Fine');

// @desc    Get current user's fines (or all fines if librarian/admin)
// @route   GET /api/fines
// @access  Private
exports.getFines = asyncHandler(async (req, res) => {
  const query = ['librarian', 'admin'].includes(req.user.role) ? {} : { user: req.user._id };

  const fines = await Fine.find(query)
    .populate('user', 'name email studentId')
    .populate({ path: 'borrowHistory', populate: { path: 'book', select: 'title author' } })
    .sort('-createdAt');

  res.status(200).json({ success: true, count: fines.length, fines });
});

// @desc    Mark a fine as paid (librarian records payment, e.g. cash at the desk)
// @route   PUT /api/fines/:id/pay
// @access  Private (Librarian, Admin)
exports.payFine = asyncHandler(async (req, res) => {
  const fine = await Fine.findById(req.params.id);

  if (!fine) {
    res.status(404);
    throw new Error('Fine not found');
  }
  if (fine.status === 'paid') {
    res.status(400);
    throw new Error('This fine has already been paid');
  }

  fine.status = 'paid';
  fine.paidAt = new Date();
  await fine.save();

  res.status(200).json({ success: true, fine });
});

// @desc    Waive a fine (librarian/admin discretion)
// @route   PUT /api/fines/:id/waive
// @access  Private (Librarian, Admin)
exports.waiveFine = asyncHandler(async (req, res) => {
  const fine = await Fine.findById(req.params.id);

  if (!fine) {
    res.status(404);
    throw new Error('Fine not found');
  }

  fine.status = 'waived';
  await fine.save();

  res.status(200).json({ success: true, fine });
});
