const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const isTest = process.env.NODE_ENV === 'test';
    const defaultURI = isTest
      ? 'mongodb://127.0.0.1:27017/campus_canteen_test'
      : 'mongodb://127.0.0.1:27017/campus_canteen';
    const mongoURI = isTest
      ? (process.env.MONGODB_TEST_URI || defaultURI)
      : (process.env.MONGODB_URI || defaultURI);
    
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of hanging
    });

    console.log(`[Database] MongoDB Connected successfully: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`[Database Error] Connection failed: ${error.message}`);
    // In production/testing, we log the error. Do not exit process in tests.
    if (process.env.NODE_ENV !== 'test') {
      process.exit(1);
    }
    throw error;
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('[Database] MongoDB connection disconnected');
});

mongoose.connection.on('error', (err) => {
  console.error('[Database Error] MongoDB connection error:', err.message);
});

module.exports = connectDB;
