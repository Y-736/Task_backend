const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Post = require('../models/Post');
const Pricing = require('../models/Pricing');
const { protect, isAdmin } = require('../middleware/auth');

const router = express.Router();

// All admin routes require authentication and admin role
router.use(protect);

// Middleware to check if user is admin or manager for certain routes
const isAdminOrManager = (req, res, next) => {
  if (req.user.role !== 'admin' && req.user.role !== 'manager') {
    return res.status(403).json({
      success: false,
      message: 'Admin or Manager access required'
    });
  }
  next();
};

// @desc    Create employee
// @route   POST /api/admin/employees
// @access  Private/Admin
router.post('/employees', isAdmin, [
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Full name must be between 2 and 50 characters'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('username')
    .trim()
    .isLength({ min: 3, max: 20 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-20 characters and contain only letters, numbers, and underscores'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('role')
    .isIn(['manager', 'accountant'])
    .withMessage('Role must be manager or accountant')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { fullName, email, username, password, role, bio } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      const field = existingUser.email === email ? 'email' : 'username';
      return res.status(400).json({
        success: false,
        message: `User with this ${field} already exists`
      });
    }

    // Create employee
    const employee = await User.create({
      fullName,
      email,
      username,
      password,
      role,
      bio: bio || `${role} at SocialPulse`
    });

    res.status(201).json({
      success: true,
      data: employee.getPublicProfile()
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get all employees
// @route   GET /api/admin/employees
// @access  Private/Admin
router.get('/employees', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const role = req.query.role;

    const query = { role: { $in: ['manager', 'accountant', 'admin'] } };
    if (role) {
      query.role = role;
    }

    const employees = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip);

    const total = await User.countDocuments(query);

    res.status(200).json({
      success: true,
      data: employees,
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

// @desc    Update employee
// @route   PUT /api/admin/employees/:id
// @access  Private/Admin
router.put('/employees/:id', [
  body('role')
    .optional()
    .isIn(['user', 'manager', 'accountant', 'admin'])
    .withMessage('Invalid role'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be boolean')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { role, isActive } = req.body;
    const updateData = {};

    if (role) updateData.role = role;
    if (isActive !== undefined) updateData.isActive = isActive;

    const employee = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    res.status(200).json({
      success: true,
      data: employee
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Create/Update pricing configuration
// @route   POST /api/admin/pricing
// @access  Private/Admin or Manager
router.post('/pricing', isAdminOrManager, [
  body('pricePerView')
    .isFloat({ min: 0 })
    .withMessage('Price per view must be a positive number'),
  body('pricePerLike')
    .isFloat({ min: 0 })
    .withMessage('Price per like must be a positive number'),
  body('description')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Description cannot exceed 200 characters')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { pricePerView, pricePerLike, description } = req.body;

    // Deactivate previous pricing
    await Pricing.updateMany({}, { isActive: false });

    // Create new pricing
    const pricing = await Pricing.create({
      pricePerView,
      pricePerLike,
      description,
      createdBy: req.user.id
    });

    res.status(201).json({
      success: true,
      data: pricing
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get current pricing
// @route   GET /api/admin/pricing
// @access  Private/Admin
router.get('/pricing', async (req, res, next) => {
  try {
    const pricing = await Pricing.getCurrentPricing()
      .populate('createdBy', 'fullName username');

    res.status(200).json({
      success: true,
      data: pricing
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get pricing history
// @route   GET /api/admin/pricing/history
// @access  Private/Admin
router.get('/pricing/history', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const pricingHistory = await Pricing.find({})
      .populate('createdBy', 'fullName username')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip);

    const total = await Pricing.countDocuments({});

    res.status(200).json({
      success: true,
      data: pricingHistory,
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

// @desc    Get posts for approval
// @route   GET /api/admin/posts
// @access  Private/Admin
router.get('/posts', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    
    const approved = req.query.approved;
    const paid = req.query.paid;

    const query = { isActive: true };
    
    if (approved !== undefined) {
      query.isApproved = approved === 'true';
    }
    
    if (paid !== undefined) {
      query.isPaid = paid === 'true';
    }

    const posts = await Post.find(query)
      .populate('author', 'fullName username profilePicture email')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip);

    // Calculate earnings for each post
    for (let post of posts) {
      await post.calculateEarnings();
    }

    const total = await Post.countDocuments(query);

    res.status(200).json({
      success: true,
      data: posts,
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

// @desc    Approve/Reject post
// @route   PUT /api/admin/posts/:id/approve
// @access  Private/Admin or Manager
router.put('/posts/:id/approve', isAdminOrManager, [
  body('approved')
    .isBoolean()
    .withMessage('Approved must be boolean')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { approved } = req.body;

    const post = await Post.findByIdAndUpdate(
      req.params.id,
      { isApproved: approved },
      { new: true }
    ).populate('author', 'fullName username profilePicture email');

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Calculate earnings
    await post.calculateEarnings();

    res.status(200).json({
      success: true,
      data: post,
      message: `Post ${approved ? 'approved' : 'rejected'} successfully`
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Mark post as paid
// @route   PUT /api/admin/posts/:id/pay
// @access  Private/Admin
router.put('/posts/:id/pay', async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'fullName username profilePicture email');

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    if (!post.isApproved) {
      return res.status(400).json({
        success: false,
        message: 'Post must be approved before payment'
      });
    }

    if (post.isPaid) {
      return res.status(400).json({
        success: false,
        message: 'Post already marked as paid'
      });
    }

    post.isPaid = true;
    await post.save();

    res.status(200).json({
      success: true,
      data: post,
      message: 'Post marked as paid successfully'
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get admin dashboard stats
// @route   GET /api/admin/dashboard
// @access  Private/Admin
router.get('/dashboard', async (req, res, next) => {
  try {
    // Get basic stats
    const totalUsers = await User.countDocuments({ role: 'user' });
    const pendingUsers = await User.countDocuments({ 
      role: 'user', 
      isApproved: false 
    });
    const approvedUsers = await User.countDocuments({ 
      role: 'user', 
      isApproved: true 
    });
    const totalEmployees = await User.countDocuments({ 
      role: { $in: ['manager', 'accountant', 'admin'] } 
    });
    const totalPosts = await Post.countDocuments({ isActive: true });
    const pendingApproval = await Post.countDocuments({ 
      isActive: true, 
      isApproved: false 
    });
    const approvedPosts = await Post.countDocuments({ 
      isActive: true, 
      isApproved: true 
    });
    const pendingPayment = await Post.countDocuments({ 
      isActive: true, 
      isApproved: true, 
      isPaid: false 
    });

    // Calculate total earnings
    const paidPosts = await Post.find({ 
      isActive: true, 
      isApproved: true, 
      isPaid: true 
    });

    let totalEarningsPaid = 0;
    let totalEarningsPending = 0;

    for (let post of paidPosts) {
      await post.calculateEarnings();
      totalEarningsPaid += post.earnings.totalEarnings;
    }

    const unpaidPosts = await Post.find({ 
      isActive: true, 
      isApproved: true, 
      isPaid: false 
    });

    for (let post of unpaidPosts) {
      await post.calculateEarnings();
      totalEarningsPending += post.earnings.totalEarnings;
    }

    // Get recent activity
    const recentPosts = await Post.find({ isActive: true })
      .populate('author', 'fullName username')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentUsers = await User.find({ role: 'user' })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('fullName username profilePicture createdAt');

    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalUsers,
          pendingUsers,
          approvedUsers,
          totalEmployees,
          totalPosts,
          pendingApproval,
          approvedPosts,
          pendingPayment,
          totalEarningsPaid,
          totalEarningsPending
        },
        recentActivity: {
          recentPosts,
          recentUsers
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get revenue analytics
// @route   GET /api/admin/analytics/revenue
// @access  Private/Admin
router.get('/analytics/revenue', async (req, res, next) => {
  try {
    const { period = '30' } = req.query; // days
    const days = parseInt(period);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // Get posts created in the period
    const posts = await Post.find({
      isActive: true,
      isApproved: true,
      createdAt: { $gte: startDate }
    }).populate('author', 'fullName username');

    // Calculate daily revenue
    const dailyRevenue = {};
    let totalRevenue = 0;
    let totalViews = 0;
    let totalLikes = 0;

    for (let post of posts) {
      await post.calculateEarnings();
      const dateKey = post.createdAt.toISOString().split('T')[0];
      
      if (!dailyRevenue[dateKey]) {
        dailyRevenue[dateKey] = {
          date: dateKey,
          revenue: 0,
          views: 0,
          likes: 0,
          posts: 0
        };
      }
      
      dailyRevenue[dateKey].revenue += post.earnings.totalEarnings;
      dailyRevenue[dateKey].views += post.views.count;
      dailyRevenue[dateKey].likes += post.likes.length;
      dailyRevenue[dateKey].posts += 1;
      
      totalRevenue += post.earnings.totalEarnings;
      totalViews += post.views.count;
      totalLikes += post.likes.length;
    }

    const chartData = Object.values(dailyRevenue).sort((a, b) => 
      new Date(a.date) - new Date(b.date)
    );

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalRevenue,
          totalViews,
          totalLikes,
          totalPosts: posts.length,
          averageRevenuePerPost: posts.length > 0 ? totalRevenue / posts.length : 0
        },
        chartData
      }
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get all users (with optional filters)
// @route   GET /api/admin/users
// @access  Private/Admin
router.get('/users', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;
    const { approved } = req.query;

    let filter = { role: 'user' };
    
    if (approved === 'true') {
      filter.isApproved = true;
    } else if (approved === 'false') {
      filter.isApproved = false;
    }

    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments(filter);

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

// @desc    Approve/Reject user
// @route   PUT /api/admin/users/:id/approve
// @access  Private/Admin
router.put('/users/:id/approve', isAdmin, [
  body('approve')
    .isBoolean()
    .withMessage('Approve must be boolean')
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { approve } = req.body;

    const updateData = { 
      isApproved: approve 
    };

    if (approve) {
      updateData.approvedBy = req.user.id;
      updateData.approvedAt = new Date();
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: user,
      message: `User ${approve ? 'approved' : 'rejected'} successfully`
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
