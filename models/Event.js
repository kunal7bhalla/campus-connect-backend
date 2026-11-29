const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true,
      maxlength: [4000, 'Description cannot exceed 4000 characters'],
    },
    category: {
      type: String,
      required: true,
      enum: [
        'workshop',
        'conference',
        'meetup',
        'cultural',
        'sports',
        'hackathon',
        'party',
        'seminar',
        'webinar',
        'general',
        'other',
      ],
      default: 'general',
      lowercase: true,
    },
    image: {
      type: String,
      default: '',
    },
    startDate: {
      type: Date,
      required: [true, 'Start date and time is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date and time is required'],
      validate: {
        validator: function (value) {
          return !this.startDate || value >= this.startDate;
        },
        message: 'End date must be greater than or equal to start date',
      },
    },
    location: {
      type: String,
      trim: true,
      default: 'Open Connect Campus / Community',
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    meetingLink: {
      type: String,
      trim: true,
      default: '',
    },
    registrationLink: {
      type: String,
      trim: true,
      default: '',
    },
    price: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative'],
    },
    isFree: {
      type: Boolean,
      default: true,
    },
    maxAttendees: {
      type: Number,
      default: 0, // 0 means unlimited
      min: [0, 'Max attendees cannot be negative'],
    },
    attendees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    organizerName: {
      type: String,
      trim: true,
      default: '',
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual to dynamically calculate status based on current time
eventSchema.virtual('status').get(function () {
  const now = new Date();
  if (this.startDate > now) {
    return 'upcoming';
  } else if (this.endDate >= now) {
    return 'ongoing';
  } else {
    return 'past';
  }
});

// Virtual for attendee count
eventSchema.virtual('attendeesCount').get(function () {
  return Array.isArray(this.attendees) ? this.attendees.length : 0;
});

// Indexes for high performance querying
eventSchema.index({ startDate: 1, endDate: 1, isActive: 1 });
eventSchema.index({ category: 1, isActive: 1 });
eventSchema.index({ organizer: 1 });
eventSchema.index({ title: 'text', description: 'text', tags: 'text' });

module.exports = mongoose.model('Event', eventSchema);
