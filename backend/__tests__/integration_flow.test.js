const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');
const Forecast = require('../src/models/Forecast');

describe('Full End-to-End Role & Operations Verification Flow', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let facultyToken;
  let createdFoodItemId;
  let createdRecordId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Forecast.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Registration & Authorization Controls', () => {
    test('1.1 Bootstrap first user as Administrator', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Main Admin',
          email: 'admin_flow@campus.edu',
          password: 'AdminPassword123',
          role: 'admin',
          department: 'Campus Administration'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('admin');
      adminToken = res.body.token;
    });

    test('1.2 Subsequent self-registration as Admin is strictly blocked (403)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Fake Admin',
          email: 'fake_admin@campus.edu',
          password: 'Password123',
          role: 'admin'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Self-registration as staff or admin is restricted');
    });

    test('1.3 Self-registration as Staff without passcode is rejected (403)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Unauth Staff',
          email: 'unauth_staff@campus.edu',
          password: 'Password123',
          role: 'staff'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Self-registration as staff or admin is restricted');
    });

    test('1.4 Self-registration as Staff with valid staffAccessCode succeeds (201)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Chef Mario',
          email: 'chef_mario@campus.edu',
          password: 'ChefPassword123',
          role: 'staff',
          department: 'Hot Kitchen',
          staffAccessCode: 'CANTEEN_STAFF_2026'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('staff');
      staffToken = res.body.token;
    });

    test('1.5 Student self-registration succeeds with exact role "student"', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Jane Student',
          email: 'jane_student@campus.edu',
          password: 'StudentPass123',
          role: 'student',
          department: 'Computer Science'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('student');
      studentToken = res.body.token;
    });

    test('1.6 Faculty self-registration succeeds with exact role "faculty"', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Dr. Alan Turing',
          email: 'turing@campus.edu',
          password: 'FacultyPass123',
          role: 'faculty',
          department: 'Mathematics'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('faculty');
      facultyToken = res.body.token;
    });
  });

  describe('2. Role-Based Access to Dashboards & Endpoints', () => {
    test('2.1 Student cannot create food items (403)', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          name: 'Sneaky Pizza',
          price: 120
        });

      expect(res.status).toBe(403);
    });

    test('2.2 Faculty cannot access daily records (403)', async () => {
      const res = await request(app)
        .get('/api/daily-records')
        .set('Authorization', `Bearer ${facultyToken}`);

      expect(res.status).toBe(403);
    });

    test('2.3 Staff can view and manage food items', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Special Paneer Thali',
          category: 'Lunch',
          price: 85,
          portionUnit: 'plate',
          description: 'Paneer butter masala with 2 rotis, dal, and rice',
          isAvailable: true
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Special Paneer Thali');
      expect(res.body.data.price).toBe(85);
      createdFoodItemId = res.body.data._id;
    });

    test('2.4 Staff can update food item price, category, and availability', async () => {
      const res = await request(app)
        .put(`/api/food-items/${createdFoodItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          price: 90,
          isAvailable: false,
          description: 'Updated recipe with extra paneer'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.price).toBe(90);
      expect(res.body.data.isAvailable).toBe(false);
    });
  });

  describe('3. Food Preparation, Sales & Waste Recording', () => {
    test('3.1 Staff logs daily quantities prepared, sold, leftover, and discarded', async () => {
      const today = new Date().toISOString().split('T')[0];
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: today,
          foodItem: createdFoodItemId,
          quantityPrepared: 100,
          quantitySold: 85,
          discardedQuantity: 8,
          confirmedPreorders: 15,
          notes: 'Standard weekday service'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.quantitySold).toBe(85);
      expect(res.body.data.leftoverQuantity).toBe(15);
      expect(res.body.data.discardedQuantity).toBe(8);
      createdRecordId = res.body.data._id;
    });

    test('3.2 Daily summary returns accurate leftover and waste metrics', async () => {
      const today = new Date().toISOString().split('T')[0];
      const res = await request(app)
        .get(`/api/daily-records/summary/daily?date=${today}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.totalPrepared).toBe(100);
      expect(res.body.summary.totalSold).toBe(85);
      expect(res.body.summary.totalLeftovers).toBe(15);
      expect(res.body.summary.totalDiscarded).toBe(8);
    });

    test('3.3 Staff updates daily record accurately', async () => {
      const res = await request(app)
        .put(`/api/daily-records/${createdRecordId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          quantitySold: 90,
          discardedQuantity: 5
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantitySold).toBe(90);
      expect(res.body.data.leftoverQuantity).toBe(10);
      expect(res.body.data.discardedQuantity).toBe(5);
    });
  });

  describe('4. Analytics & Forecast Pipeline', () => {
    test('4.1 Admin accesses food waste overview', async () => {
      const res = await request(app)
        .get('/api/analytics/overview')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.totalPrepared).toBe(100);
      expect(res.body.summary.totalSold).toBe(90);
    });

    test('4.2 Admin generates demand forecast', async () => {
      const res = await request(app)
        .post('/api/forecasts/generate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ safetyMargin: 5 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('summary');
    });

    test('4.3 Daily recommendations endpoint returns valid items', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];

      const res = await request(app)
        .get(`/api/recommendations?date=${tomorrowStr}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.recommendations)).toBe(true);
    });
  });
});
