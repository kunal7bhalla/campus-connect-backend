const Deal = require('../models/Deals');
const Event = require('../models/Event');
const mongoose = require('mongoose');
const { deleteFromCloudinary } = require('../utils/cloudinary');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * @desc Get all deals/ads, with optional inclusion of ongoing & upcoming events
 * @route GET /api/deals
 */
const getDeals = async (req, res) => {
  try {
    const { includeEvents, category, status } = req.query;
    const now = new Date();

    const dealQuery = { isActive: true };
    if (category && category !== 'all') {
      dealQuery.category = category;
    }

    const deals = await Deal.find(dealQuery).sort({ createdAt: -1 }).lean({ virtuals: true });

    // Filter deals by status if requested
    const filteredDeals = deals.filter((deal) => {
      if (!status || status === 'all') return true;
      if (status === 'ongoing') {
        const notExpired = !deal.expiresAt || new Date(deal.expiresAt) >= now;
        const started = !deal.startDate || new Date(deal.startDate) <= now;
        return notExpired && started;
      }
      if (status === 'upcoming') {
        return deal.startDate && new Date(deal.startDate) > now;
      }
      return true;
    });

    if (includeEvents === 'true' || includeEvents === '1') {
      const [ongoingEvents, upcomingEvents] = await Promise.all([
        Event.find({
          isActive: true,
          startDate: { $lte: now },
          endDate: { $gte: now },
        })
          .sort({ endDate: 1 })
          .limit(10)
          .lean({ virtuals: true }),
        Event.find({
          isActive: true,
          startDate: { $gt: now },
        })
          .sort({ startDate: 1 })
          .limit(10)
          .lean({ virtuals: true }),
      ]);

      return res.status(200).json({
        success: true,
        deals: filteredDeals,
        ongoingEvents,
        upcomingEvents,
      });
    }

    res.status(200).json({ success: true, deals: filteredDeals });
  } catch (error) {
    console.error('Error in getDeals:', error);
    res.status(500).json({ message: 'Server error fetching deals' });
  }
};

/**
 * @desc Get unified feed of Deals and Ongoing / Upcoming Events for the Ads/Offers section
 * @route GET /api/deals/feed
 */
const getDealsAndEvents = async (req, res) => {
  try {
    const now = new Date();

    const [deals, ongoingEvents, upcomingEvents] = await Promise.all([
      Deal.find({ isActive: true }).sort({ createdAt: -1 }).limit(20).lean({ virtuals: true }),
      Event.find({
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now },
      })
        .sort({ endDate: 1 })
        .limit(15)
        .lean({ virtuals: true }),
      Event.find({
        isActive: true,
        startDate: { $gt: now },
      })
        .sort({ startDate: 1 })
        .limit(15)
        .lean({ virtuals: true }),
    ]);

    // Format events into ad/deal banner compatible cards
    const ongoingCards = ongoingEvents.map((evt) => ({
      _id: evt._id,
      id: evt._id,
      cardType: 'event',
      status: 'ongoing',
      badge: 'LIVE NOW 🔴',
      title: evt.title,
      subtitle: `${evt.location || 'Online'} • Ends ${new Date(evt.endDate).toLocaleDateString()}`,
      category: evt.category || 'Event',
      color: '#FF4757',
      image: evt.image || '',
      storeName: evt.organizerName || 'Open Connect Event',
      storeLocation: evt.location || 'Online',
      startDate: evt.startDate,
      endDate: evt.endDate,
      attendeesCount: (evt.attendees || []).length,
      targetUrl: `/events/${evt._id}`,
      isEvent: true,
    }));

    const upcomingCards = upcomingEvents.map((evt) => ({
      _id: evt._id,
      id: evt._id,
      cardType: 'event',
      status: 'upcoming',
      badge: 'UPCOMING 🚀',
      title: evt.title,
      subtitle: `Starts ${new Date(evt.startDate).toLocaleDateString()} • ${evt.location || 'Online'}`,
      category: evt.category || 'Event',
      color: '#2ED573',
      image: evt.image || '',
      storeName: evt.organizerName || 'Open Connect Event',
      storeLocation: evt.location || 'Online',
      startDate: evt.startDate,
      endDate: evt.endDate,
      attendeesCount: (evt.attendees || []).length,
      targetUrl: `/events/${evt._id}`,
      isEvent: true,
    }));

    const dealCards = deals.map((deal) => ({
      ...deal,
      id: deal._id,
      cardType: 'deal',
      badge: deal.badge || 'PROMO',
      isEvent: false,
    }));

    // Combined items for carousel or feed
    const combined = [...ongoingCards, ...upcomingCards, ...dealCards];

    res.status(200).json({
      success: true,
      deals: dealCards,
      ongoingEvents: ongoingCards,
      upcomingEvents: upcomingCards,
      combined,
      totalCount: combined.length,
    });
  } catch (error) {
    console.error('Error fetching deals and events feed:', error);
    res.status(500).json({ message: 'Server error fetching deals and events' });
  }
};

