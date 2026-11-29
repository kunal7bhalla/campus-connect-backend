const User = require('../models/User');
const Deal = require('../models/Deals');
const Event = require('../models/Event');
const FeedPost = require('../models/FeedPost');
const {
  uploadToCloudinary,
  deleteFromCloudinary,
} = require('../utils/cloudinary');

/**
 * @desc Upload profile photo (max 6 photos in Open Connect)
 */
const uploadProfilePhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded!' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    if ((user.profile.photos || []).length >= 6) {
      return res.status(400).json({ message: 'Maximum 6 photos allowed!' });
    }

    const imageUrl = await uploadToCloudinary(req.file.buffer, 'profiles');

    user.profile.photos.push(imageUrl);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile photo uploaded successfully!',
      imageUrl,
      photos: user.profile.photos,
    });
  } catch (error) {
    console.error('Error in uploadProfilePhoto:', error);
    res.status(500).json({ message: error.message || 'Server error uploading profile photo' });
  }
};

/**
 * @desc Delete profile photo
 */
const deleteProfilePhoto = async (req, res) => {
  try {
    const { imageUrl } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ message: 'Image URL is required' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found!' });
    }

    await deleteFromCloudinary(imageUrl);

    user.profile.photos = (user.profile.photos || []).filter(
      (photo) => photo !== imageUrl
    );
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Photo deleted successfully!',
      photos: user.profile.photos,
    });
  } catch (error) {
    console.error('Error in deleteProfilePhoto:', error);
    res.status(500).json({ message: 'Server error deleting profile photo' });
  }
};

/**
 * @desc Upload deal/ad banner image
 */
const uploadDealImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded!' });
    }

    const imageUrl = await uploadToCloudinary(req.file.buffer, 'deals');

    res.status(200).json({
      success: true,
      message: 'Deal image uploaded successfully!',
      imageUrl,
    });
  } catch (error) {
    console.error('Error in uploadDealImage:', error);
    res.status(500).json({ message: error.message || 'Server error uploading deal image' });
  }
};

/**
 * @desc Delete deal image
 */
const deleteDealImage = async (req, res) => {
  try {
    const { imageUrl, dealId } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ message: 'Image URL is required' });
    }

    await deleteFromCloudinary(imageUrl);

    if (dealId) {
      const deal = await Deal.findById(dealId);
      if (deal) {
        deal.image = '';
        await deal.save();
      }
    }

    res.status(200).json({ success: true, message: 'Deal image deleted successfully!' });
  } catch (error) {
    console.error('Error in deleteDealImage:', error);
    res.status(500).json({ message: 'Server error deleting deal image' });
  }
};

/**
 * @desc Upload event banner image
 */
const uploadEventImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded!' });
    }

    const imageUrl = await uploadToCloudinary(req.file.buffer, 'events');

    res.status(200).json({
      success: true,
      message: 'Event banner image uploaded successfully!',
      imageUrl,
    });
  } catch (error) {
    console.error('Error in uploadEventImage:', error);
    res.status(500).json({ message: error.message || 'Server error uploading event image' });
  }
};

/**
 * @desc Delete event banner image
 */
const deleteEventImage = async (req, res) => {
  try {
    const { imageUrl, eventId } = req.body;
    if (!imageUrl) {
      return res.status(400).json({ message: 'Image URL is required' });
    }

    await deleteFromCloudinary(imageUrl);

    if (eventId) {
      const event = await Event.findById(eventId);
      if (event) {
        event.image = '';
        await event.save();
      }
    }

    res.status(200).json({ success: true, message: 'Event image deleted successfully!' });
  } catch (error) {
    console.error('Error in deleteEventImage:', error);
    res.status(500).json({ message: 'Server error deleting event image' });
  }
};

/**
 * @desc Upload chat image
 */
const uploadChatImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded!' });
    }

    const imageUrl = await uploadToCloudinary(req.file.buffer, 'chat');

    res.status(200).json({
      success: true,
      message: 'Chat image uploaded successfully!',
      imageUrl,
    });
  } catch (error) {
    console.error('Error in uploadChatImage:', error);
    res.status(500).json({ message: error.message || 'Server error uploading chat image' });
  }
};

/**
 * @desc Upload public feed photo
 */
const uploadFeedImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded!' });
    }

    const imageUrl = await uploadToCloudinary(req.file.buffer, 'feed');

    res.status(200).json({
      success: true,
      message: 'Feed photo uploaded successfully!',
      imageUrl,
    });
  } catch (error) {
    console.error('Error in uploadFeedImage:', error);
    res.status(500).json({ message: error.message || 'Server error uploading feed image' });
  }
};

/**
 * @desc Delete public feed photo
 */
const deleteFeedImage = async (req, res) => {
  try {
    const { imageUrl, postId } = req.body;

    if (!imageUrl) {
      return res.status(400).json({ message: 'Image URL is required!' });
    }

    await deleteFromCloudinary(imageUrl);

    if (postId) {
      await FeedPost.findByIdAndDelete(postId);
    }

    res.status(200).json({ success: true, message: 'Feed post deleted successfully!' });
  } catch (error) {
    console.error('Error in deleteFeedImage:', error);
    res.status(500).json({ message: 'Server error deleting feed image' });
  }
};

module.exports = {
  uploadProfilePhoto,
  deleteProfilePhoto,
  uploadDealImage,
  deleteDealImage,
  uploadEventImage,
  deleteEventImage,
  uploadChatImage,
  uploadFeedImage,
  deleteFeedImage,
};
