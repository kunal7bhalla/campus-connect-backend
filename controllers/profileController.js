const User = require('../models/User');
const Message = require('../models/Message');
const FeedPost = require('../models/FeedPost');
const Event = require('../models/Event');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Normalize and apply profile field updates onto a user document.
 * Returns an error message string if validation fails, or null on success.
 */
const applyProfileUpdates = (user, body = {}) => {
  const {
    age,
    gender,
    headline,
    department,
    profession,
    city,
    lookingFor,
    bio,
    interests,
    photos,
    socialLinks,
  } = body;

  if (!user.profile) {
    user.profile = {};
  }

  if (age !== undefined) {
    if (age === null || age === '') {
      user.profile.age = undefined;
    } else {
      const ageNum = parseInt(age, 10);
      if (isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
        return 'Please provide a valid age between 13 and 120.';
      }
      user.profile.age = ageNum;
    }
  }

  if (gender !== undefined) {
    user.profile.gender = gender === '' || gender === null ? undefined : gender;
  }
  if (headline !== undefined) user.profile.headline = String(headline ?? '').trim();
  if (department !== undefined) user.profile.department = String(department ?? '').trim();
  if (profession !== undefined) user.profile.profession = String(profession ?? '').trim();
  if (city !== undefined) user.profile.city = String(city ?? '').trim();
  if (lookingFor !== undefined) user.profile.lookingFor = String(lookingFor ?? '').trim();
  if (bio !== undefined) user.profile.bio = String(bio ?? '').trim();

  if (interests !== undefined) {
    user.profile.interests = Array.isArray(interests)
      ? interests.map((i) => String(i).trim()).filter(Boolean)
      : typeof interests === 'string'
        ? interests.split(',').map((i) => i.trim()).filter(Boolean)
        : [];
  }

  if (photos !== undefined && Array.isArray(photos)) {
    user.profile.photos = photos.map((p) => String(p).trim()).filter(Boolean);
  }

  if (socialLinks && typeof socialLinks === 'object' && !Array.isArray(socialLinks)) {
    const existingSocialLinks =
      user.profile.socialLinks?.toObject?.() || user.profile.socialLinks || {};
    user.profile.socialLinks = {
      ...existingSocialLinks,
      ...socialLinks,
    };
  }

  return null;
};

/**
 * @desc Setup initial user profile
 * @route PUT /api/profile/setup
 */
const setupProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    const validationError = applyProfileUpdates(user, req.body);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile setup successfully!',
      profile: user.profile,
    });
  } catch (error) {
    console.error('Error in setupProfile:', error);
    res.status(500).json({ message: error.message || 'Server error setting up profile' });
  }
};

/**
 * @desc Get current logged in user's profile
 * @route GET /api/profile/me
 */
const getMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password -otp');
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Error in getMyProfile:', error);
    res.status(500).json({ message: 'Server error fetching profile' });
  }
};

/**
 * @desc Update user profile
 * @route PUT /api/profile/update
 */
const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    const validationError = applyProfileUpdates(user, req.body);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully!',
      profile: user.profile,
    });
  } catch (error) {
    console.error('Error in updateProfile:', error);
    res.status(500).json({ message: error.message || 'Server error updating profile' });
  }
};

/**
 * @desc Browse other profiles for matching / connecting
 * @route GET /api/profile/browse
 */
const browseProfiles = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id);
    if (!currentUser) {
      return res.status(404).json({ message: 'Current user not found' });
    }

    const excludedIds = [
      req.user._id,
      ...(currentUser.matches || []),
      ...(currentUser.blockedUsers || []),
      ...(currentUser.likes || []),
    ];

    const { gender, lookingFor, search, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const query = {
      _id: { $nin: excludedIds },
      blockedUsers: { $ne: req.user._id },
      isVerified: true,
      isBlocked: false,
    };

    if (gender && gender !== 'all') {
      query['profile.gender'] = new RegExp(`^${gender}$`, 'i');
    }
    if (lookingFor && lookingFor !== 'all') {
      query['profile.lookingFor'] = new RegExp(lookingFor, 'i');
    }
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { fullName: searchRegex },
        { 'profile.headline': searchRegex },
        { 'profile.bio': searchRegex },
        { 'profile.city': searchRegex },
        { 'profile.profession': searchRegex },
        { 'profile.interests': searchRegex },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password -otp')
        .sort({ lastActive: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      User.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      users,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        hasMore: skip + users.length < total,
      },
    });
  } catch (error) {
    console.error('Error in browseProfiles:', error);
    res.status(500).json({ message: 'Server error browsing profiles' });
  }
};

/**
 * @desc Get profile by ID
 * @route GET /api/profile/:id
 */
const getProfileById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid profile user ID format' });
    }

    const user = await User.findById(id).select('-password -otp');
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Error in getProfileById:', error);
    res.status(500).json({ message: 'Server error fetching user profile' });
  }
};

/**
 * @desc Change user password
 * @route PUT /api/profile/change-password
 */
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Both current and new password are required!' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long!' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect!' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'New password must be different from current password!' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({ success: true, message: 'Password changed successfully!' });
  } catch (error) {
    console.error('Error in changePassword:', error);
    res.status(500).json({ message: 'Server error changing password' });
  }
};

/**
 * @desc Delete user account and cascade clean related data
 * @route DELETE /api/profile/delete-account
 */
const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;

    // 1. Delete all messages involving the user
    await Message.deleteMany({
      $or: [{ sender: userId }, { receiver: userId }],
    });

    // 2. Remove user from matches, likes, and blocked lists of all other users
    await User.updateMany(
      {},
      {
        $pull: {
          matches: userId,
          likes: userId,
          blockedUsers: userId,
        },
      }
    );

    // 3. Remove user's feed posts
    await FeedPost.deleteMany({ user: userId });

    // 4. Remove user from event attendees & remove events organized by user
    await Event.updateMany({}, { $pull: { attendees: userId } });
    await Event.deleteMany({ organizer: userId });

    // 5. Delete user document
    await User.findByIdAndDelete(userId);

    res.status(200).json({ success: true, message: 'Account and associated data deleted successfully!' });
  } catch (error) {
    console.error('Error in deleteAccount:', error);
    res.status(500).json({ message: 'Server error deleting account' });
  }
};

module.exports = {
  setupProfile,
  getMyProfile,
  updateProfile,
  browseProfiles,
  getProfileById,
  changePassword,
  deleteAccount,
};
