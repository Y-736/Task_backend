const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Post = require('../models/Post');
const { protect } = require('../middleware/auth');
const { uploadProfile, handleUploadError } = require('../middleware/upload');

const router = express.Router();

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
router.get('/profile', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .populate('followers', 'fullName username profilePicture')
      .populate('following', 'fullName username profilePicture');

    // Get user's posts count
    const postsCount = await Post.countDocuments({ 
      author: req.user.id, 
      isActive: true 
    });

    const profile = user.getPublicProfile();
    profile.postsCount = postsCount;

    res.status(200).json({
      success: true,
      data: profile
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
router.put('/profile', protect, uploadProfile, handleUploadError, [
  body('fullName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Full name must be between 2 and 50 characters'),
  body('bio')
    .optional()
    .isLength({ max: 160 })
    .withMessage('Bio cannot exceed 160 characters'),
  body('username')
    .optional()
    .trim()
    .isLength({ min: 3, max: 20 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-20 characters and contain only letters, numbers, and underscores')
], async (req, res, next) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { fullName, bio, username } = req.body;
    const updateData = {};

    // Check if username is being changed and if it's available
    if (username && username !== req.user.username) {
      const existingUser = await User.findOne({ username });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Username already taken'
        });
      }
      updateData.username = username;
    }

    if (fullName) updateData.fullName = fullName;
    if (bio !== undefined) updateData.bio = bio;

    // Handle profile picture upload
    if (req.file) {
      updateData.profilePicture = `/uploads/profiles/${req.file.filename}`;
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      updateData,
      {
        new: true,
        runValidators: true
      }
    );

    res.status(200).json({
      success: true,
      data: user.getPublicProfile()
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get user by username
// @route   GET /api/users/:username
// @access  Public
router.get('/:username', async (req, res, next) => {
  try {
    const user = await User.findOne({ username: req.params.username })
      .populate('followers', 'fullName username profilePicture')
      .populate('following', 'fullName username profilePicture');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get user's posts count
    const postsCount = await Post.countDocuments({ 
      author: user._id, 
      isActive: true,
      isApproved: true 
    });

    const profile = user.getPublicProfile();
    profile.postsCount = postsCount;

    res.status(200).json({
      success: true,
      data: profile
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Follow user
// @route   POST /api/users/follow/:userId
// @access  Private
router.post('/follow/:userId', protect, async (req, res, next) => {
  try {
    const { userId } = req.params;

    // Can't follow yourself
    if (userId === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot follow yourself'
      });
    }

    // Check if user exists
    const userToFollow = await User.findById(userId);
    if (!userToFollow) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if already following
    if (req.user.following.includes(userId)) {
      return res.status(400).json({
        success: false,
        message: 'You are already following this user'
      });
    }

    // Add to following list
    await User.findByIdAndUpdate(req.user.id, {
      $push: { following: userId }
    });

    // Add to followers list
    await User.findByIdAndUpdate(userId, {
      $push: { followers: req.user.id }
    });

    // Emit socket event for real-time notification
    const io = req.app.get('io');
    io.emit('new-follower', {
      followerId: req.user.id,
      followerName: req.user.fullName,
      userId: userId
    });

    res.status(200).json({
      success: true,
      message: 'User followed successfully'
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Unfollow user
// @route   POST /api/users/unfollow/:userId
// @access  Private
router.post('/unfollow/:userId', protect, async (req, res, next) => {
  try {
    const { userId } = req.params;

    // Check if user exists
    const userToUnfollow = await User.findById(userId);
    if (!userToUnfollow) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if actually following
    if (!req.user.following.includes(userId)) {
      return res.status(400).json({
        success: false,
        message: 'You are not following this user'
      });
    }

    // Remove from following list
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { following: userId }
    });

    // Remove from followers list
    await User.findByIdAndUpdate(userId, {
      $pull: { followers: req.user.id }
    });

    res.status(200).json({
      success: true,
      message: 'User unfollowed successfully'
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get user's followers
// @route   GET /api/users/:userId/followers
// @access  Public
router.get('/:userId/followers', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('followers', 'fullName username profilePicture bio');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: user.followers
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get user's following
// @route   GET /api/users/:userId/following
// @access  Public
router.get('/:userId/following', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('following', 'fullName username profilePicture bio');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: user.following
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Search users
// @route   GET /api/users/search/:query
// @access  Public
router.get('/search/:query', async (req, res, next) => {
  try {
    const { query } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const searchRegex = new RegExp(query, 'i');

    const users = await User.find({
      $or: [
        { fullName: searchRegex },
        { username: searchRegex }
      ],
      isActive: true
    })
    .select('fullName username profilePicture bio followersCount')
    .limit(limit)
    .skip(skip)
    .sort({ followersCount: -1 });

    const total = await User.countDocuments({
      $or: [
        { fullName: searchRegex },
        { username: searchRegex }
      ],
      isActive: true
    });

    res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