/**
 * @desc Create a new deal / promo
 * @route POST /api/deals
 */
const createDeal = async (req, res) => {
  try {
    const {
      title,
      subtitle,
      category,
      type,
      color,
      image,
      storeName,
      storeLocation,
      badge,
      targetUrl,
      startDate,
      expiresAt,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Deal title is required!' });
    }
    if (!subtitle || !subtitle.trim()) {
      return res.status(400).json({ message: 'Deal subtitle is required!' });
    }
    if (!image) {
      return res.status(400).json({ message: 'Deal image is required!' });
    }
    if (!storeName || !storeName.trim()) {
      return res.status(400).json({ message: 'Store/Source name is required!' });
    }

    const deal = new Deal({
      title: title.trim(),
      subtitle: subtitle.trim(),
      category: category ? category.trim() : 'General',
      type: type || 'deal',
      color: color || '#6C63FF',
      image,
      storeName: storeName.trim(),
      storeLocation: storeLocation ? storeLocation.trim() : '',
      badge: badge ? badge.trim() : '',
      targetUrl: targetUrl ? targetUrl.trim() : '',
      startDate: startDate ? new Date(startDate) : new Date(),
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user._id,
    });

    const result = await deal.save();

    res.status(201).json({
      success: true,
      message: 'Deal created successfully!',
      deal: result,
    });
  } catch (error) {
    console.error('Error creating deal:', error);
    res.status(500).json({ message: error.message || 'Server error creating deal' });
  }
};

/**
 * @desc Update a deal
 * @route PUT /api/deals/:id
 */
const updateDeal = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid deal ID' });
    }

    const deal = await Deal.findById(id);
    if (!deal) {
      return res.status(404).json({ message: 'Deal not found!' });
    }

    const {
      title,
      subtitle,
      category,
      type,
      color,
      image,
      storeName,
      storeLocation,
      badge,
      targetUrl,
      startDate,
      expiresAt,
      isActive,
    } = req.body;

    if (title) deal.title = title.trim();
    if (subtitle) deal.subtitle = subtitle.trim();
    if (category) deal.category = category.trim();
    if (type) deal.type = type;
    if (color) deal.color = color;
    if (image) deal.image = image;
    if (storeName) deal.storeName = storeName.trim();
    if (storeLocation !== undefined) deal.storeLocation = storeLocation.trim();
    if (badge !== undefined) deal.badge = badge.trim();
    if (targetUrl !== undefined) deal.targetUrl = targetUrl.trim();
    if (startDate) deal.startDate = new Date(startDate);
    if (expiresAt !== undefined) deal.expiresAt = expiresAt ? new Date(expiresAt) : null;
    if (isActive !== undefined) deal.isActive = Boolean(isActive);

    await deal.save();

    res.status(200).json({
      success: true,
      message: 'Deal updated successfully!',
      deal,
    });
  } catch (error) {
    console.error('Error updating deal:', error);
    res.status(500).json({ message: error.message || 'Server error updating deal' });
  }
};

/**
 * @desc Delete a deal
 * @route DELETE /api/deals/:id
 */
const deleteDeal = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid deal ID' });
    }

    const deal = await Deal.findById(id);
    if (!deal) {
      return res.status(404).json({ message: 'Deal not found!' });
    }

    if (deal.image) {
      await deleteFromCloudinary(deal.image);
    }

    await Deal.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Deal deleted successfully!',
    });
  } catch (error) {
    console.error('Error deleting deal:', error);
    res.status(500).json({ message: 'Server error deleting deal' });
  }
};

module.exports = {
  getDeals,
  getDealsAndEvents,
  createDeal,
  updateDeal,
  deleteDeal,
};
