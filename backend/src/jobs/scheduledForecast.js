const cron = require('node-cron');
const { generateAndSaveForecasts } = require('../services/forecastService');

/**
 * Singleton guard — prevents double-registration when server.js is loaded more
 * than once in the same process (e.g., test runners, hot-reload edge cases).
 */
let _initialized = false;

/**
 * Core job function, exported separately so tests can call it directly
 * without starting the cron daemon.
 *
 * userId is null for system-triggered forecasts (Forecast.createdBy is optional).
 * safetyMargin defaults to 5.0% matching the manual trigger default.
 */
const runMonthlyForecastJob = async (safetyMargin = 5.0) => {
  const ts = new Date().toISOString();
  console.log(`[ScheduledForecast] Monthly forecast job started at ${ts}`);

  try {
    const result = await generateAndSaveForecasts(null, safetyMargin);

    const { totalItemsForecasted, totalForecastsSaved } = result.summary;

    if (totalItemsForecasted === 0) {
      console.warn(
        '[ScheduledForecast] No available food items found. Forecast skipped. ' +
          'Ensure food items are added before the 1st of the month.'
      );
      return { success: true, skipped: true, reason: 'No available food items' };
    }

    console.log(
      `[ScheduledForecast] Completed. ${totalItemsForecasted} item(s) forecasted, ` +
        `${totalForecastsSaved} daily prediction(s) saved to MongoDB. ` +
        `Period: ${result.targetPeriod.startDate} → ${result.targetPeriod.endDate}`
    );

    return { success: true, skipped: false, result };
  } catch (err) {
    // Log but never crash the running server — the next month's job will still fire
    console.error('[ScheduledForecast] Job failed with error:', err.message);
    return { success: false, error: err.message };
  }
};

/**
 * Register the monthly cron task with node-cron.
 *
 * Schedule: "5 0 1 * *" — 00:05 server-local time on the 1st of every month.
 * A 5-minute offset from midnight ensures the DB is stable after any
 * month-boundary maintenance windows.
 *
 * Set ENABLE_SCHEDULED_FORECAST=false in .env to disable in CI / test environments.
 *
 * @returns {cron.ScheduledTask|null} The registered task, or null if disabled / already running.
 */
const initScheduledForecast = () => {
  // Respect explicit opt-out (e.g. CI, test environments)
  if (process.env.ENABLE_SCHEDULED_FORECAST === 'false') {
    console.log('[ScheduledForecast] Disabled via ENABLE_SCHEDULED_FORECAST=false. Skipping registration.');
    return null;
  }

  // Singleton guard — safe to call initScheduledForecast() multiple times
  if (_initialized) {
    console.log('[ScheduledForecast] Already initialized. Skipping duplicate registration.');
    return null;
  }

  const CRON_EXPRESSION = '5 0 1 * *'; // 00:05 on the 1st of every month

  if (!cron.validate(CRON_EXPRESSION)) {
    console.error('[ScheduledForecast] Invalid cron expression. Forecast job not registered.');
    return null;
  }

  const task = cron.schedule(CRON_EXPRESSION, async () => {
    await runMonthlyForecastJob();
  });

  _initialized = true;

  console.log(
    `[ScheduledForecast] Monthly forecast job registered. ` +
      `Will run at 00:05 on the 1st of every month (cron: "${CRON_EXPRESSION}").`
  );

  return task;
};

/**
 * Reset the singleton flag — only used by tests to allow clean re-initialization
 * between test cases without restarting the process.
 * Must NOT be called in production code.
 */
const _resetForTesting = () => {
  _initialized = false;
};

module.exports = {
  initScheduledForecast,
  runMonthlyForecastJob,
  _resetForTesting
};
