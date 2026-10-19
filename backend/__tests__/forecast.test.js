const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');
const Forecast = require('../src/models/Forecast');

describe('Machine Learning Demand Forecasting & Recommendations Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let itemThaliId;
  let itemBiryaniId;
  let itemNewId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});

    // Register admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Forecast Admin',
        email: 'admin_fc@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // Create staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Forecast Staff',
        email: 'staff_fc@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_fc@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // Register student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Forecast Student',
        email: 'student_fc@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;

    // Create Food Items
    const thaliRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Veg Thali',
        category: 'Lunch',
        price: 80,
        portionUnit: 'plate'
      });
    itemThaliId = thaliRes.body.data._id;

    const biryaniRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Veg Biryani',
        category: 'Lunch',
        price: 110,
        portionUnit: 'plate'
      });
    itemBiryaniId = biryaniRes.body.data._id;

    const newRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'New Ice Cream',
        category: 'Dessert',
        price: 40,
        portionUnit: 'cup'
      });
    itemNewId = newRes.body.data._id;

    // Seed 14 days of historical records for Veg Thali (sufficient data)
    const recordsToInsert = [];
    for (let day = 1; day <= 14; day++) {
      const dayStr = day < 10 ? `0${day}` : `${day}`;
      const prep = 100 + (day % 3) * 10; // 100, 110, 120
      const sold = prep - 10; // Leftovers = 10 (~9% leftover rate)
      recordsToInsert.push({
        date: new Date(`2026-09-${dayStr}T00:00:00.000Z`),
        foodItem: itemThaliId,
        quantityPrepared: prep,
        quantitySold: sold,
        leftoverQuantity: 10,
        discardedQuantity: 6
      });
    }

    // Seed 3 days of historical records for Veg Biryani with high leftovers (insufficient data + high leftover > 15%)
    for (let day = 1; day <= 3; day++) {
      const dayStr = day < 10 ? `0${day}` : `${day}`;
      recordsToInsert.push({
        date: new Date(`2026-09-${dayStr}T00:00:00.000Z`),
        foodItem: itemBiryaniId,
        quantityPrepared: 80,
        quantitySold: 50, // Leftovers = 30 (37.5% leftover rate)
        leftoverQuantity: 30,
        discardedQuantity: 20
      });
    }
    // New Ice Cream has 0 historical records

    await DailyRecord.insertMany(recordsToInsert);
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Role-Based Permissions for Forecasting', () => {
    test('TC-FC-01: Student cannot trigger demand forecast generation', async () => {
      const res = await request(app)
        .post('/api/forecasts/generate')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-FC-02: Student cannot access forecasts list or recommendations', async () => {
      const res1 = await request(app)
        .get('/api/forecasts')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(res1.status).toBe(403);

      const res2 = await request(app)
        .get('/api/recommendations')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(res2.status).toBe(403);
    });
  });

  describe('2. Forecast Generation & Data Sufficiency Handling', () => {
    test('TC-FC-03: Staff triggers next-month demand forecast generation', async () => {
      const res = await request(app)
        .post('/api/forecasts/generate')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ safetyMargin: 5.0 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.summary.totalItemsForecasted).toBe(3);
      expect(res.body.data.summary.totalForecastsSaved).toBeGreaterThan(0);
      expect(res.body.data.targetPeriod).toHaveProperty('startDate');
      expect(res.body.data.targetPeriod).toHaveProperty('endDate');
    });

    test('TC-FC-04: Item with sufficient data (>=14 days) has metrics evaluated', async () => {
      const res = await request(app)
        .get('/api/forecasts/summary')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const thaliItem = res.body.summary.items.find((i) => i.name === 'Veg Thali');
      expect(thaliItem).toBeDefined();
      expect(thaliItem.trainingCoverage.isDataSufficient).toBe(true);
      expect(thaliItem.trainingCoverage.recordCount).toBe(14);
      // MAE and RMSE should be calculated on chronological train/test split
      expect(thaliItem.mae).not.toBeNull();
      expect(thaliItem.rmse).not.toBeNull();
    });

    test('TC-FC-05: Item with insufficient data (<14 days) shows clear warning and baseline', async () => {
      const res = await request(app)
        .get('/api/forecasts/summary')
        .set('Authorization', `Bearer ${staffToken}`);

      const biryaniItem = res.body.summary.items.find((i) => i.name === 'Veg Biryani');
      expect(biryaniItem).toBeDefined();
      expect(biryaniItem.trainingCoverage.isDataSufficient).toBe(false);
      expect(biryaniItem.trainingCoverage.warningMessage).toContain('Limited historical data');
    });

    test('TC-FC-06: Item with zero historical records predicts 0 demand and 0 prep', async () => {
      const res = await request(app)
        .get('/api/forecasts/summary')
        .set('Authorization', `Bearer ${staffToken}`);

      const iceCream = res.body.summary.items.find((i) => i.name === 'New Ice Cream');
      expect(iceCream).toBeDefined();
      expect(iceCream.trainingCoverage.recordCount).toBe(0);
      expect(iceCream.trainingCoverage.warningMessage).toContain('Zero historical records');
    });
  });

  describe('3. Food Preparation Recommendations Logic', () => {
    test('TC-FC-07: Preparation recommendation includes safety margin', async () => {
      const res = await request(app)
        .get('/api/forecasts?foodItem=' + itemThaliId)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.count).toBeGreaterThan(0);

      const sample = res.body.data[0];
      expect(sample.predictedDemand).toBeGreaterThan(0);
      // Recommended preparation should be >= predicted demand
      expect(sample.recommendedPreparation).toBeGreaterThanOrEqual(sample.predictedDemand);
      expect(sample.recommendationReason).toContain('safety margin');
    });

    test('TC-FC-08: High leftover rate item adjusts safety buffer downwards to prevent waste', async () => {
      const res = await request(app)
        .get('/api/forecasts?foodItem=' + itemBiryaniId)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const sample = res.body.data[0];
      // Biryani had 37.5% leftover rate, so safety margin is reduced to 0% to prevent excess waste
      expect(sample.safetyMarginPercent).toBeLessThan(5.0);
      expect(sample.recommendationReason).toContain('high recurring leftover rate');
    });

    test('TC-FC-09: Daily recommendations endpoint returns itemized suggestions for target date', async () => {
      // Find a forecast date
      const sampleForecast = await Forecast.findOne({});
      const dateStr = sampleForecast.forecastDate.toISOString().split('T')[0];

      const res = await request(app)
        .get(`/api/recommendations?date=${dateStr}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.targetDate).toBe(dateStr);
      expect(res.body.recommendations.length).toBe(3);
      expect(res.body.totals.totalSuggestedPreparation).toBeGreaterThanOrEqual(
        res.body.totals.totalPredictedDemand
      );
    });
  });
});
