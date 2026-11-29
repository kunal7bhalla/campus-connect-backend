const express = require('express');
const router = express.Router();
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware');
const {
  getDeals,
  getDealsAndEvents,
  createDeal,
  updateDeal,
  deleteDeal,
} = require('../controllers/dealController');

// Get all deals & offers
router.get('/', authMiddleware, getDeals);

// 🌟 Unified feed of deals + ongoing & upcoming events for the ads/promos section
router.get('/feed', authMiddleware, getDealsAndEvents);
router.get('/events', authMiddleware, getDealsAndEvents);

// Create deal — admin or creator
router.post('/', authMiddleware, adminMiddleware, createDeal);

// Update deal — admin only
router.put('/:id', authMiddleware, adminMiddleware, updateDeal);

// Delete deal — admin only
router.delete('/:id', authMiddleware, adminMiddleware, deleteDeal);

module.exports = router;
