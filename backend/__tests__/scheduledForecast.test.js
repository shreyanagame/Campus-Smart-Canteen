/**
 * __tests__/scheduledForecast.test.js
 *
 * Tests for the Scheduled Monthly Forecast feature.
 * Tests are designed to run WITHOUT starting the node-cron daemon to keep
 * the test suite fast and free of long-running background timers.
 *
 * Coverage:
 *   TC-SCHED-01  runMonthlyForecastJob runs without error when food items + records exist
 *   TC-SCHED-02  runMonthlyForecastJob returns skipped=true when no food items are available
 *   TC-SCHED-03  runMonthlyForecastJob handles service errors gracefully (no server crash)
 *   TC-SCHED-04  initScheduledForecast returns null when ENABLE_SCHEDULED_FORECAST=false
 *   TC-SCHED-05  initScheduledForecast registers the cron task only once (singleton guard)
 *   TC-SCHED-06  Forecast persistence: job saves results to MongoDB (integration)
 *   TC-SCHED-07  Idempotency: re-running the job replaces previous forecasts for same period
 *   TC-SCHED-08  Manual API trigger (POST /api/forecasts/generate) still works independently
 */

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');
const Forecast = require('../src/models/Forecast');

// Import the job module under test
const {
  runMonthlyForecastJob,
  initScheduledForecast,
  _resetForTesting
} = require('../src/jobs/scheduledForecast');

