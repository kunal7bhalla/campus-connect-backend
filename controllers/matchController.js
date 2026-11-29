const User = require('../models/User');
const mongoose = require('mongoose');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * @desc Like another user and detect mutual match
 * @route POST /api/match/like/:id
 */
const likeUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: 'Invalid target user ID' });
    }

    if (targetUserId.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot like yourself!' });
    }

    const [currentUser, likedUser] = await Promise.all([
      User.findById(req.user._id),
      User.findById(targetUserId),
    ]);

    if (!likedUser) {
      return res.status(404).json({ message: 'User not found!' });
    }

    if (likedUser.isBlocked) {
      return res.status(400).json({ message: 'This user account is suspended!' });
    }

    // Check if blocked by either user
    const isBlocked =
      (currentUser.blockedUsers || []).some((id) => id.toString() === targetUserId) ||
      (likedUser.blockedUsers || []).some((id) => id.toString() === req.user._id.toString());

    if (isBlocked) {
      return res.status(403).json({ message: 'Action not allowed' });
    }

    // Check if already liked
    const alreadyLiked = (currentUser.likes || []).some(
      (id) => id.toString() === targetUserId
    );
    if (alreadyLiked) {
      return res.status(400).json({ message: 'Already liked this user!' });
    }

    currentUser.likes.push(targetUserId);
    await currentUser.save();

    // Check for mutual match
    const isMutual = (likedUser.likes || []).some(
      (id) => id.toString() === req.user._id.toString()
    );

    if (isMutual) {
      // Add to matches for both if not already there
      const currentHasMatch = (currentUser.matches || []).some((id) => id.toString() === targetUserId);
      const likedHasMatch = (likedUser.matches || []).some((id) => id.toString() === req.user._id.toString());

      if (!currentHasMatch) currentUser.matches.push(targetUserId);
      if (!likedHasMatch) likedUser.matches.push(req.user._id);

      await Promise.all([currentUser.save(), likedUser.save()]);

      return res.status(200).json({
        success: true,
        message: "It's a match! 🎉",
        matched: true,
        matchedUser: {
          id: likedUser._id,
          fullName: likedUser.fullName,
          profile: likedUser.profile,
        },
      });
    }

    res.status(200).json({
      success: true,
      message: 'User liked successfully!',
      matched: false,
    });
  } catch (error) {
    console.error('Error in likeUser:', error);
    res.status(500).json({ message: 'Server error liking user' });
  }
};

/**
 * @desc Get all mutual matches
 * @route GET /api/match/matches
 */
const getMatches = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate(
      'matches',
      'fullName profile isBlocked lastActive'
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    // Filter out blocked users
    const validMatches = (user.matches || []).filter(
      (match) => match && !match.isBlocked
    );

    res.status(200).json({ success: true, matches: validMatches });
  } catch (error) {
    console.error('Error in getMatches:', error);
    res.status(500).json({ message: 'Server error fetching matches' });
  }
};

/**
 * @desc Unmatch a user
 * @route DELETE /api/match/unmatch/:id
 */
const unmatchUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const [currentUser, otherUser] = await Promise.all([
      User.findById(req.user._id),
      User.findById(targetUserId),
    ]);

    if (!otherUser) {
      return res.status(404).json({ message: 'User not found!' });
    }

    currentUser.matches = (currentUser.matches || []).filter(
      (id) => id.toString() !== targetUserId
    );
    otherUser.matches = (otherUser.matches || []).filter(
      (id) => id.toString() !== req.user._id.toString()
    );

    await Promise.all([currentUser.save(), otherUser.save()]);

    res.status(200).json({ success: true, message: 'Unmatched successfully!' });
  } catch (error) {
    console.error('Error in unmatchUser:', error);
    res.status(500).json({ message: 'Server error unmatching user' });
  }
};

module.exports = { likeUser, getMatches, unmatchUser };
