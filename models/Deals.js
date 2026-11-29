const mongoose = require('mongoose');

const dealSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Deal/Ad title is required'],
      trim: true,
    },
    subtitle: {
      type: String,
      required: [true, 'Deal/Ad subtitle is required'],
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['deal', 'ad', 'event_promo', 'announcement'],
      default: 'deal',
    },
    color: {
      type: String,
      default: '#6C63FF',
    },
    image: {
      type: String,
      required: [true, 'Deal/Ad banner image is required'],
    },
    storeName: {
      type: String,
      required: [true, 'Store/Organizer name is required'],
      trim: true,
    },
    storeLocation: {
      type: String,
      trim: true,
      default: '',
    },
    badge: {
      type: String,
      trim: true,
      default: '',
    },
    targetUrl: {
      type: String,
      trim: true,
      default: '',
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    expiresAt: {
      type: Date,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

dealSchema.virtual('status').get(function () {
  const now = new Date();
  if (this.startDate && this.startDate > now) return 'upcoming';
  if (this.expiresAt && this.expiresAt < now) return 'expired';
  return 'ongoing';
});

dealSchema.index({ isActive: 1, createdAt: -1 });

module.exports = mongoose.model('Deal', dealSchema);
