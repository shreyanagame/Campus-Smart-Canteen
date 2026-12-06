const cron = require('node-cron');
const { generateDailySummaryNotification } = require('../services/notificationService');

/**
 * Singleton guard to prevent duplicate cron registration.
 */
let _initialized = false;

/**
 * Core daily summary job function, exported for direct invocation and testing.
 */
const runDailySummaryJob = async (targetDate = new Date()) => {
  const ts = new Date().toISOString();
  console.log(`[ScheduledDailySummary] Daily summary job started at ${ts}`);

  try {
    const result = await generateDailySummaryNotification(targetDate);
    if (result.error) {
      console.error('[ScheduledDailySummary] Job error:', result.error);
      return { success: false, error: result.error };
    }

    console.log(
      `[ScheduledDailySummary] Completed for ${result.date}. ` +
        `Created ${result.createdCount} admin notification(s).`
    );
    return { success: true, ...result };
  } catch (err) {
    console.error('[ScheduledDailySummary] Unexpected job failure:', err.message);
    return { success: false, error: err.message };
  }
};

/**
 * Register the daily summary cron job with node-cron.
 * Default schedule: "55 23 * * *" (23:55 daily) or configurable via DAILY_SUMMARY_CRON.
 * Set ENABLE_SCHEDULED_DAILY_SUMMARY=false to disable in test/CI environments.
 */
const initScheduledDailySummary = () => {
  if (process.env.ENABLE_SCHEDULED_DAILY_SUMMARY === 'false') {
    console.log('[ScheduledDailySummary] Disabled via ENABLE_SCHEDULED_DAILY_SUMMARY=false.');
    return null;
  }

  if (_initialized) {
    console.log('[ScheduledDailySummary] Already initialized. Skipping duplicate registration.');
    return null;
  }

  const cronExpression = process.env.DAILY_SUMMARY_CRON || '55 23 * * *';

  if (!cron.validate(cronExpression)) {
    console.error(`[ScheduledDailySummary] Invalid cron expression "${cronExpression}". Job not registered.`);
    return null;
  }

  const task = cron.schedule(cronExpression, async () => {
    await runDailySummaryJob(new Date());
  });

  _initialized = true;
  console.log(`[ScheduledDailySummary] Registered daily summary cron job ("${cronExpression}").`);
  return task;
};

const _resetForTesting = () => {
  _initialized = false;
};

module.exports = {
  initScheduledDailySummary,
  runDailySummaryJob,
  _resetForTesting
};
