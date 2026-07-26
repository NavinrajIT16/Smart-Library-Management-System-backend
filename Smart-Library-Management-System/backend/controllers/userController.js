const asyncHandler = require('express-async-handler');
const User = require('../models/User');

// @desc    Get all users (filterable by role)
// @route   GET /api/users
// @access  Private (Admin, Librarian for students only)
exports.getUsers = asyncHandler(async (req, res) => {
  const { role, search, page = 1, limit = 20 } = req.query;
  const query = {};

  // Librarians may only browse student accounts
  if (req.user.role === 'librarian') {
    query.role = 'student';
  } else if (role) {
    query.role = role;
  }

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { studentId: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [users, total] = await Promise.all([
    User.find(query).select('-password').sort('-createdAt').skip(skip).limit(Number(limit)),
    User.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    count: users.length,
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit)),
    users,
  });
});

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Private (Admin)
exports.getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');

  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  res.status(200).json({ success: true, user });
});

// @desc    Update a user (role, active status, details) - admin only
// @route   PUT /api/users/:id
// @access  Private (Admin)
exports.updateUser = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'email', 'role', 'department', 'phone', 'isActive', 'studentId'];
  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  const user = await User.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).select('-password');

  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  res.status(200).json({ success: true, user });
});

// @desc    Delete/deactivate a user
// @route   DELETE /api/users/:id
// @access  Private (Admin)
exports.deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  await user.deleteOne();

  res.status(200).json({ success: true, message: 'User removed successfully' });
});

// @desc    Admin creates a librarian account
// @route   POST /api/users/librarian
// @access  Private (Admin)
exports.createLibrarian = asyncHandler(async (req, res) => {
  const { name, email, password, phone, department } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    res.status(400);
    throw new Error('An account with this email already exists');
  }

  const librarian = await User.create({
    name,
    email,
    password,
    phone,
    department,
    role: 'librarian',
  });

  res.status(201).json({
    success: true,
    user: { id: librarian._id, name: librarian.name, email: librarian.email, role: librarian.role },
  });
});
