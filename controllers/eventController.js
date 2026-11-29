const Event = require('../models/Event');
const mongoose = require('mongoose');
const { deleteFromCloudinary } = require('../utils/cloudinary');

// Helper to check valid ObjectId
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * @desc Get all events with flexible filtering (status, category, search, pagination)
 * @route GET /api/events
 */
const getEvents = async (req, res) => {
  try {
    const {
      status,
      category,
      search,
      page = 1,
      limit = 20,
      sortBy = 'startDate',
      sortOrder = 'asc',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;
    const now = new Date();

    const query = { isActive: true };

    // Status filtering
    if (status === 'ongoing') {
      query.startDate = { $lte: now };
      query.endDate = { $gte: now };
    } else if (status === 'upcoming') {
      query.startDate = { $gt: now };
    } else if (status === 'past') {
      query.endDate = { $lt: now };
    }

    // Category filter
    if (category && category !== 'all') {
      query.category = category.toLowerCase();
    }

    // Text search filter
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { location: searchRegex },
        { tags: searchRegex },
        { organizerName: searchRegex },
      ];
    }

    const sortDirection = sortOrder === 'desc' ? -1 : 1;
    const sortField = ['startDate', 'createdAt', 'title'].includes(sortBy)
      ? sortBy
      : 'startDate';

    const [events, total] = await Promise.all([
      Event.find(query)
        .populate('organizer', 'fullName profile')
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(limitNum)
        .lean({ virtuals: true }),
      Event.countDocuments(query),
    ]);

    // Attach isAttending flag if user is logged in
    const currentUserId = req.user?._id?.toString();
    const enrichedEvents = events.map((event) => {
      const isAttending = currentUserId
        ? (event.attendees || []).some((attId) => attId.toString() === currentUserId)
        : false;
      return {
        ...event,
        id: event._id,
        isAttending,
        attendeesCount: (event.attendees || []).length,
      };
    });

    res.status(200).json({
      success: true,
      events: enrichedEvents,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        hasMore: skip + events.length < total,
      },
    });
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ message: 'Server error fetching events' });
  }
};

/**
 * @desc Get currently ongoing events (startDate <= now <= endDate)
 * @route GET /api/events/ongoing
 */
const getOngoingEvents = async (req, res) => {
  try {
    const now = new Date();
    const events = await Event.find({
      isActive: true,
      startDate: { $lte: now },
      endDate: { $gte: now },
    })
      .populate('organizer', 'fullName profile')
      .sort({ endDate: 1 }) // Ending soonest first
      .lean({ virtuals: true });

    const currentUserId = req.user?._id?.toString();
    const formatted = events.map((e) => ({
      ...e,
      id: e._id,
      isAttending: currentUserId
        ? (e.attendees || []).some((attId) => attId.toString() === currentUserId)
        : false,
      attendeesCount: (e.attendees || []).length,
    }));

    res.status(200).json({
      success: true,
      count: formatted.length,
      events: formatted,
    });
  } catch (error) {
    console.error('Error fetching ongoing events:', error);
    res.status(500).json({ message: 'Server error fetching ongoing events' });
  }
};

/**
 * @desc Get upcoming events (startDate > now)
 * @route GET /api/events/upcoming
 */
const getUpcomingEvents = async (req, res) => {
  try {
    const now = new Date();
    const events = await Event.find({
      isActive: true,
      startDate: { $gt: now },
    })
      .populate('organizer', 'fullName profile')
      .sort({ startDate: 1 }) // Starting soonest first
      .lean({ virtuals: true });

    const currentUserId = req.user?._id?.toString();
    const formatted = events.map((e) => ({
      ...e,
      id: e._id,
      isAttending: currentUserId
        ? (e.attendees || []).some((attId) => attId.toString() === currentUserId)
        : false,
      attendeesCount: (e.attendees || []).length,
    }));

    res.status(200).json({
      success: true,
      count: formatted.length,
      events: formatted,
    });
  } catch (error) {
    console.error('Error fetching upcoming events:', error);
    res.status(500).json({ message: 'Server error fetching upcoming events' });
  }
};

