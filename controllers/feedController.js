const FeedPost = require('../models/FeedPost');
const User = require('../models/User');
const mongoose = require('mongoose');
const { deleteFromCloudinary } = require('../utils/cloudinary');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * @desc Get global feed posts with pagination and blocking isolation
 * @route GET /api/feed
 */
const getFeedPosts = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const currentUserId = req.user?._id?.toString();
    const currentUser = await User.findById(req.user._id).lean();

    // Mutual block list: users currentUser blocked + users who blocked currentUser
    const blockedByUser = (currentUser?.blockedUsers || []).map((id) => id.toString());
    const usersWhoBlockedMeDocs = await User.find({
      blockedUsers: req.user._id,
    }).select('_id').lean();
    const usersWhoBlockedMe = usersWhoBlockedMeDocs.map((u) => u._id.toString());

    const allExcludedUserIds = Array.from(new Set([...blockedByUser, ...usersWhoBlockedMe]));

    const query = {
      user: { $nin: allExcludedUserIds },
      isArchived: { $ne: true },
    };

    const [posts, total] = await Promise.all([
      FeedPost.find(query)
        .populate('user', 'fullName profile isBlocked')
        .populate('comments.user', 'fullName profile')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean({ virtuals: true }),
      FeedPost.countDocuments(query),
    ]);

    // Filter out posts where user is missing or blocked by platform admin
    const cleanPosts = posts
      .filter((post) => post.user && !post.user.isBlocked)
      .map((post) => {
        const isLiked = currentUserId
          ? (post.likes || []).some((id) => id.toString() === currentUserId)
          : false;
        return {
          ...post,
          id: post._id,
          likesCount: (post.likes || []).length,
          commentsCount: (post.comments || []).length,
          isLiked,
        };
      });

    res.status(200).json({
      success: true,
      posts: cleanPosts,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        hasMore: skip + cleanPosts.length < total,
      },
    });
  } catch (error) {
    console.error('Error fetching feed posts:', error);
    res.status(500).json({ message: 'Server error fetching feed posts' });
  }
};

/**
 * @desc Create a new feed post (picture + optional caption/location/tags)
 * @route POST /api/feed
 */
const createFeedPost = async (req, res) => {
  try {
    const { imageUrl, caption, location, tags } = req.body;

    if (!imageUrl || typeof imageUrl !== 'string' || !imageUrl.trim()) {
      return res.status(400).json({ message: 'Post image URL is required!' });
    }

    const postTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : (typeof tags === 'string' ? tags.split(',').map((t) => t.trim()).filter(Boolean) : []);

    const newPost = await FeedPost.create({
      user: req.user._id,
      imageUrl: imageUrl.trim(),
      caption: caption ? caption.trim() : '',
      location: location ? location.trim() : '',
      tags: postTags,
    });

    const populatedPost = await FeedPost.findById(newPost._id)
      .populate('user', 'fullName profile')
      .lean({ virtuals: true });

    res.status(201).json({
      success: true,
      message: 'Post created successfully!',
      post: {
        ...populatedPost,
        id: populatedPost._id,
        isLiked: false,
        likesCount: 0,
        commentsCount: 0,
      },
    });
  } catch (error) {
    console.error('Error creating feed post:', error);
    res.status(500).json({ message: error.message || 'Server error creating feed post' });
  }
};

/**
 * @desc Like or unlike a feed post
 * @route PUT /api/feed/:postId/like
 */
const toggleLikePost = async (req, res) => {
  try {
    const { postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    const post = await FeedPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found!' });
    }

    const userIdStr = req.user._id.toString();
    const isLiked = post.likes.some((id) => id.toString() === userIdStr);

    if (isLiked) {
      post.likes = post.likes.filter((id) => id.toString() !== userIdStr);
    } else {
      post.likes.push(req.user._id);
    }

    await post.save();

    res.status(200).json({
      success: true,
      message: isLiked ? 'Post unliked' : 'Post liked',
      likesCount: post.likes.length,
      isLiked: !isLiked,
    });
  } catch (error) {
    console.error('Error liking post:', error);
    res.status(500).json({ message: 'Server error processing like' });
  }
};

/**
 * @desc Add a comment to a feed post
 * @route POST /api/feed/:postId/comment
 */
const addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { text } = req.body;

    if (!isValidObjectId(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text cannot be empty!' });
    }

    const post = await FeedPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found!' });
    }

    const comment = {
      user: req.user._id,
      text: text.trim(),
      createdAt: new Date(),
    };

    post.comments.push(comment);
    await post.save();

    const updatedPost = await FeedPost.findById(postId)
      .populate('comments.user', 'fullName profile')
      .lean({ virtuals: true });

    const newComment = updatedPost.comments[updatedPost.comments.length - 1];

    res.status(201).json({
      success: true,
      message: 'Comment added successfully!',
      comment: newComment,
      commentsCount: updatedPost.comments.length,
    });
  } catch (error) {
    console.error('Error adding comment:', error);
    res.status(500).json({ message: error.message || 'Server error adding comment' });
  }
};

/**
 * @desc Delete a comment from a feed post
 * @route DELETE /api/feed/:postId/comment/:commentId
 */
const deleteComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;

    if (!isValidObjectId(postId) || !isValidObjectId(commentId)) {
      return res.status(400).json({ message: 'Invalid post or comment ID' });
    }

    const post = await FeedPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found!' });
    }

    const comment = post.comments.id(commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found!' });
    }

    const isCommentAuthor = comment.user.toString() === req.user._id.toString();
    const isPostAuthor = post.user.toString() === req.user._id.toString();
    const isAdmin = Boolean(req.user.isAdmin);

    if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
      return res.status(403).json({ message: 'Unauthorized to delete this comment!' });
    }

    post.comments.pull(commentId);
    await post.save();

    res.status(200).json({
      success: true,
      message: 'Comment deleted successfully!',
      commentsCount: post.comments.length,
    });
  } catch (error) {
    console.error('Error deleting comment:', error);
    res.status(500).json({ message: 'Server error deleting comment' });
  }
};

/**
 * @desc Report a feed post for inappropriate content
 * @route POST /api/feed/:postId/report
 */
const reportPost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { reason } = req.body;

    if (!isValidObjectId(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    const post = await FeedPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found!' });
    }

    const userIdStr = req.user._id.toString();
    const alreadyReported = post.reports.some(
      (r) => r.reporter && r.reporter.toString() === userIdStr
    );

    if (alreadyReported) {
      return res.status(400).json({ message: 'You have already reported this post.' });
    }

    post.reports.push({
      reporter: req.user._id,
      reason: reason ? reason.trim() : 'Inappropriate Content',
      createdAt: new Date(),
    });

    // Auto-archive post if it receives more than 5 reports
    if (post.reports.length >= 5) {
      post.isArchived = true;
    }

    await post.save();

    res.status(200).json({
      success: true,
      message: 'Post reported successfully. Thank you for keeping Open Connect safe.',
    });
  } catch (error) {
    console.error('Error reporting post:', error);
    res.status(500).json({ message: 'Server error reporting post' });
  }
};

/**
 * @desc Get all posts shared by a specific user
 * @route GET /api/feed/user/:userId
 */
const getUserFeedPosts = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const currentUserId = req.user?._id?.toString();

    const posts = await FeedPost.find({
      user: userId,
      isArchived: { $ne: true },
    })
      .populate('user', 'fullName profile')
      .populate('comments.user', 'fullName profile')
      .sort({ createdAt: -1 })
      .lean({ virtuals: true });

    const formattedPosts = posts.map((post) => ({
      ...post,
      id: post._id,
      isLiked: currentUserId
        ? (post.likes || []).some((id) => id.toString() === currentUserId)
        : false,
      likesCount: (post.likes || []).length,
      commentsCount: (post.comments || []).length,
    }));

    res.status(200).json({ success: true, posts: formattedPosts });
  } catch (error) {
    console.error('Error fetching user feed posts:', error);
    res.status(500).json({ message: 'Server error fetching user feed posts' });
  }
};

/**
 * @desc Delete a feed post (Author or Admin only)
 * @route DELETE /api/feed/:postId
 */
const deleteFeedPost = async (req, res) => {
  try {
    const { postId } = req.params;
    if (!isValidObjectId(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    const post = await FeedPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found!' });
    }

    const isAuthor = post.user.toString() === req.user._id.toString();
    const isAdmin = Boolean(req.user.isAdmin);

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ message: 'Unauthorized to delete this post!' });
    }

    // Delete image from Cloudinary
    if (post.imageUrl) {
      await deleteFromCloudinary(post.imageUrl);
    }

    await FeedPost.findByIdAndDelete(postId);

    res.status(200).json({
      success: true,
      message: 'Post deleted successfully!',
    });
  } catch (error) {
    console.error('Error deleting feed post:', error);
    res.status(500).json({ message: 'Server error deleting feed post' });
  }
};

module.exports = {
  getFeedPosts,
  createFeedPost,
  toggleLikePost,
  addComment,
  deleteComment,
  reportPost,
  getUserFeedPosts,
  deleteFeedPost,
};
