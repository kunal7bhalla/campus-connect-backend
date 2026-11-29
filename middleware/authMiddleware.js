const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({ message: 'Unauthorized, no token provided' });
    }

    const secret = process.env.JWT_SECRET || 'campusconnect_secret_key_2026_test';
    const decoded = jwt.verify(token, secret);

    const user = await User.findById(decoded.userId).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'Unauthorized, user not found' });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: 'Your account has been suspended!' });
    }

    // Throttle lastActive update to avoid writing to MongoDB on every single HTTP request
    const fiveMinutes = 5 * 60 * 1000;
    if (!user.lastActive || Date.now() - new Date(user.lastActive).getTime() > fiveMinutes) {
      User.findByIdAndUpdate(user._id, { lastActive: new Date() }).catch((err) =>
        console.error('Error updating lastActive:', err)
      );
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired, please login again' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid token' });
    }
    console.error('Auth error:', error);
    res.status(401).json({ message: 'Unauthorized' });
  }
};

const adminMiddleware = (req, res, next) => {
  if (req.user && req.user.isAdmin) {
    next();
  } else {
    res.status(403).json({ message: 'Forbidden, admin access required' });
  }
};

module.exports = { authMiddleware, adminMiddleware };
