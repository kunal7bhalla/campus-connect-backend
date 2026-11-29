const mongoose = require('mongoose');

const connectDB = async (customUri) => {
  try {
    const uri = customUri || process.env.MONGO_URI;
    if (!uri) {
      console.warn('⚠️ No MONGO_URI provided in environment');
      return null;
    }
    const connection = await mongoose.connect(uri);
    console.log(`MongoDB Connected: ${connection.connection.host}`);
    return connection;
  } catch (error) {
    console.error(`Database Connection Error: ${error.message}`);
    if (process.env.NODE_ENV !== 'test') {
      process.exit(1);
    }
    throw error;
  }
};

module.exports = connectDB;