/**
 * @desc Get single event by ID
 * @route GET /api/events/:id
 */
const getEventById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid event ID format' });
    }

    const event = await Event.findById(id)
      .populate('organizer', 'fullName profile email')
      .populate('attendees', 'fullName profile.photos');

    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const currentUserId = req.user?._id?.toString();
    const isAttending = currentUserId
      ? (event.attendees || []).some((att) => att._id.toString() === currentUserId)
      : false;

    res.status(200).json({
      success: true,
      event: {
        ...event.toObject({ virtuals: true }),
        isAttending,
      },
    });
  } catch (error) {
    console.error('Error fetching event by ID:', error);
    res.status(500).json({ message: 'Server error fetching event' });
  }
};

/**
 * @desc Create a new event
 * @route POST /api/events
 */
const createEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      image,
      startDate,
      endDate,
      location,
      isOnline,
      meetingLink,
      registrationLink,
      price,
      isFree,
      maxAttendees,
      tags,
      isFeatured,
    } = req.body;

    // Required fields validation
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Event title is required' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ message: 'Event description is required' });
    }
    if (!startDate) {
      return res.status(400).json({ message: 'Start date is required' });
    }
    if (!endDate) {
      return res.status(400).json({ message: 'End date is required' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ message: 'Invalid start or end date format' });
    }

    if (end < start) {
      return res
        .status(400)
        .json({ message: 'End date must be greater than or equal to start date' });
    }

    const newEvent = await Event.create({
      title: title.trim(),
      description: description.trim(),
      category: category ? category.toLowerCase() : 'general',
      image: image || '',
      startDate: start,
      endDate: end,
      location: location ? location.trim() : (isOnline ? 'Online' : 'Open Connect Hub'),
      isOnline: Boolean(isOnline),
      meetingLink: meetingLink ? meetingLink.trim() : '',
      registrationLink: registrationLink ? registrationLink.trim() : '',
      price: typeof price === 'number' && price > 0 ? price : 0,
      isFree: price && price > 0 ? false : (isFree !== undefined ? Boolean(isFree) : true),
      maxAttendees: Math.max(0, parseInt(maxAttendees, 10) || 0),
      tags: Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : (typeof tags === 'string' ? tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
      isFeatured: req.user.isAdmin ? Boolean(isFeatured) : false,
      organizer: req.user._id,
      organizerName: req.user.fullName,
      attendees: [req.user._id], // Creator automatically attends
    });

    const populated = await Event.findById(newEvent._id).populate(
      'organizer',
      'fullName profile'
    );

    res.status(201).json({
      success: true,
      message: 'Event created successfully!',
      event: populated,
    });
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ message: error.message || 'Server error creating event' });
  }
};

/**
 * @desc Update an existing event (organizer or admin)
 * @route PUT /api/events/:id
 */
