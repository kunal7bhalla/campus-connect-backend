const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const {
  getEvents,
  getOngoingEvents,
  getUpcomingEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  toggleRsvp,
  getMyEvents,
} = require('../controllers/eventController');

// Public or optional-auth event discovery routes
router.get('/', authMiddleware, getEvents);
router.get('/ongoing', authMiddleware, getOngoingEvents);
router.get('/upcoming', authMiddleware, getUpcomingEvents);
router.get('/my-events', authMiddleware, getMyEvents);
router.get('/:id', authMiddleware, getEventById);

// Protected event management
router.post('/', authMiddleware, createEvent);
router.put('/:id', authMiddleware, updateEvent);
router.delete('/:id', authMiddleware, deleteEvent);
router.post('/:id/rsvp', authMiddleware, toggleRsvp);

module.exports = router;
