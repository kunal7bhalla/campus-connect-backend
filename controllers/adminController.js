const User = require('../models/User');
const Deals = require('../models/Deals');
const Event = require('../models/Event');
const FeedPost = require('../models/FeedPost');
const Report = require('../models/Report');
const mongoose = require('mongoose');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * @desc Get comprehensive system analytics and stats
 * @route GET /api/admin/stats
 */
const getStats = async (req, res) => {
  try {
    const now = new Date();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalAdmins,
      totalMembers,
      totalDeals,
      totalEvents,
      ongoingEvents,
      upcomingEvents,
      totalPosts,
      totalReports,
      pendingReports,
      usersLast7Days,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isAdmin: true }),
      User.countDocuments({ isAdmin: false }),
      Deals.countDocuments({ isActive: true }),
      Event.countDocuments({ isActive: true }),
      Event.countDocuments({
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now },
      }),
      Event.countDocuments({
        isActive: true,
        startDate: { $gt: now },
      }),
      FeedPost.countDocuments({ isArchived: { $ne: true } }),
      Report.countDocuments(),
      Report.countDocuments({ status: 'pending' }),
      User.countDocuments({ lastActive: { $gte: sevenDaysAgo } }),
    ]);

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalAdmins,
        totalMembers,
        totalDeals,
        totalEvents,
        ongoingEvents,
        upcomingEvents,
        totalPosts,
        totalReports,
        pendingReports,
        usersLast7Days,
      },
      // Backwards-compatible fields at top-level
      totalUsers,
      totalAdmins,
      totalStudents: totalMembers,
      totalDeals,
      totalEvents,
      ongoingEvents,
      upcomingEvents,
      usersLast7Days,
    });
  } catch (err) {
    console.error('Error fetching admin stats:', err);
    res.status(500).json({ message: 'Server error fetching statistics' });
  }
};

/**
 * @desc Block or unblock a user
 * @route PUT /api/admin/block/:id
 */
const blockUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    if (user.isAdmin && !user.isBlocked) {
      return res.status(400).json({ message: 'Cannot block an administrator account!' });
    }

    user.isBlocked = !user.isBlocked;
    await user.save();

    res.status(200).json({
      success: true,
      message: user.isBlocked ? 'User blocked successfully!' : 'User unblocked successfully!',
      isBlocked: user.isBlocked,
    });
  } catch (err) {
    console.error('Error blocking user:', err);
    res.status(500).json({ message: 'Server error updating user block status' });
  }
};

/**
 * @desc Get all registered users with search and pagination
 * @route GET /api/admin/users
 */
const getUsers = async (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const query = { isVerified: true };
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [{ fullName: searchRegex }, { email: searchRegex }];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password -otp')
        .sort({ createdAt: -1 })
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
      },
    });
  } catch (err) {
    console.error('Error in getUsers:', err);
    res.status(500).json({ message: 'Server error fetching users' });
  }
};

module.exports = {
  getStats,
  blockUser,
  getUsers,
};
