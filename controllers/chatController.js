const Message = require('../models/Message');
const User = require('../models/User');
const CryptoJS = require('crypto-js');
const mongoose = require('mongoose');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);
const getSecret = () => process.env.MESSAGE_SECRET || 'campus_message_secret_key___2026';

const getConversationId = (userId1, userId2) => {
  return [userId1.toString(), userId2.toString()].sort().join('_');
};

const encryptMessage = (message) => {
  try {
    return CryptoJS.AES.encrypt(message, getSecret()).toString();
  } catch (err) {
    console.error('Encryption error:', err);
    return message;
  }
};

const decryptMessage = (encryptedMessage) => {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedMessage, getSecret());
    const original = bytes.toString(CryptoJS.enc.Utf8);
    return original || encryptedMessage;
  } catch (err) {
    // If decryption fails (e.g. key changed or plain text), fallback safely
    return encryptedMessage;
  }
};

/**
 * @desc Send message between matched users
 * @route POST /api/chat/send
 */
const sendMessage = async (req, res) => {
  try {
    const { receiverId, message, messageType, imageUrl } = req.body;

    if (!receiverId || !isValidObjectId(receiverId)) {
      return res.status(400).json({ message: 'Valid receiver ID is required!' });
    }

    if (receiverId.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot message yourself!' });
    }

    const [currentUser, receiverUser] = await Promise.all([
      User.findById(req.user._id),
      User.findById(receiverId),
    ]);

    if (!receiverUser) {
      return res.status(404).json({ message: 'Recipient not found!' });
    }

    // Mutual match verification
    const isMatched = (currentUser.matches || []).some(
      (mId) => mId.toString() === receiverId.toString()
    );
    if (!isMatched) {
      return res.status(403).json({ message: 'You can only message matched users!' });
    }

    // Auto-detect image type if imageUrl is present
    const isImageUpload = Boolean(imageUrl);
    const type = isImageUpload
      ? 'image'
      : messageType === 'image' || messageType === 'gif'
      ? messageType
      : 'text';

    const contentToStore = isImageUpload ? imageUrl : (message || '');
    if (!contentToStore && type === 'text') {
      return res.status(400).json({ message: 'Message content or image is required!' });
    }

    const conversationId = getConversationId(req.user._id, receiverId);

    // Only encrypt text
    const storedMessage = type === 'text' ? encryptMessage(contentToStore) : contentToStore;
    const isTemp = type === 'image';
    const expires = isTemp ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;

    const newMessage = await Message.create({
      conversationId,
      sender: req.user._id,
      receiver: receiverId,
      message: storedMessage,
      imageUrl: isImageUpload ? imageUrl : null,
      messageType: type,
      isEncrypted: type === 'text',
      isTemporary: isTemp,
      expireAt: expires,
    });

    res.status(201).json({
      success: true,
      message: 'Message sent!',
      data: {
        id: newMessage._id,
        conversationId,
        sender: req.user._id,
        receiver: receiverId,
        message: contentToStore,
        imageUrl: isImageUpload ? imageUrl : null,
        messageType: type,
        isTemporary: isTemp,
        expireAt: expires,
        createdAt: newMessage.createdAt,
      },
    });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ message: 'Server error sending message' });
  }
};

/**
 * @desc Get messages in a conversation
 * @route GET /api/chat/:userId
 */
const getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const conversationId = getConversationId(req.user._id, userId);

    const messages = await Message.find({ conversationId }).sort({ createdAt: 1 });

    const decryptedMessages = messages.map((msg) => ({
      id: msg._id,
      sender: msg.sender,
      receiver: msg.receiver,
      message: msg.isEncrypted ? decryptMessage(msg.message) : msg.message,
      imageUrl: msg.imageUrl,
      messageType: msg.messageType,
      isRead: msg.isRead,
      createdAt: msg.createdAt,
    }));

    res.status(200).json({ success: true, messages: decryptedMessages });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ message: 'Server error fetching messages' });
  }
};

/**
 * @desc Get all conversations with latest message preview
 * @route GET /api/chat/conversations
 */
const getConversations = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id).populate(
      'matches',
      'fullName profile isBlocked lastActive'
    );

    if (!currentUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const validMatches = (currentUser.matches || []).filter((m) => m && !m.isBlocked);

    const conversations = await Promise.all(
      validMatches.map(async (match) => {
        const conversationId = getConversationId(currentUser._id, match._id);

        const lastMessage = await Message.findOne({ conversationId }).sort({ createdAt: -1 });

        return {
          user: match,
          lastMessage: lastMessage
            ? {
                message: lastMessage.isEncrypted
                  ? decryptMessage(lastMessage.message)
                  : lastMessage.message,
                imageUrl: lastMessage.imageUrl,
                messageType: lastMessage.messageType,
                createdAt: lastMessage.createdAt,
                isRead: lastMessage.isRead,
                sender: lastMessage.sender,
              }
            : null,
        };
      })
    );

    res.status(200).json({ success: true, conversations });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ message: 'Server error fetching conversations' });
  }
};

/**
 * @desc Mark messages in a conversation as read
 * @route PUT /api/chat/read/:userId
 */
const markAsRead = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const conversationId = getConversationId(req.user._id, userId);

    await Message.updateMany(
      {
        conversationId,
        receiver: req.user._id,
        isRead: false,
      },
      { isRead: true }
    );

    res.status(200).json({ success: true, message: 'Messages marked as read!' });
  } catch (error) {
    console.error('Error marking messages as read:', error);
    res.status(500).json({ message: 'Server error marking messages as read' });
  }
};

module.exports = {
  sendMessage,
  getMessages,
  getConversations,
  markAsRead,
};
