const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');

describe('Daily Canteen Records Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let foodItemAId;
  let foodItemBId;
  let createdRecordId;

  const testDate = '2026-10-15';

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});

    // Register Admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Admin Daily',
        email: 'admin_daily@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // Create Staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Staff Chef Daily',
        email: 'staff_daily@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    // Login Staff
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_daily@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // Register Student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Student Daily',
        email: 'student_daily@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;

    // Create 2 Food Items
    const itemARes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Paneer Butter Masala Combo',
        category: 'Lunch',
        price: 120,
        portionUnit: 'plate'
      });
    foodItemAId = itemARes.body.data._id;

    const itemBRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Samosa',
        category: 'Snacks',
        price: 15,
        portionUnit: 'piece'
      });
    foodItemBId = itemBRes.body.data._id;
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Role-Based Permissions for Daily Records', () => {
    test('TC-REC-01: Student cannot create a daily record', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: 100,
          quantitySold: 80
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-REC-02: Student cannot view daily records', async () => {
      const res = await request(app)
        .get('/api/daily-records')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  describe('2. Data Integrity & Validation Rules', () => {
    test('TC-REC-03: Reject negative prepared or sold quantities', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: -10,
          quantitySold: 5
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation failed');
    });

    test('TC-REC-04: Reject sold quantity exceeding prepared quantity', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: 50,
          quantitySold: 65
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Quantity sold cannot exceed quantity prepared');
    });

    test('TC-REC-05: Reject discarded/wasted quantity exceeding leftover quantity', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: 100,
          quantitySold: 90, // Leftovers = 10
          discardedQuantity: 15 // Exceeds leftovers!
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Discarded quantity cannot exceed leftover quantity');
    });
  });

  describe('3. Successful Daily Record Operations & Calculations', () => {
    test('TC-REC-06: Staff creates daily record with auto-calculated leftovers', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: 100,
          quantitySold: 85,
          discardedQuantity: 10,
          confirmedPreorders: 20,
          notes: 'Standard weekday service'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.quantitySold).toBe(85);
      expect(res.body.data.leftoverQuantity).toBe(15); // 100 - 85
      expect(res.body.data.discardedQuantity).toBe(10);
      expect(res.body.data.confirmedPreorders).toBe(20);
      expect(res.body.data.foodItem).toHaveProperty('name', 'Paneer Butter Masala Combo');

      createdRecordId = res.body.data._id;
    });

    test('TC-REC-07: Prevent duplicate daily record for same food item on same date', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemAId,
          quantityPrepared: 120,
          quantitySold: 100
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });

    test('TC-REC-08: Staff creates second daily record for different food item', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: testDate,
          foodItem: foodItemBId,
          quantityPrepared: 200,
          quantitySold: 200, // Stockout
          discardedQuantity: 0
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.leftoverQuantity).toBe(0);
      expect(res.body.data.isStockout).toBe(true);
    });

    test('TC-REC-09: Retrieve daily records list with populated food items', async () => {
      const res = await request(app)
        .get(`/api/daily-records?date=${testDate}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBe(2);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    test('TC-REC-10: Retrieve daily preparation and sales summary with waste %', async () => {
      const res = await request(app)
        .get(`/api/daily-records/summary/daily?date=${testDate}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.totalPrepared).toBe(300); // 100 + 200
      expect(res.body.summary.totalSold).toBe(285); // 85 + 200
      expect(res.body.summary.totalLeftovers).toBe(15); // 15 + 0
      expect(res.body.summary.totalDiscarded).toBe(10); // 10 + 0

      // Leftover % = (15 / 300) * 100 = 5.0%
      expect(res.body.summary.leftoverPercentage).toBe(5.0);
      // Discarded % = (10 / 300) * 100 = 3.33%
      expect(res.body.summary.discardedPercentage).toBe(3.33);
    });

    test('TC-REC-11: Staff updates daily record numbers and recalculates leftovers', async () => {
      const res = await request(app)
        .put(`/api/daily-records/${createdRecordId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          quantityPrepared: 110,
          quantitySold: 90,
          discardedQuantity: 12
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(110);
      expect(res.body.data.quantitySold).toBe(90);
      expect(res.body.data.leftoverQuantity).toBe(20); // 110 - 90
      expect(res.body.data.discardedQuantity).toBe(12);
    });

    test('TC-REC-12: Preserves food item historical integrity upon delete attempt', async () => {
      // Trying to delete foodItemA which is referenced in daily record
      const res = await request(app)
        .delete(`/api/food-items/${foodItemAId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('deactivated from active menu instead of deleting');
      expect(res.body.data.isAvailable).toBe(false);
    });
  });

  describe('4. Simplified Food Waste Optimization & Rule-Based Suggestions', () => {
    let wasteFoodItem;

    beforeAll(async () => {
      const itemRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Vegetable Biryani',
          category: 'Lunch',
          price: 90,
          portionUnit: 'plate'
        });
      wasteFoodItem = itemRes.body.data;
    });

    test('TC-WASTE-01: Reject leftover quantity greater than prepared quantity', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-18',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 50,
          leftoverQuantity: 60
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Leftover quantity cannot exceed prepared quantity');
    });

    test('TC-WASTE-02: Safe handling of zero prepared quantity (no division by zero)', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-18',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 0,
          leftoverQuantity: 0
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(0);
      expect(res.body.data.leftoverQuantity).toBe(0);
      expect(res.body.data.quantitySold).toBe(0);
      expect(res.body.data.wastePercentage).toBe(0);
      expect(res.body.data.suggestion).toBe('Great! No leftover food recorded.');
    });

    test('TC-WASTE-03: 0% waste case returns "Great! No leftover food recorded."', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-19',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 100,
          leftoverQuantity: 0
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.leftoverQuantity).toBe(0);
      expect(res.body.data.quantitySold).toBe(100); // 100 - 0 = 100
      expect(res.body.data.wastePercentage).toBe(0);
      expect(res.body.data.suggestion).toBe('Great! No leftover food recorded.');
    });

    test('TC-WASTE-04: Greater than 0% but below 20% waste returns review suggestion', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-20',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 100,
          leftoverQuantity: 15
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.leftoverQuantity).toBe(15);
      expect(res.body.data.quantitySold).toBe(85); // 100 - 15 = 85
      expect(res.body.data.wastePercentage).toBe(15); // 15%
      expect(res.body.data.suggestion).toBe('Some food is left over. Review the quantity prepared.');
    });

    test('TC-WASTE-05: 20% or more waste returns high food waste suggestion', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-21',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 100,
          leftoverQuantity: 25
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.leftoverQuantity).toBe(25);
      expect(res.body.data.quantitySold).toBe(75); // 100 - 25 = 75
      expect(res.body.data.wastePercentage).toBe(25); // 25%
      expect(res.body.data.suggestion).toBe('High food waste. Consider preparing fewer portions next time.');
    });
  });
});