describe('Scheduled Monthly Forecast Feature', () => {
  let staffToken;
  let availableItemId;
  let unavailableItemId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});

    // Bootstrap admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Sched Admin',
        email: 'admin_sched@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    const adminToken = adminRes.body.token;

    // Create staff via admin
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Sched Staff',
        email: 'staff_sched@campus.edu',
        password: 'Password123',
        role: 'staff'
      });
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff_sched@campus.edu', password: 'Password123' });
    staffToken = staffRes.body.token;

    // Create one available food item
    const itemRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Masala Dosa', category: 'Breakfast', price: 50, portionUnit: 'plate' });
    availableItemId = itemRes.body.data._id;

    // Create one unavailable food item (should not appear in forecast)
    const unavailRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Discontinued Item', category: 'Snacks', price: 20, portionUnit: 'piece' });
    unavailableItemId = unavailRes.body.data._id;

    await request(app)
      .put(`/api/food-items/${unavailableItemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isAvailable: false });

    // Seed 14 days of historical records for available item
    const records = [];
    for (let day = 1; day <= 14; day++) {
      const dayStr = day < 10 ? `0${day}` : `${day}`;
      const prep = 80 + (day % 4) * 10;
      const sold = prep - 5;
      records.push({
        date: new Date(`2026-08-${dayStr}T00:00:00.000Z`),
        foodItem: availableItemId,
        quantityPrepared: prep,
        quantitySold: sold,
        leftoverQuantity: 5,
        discardedQuantity: 2
      });
    }
    await DailyRecord.insertMany(records);
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    // Clean forecasts and reset singleton before each test for isolation
    await Forecast.deleteMany({});
    _resetForTesting();
  });

  // ─── Group 1: runMonthlyForecastJob behaviour ──────────────────────────────

  describe('1. runMonthlyForecastJob Core Behaviour', () => {
    test('TC-SCHED-01: Job completes successfully when food items and records exist', async () => {
      const result = await runMonthlyForecastJob();

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(false);
      expect(result.result).toBeDefined();
      expect(result.result.summary.totalItemsForecasted).toBe(1); // only available item
      expect(result.result.summary.totalForecastsSaved).toBeGreaterThan(0);
    });

    test('TC-SCHED-02: Job returns skipped=true when no food items are available', async () => {
      // Temporarily mark all items unavailable
      await FoodItem.updateMany({}, { isAvailable: false });

      const result = await runMonthlyForecastJob();

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(result.reason).toMatch(/No available food items/i);

      // Restore availability
      await FoodItem.updateOne({ _id: availableItemId }, { isAvailable: true });
    });

    test('TC-SCHED-03: Job returns success=false and does not throw on service error', async () => {
      // Simulate a service failure by temporarily corrupting the DB connection
      const realFind = FoodItem.find.bind(FoodItem);
      jest.spyOn(FoodItem, 'find').mockRejectedValueOnce(new Error('Simulated DB failure'));

      const result = await runMonthlyForecastJob();

      expect(result.success).toBe(false);
      expect(result.error).toContain('Simulated DB failure');

      FoodItem.find.mockRestore();
    });
  });

  // ─── Group 2: initScheduledForecast Scheduling & Singleton ────────────────

  describe('2. initScheduledForecast Scheduling & Singleton Guard', () => {
    test('TC-SCHED-04: Returns null when ENABLE_SCHEDULED_FORECAST is set to false', () => {
      process.env.ENABLE_SCHEDULED_FORECAST = 'false';

      const task = initScheduledForecast();
      expect(task).toBeNull();

      // Clean up
      delete process.env.ENABLE_SCHEDULED_FORECAST;
    });

    test('TC-SCHED-05: Registers the cron task once and returns null on a second call (singleton guard)', () => {
      // Ensure the env var allows registration
      process.env.ENABLE_SCHEDULED_FORECAST = 'true';

      const task1 = initScheduledForecast();
      expect(task1).not.toBeNull();

      const task2 = initScheduledForecast(); // second call in the same process
      expect(task2).toBeNull(); // singleton guard returns null

      // Stop the task to avoid keeping the test suite alive
      if (task1) task1.stop();

      delete process.env.ENABLE_SCHEDULED_FORECAST;
    });
  });

  // ─── Group 3: Persistence (MongoDB Integration) ───────────────────────────

  describe('3. Forecast Persistence', () => {
    test('TC-SCHED-06: Forecast documents are saved to MongoDB after job runs', async () => {
      const countBefore = await Forecast.countDocuments();
      expect(countBefore).toBe(0);

      await runMonthlyForecastJob();

      const countAfter = await Forecast.countDocuments();
      expect(countAfter).toBeGreaterThan(0);

      // Verify each saved document has required fields
      const sample = await Forecast.findOne().populate('foodItem', 'name');
      expect(sample).not.toBeNull();
      expect(sample.foodItem).not.toBeNull();
      expect(sample.predictedDemand).toBeGreaterThanOrEqual(0);
      expect(sample.recommendedPreparation).toBeGreaterThanOrEqual(0);
      expect(sample.forecastDate).toBeInstanceOf(Date);
      expect(sample.generationTimestamp).toBeInstanceOf(Date);
      // createdBy is null for system-triggered jobs (optional field)
      expect(sample.createdBy).toBeNull();
    });

    test('TC-SCHED-07: Re-running the job replaces previous forecasts (idempotent)', async () => {
      // First run
      await runMonthlyForecastJob();
      const countFirstRun = await Forecast.countDocuments();
      expect(countFirstRun).toBeGreaterThan(0);

      // Second run — forecastService deletes then re-inserts for the same target period
      await runMonthlyForecastJob();
      const countSecondRun = await Forecast.countDocuments();

      // Should have the same number of forecasts (not doubled)
      expect(countSecondRun).toBe(countFirstRun);
    });
  });

  // ─── Group 4: Manual API Trigger Remains Unaffected ──────────────────────

  describe('4. Manual API Trigger Compatibility', () => {
    test('TC-SCHED-08: POST /api/forecasts/generate still works independently of the scheduler', async () => {
      const res = await request(app)
        .post('/api/forecasts/generate')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ safetyMargin: 10.0 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.summary.totalItemsForecasted).toBe(1);
      expect(res.body.data.summary.totalForecastsSaved).toBeGreaterThan(0);

      // Verify persistence via GET
      const listRes = await request(app)
        .get('/api/forecasts')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.count).toBeGreaterThan(0);

      // Safety margin of 10% should be reflected in the stored forecasts
      const sample = listRes.body.data[0];
      expect(sample.safetyMarginPercent).toBe(10);
    });
  });
});
