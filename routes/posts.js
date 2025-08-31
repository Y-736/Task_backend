const express = require('express');
const { body, validationResult } = require('express-validator');
const Post = require('../models/Post');
const User = require('../models/User');
const { protect, optionalAuth } = require('../middleware/auth');
const { uploadPost, handleUploadError } = require('../middleware/upload');
const { processVideo, cleanupFiles } = require('../utils/videoProcessor');
const path = require('path');

const router = express.Router();

// @desc    Get posts feed
// @route   GET /api/posts
// @access  Public
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const query = { isActive: true, isApproved: true };

    // If user is logged in, prioritize posts from followed users
    let posts;
    if (req.user) {
      // Get posts from followed users and general posts
      posts = await Post.find(query)
        .populate('author', 'fullName username profilePicture')
        .populate('comments.author', 'fullName username profilePicture')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
    } else {
      posts = await Post.find(query)
        .populate('author', 'fullName username profilePicture')
        .populate('comments.author', 'fullName username profilePicture')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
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

// @desc    Create new post
// @route   POST /api/posts
// @access  Private
router.post('/', protect, uploadPost, handleUploadError, [
  body('content')
    .optional()
    .isLength({ max: 280 })
    .withMessage('Post content cannot exceed 280 characters')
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

    const { content } = req.body;

    // Validate that post has content or media
    if (!content && !req.files?.images && !req.files?.video) {
      return res.status(400).json({
        success: false,
        message: 'Post must have content, images, or video'
      });
    }

    const postData = {
      author: req.user.id,
      content: content || '',
      images: [],
      video: null
    };

    // Process images
    if (req.files?.images) {
      postData.images = req.files.images.map(file => ({
        url: `/uploads/images/${file.filename}`,
        filename: file.filename,
        size: file.size
      }));
    }

    // Process video
    if (req.files?.video && req.files.video[0]) {
      const videoFile = req.files.video[0];
      const videoDir = path.dirname(videoFile.path);

      try {
        const processedVideo = await processVideo(videoFile.path, videoDir);
        
        postData.video = {
          url: `/uploads/videos/${path.basename(processedVideo.processedVideoPath)}`,
          thumbnail: `/uploads/videos/${path.basename(processedVideo.thumbnailPath)}`,
          filename: path.basename(processedVideo.processedVideoPath),
          duration: processedVideo.duration,
          size: processedVideo.size
        };

        // Clean up original video file
        cleanupFiles([videoFile.path]);
      } catch (videoError) {
        console.error('Video processing error:', videoError);
        // If video processing fails, still create post without video
        cleanupFiles([videoFile.path]);
      }
    }

    const post = await Post.create(postData);
    
    const populatedPost = await Post.findById(post._id)
      .populate('author', 'fullName username profilePicture');

    // Emit socket event for real-time updates
    const io = req.app.get('io');
    io.emit('new-post', populatedPost);

    res.status(201).json({
      success: true,
      data: populatedPost
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get single post
// @route   GET /api/posts/:id
// @access  Public
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'fullName username profilePicture')
      .populate('comments.author', 'fullName username profilePicture');

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    res.status(200).json({
      success: true,
      data: post
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Update post
// @route   PUT /api/posts/:id
// @access  Private
router.put('/:id', protect, [
  body('content')
    .optional()
    .isLength({ max: 280 })
    .withMessage('Post content cannot exceed 280 characters')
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

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check ownership
    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this post'
      });
    }

    const { content } = req.body;
    post.content = content;

    await post.save();

    const updatedPost = await Post.findById(post._id)
      .populate('author', 'fullName username profilePicture')
      .populate('comments.author', 'fullName username profilePicture');

    res.status(200).json({
      success: true,
      data: updatedPost
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Delete post
// @route   DELETE /api/posts/:id
// @access  Private
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check ownership or admin
    if (post.author.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this post'
      });
    }

    post.isActive = false;
    await post.save();

    res.status(200).json({
      success: true,
      message: 'Post deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Like post
// @route   POST /api/posts/:id/like
// @access  Private
router.post('/:id/like', protect, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if already liked
    if (post.isLikedBy(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: 'Post already liked'
      });
    }

    post.likes.push(req.user.id);
    await post.save();

    // Emit socket event for real-time updates
    const io = req.app.get('io');
    io.to(`post-${post._id}`).emit('post-liked', {
      postId: post._id,
      userId: req.user.id,
      userName: req.user.fullName,
      likesCount: post.likesCount
    });

    res.status(200).json({
      success: true,
      message: 'Post liked successfully',
      likesCount: post.likesCount
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Unlike post
// @route   POST /api/posts/:id/unlike
// @access  Private
router.post('/:id/unlike', protect, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if actually liked
    if (!post.isLikedBy(req.user.id)) {
      return res.status(400).json({
        success: false,
        message: 'Post not liked yet'
      });
    }

    post.likes = post.likes.filter(like => like.toString() !== req.user.id);
    await post.save();

    // Emit socket event for real-time updates
    const io = req.app.get('io');
    io.to(`post-${post._id}`).emit('post-unliked', {
      postId: post._id,
      userId: req.user.id,
      likesCount: post.likesCount
    });

    res.status(200).json({
      success: true,
      message: 'Post unliked successfully',
      likesCount: post.likesCount
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Add comment to post
// @route   POST /api/posts/:id/comment
// @access  Private
router.post('/:id/comment', protect, [
  body('content')
    .notEmpty()
    .withMessage('Comment content is required')
    .isLength({ max: 500 })
    .withMessage('Comment cannot exceed 500 characters')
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

    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    const comment = {
      author: req.user.id,
      content: req.body.content
    };

    post.comments.push(comment);
    await post.save();

    const updatedPost = await Post.findById(post._id)
      .populate('comments.author', 'fullName username profilePicture');

    const newComment = updatedPost.comments[updatedPost.comments.length - 1];

    // Emit socket event for real-time updates
    const io = req.app.get('io');
    io.to(`post-${post._id}`).emit('new-comment', {
      postId: post._id,
      comment: newComment,
      commentsCount: post.commentsCount
    });

    res.status(201).json({
      success: true,
      data: newComment
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Delete comment
// @route   DELETE /api/posts/:id/comment/:commentId
// @access  Private
router.delete('/:id/comment/:commentId', protect, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    const comment = post.comments.id(req.params.commentId);

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found'
      });
    }

    // Check ownership or admin
    if (comment.author.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this comment'
      });
    }

    comment.remove();
    await post.save();

    res.status(200).json({
      success: true,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Add view to post
// @route   POST /api/posts/:id/view
// @access  Public
router.post('/:id/view', optionalAuth, async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    const userId = req.user ? req.user.id : null;
    const ip = req.ip || req.connection.remoteAddress;

    const viewAdded = post.addView(userId, ip);

    if (viewAdded) {
      await post.save();
    }

    res.status(200).json({
      success: true,
      viewsCount: post.viewsCount
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get user's posts by username
// @route   GET /api/posts/user/:username
// @access  Public
router.get('/user/:username', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Find user by username first
    const user = await User.findOne({ username: req.params.username });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const posts = await Post.find({
      author: user._id,
      isActive: true,
      isApproved: true
    })
    .populate('author', 'fullName username profilePicture')
    .sort({ createdAt: -1 })
    .limit(limit)
    .skip(skip);

    const total = await Post.countDocuments({
      author: user._id,
      isActive: true,
      isApproved: true
    });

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

module.exports = router;
