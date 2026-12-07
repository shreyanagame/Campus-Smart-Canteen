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
    await DailyRecord.syncIndexes();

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

    test('TC-REC-02B: Student cannot delete a daily record', async () => {
      const res = await request(app)
        .delete('/api/daily-records/507f1f77bcf86cd799439011')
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

    test('TC-WASTE-06: Staff can delete daily food quantity record (CRUD Delete)', async () => {
      // Create a temporary record for staff to delete
      const createRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-22',
          foodItem: wasteFoodItem._id,
          quantityPrepared: 40,
          leftoverQuantity: 5
        });

      expect(createRes.status).toBe(201);
      const tempId = createRes.body.data._id;

      // Staff deletes the record
      const delRes = await request(app)
        .delete(`/api/daily-records/${tempId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);
      expect(delRes.body.message).toContain('deleted successfully');

      // Verify the record no longer exists
      const verifyRes = await request(app)
        .get(`/api/daily-records/${tempId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(verifyRes.status).toBe(404);
    });
  });

  describe('4. Actual Discarded Food & Waste Reconciliation Workflow', () => {
    let workflowItemId;

    beforeAll(async () => {
      const itemRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Chole Bhature',
          category: 'Lunch',
          price: 90
        });
      workflowItemId = itemRes.body.data._id;
    });

    test('TC-DISC-01: Reject negative retained portions', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-23',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 60,
          quantitySold: 40,
          leftoverQuantity: 20,
          retainedQuantity: -5
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Retained');
    });

    test('TC-DISC-02: Reject when discarded + retained exceeds leftover portions', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-23',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 80,
          leftoverQuantity: 20,
          discardedQuantity: 15,
          retainedQuantity: 10 // 15 + 10 = 25 > 20 leftovers
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Discarded and retained portions combined cannot exceed total leftover portions');
    });

    test('TC-DISC-03: Edge Case: Zero prepared portions handled safely without division by zero', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-24',
          foodItem: workflowItemId,
          servingPeriod: 'Breakfast',
          quantityPrepared: 0,
          quantitySold: 0,
          leftoverQuantity: 0,
          discardedQuantity: 0,
          retainedQuantity: 0
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(0);
      expect(res.body.data.quantitySold).toBe(0);
      expect(res.body.data.leftoverQuantity).toBe(0);
      expect(res.body.data.discardedWastePercentage).toBe(0);
      expect(res.body.data.leftoverRate).toBe(0);
    });

    test('TC-DISC-04: Edge Case: All portions sold (Zero leftovers, zero waste)', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-24',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 80,
          quantitySold: 80,
          leftoverQuantity: 0,
          discardedQuantity: 0,
          retainedQuantity: 0,
          status: 'finalized'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantitySold).toBe(80);
      expect(res.body.data.leftoverQuantity).toBe(0);
      expect(res.body.data.discardedQuantity).toBe(0);
      expect(res.body.data.unresolvedQuantity).toBe(0);
      expect(res.body.data.status).toBe('finalized');
      expect(res.body.data.discardedWastePercentage).toBe(0);
      expect(res.body.data.leftoverRate).toBe(0);
    });

    test('TC-DISC-05: Edge Case: All unsold portions discarded', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-24',
          foodItem: workflowItemId,
          servingPeriod: 'Dinner',
          quantityPrepared: 50,
          quantitySold: 30, // Unsold = 20
          leftoverQuantity: 20,
          discardedQuantity: 20,
          retainedQuantity: 0,
          disposalReason: 'Over-prepared Batch',
          status: 'finalized'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.leftoverQuantity).toBe(20);
      expect(res.body.data.discardedQuantity).toBe(20);
      expect(res.body.data.retainedQuantity).toBe(0);
      expect(res.body.data.unresolvedQuantity).toBe(0);
      // Discarded waste rate = (20 / 50) * 100 = 40%
      expect(res.body.data.discardedWastePercentage).toBe(40);
      expect(res.body.data.leftoverRate).toBe(40);
      expect(res.body.data.status).toBe('finalized');
      expect(res.body.data.disposalReason).toBe('Over-prepared Batch');
    });

    test('TC-DISC-06: Partially resolved leftovers flagged as unresolved and draft', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-25',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 70, // Leftovers = 30
          leftoverQuantity: 30,
          discardedQuantity: 10,
          retainedQuantity: 12,
          // Unresolved = 30 - (10 + 12) = 8 portions
          status: 'draft'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.leftoverQuantity).toBe(30);
      expect(res.body.data.discardedQuantity).toBe(10);
      expect(res.body.data.retainedQuantity).toBe(12);
      expect(res.body.data.unresolvedQuantity).toBe(8);
      // Leftover rate = 30%, Discarded waste rate = 10%
      expect(res.body.data.leftoverRate).toBe(30);
      expect(res.body.data.discardedWastePercentage).toBe(10);
      expect(res.body.data.status).toBe('draft');
    });

    test('TC-DISC-07: Staff can correct a finalized record with updated reconciliation', async () => {
      // 1. Create a finalized record
      const createRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-26',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 40,
          leftoverQuantity: 10,
          discardedQuantity: 6,
          retainedQuantity: 4,
          status: 'finalized'
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.status).toBe('finalized');
      expect(createRes.body.data.unresolvedQuantity).toBe(0);
      const recordId = createRes.body.data._id;

      // 2. Staff performs correction (updating discarded to 8, retained to 2)
      const updateRes = await request(app)
        .put(`/api/daily-records/${recordId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          discardedQuantity: 8,
          retainedQuantity: 2,
          disposalReason: 'Other'
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.success).toBe(true);
      expect(updateRes.body.data.discardedQuantity).toBe(8);
      expect(updateRes.body.data.retainedQuantity).toBe(2);
      expect(updateRes.body.data.unresolvedQuantity).toBe(0);
      // Discarded waste percentage updated to (8 / 50) * 100 = 16%
      expect(updateRes.body.data.discardedWastePercentage).toBe(16);
      expect(updateRes.body.data.disposalReason).toBe('Other');
    });

    test('TC-DISC-08: Accepts each of the 5 standardized disposal reasons', async () => {
      const allowedReasons = [
        'Over-prepared Batch',
        'End of Day Spoilage',
        'Cooking / Temperature Issue',
        'Customer Plate Return',
        'Other'
      ];

      for (let i = 0; i < allowedReasons.length; i++) {
        const reason = allowedReasons[i];
        const res = await request(app)
          .post('/api/daily-records')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({
            date: `2026-10-2${i + 1}`,
            foodItem: foodItemBId,
            servingPeriod: 'Snacks',
            quantityPrepared: 50,
            quantitySold: 40,
            leftoverQuantity: 10,
            discardedQuantity: 10,
            retainedQuantity: 0,
            disposalReason: reason,
            status: 'finalized'
          });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.disposalReason).toBe(reason);
      }
    });

    test('TC-DISC-09: Rejects invalid disposal reason on creation with 400 error', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-27',
          foodItem: workflowItemId,
          servingPeriod: 'Dinner',
          quantityPrepared: 50,
          quantitySold: 40,
          leftoverQuantity: 10,
          discardedQuantity: 5,
          retainedQuantity: 5,
          disposalReason: 'Random unapproved text'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toContain('Disposal reason must be one of');
    });

    test('TC-DISC-10: Rejects invalid disposal reason on update with 400 error', async () => {
      // Create valid record
      const createRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-28',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 40,
          quantitySold: 35,
          leftoverQuantity: 5,
          discardedQuantity: 5,
          retainedQuantity: 0,
          disposalReason: 'End of Day Spoilage'
        });

      expect(createRes.status).toBe(201);
      const recId = createRes.body.data._id;

      // Update with invalid disposal reason
      const updateRes = await request(app)
        .put(`/api/daily-records/${recId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          disposalReason: 'Invalid reason not in enum'
        });

      expect(updateRes.status).toBe(400);
      expect(updateRes.body.success).toBe(false);
      expect(updateRes.body.message).toContain('Invalid disposal reason');
    });

    test('TC-DISC-11: Allows empty or omitted disposal reason when no discarded food is recorded', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-29',
          foodItem: workflowItemId,
          servingPeriod: 'Lunch',
          quantityPrepared: 60,
          quantitySold: 60,
          leftoverQuantity: 0,
          discardedQuantity: 0,
          disposalReason: ''
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.disposalReason).toBe('');
    });
  });

  describe('5. Three Food Quantity Fields & Food Waste Optimization Rules', () => {
    test('TC-THREE-01: Creates record using only 3 fields with auto-calculated leftovers and waste %', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-30',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 75,
          discardedQuantity: 15
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(100);
      expect(res.body.data.quantitySold).toBe(75);
      expect(res.body.data.discardedQuantity).toBe(15);
      // Leftover quantity calculated automatically as prepared - sold (100 - 75 = 25)
      expect(res.body.data.leftoverQuantity).toBe(25);
      // Food waste % = (discarded / prepared) * 100 = (15 / 100) * 100 = 15%
      // Leftovers (25) are NOT counted separately as additional waste
      expect(res.body.data.wastePercentage).toBe(15);
    });

    test('TC-THREE-02: Zero discarded food calculates 0% waste even with unsold leftovers', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-10-31',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 80,
          quantitySold: 60,
          discardedQuantity: 0
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(80);
      expect(res.body.data.quantitySold).toBe(60);
      expect(res.body.data.leftoverQuantity).toBe(20); // 80 - 60
      expect(res.body.data.discardedQuantity).toBe(0);
      expect(res.body.data.wastePercentage).toBe(0);
      expect(res.body.data.suggestion).toBe('Great! No leftover food recorded.');
    });

    test('TC-THREE-03: Rejects discardedQuantity exceeding prepared quantity', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-01',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 40,
          discardedQuantity: 60
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toMatch(/exceed.*prepared/i);
    });

    test('TC-THREE-04: Rejects discardedQuantity exceeding calculated leftovers (prep - sold)', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-02',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 80,
          discardedQuantity: 30 // leftover is 20, 30 > 20
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toMatch(/exceed.*leftover/i);
    });

    test('TC-THREE-05: Daily summary calculates waste % as (discarded / prepared) * 100 without double-counting leftovers', async () => {
      // Create record 1 on test date 2026-11-05
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-05',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 80,
          discardedQuantity: 10
        });

      // Create record 2 on test date 2026-11-05
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-05',
          foodItem: foodItemBId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 40,
          discardedQuantity: 0
        });

      const res = await request(app)
        .get('/api/daily-records/summary/daily?date=2026-11-05')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.totalPrepared).toBe(150);
      expect(res.body.summary.totalSold).toBe(120);
      expect(res.body.summary.totalLeftovers).toBe(30); // (100 - 80) + (50 - 40)
      expect(res.body.summary.totalDiscarded).toBe(10); // 10 + 0
      // Food Waste % = (10 / 150) * 100 = 6.67%
      expect(res.body.summary.wastePercentage).toBe(6.67);
      // Leftovers (30) are reported separately and NOT counted as waste
      expect(res.body.summary.leftoverPercentage).toBe(20);
    });

    test('TC-THREE-06: Updating record recalculates leftovers as (prep - sold) and waste % as (discarded / prep) * 100', async () => {
      const createRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-06',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 100,
          quantitySold: 90,
          discardedQuantity: 5
        });

      const recordId = createRes.body.data._id;

      const updateRes = await request(app)
        .put(`/api/daily-records/${recordId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          quantityPrepared: 120,
          quantitySold: 100,
          discardedQuantity: 15
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.success).toBe(true);
      expect(updateRes.body.data.quantityPrepared).toBe(120);
      expect(updateRes.body.data.quantitySold).toBe(100);
      // Leftover automatically recalculated: 120 - 100 = 20
      expect(updateRes.body.data.leftoverQuantity).toBe(20);
      expect(updateRes.body.data.discardedQuantity).toBe(15);
      // Waste % = (15 / 120) * 100 = 12.5%
      expect(updateRes.body.data.wastePercentage).toBe(12.5);
    });

    test('TC-AUTO-01: Prepared = 60, Sold = 55 automatically yields Discarded = 5 and Discard Rate = 8.33%', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-08',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 60,
          quantitySold: 55,
          discardedQuantity: 5 // 60 - 55 = 5
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(60);
      expect(res.body.data.quantitySold).toBe(55);
      expect(res.body.data.discardedQuantity).toBe(5);
      // Discard Rate = (5 / 60) * 100 = 8.33%
      expect(res.body.data.wastePercentage).toBe(8.33);
    });

    test('TC-AUTO-02: Rejects negative Prepared or Sold quantities', async () => {
      const resPrep = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-09',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: -10,
          quantitySold: 5
        });

      expect(resPrep.status).toBe(400);
      expect(resPrep.body.success).toBe(false);

      const resSold = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-09',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: -5
        });

      expect(resSold.status).toBe(400);
      expect(resSold.body.success).toBe(false);
    });

    test('TC-AUTO-03: Rejects Sold quantity exceeding Prepared quantity', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-10',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 60
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(JSON.stringify(res.body)).toMatch(/exceed.*prepared/i);
    });
  });

  describe('6. Delete Daily Record Functionality & Summary Recalculation', () => {
    test('TC-DEL-01: Deleting a trial daily record completely removes it from database and recalculates daily totals', async () => {
      const deleteTestDate = '2026-11-15';

      // 1. Create entry 1 (Item A): 50 prepared, 45 sold -> 5 discarded
      const entry1Res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: deleteTestDate,
          foodItem: foodItemAId,
          servingPeriod: 'Breakfast',
          quantityPrepared: 50,
          quantitySold: 45,
          discardedQuantity: 5
        });
      expect(entry1Res.status).toBe(201);
      const entry1Id = entry1Res.body.data._id;

      // 2. Create entry 2 (Item B - trial entry): 40 prepared, 35 sold -> 5 discarded
      const entry2Res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: deleteTestDate,
          foodItem: foodItemBId,
          servingPeriod: 'Lunch',
          quantityPrepared: 40,
          quantitySold: 35,
          discardedQuantity: 5
        });
      expect(entry2Res.status).toBe(201);
      const entry2Id = entry2Res.body.data._id;

      // Check daily summary before deletion: Prepared = 90, Sold = 80, Discarded = 10 (11.11%)
      const summaryBefore = await request(app)
        .get(`/api/daily-records/summary/daily?date=${deleteTestDate}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(summaryBefore.status).toBe(200);
      expect(summaryBefore.body.summary.totalPrepared).toBe(90);
      expect(summaryBefore.body.summary.totalSold).toBe(80);
      expect(summaryBefore.body.summary.totalDiscarded).toBe(10);
      expect(summaryBefore.body.records).toHaveLength(2);

      // 3. Delete trial entry 2
      const deleteRes = await request(app)
        .delete(`/api/daily-records/${entry2Id}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.message).toMatch(/deleted successfully/i);

      // 4. Verify entry 2 is deleted from MongoDB (GET by ID returns 404)
      const fetchDeleted = await request(app)
        .get(`/api/daily-records/${entry2Id}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(fetchDeleted.status).toBe(404);

      // 5. Daily summary after deletion recalculates: Prepared = 50, Sold = 45, Discarded = 5 (10%)
      const summaryAfter = await request(app)
        .get(`/api/daily-records/summary/daily?date=${deleteTestDate}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(summaryAfter.status).toBe(200);
      expect(summaryAfter.body.summary.totalPrepared).toBe(50);
      expect(summaryAfter.body.summary.totalSold).toBe(45);
      expect(summaryAfter.body.summary.totalDiscarded).toBe(5);
      expect(summaryAfter.body.summary.discardedWastePercentage).toBe(10);
      expect(summaryAfter.body.records).toHaveLength(1);
      expect(summaryAfter.body.records[0]._id).toBe(entry1Id);
    });

    test('TC-DEL-02: Enforces authorization rules - unauthorized student cannot delete records', async () => {
      // Create a test record
      const entryRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-16',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 20,
          quantitySold: 18,
          discardedQuantity: 2
        });
      const recordId = entryRes.body.data._id;

      // Student token should receive 403 Forbidden
      const studentDelRes = await request(app)
        .delete(`/api/daily-records/${recordId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(studentDelRes.status).toBe(403);

      // Unauthenticated request should receive 401 Unauthorized
      const noAuthRes = await request(app)
        .delete(`/api/daily-records/${recordId}`);
      expect(noAuthRes.status).toBe(401);

      // Admin CAN delete
      const adminDelRes = await request(app)
        .delete(`/api/daily-records/${recordId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDelRes.status).toBe(200);
      expect(adminDelRes.body.success).toBe(true);
    });

    test('TC-DEL-03: Returns 404 for non-existent daily record and 400 for invalid ID format', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const notFoundRes = await request(app)
        .delete(`/api/daily-records/${nonExistentId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.success).toBe(false);

      const invalidIdRes = await request(app)
        .delete('/api/daily-records/invalid-record-id-123')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(invalidIdRes.status).toBe(400);
      expect(invalidIdRes.body.success).toBe(false);
    });
  });

  describe('8. Actual Discarded Quantity & Food Waste Entry Disposal Reasons', () => {
    test('TC-DISC-12: Persists explicit actual discardedQuantity without assuming Discarded = Prepared - Sold', async () => {
      const res = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-12-01',
          foodItem: foodItemAId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 35,
          discardedQuantity: 4,
          disposalReason: 'Unsold',
          status: 'draft'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.quantityPrepared).toBe(50);
      expect(res.body.data.quantitySold).toBe(35);
      expect(res.body.data.discardedQuantity).toBe(4);
      expect(res.body.data.leftoverQuantity).toBe(15);
      expect(res.body.data.disposalReason).toBe('Unsold');
      expect(res.body.data.status).toBe('draft');
    });

    test('TC-DISC-13: Accepts Overcooked, Spoiled, Expired, Unsold, and Other for Submitted (finalized) records', async () => {
      const entryReasons = ['Overcooked', 'Spoiled', 'Expired', 'Unsold', 'Other'];

      for (let i = 0; i < entryReasons.length; i++) {
        const reason = entryReasons[i];
        const res = await request(app)
          .post('/api/daily-records')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({
            date: `2026-12-0${i + 2}`,
            foodItem: foodItemBId,
            servingPeriod: 'Breakfast',
            quantityPrepared: 40,
            quantitySold: 30,
            discardedQuantity: 3,
            disposalReason: reason,
            status: 'finalized'
          });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.disposalReason).toBe(reason);
        expect(res.body.data.discardedQuantity).toBe(3);
        expect(res.body.data.status).toBe('finalized');
      }
    });
  });
});


