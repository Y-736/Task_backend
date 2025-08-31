const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    required: [true, 'Comment content is required'],
    maxlength: [500, 'Comment cannot exceed 500 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const postSchema = new mongoose.Schema({
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    maxlength: [280, 'Post content cannot exceed 280 characters'],
    trim: true
  },
  images: [{
    url: String,
    filename: String,
    size: Number
  }],
  video: {
    url: String,
    thumbnail: String,
    filename: String,
    duration: Number,
    size: Number
  },
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  comments: [commentSchema],
  views: {
    count: {
      type: Number,
      default: 0
    },
    viewedBy: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      viewedAt: {
        type: Date,
        default: Date.now
      },
      ip: String
    }]
  },
  isApproved: {
    type: Boolean,
    default: true
  },
  isPaid: {
    type: Boolean,
    default: false
  },
  earnings: {
    viewEarnings: {
      type: Number,
      default: 0
    },
    likeEarnings: {
      type: Number,
      default: 0
    },
    totalEarnings: {
      type: Number,
      default: 0
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for likes count
postSchema.virtual('likesCount').get(function() {
  return this.likes.length;
});

// Virtual for comments count
postSchema.virtual('commentsCount').get(function() {
  return this.comments.length;
});

// Virtual for views count
postSchema.virtual('viewsCount').get(function() {
  return this.views.count;
});

// Index for better query performance
postSchema.index({ author: 1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ isApproved: 1 });
postSchema.index({ isPaid: 1 });
postSchema.index({ 'likes': 1 });

// Method to check if user has liked the post
postSchema.methods.isLikedBy = function(userId) {
  return this.likes.includes(userId);
};

// Method to check if user has viewed the post
postSchema.methods.isViewedBy = function(userId) {
  return this.views.viewedBy.some(view => 
    view.user && view.user.toString() === userId.toString()
  );
};

// Method to add a view
postSchema.methods.addView = function(userId, ip) {
  // Check if user already viewed (prevent spam)
  if (userId && this.isViewedBy(userId)) {
    return false;
  }

  // Check if IP already viewed in last hour (prevent spam from non-logged users)
  if (!userId && ip) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentView = this.views.viewedBy.find(view => 
      view.ip === ip && view.viewedAt > oneHourAgo
    );
    if (recentView) {
      return false;
    }
  }

  this.views.viewedBy.push({
    user: userId || null,
    ip: ip || null,
    viewedAt: new Date()
  });
  this.views.count += 1;
  return true;
};

// Method to calculate earnings
postSchema.methods.calculateEarnings = async function() {
  const Pricing = require('./Pricing');
  const pricing = await Pricing.findOne().sort({ createdAt: -1 });
  
  if (!pricing) {
    return {
      viewEarnings: 0,
      likeEarnings: 0,
      totalEarnings: 0
    };
  }

  const viewEarnings = this.views.count * pricing.pricePerView;
  const likeEarnings = this.likes.length * pricing.pricePerLike;
  const totalEarnings = viewEarnings + likeEarnings;

  this.earnings = {
    viewEarnings,
    likeEarnings,
    totalEarnings
  };

  return this.earnings;
};

// Pre-save middleware to update earnings
postSchema.pre('save', async function(next) {
  if (this.isModified('likes') || this.isModified('views.count')) {
    await this.calculateEarnings();
  }
  next();
});

module.exports = mongoose.model('Post', postSchema);
