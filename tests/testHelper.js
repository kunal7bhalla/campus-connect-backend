const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'campusconnect_secret_key_2026_test';

const ensureDBConnected = async () => {
  if (mongoose.connection.readyState === 1) return;
  const uri = process.env.MONGO_URI;
  await mongoose.connect(uri);
};

const generateTestToken = (userId, isAdmin = false) => {
  return jwt.sign({ userId, isAdmin }, JWT_SECRET, { expiresIn: '1d' });
};

module.exports = {
  ensureDBConnected,
  generateTestToken,
};
