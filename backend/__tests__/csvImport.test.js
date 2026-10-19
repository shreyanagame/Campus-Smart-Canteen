const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');

describe('CSV Data Import Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});

    // Register admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'CSV Admin',
        email: 'admin_csv@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // Create staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'CSV Staff',
        email: 'staff_csv@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    // Login staff
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_csv@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // Register student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'CSV Student',
        email: 'student_csv@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;

    // Pre-create food items in catalog
    await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Veg Thali',
        category: 'Lunch',
        price: 80
      });

    await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Masala Dosa',
        category: 'Breakfast',
        price: 50
      });
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Authorization & File Validation', () => {
    test('TC-CSV-01: Student cannot upload CSV records', async () => {
      const csvContent = 'Date,FoodItem,QuantityPrepared,QuantitySold\n2026-10-10,Veg Thali,50,45';
      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${studentToken}`)
        .attach('file', Buffer.from(csvContent), 'test.csv');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-CSV-02: Reject upload when no file is attached', async () => {
      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('No CSV file uploaded');
    });

    test('TC-CSV-03: Reject non-CSV file types', async () => {
      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from('console.log("hello")'), 'script.js');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid file type');
    });
  });

  describe('2. Valid CSV Processing & Safe Insertion', () => {
    test('TC-CSV-04: Staff successfully imports valid CSV rows', async () => {
      const validCsv = [
        'Date,FoodItem,QuantityPrepared,QuantitySold,LeftoverQuantity,DiscardedQuantity,ConfirmedPreorders,Notes',
        '2026-10-10,Veg Thali,100,85,15,8,10,Saturday regular service',
        '2026-10-10,Masala Dosa,60,60,0,0,5,Breakfast full stockout'
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(validCsv), 'records_batch_1.csv');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.successfulRows).toBe(2);
      expect(res.body.summary.failedRows).toBe(0);
      expect(res.body.errors.length).toBe(0);

      // Verify that records were actually inserted in database
      const count = await DailyRecord.countDocuments({
        date: new Date('2026-10-10T00:00:00.000Z')
      });
      expect(count).toBe(2);
    });
  });

  describe('3. Row-Level Validations & Error Reporting', () => {
    test('TC-CSV-05: Reject row with unknown food item', async () => {
      const csvData = [
        'Date,FoodItem,QuantityPrepared,QuantitySold',
        '2026-10-11,Nonexistent Burger,50,40'
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(csvData), 'bad_item.csv');

      expect(res.status).toBe(400);
      expect(res.body.summary.failedRows).toBe(1);
      expect(res.body.errors[0].reason).toContain('does not exist in the food catalog');
    });

    test('TC-CSV-06: Reject row with sold quantity exceeding prepared quantity', async () => {
      const csvData = [
        'Date,FoodItem,QuantityPrepared,QuantitySold',
        '2026-10-11,Veg Thali,50,65'
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(csvData), 'sold_gt_prep.csv');

      expect(res.status).toBe(400);
      expect(res.body.summary.failedRows).toBe(1);
      expect(res.body.errors[0].reason).toContain('cannot exceed quantity prepared');
    });

    test('TC-CSV-07: Reject row with inconsistent leftover quantity', async () => {
      const csvData = [
        'Date,FoodItem,QuantityPrepared,QuantitySold,LeftoverQuantity',
        '2026-10-11,Veg Thali,100,80,25' // 100 - 80 = 20, but 25 provided
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(csvData), 'inconsistent_leftovers.csv');

      expect(res.status).toBe(400);
      expect(res.body.summary.failedRows).toBe(1);
      expect(res.body.errors[0].reason).toContain('Inconsistent leftover quantity');
    });

    test('TC-CSV-08: Reject row with discarded quantity exceeding leftovers', async () => {
      const csvData = [
        'Date,FoodItem,QuantityPrepared,QuantitySold,LeftoverQuantity,DiscardedQuantity',
        '2026-10-11,Veg Thali,100,90,10,15' // Leftovers = 10, but discarded = 15!
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(csvData), 'discarded_gt_leftover.csv');

      expect(res.status).toBe(400);
      expect(res.body.summary.failedRows).toBe(1);
      expect(res.body.errors[0].reason).toContain('cannot exceed leftover quantity');
    });

    test('TC-CSV-09: Prevent duplicate records in database and within CSV batch', async () => {
      // Veg Thali on 2026-10-10 already exists from TC-CSV-04
      // Row 2 is valid
      // Row 3 is an in-batch duplicate of Row 2
      const mixedCsv = [
        'Date,FoodItem,QuantityPrepared,QuantitySold',
        '2026-10-10,Veg Thali,100,80', // Already in DB
        '2026-10-12,Veg Thali,110,95', // Valid new row
        '2026-10-12,Veg Thali,115,100' // Duplicate in same batch
      ].join('\n');

      const res = await request(app)
        .post('/api/daily-records/import-csv')
        .set('Authorization', `Bearer ${staffToken}`)
        .attach('file', Buffer.from(mixedCsv), 'mixed_duplicates.csv');

      expect(res.status).toBe(200);
      expect(res.body.summary.successfulRows).toBe(1); // Row 2 inserted
      expect(res.body.summary.failedRows).toBe(2); // Rows 1 and 3 rejected
      expect(res.body.errors[0].reason).toContain('already exists in the database');
      expect(res.body.errors[1].reason).toContain('Duplicate row in CSV');
    });
  });
});
