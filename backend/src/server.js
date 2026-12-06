require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { initScheduledForecast } = require('./jobs/scheduledForecast');
const { initScheduledDailySummary } = require('./jobs/scheduledDailySummary');

const PORT = process.env.PORT || 5000;

// Start Server after connecting to MongoDB
const startServer = async () => {
  try {
    await connectDB();

    // Register the monthly forecast cron job (disabled when ENABLE_SCHEDULED_FORECAST=false)
    const scheduledTask = initScheduledForecast();
    // Register the daily sales & waste summary notification cron job
    const scheduledDailySummaryTask = initScheduledDailySummary();

    const server = app.listen(PORT, () => {
      console.log(`[Server] Running in ${process.env.NODE_ENV || 'development'} mode on http://localhost:${PORT}`);
      console.log(`[Server] Health check endpoint: http://localhost:${PORT}/api/health`);
    });

    // Graceful Shutdown
    const handleShutdown = (signal) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        // Stop cron task if it was registered
        if (scheduledTask) {
          scheduledTask.stop();
          console.log('[Server] Scheduled forecast job stopped.');
        }
        if (scheduledDailySummaryTask) {
          scheduledDailySummaryTask.stop();
          console.log('[Server] Scheduled daily summary job stopped.');
        }
        const mongoose = require('mongoose');
        await mongoose.connection.close();
        console.log('[Server] HTTP server closed and MongoDB connection terminated.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => handleShutdown('SIGINT'));
    process.on('SIGTERM', () => handleShutdown('SIGTERM'));

  } catch (error) {
    console.error(`[Server Error] Failed to initialize server: ${error.message}`);
    process.exit(1);
  }
};

startServer();

