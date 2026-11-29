const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const {
  getFeedPosts,
  createFeedPost,
  toggleLikePost,
  addComment,
  deleteComment,
  reportPost,
  getUserFeedPosts,
  deleteFeedPost,
} = require('../controllers/feedController');

// Feed post discovery & creation
router.get('/', authMiddleware, getFeedPosts);
router.post('/', authMiddleware, createFeedPost);
router.get('/user/:userId', authMiddleware, getUserFeedPosts);
router.delete('/:postId', authMiddleware, deleteFeedPost);

// Social interactions: likes, comments, reports
router.put('/:postId/like', authMiddleware, toggleLikePost);
router.post('/:postId/comment', authMiddleware, addComment);
router.delete('/:postId/comment/:commentId', authMiddleware, deleteComment);
router.post('/:postId/report', authMiddleware, reportPost);

module.exports = router;
