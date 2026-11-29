const express = require('express');
const http = require('http');
const cors = require('cors');
const dotenv = require('dotenv');
const { Server } = require('socket.io');
const connectDB = require('./config/db');

dotenv.config();

const app = express();
const server = http.createServer(app);

// Socket.io setup
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Connect to MongoDB (skip if running in specific test mocks that manage connections)
if (process.env.NODE_ENV !== 'test' || process.env.CONNECT_DB_IN_TEST) {
  connectDB();
}

// Global Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health & Root check
app.get('/healthz', (req, res) => {
  res.status(200).send('OK');
});

app.get('/', (req, res) => {
  res.status(200).json({
    name: 'Open Connect API',
    status: 'online',
    version: '2.0.0',
    description: 'Open Connect Platform - Social feed, ongoing/upcoming events, deals & messaging',
    timestamp: new Date().toISOString(),
  });
});

// Route imports
const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const matchRoutes = require('./routes/matchRoutes');
const chatRoutes = require('./routes/chatRoutes');
const dealRoutes = require('./routes/dealRoutes');
const eventRoutes = require('./routes/eventRoutes'); // 🌟 Ongoing & Upcoming Events
const uploadRoutes = require('./routes/uploadRoutes');
const reportRoutes = require('./routes/reportRoutes');
const adminRoutes = require('./routes/adminRoutes');
const feedRoutes = require('./routes/feedRoutes'); // Public photo & social feed

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/deals', dealRoutes);
app.use('/api/events', eventRoutes); // 🌟 Mounted Events API
app.use('/api/upload', uploadRoutes);
app.use('/api/report', reportRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/admin', adminRoutes);

// Socket.io Real-time Messaging & Events
const onlineUsers = new Map(); // userId => socketId

io.on('connection', (socket) => {
  // User joins room with their userId
  socket.on('join', (userId) => {
    if (userId) {
      onlineUsers.set(userId.toString(), socket.id);
      socket.join(`user_${userId}`);
    }
  });

  // Real-time chat message dispatch
  socket.on(
    'sendMessage',
    ({
      conversationId,
      senderId,
      receiverId,
      message,
      imageUrl,
      messageType,
      expireAt,
      isTemporary,
    }) => {
      if (!receiverId) return;
      const receiverSocketId = onlineUsers.get(receiverId.toString());
      const payload = {
        conversationId,
        sender: senderId,
        senderId,
        receiver: receiverId,
        message: message || '',
        imageUrl: imageUrl || null,
        messageType: messageType || (imageUrl ? 'image' : 'text'),
        isTemporary: isTemporary || Boolean(imageUrl),
        expireAt:
          expireAt ||
          (imageUrl ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null),
        createdAt: new Date(),
      };

      if (receiverSocketId) {
        io.to(receiverSocketId).emit('receiveMessage', payload);
      }
      io.to(`user_${receiverId}`).emit('receiveMessage', payload);
    }
  );

  // Typing indicators
  socket.on('typing', ({ receiverId, senderName }) => {
    if (!receiverId) return;
    const receiverSocketId = onlineUsers.get(receiverId.toString());
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('typing', { senderName });
    }
  });

  socket.on('stopTyping', ({ receiverId }) => {
    if (!receiverId) return;
    const receiverSocketId = onlineUsers.get(receiverId.toString());
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('stopTyping');
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    onlineUsers.forEach((socketId, userId) => {
      if (socketId === socket.id) {
        onlineUsers.delete(userId);
      }
    });
  });
});

// 404 Handler for undefined routes
app.use((req, res, next) => {
  res.status(404).json({ message: `Cannot ${req.method} ${req.originalUrl}` });
});

// Global Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error caught:', err);

  // Handle Mongoose CastError (e.g. invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Invalid ${err.path}: ${err.value}` });
  }

  // Handle Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join(', ') });
  }

  // Handle Multer file size error
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'File is too large. Max allowed size is 10MB.' });
  }

  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error',
  });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Open Connect Server running on port ${PORT}`);
  });
}

module.exports = { app, server, io };
