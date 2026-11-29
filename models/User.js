const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    otp: {
      code: String,
      expiresAt: Date,
    },
    profile: {
      age: {
        type: Number,
        min: [13, 'Age must be at least 13'],
        max: [120, 'Age must be at most 120'],
      },
      gender: {
        type: String,
        enum: ['Male', 'Female', 'Non-Binary', 'Other', 'Prefer not to say', 'male', 'female', 'other'],
      },
      headline: {
        type: String,
        trim: true,
        maxlength: 150,
      },
      department: {
        type: String,
        trim: true,
      },
      profession: {
        type: String,
        trim: true,
      },
      city: {
        type: String,
        trim: true,
      },
      lookingFor: {
        type: String,
        trim: true,
      },
      bio: {
        type: String,
        trim: true,
        maxlength: 1000,
      },
      interests: [
        {
          type: String,
          trim: true,
        },
      ],
      photos: {
        type: [String],
        default: [],
      },
      socialLinks: {
        instagram: { type: String, default: '' },
        linkedin: { type: String, default: '' },
        twitter: { type: String, default: '' },
        github: { type: String, default: '' },
        website: { type: String, default: '' },
      },
    },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    matches: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isAdmin: {
      type: Boolean,
      default: false,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    lastActive: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ isVerified: 1, isBlocked: 1 });

module.exports = mongoose.model('User', userSchema);
