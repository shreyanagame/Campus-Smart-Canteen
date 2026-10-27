const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');

describe('Food Waste Analytics Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let itemThaliId;
  let itemDosaId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});

    // Register admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Analytics Admin',
        email: 'admin_analytics@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // Create staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Analytics Staff',
        email: 'staff_analytics@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_analytics@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // Register student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Analytics Student',
        email: 'student_analytics@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;

    // Create 2 Food Items
    const thaliRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Veg Thali',
        category: 'Lunch',
        price: 80
      });
    itemThaliId = thaliRes.body.data._id;

    const dosaRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Masala Dosa',
        category: 'Breakfast',
        price: 50
      });
    itemDosaId = dosaRes.body.data._id;

    // Seed test daily records
    // Day 1: 2026-10-01
    await request(app)
      .post('/api/daily-records')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        date: '2026-10-01',
        foodItem: itemThaliId,
        quantityPrepared: 100,
        quantitySold: 80, // leftovers = 20
        discardedQuantity: 12
      });

    await request(app)
      .post('/api/daily-records')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        date: '2026-10-01',
        foodItem: itemDosaId,
        quantityPrepared: 50,
        quantitySold: 50, // leftovers = 0
        discardedQuantity: 0
      });

    // Day 2: 2026-10-02
    await request(app)
      .post('/api/daily-records')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        date: '2026-10-02',
        foodItem: itemThaliId,
        quantityPrepared: 100,
        quantitySold: 90, // leftovers = 10
        discardedQuantity: 8
      });
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Role-Based Permissions for Analytics', () => {
    test('TC-ANL-01: Student cannot access analytics overview', async () => {
      const res = await request(app)
        .get('/api/analytics/overview')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-ANL-02: Staff and Admin can access analytics overview', async () => {
      const res = await request(app)
        .get('/api/analytics/overview')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('summary');
    });
  });

  describe('2. Calculations & Zero-Division Safety', () => {
    test('TC-ANL-03: Overview calculates accurate totals and percentages', async () => {
      const res = await request(app)
        .get('/api/analytics/overview')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const summary = res.body.summary;

      // Prepared: 100 + 50 + 100 = 250
      expect(summary.totalPrepared).toBe(250);
      // Sold: 80 + 50 + 90 = 220
      expect(summary.totalSold).toBe(220);
      // Leftovers: 20 + 0 + 10 = 30
      expect(summary.totalLeftovers).toBe(30);
      // Discarded: 12 + 0 + 8 = 20
      expect(summary.totalDiscarded).toBe(20);

      // Leftover % = (30 / 250) * 100 = 12.00%
      expect(summary.leftoverPercentage).toBe(12.0);
      expect(summary.leftoverRate).toBe(12.0);
      // Waste % = (20 / 250) * 100 = 8.00%
      expect(summary.wastePercentage).toBe(8.0);
      expect(summary.actualDiscardedWasteRate).toBe(8.0);

      // Reconciliation fields
      expect(summary.totalRetained).toBe(0);
      expect(summary.totalUnresolved).toBe(10); // 30 leftovers - 20 discarded = 10 unresolved

      // Revenue: (80*80) + (50*50) + (90*80) = 6400 + 2500 + 7200 = 16100
      expect(summary.totalRevenue).toBe(16100);
      // Waste cost: (12*80) + (0*50) + (8*80) = 960 + 0 + 640 = 1600
      expect(summary.estimatedWasteCost).toBe(1600);
      expect(summary.estimatedDiscardedWasteCost).toBe(1600);
      expect(summary.hasValidMenuPriceData).toBe(true);
    });

    test('TC-ANL-04: Zero-preparation period safely returns 0% without division by zero', async () => {
      // Filter for future date with 0 records
      const res = await request(app)
        .get('/api/analytics/overview?startDate=2030-01-01&endDate=2030-01-02')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.summary.totalPrepared).toBe(0);
      expect(res.body.summary.leftoverPercentage).toBe(0);
      expect(res.body.summary.wastePercentage).toBe(0);
    });
  });

  describe('3. Item-Wise, Trends, and Most Wasted Endpoints', () => {
    test('TC-ANL-05: Item-wise comparison groups data by food item', async () => {
      const res = await request(app)
        .get('/api/analytics/item-wise')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBe(2);

      const thaliItem = res.body.data.find((i) => i.foodItem.name === 'Veg Thali');
      expect(thaliItem).toBeDefined();
      expect(thaliItem.totalPrepared).toBe(200);
      expect(thaliItem.totalSold).toBe(170);
      expect(thaliItem.totalDiscarded).toBe(20);
      expect(thaliItem.wastePercentage).toBe(10.0); // (20/200)*100
    });

    test('TC-ANL-06: Trends breakdown returns daily timeline', async () => {
      const res = await request(app)
        .get('/api/analytics/trends?interval=daily')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.interval).toBe('daily');
      expect(res.body.data.length).toBe(2); // 2 days: 2026-10-01 and 2026-10-02
    });

    test('TC-ANL-07: Most wasted items ranks high-waste food items', async () => {
      const res = await request(app)
        .get('/api/analytics/most-wasted?limit=5')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('byDiscarded');
      expect(res.body).toHaveProperty('byLeftovers');
      expect(res.body).toHaveProperty('byWastePercentage');
      expect(res.body.byDiscarded[0].name).toBe('Veg Thali');
    });
  });
});
