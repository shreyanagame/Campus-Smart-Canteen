const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();

// Security & Cross-Origin Middleware
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173'
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl, Postman)
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Blocked by CORS policy'));
  },
  credentials: true
}));

// Body Parsing Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health Check API
const getHealthStatus = (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const dbStateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  const isHealthy = mongoose.connection.readyState === 1;

  return res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'OK' : 'DEGRADED',
    message: 'Campus Smart Canteen & Food Waste Optimization System API',
    uptime: `${Math.floor(process.uptime())}s`,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    services: {
      database: {
        status: dbStateMap[mongoose.connection.readyState] || 'unknown',
        databaseName: mongoose.connection.name || 'none'
      }
    }
  });
};

app.get('/health', getHealthStatus);
app.get('/api/health', getHealthStatus);

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/food-items', require('./routes/foodItemRoutes'));
app.use('/api/daily-records', require('./routes/dailyRecordRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/forecasts', require('./routes/forecastRoutes'));
app.use('/api/recommendations', require('./routes/recommendationRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/waste-actions', require('./routes/wasteActionRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

// 404 Route Handler
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
});

// Centralized Error Handler
app.use((err, req, res, next) => {
  console.error('[Error]', err.message);
  
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

module.exports = app;
