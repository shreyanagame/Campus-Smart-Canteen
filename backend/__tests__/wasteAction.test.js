const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');
const WasteAction = require('../src/models/WasteAction');

describe('Food Waste Accountability & Weekly Reduction Tracker Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let foodItemAId;
  let foodItemBId;
  let createdActionId;

  // Consistent reference date: 2026-10-28 (Wednesday)
  // Current Week (7 days): 2026-10-22 to 2026-10-28
  // Previous Week (7 days): 2026-10-15 to 2026-10-21
  const refDate = '2026-10-28';

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await WasteAction.deleteMany({});
    await DailyRecord.syncIndexes();

    // 1. Create Admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Accountability Admin',
        email: 'admin_tracker@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // 2. Create Staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kitchen Staff Tracker',
        email: 'staff_tracker@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_tracker@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // 3. Create Student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Student Tracker',
        email: 'student_tracker@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;

    // 4. Create 2 Food Items
    const itemARes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Rajma Chawal Combo',
        category: 'Lunch',
        price: 90,
        portionUnit: 'plate'
      });
    foodItemAId = itemARes.body.data._id;

    const itemBRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Veg Puff',
        category: 'Snacks',
        price: 25,
        portionUnit: 'piece'
      });
    foodItemBId = itemBRes.body.data._id;
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await WasteAction.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Role-Based Permissions for Waste Actions', () => {
    test('TC-ACT-01: Student cannot view waste actions', async () => {
      const res = await request(app)
        .get('/api/waste-actions')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-ACT-02: Student cannot create a waste action', async () => {
      const res = await request(app)
        .post('/api/waste-actions')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          foodItem: foodItemAId,
          actionTitle: 'Unauthorized Action'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    test('TC-ACT-03: Staff can view waste actions but cannot create or delete', async () => {
      // Staff can view list
      const getRes = await request(app)
        .get('/api/waste-actions')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.success).toBe(true);
      expect(Array.isArray(getRes.body.data)).toBe(true);

      // Staff cannot create action (Admin only)
      const postRes = await request(app)
        .post('/api/waste-actions')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          foodItem: foodItemAId,
          actionTitle: 'Staff Cannot Create'
        });

      expect(postRes.status).toBe(403);
      expect(postRes.body.success).toBe(false);
    });
  });

  describe('2. Waste Reduction Actions CRUD & Impact Tracking', () => {
    test('TC-ACT-04: Admin creates a waste reduction action for a food item', async () => {
      const res = await request(app)
        .post('/api/waste-actions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          foodItem: foodItemAId,
          actionTitle: 'Reduce Rajma Chawal lunch preparation by 15 portions',
          actionType: 'Reduce Preparation',
          targetServingPeriod: 'Lunch',
          plannedActionDetails: 'Cap initial preparation batch at 85 portions instead of 100.',
          targetReductionPercentage: 25,
          baselineDiscardedPortions: 12,
          baselineWasteRate: 15
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('_id');
      expect(res.body.data.actionTitle).toBe('Reduce Rajma Chawal lunch preparation by 15 portions');
      expect(res.body.data.status).toBe('Pending');
      expect(res.body.data.baselineDiscardedPortions).toBe(12);
      expect(res.body.data.targetReductionPercentage).toBe(25);
      expect(res.body.data).toHaveProperty('impactAnalysis');

      createdActionId = res.body.data._id;
    });

    test('TC-ACT-05: Retrieve waste action by ID', async () => {
      const res = await request(app)
        .get(`/api/waste-actions/${createdActionId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id).toBe(createdActionId);
      expect(res.body.data.foodItem.name).toBe('Rajma Chawal Combo');
    });

    test('TC-ACT-06: Admin updates action status from Pending to In Progress to Completed', async () => {
      // 1. Move to In Progress
      const progRes = await request(app)
        .put(`/api/waste-actions/${createdActionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'In Progress',
          plannedActionDetails: 'Kitchen informed. Chef adjusting batch size starting Monday.'
        });

      expect(progRes.status).toBe(200);
      expect(progRes.body.data.status).toBe('In Progress');

      // 2. Move to Completed
      const compRes = await request(app)
        .put(`/api/waste-actions/${createdActionId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Completed',
          resolutionNotes: 'Successful reduction observed over 5 consecutive days.'
        });

      expect(compRes.status).toBe(200);
      expect(compRes.body.data.status).toBe('Completed');
      expect(compRes.body.data).toHaveProperty('completedAt');
      expect(compRes.body.data.resolutionNotes).toContain('Successful reduction');
    });

    test('TC-ACT-07: Admin can delete a waste reduction action', async () => {
      // Create temporary action
      const tempRes = await request(app)
        .post('/api/waste-actions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          foodItem: foodItemBId,
          actionTitle: 'Temp Action to Delete'
        });
      const tempId = tempRes.body.data._id;

      // Staff cannot delete
      const staffDel = await request(app)
        .delete(`/api/waste-actions/${tempId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffDel.status).toBe(403);

      // Admin deletes
      const adminDel = await request(app)
        .delete(`/api/waste-actions/${tempId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDel.status).toBe(200);
      expect(adminDel.body.success).toBe(true);

      // Verify deletion
      const checkRes = await request(app)
        .get(`/api/waste-actions/${tempId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(checkRes.status).toBe(404);
    });
  });

  describe('3. Weekly Waste Reduction Scorecard Calculations & Edge Cases', () => {
    test('TC-SCR-01: Non-comparable when no data exists in either 7-day period', async () => {
      // Query future period with no records
      const res = await request(app)
        .get('/api/analytics/weekly-scorecard?referenceDate=2030-01-20')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(false);
      expect(sc.status).toBe('insufficient_data');
      expect(sc.reductionPercentage).toBeNull();
      expect(sc.message).toContain('No food records found');
    });

    test('TC-SCR-02: Non-comparable when previous week has no baseline records', async () => {
      // Seed record ONLY in current week (e.g. 2026-10-25)
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-25', // In current week: 2026-10-22 to 2026-10-28
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 90,
          leftoverQuantity: 10,
          discardedQuantity: 6,
          retainedQuantity: 4,
          status: 'finalized'
        });

      const res = await request(app)
        .get(`/api/analytics/weekly-scorecard?referenceDate=${refDate}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(false);
      expect(sc.status).toBe('insufficient_data');
      expect(sc.reductionPercentage).toBeNull();
      expect(sc.currentWeek.recordCount).toBe(1);
      expect(sc.previousWeek.recordCount).toBe(0);
    });

    test('TC-SCR-03: Computes exact 40% reduction when waste drops from 10 to 6 portions', async () => {
      // Seed record in previous week (2026-10-18): discarded = 10 portions
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-18', // In previous week: 2026-10-15 to 2026-10-21
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 85,
          leftoverQuantity: 15,
          discardedQuantity: 10, // 10 portions discarded
          retainedQuantity: 5,
          disposalReason: 'Over-prepared Batch',
          status: 'finalized'
        });

      // Current week already has 2026-10-25 with discarded = 6 portions!
      // Previous discarded = 10, Current discarded = 6
      // Reduction = (10 - 6) / 10 * 100 = 40.0%

      const res = await request(app)
        .get(`/api/analytics/weekly-scorecard?referenceDate=${refDate}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(true);
      expect(sc.status).toBe('reduced');
      expect(sc.previousWeek.totalDiscarded).toBe(10);
      expect(sc.currentWeek.totalDiscarded).toBe(6);
      expect(sc.differenceDiscarded).toBe(4);
      expect(sc.reductionPercentage).toBe(40.0);
      expect(sc.message).toContain('40% reduction');
    });

    test('TC-SCR-04: Computes waste increase when current waste exceeds previous waste', async () => {
      // Add another record in current week (2026-10-26) with 9 discarded portions
      // Current total becomes 6 + 9 = 15 discarded portions vs previous 10 discarded portions
      // Difference = 10 - 15 = -5; Change = -50% (50% increase)
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-26',
          foodItem: foodItemAId,
          servingPeriod: 'Dinner',
          quantityPrepared: 50,
          quantitySold: 40,
          leftoverQuantity: 10,
          discardedQuantity: 9,
          retainedQuantity: 1,
          disposalReason: 'Over-prepared Batch',
          status: 'finalized'
        });

      const res = await request(app)
        .get(`/api/analytics/weekly-scorecard?referenceDate=${refDate}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(true);
      expect(sc.status).toBe('increased');
      expect(sc.previousWeek.totalDiscarded).toBe(10);
      expect(sc.currentWeek.totalDiscarded).toBe(15);
      expect(sc.reductionPercentage).toBe(-50.0);
      expect(sc.message).toContain('50% increase');
    });

    test('TC-SCR-05: Safe handling of zero previous-week waste (prevents division by zero)', async () => {
      // Filter for specific foodItemB (which has no records yet)
      // Seed previous week with 0 discarded (e.g. 50 prepared, 50 sold)
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-19', // Previous week
          foodItem: foodItemBId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 50,
          leftoverQuantity: 0,
          discardedQuantity: 0,
          status: 'finalized'
        });

      // Seed current week with 5 discarded portions
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-24', // Current week
          foodItem: foodItemBId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 42,
          leftoverQuantity: 8,
          discardedQuantity: 5,
          retainedQuantity: 3,
          disposalReason: 'Customer Plate Return',
          status: 'finalized'
        });

      const res = await request(app)
        .get(`/api/analytics/weekly-scorecard?referenceDate=${refDate}&foodItem=${foodItemBId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(true);
      expect(sc.status).toBe('new_waste_recorded');
      // Must not display NaN or Infinity
      expect(sc.reductionPercentage).toBeNull();
      expect(sc.previousWeek.totalDiscarded).toBe(0);
      expect(sc.currentWeek.totalDiscarded).toBe(5);
      expect(sc.message).toContain('New actual discarded waste recorded (+5 portions)');
    });
  });

  describe('4. Item-Wise Waste Accountability & Disposal Reasons', () => {
    test('TC-ACC-01: Identifies high-waste items, calculates discard rates, and lists disposal reasons', async () => {
      const res = await request(app)
        .get('/api/analytics/item-accountability?days=30')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);

      const rajmaItem = res.body.data.find((i) => i.foodItemName === 'Rajma Chawal Combo');
      expect(rajmaItem).toBeDefined();
      expect(rajmaItem.totalDiscarded).toBeGreaterThan(0);
      expect(rajmaItem.discardedWasteRate).toBeGreaterThan(0);
      expect(Array.isArray(rajmaItem.disposalReasons)).toBe(true);

      // Disposal reasons should aggregate 'Over-prepared Batch'
      const overprepared = rajmaItem.disposalReasons.find((r) => r.reason === 'Over-prepared Batch');
      expect(overprepared).toBeDefined();
      expect(overprepared.count).toBeGreaterThanOrEqual(1);

      // Recommendation should suggest preparation reduction
      expect(rajmaItem.recommendation).toContain('Recommend reducing preparation quantity');
    });
  });
});
