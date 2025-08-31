const mongoose = require('mongoose');

const pricingSchema = new mongoose.Schema({
  pricePerView: {
    type: Number,
    required: [true, 'Price per view is required'],
    min: [0, 'Price per view cannot be negative'],
    default: 0.01
  },
  pricePerLike: {
    type: Number,
    required: [true, 'Price per like is required'],
    min: [0, 'Price per like cannot be negative'],
    default: 0.05
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  description: {
    type: String,
    maxlength: [200, 'Description cannot exceed 200 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for better query performance
pricingSchema.index({ isActive: 1 });
pricingSchema.index({ createdAt: -1 });

// Static method to get current pricing
pricingSchema.statics.getCurrentPricing = function() {
  return this.findOne({ isActive: true }).sort({ createdAt: -1 });
};

module.exports = mongoose.model('Pricing', pricingSchema);