const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Authorization check
    const isOwner = event.organizer.toString() === req.user._id.toString();
    const isAdmin = Boolean(req.user.isAdmin);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Unauthorized to update this event' });
    }

    const {
      title,
      description,
      category,
      image,
      startDate,
      endDate,
      location,
      isOnline,
      meetingLink,
      registrationLink,
      price,
      isFree,
      maxAttendees,
      tags,
      isActive,
      isFeatured,
    } = req.body;

    if (title) event.title = title.trim();
    if (description) event.description = description.trim();
    if (category) event.category = category.toLowerCase();
    if (image !== undefined) event.image = image;
    if (location !== undefined) event.location = location.trim();
    if (isOnline !== undefined) event.isOnline = Boolean(isOnline);
    if (meetingLink !== undefined) event.meetingLink = meetingLink.trim();
    if (registrationLink !== undefined) event.registrationLink = registrationLink.trim();
    if (price !== undefined) {
      event.price = Math.max(0, Number(price) || 0);
      event.isFree = event.price === 0;
    }
    if (isFree !== undefined) event.isFree = Boolean(isFree);
    if (maxAttendees !== undefined) event.maxAttendees = Math.max(0, parseInt(maxAttendees, 10) || 0);
    if (tags !== undefined) {
      event.tags = Array.isArray(tags)
        ? tags.map((t) => String(t).trim()).filter(Boolean)
        : (typeof tags === 'string' ? tags.split(',').map((t) => t.trim()).filter(Boolean) : []);
    }
    if (isActive !== undefined && (isOwner || isAdmin)) {
      event.isActive = Boolean(isActive);
    }
    if (isFeatured !== undefined && isAdmin) {
      event.isFeatured = Boolean(isFeatured);
    }

    // Handle date validation
    if (startDate) {
      const s = new Date(startDate);
      if (isNaN(s.getTime())) return res.status(400).json({ message: 'Invalid startDate' });
      event.startDate = s;
    }
    if (endDate) {
      const e = new Date(endDate);
      if (isNaN(e.getTime())) return res.status(400).json({ message: 'Invalid endDate' });
      event.endDate = e;
    }

    if (event.endDate < event.startDate) {
      return res.status(400).json({ message: 'End date must be greater than or equal to start date' });
    }

    await event.save();

    res.status(200).json({
      success: true,
      message: 'Event updated successfully!',
      event,
    });
  } catch (error) {
    console.error('Error updating event:', error);
    res.status(500).json({ message: error.message || 'Server error updating event' });
  }
};

/**
 * @desc Delete event (organizer or admin)
 * @route DELETE /api/events/:id
 */
const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const isOwner = event.organizer.toString() === req.user._id.toString();
    const isAdmin = Boolean(req.user.isAdmin);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Unauthorized to delete this event' });
    }

    if (event.image) {
      await deleteFromCloudinary(event.image);
    }

    await Event.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Event deleted successfully!',
    });
  } catch (error) {
    console.error('Error deleting event:', error);
    res.status(500).json({ message: 'Server error deleting event' });
  }
};

/**
 * @desc Toggle RSVP / attendance for an event
 * @route POST /api/events/:id/rsvp
 */
const toggleRsvp = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid event ID' });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const userIdStr = req.user._id.toString();
    const isAttending = event.attendees.some((attId) => attId.toString() === userIdStr);

    if (isAttending) {
      // Remove RSVP
      event.attendees = event.attendees.filter((attId) => attId.toString() !== userIdStr);
      await event.save();

      return res.status(200).json({
        success: true,
        message: 'RSVP cancelled',
        isAttending: false,
        attendeesCount: event.attendees.length,
      });
    } else {
      // Check max attendees limit
      if (event.maxAttendees > 0 && event.attendees.length >= event.maxAttendees) {
        return res.status(400).json({ message: 'Sorry, this event is already full!' });
      }

      event.attendees.push(req.user._id);
      await event.save();

      return res.status(200).json({
        success: true,
        message: 'RSVP confirmed! See you there 🎉',
        isAttending: true,
        attendeesCount: event.attendees.length,
      });
    }
  } catch (error) {
    console.error('Error toggling RSVP:', error);
    res.status(500).json({ message: 'Server error updating RSVP' });
  }
};

/**
 * @desc Get user's events (organized or attending)
 * @route GET /api/events/my-events
 */
const getMyEvents = async (req, res) => {
  try {
    const userId = req.user._id;

    const [organized, attending] = await Promise.all([
      Event.find({ organizer: userId }).sort({ startDate: 1 }),
      Event.find({
        attendees: userId,
        organizer: { $ne: userId },
      }).sort({ startDate: 1 }),
    ]);

    res.status(200).json({
      success: true,
      organized,
      attending,
      totalCount: organized.length + attending.length,
    });
  } catch (error) {
    console.error('Error fetching my events:', error);
    res.status(500).json({ message: 'Server error fetching user events' });
  }
};

module.exports = {
  getEvents,
  getOngoingEvents,
  getUpcomingEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  toggleRsvp,
  getMyEvents,
};
