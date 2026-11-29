const express = require('express');
const router = express.Router();
const multer = require('multer');
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
});

const { authMiddleware } = require('../middleware/authMiddleware');
const {
  uploadProfilePhoto,
  deleteProfilePhoto,
  uploadDealImage,
  deleteDealImage,
  uploadEventImage,
  deleteEventImage,
  uploadChatImage,
  uploadFeedImage,
  deleteFeedImage,
} = require('../controllers/uploadController');

// Profile photo upload/delete
router.post('/profile', authMiddleware, upload.single('image'), uploadProfilePhoto);
router.delete('/profile', authMiddleware, deleteProfilePhoto);

// Deals / Ads banner upload/delete
router.post('/deal', authMiddleware, upload.single('image'), uploadDealImage);
router.delete('/deal', authMiddleware, deleteDealImage);

// 🌟 Event banner upload/delete
router.post('/event', authMiddleware, upload.single('image'), uploadEventImage);
router.delete('/event', authMiddleware, deleteEventImage);

// Chat image upload
router.post('/chat-image', authMiddleware, upload.single('image'), uploadChatImage);

// Feed photo upload/delete
router.post('/feed-image', authMiddleware, upload.single('image'), uploadFeedImage);
router.delete('/feed-image', authMiddleware, deleteFeedImage);

module.exports = router;
