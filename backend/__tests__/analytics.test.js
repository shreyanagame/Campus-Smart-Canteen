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

  describe('4. Recurring High-Waste Detection & Demand-Based Preparation Suggestions', () => {
    let recurringItem;

    beforeAll(async () => {
      // Create an item that will experience recurring high waste across 3 days
      const itemRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Schezwan Fried Rice',
          category: 'Lunch',
          price: 110,
          portionUnit: 'plate'
        });
      recurringItem = itemRes.body.data;

      // Seed 3 days of records: Prep = 100, Sold = 75 (Demand = 75), Discarded = 25 (25% waste)
      const testDays = ['2026-10-05', '2026-10-06', '2026-10-07'];
      for (const d of testDays) {
        await request(app)
          .post('/api/daily-records')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({
            date: d,
            foodItem: recurringItem._id,
            servingPeriod: 'Lunch',
            quantityPrepared: 100,
            quantitySold: 75,
            leftoverQuantity: 25,
            discardedQuantity: 25,
            retainedQuantity: 0,
            disposalReason: 'Over-prepared Batch',
            status: 'finalized'
          });
      }
    });

    test('TC-ANL-08: Detects recurring high-waste food item and provides reduction suggestion based on actual demand', async () => {
      const res = await request(app)
        .get('/api/analytics/item-accountability?days=30')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const target = res.body.data.find((i) => i.foodItemId === recurringItem._id);
      expect(target).toBeDefined();

      // Verified sufficiency
      expect(target.recordCount).toBe(3);
      expect(target.isDataSufficient).toBe(true);
      expect(target.highWasteDaysCount).toBe(3);

      // Verified metrics
      expect(target.discardedWasteRate).toBe(25.0);
      expect(target.accountabilityStatus).toBe('HIGH_WASTE');
      expect(target.averageDailyDemand).toBe(75);
      expect(target.averageDailyPrepared).toBe(100);
      expect(target.averageDailyDiscarded).toBe(25);

      // Verified rule-based preparation reduction calculations
      expect(target.suggestedPreparationCap).toBe(79); // 75 * 1.05 = ~79 portions
      expect(target.suggestedReductionPortions).toBe(21); // 100 - 79 = 21 portions
      expect(target.suggestedReductionPercentage).toBe(21); // 21% reduction

      // Concrete recommendation mentions actual demand and suggested reduction
      expect(target.recommendation).toContain('Consistently overprepared');
      expect(target.recommendation).toContain('Actual daily demand averages 75 portions vs 100 prepared');
      expect(target.recommendation).toContain('reducing preparation quantity by 21 portions (~21%)');
      expect(target.recommendation).toContain('cap daily preparation at 79 portions');
    });

    test('TC-ANL-09: Safely handles insufficient historical data (<3 days) and withholds speculative suggestions', async () => {
      const res = await request(app)
        .get('/api/analytics/item-accountability?days=30')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);

      // Masala Dosa has only 1 record (seeded in beforeAll)
      const dosaItem = res.body.data.find((i) => i.foodItemName === 'Masala Dosa');
      expect(dosaItem).toBeDefined();
      expect(dosaItem.recordCount).toBe(1);
      expect(dosaItem.isDataSufficient).toBe(false);
      expect(dosaItem.accountabilityStatus).toBe('INSUFFICIENT_DATA');
      expect(dosaItem.recommendation).toContain('Insufficient historical data (1/3 records)');
    });

    test('TC-ANL-10: Weekly scorecard tracks and compares previous vs current weekly waste percentages and reports observed improvement', async () => {
      // Comparison across 2026-10-08:
      // Current 7 days (2026-10-02 to 2026-10-08): has Fried Rice (3 days * 25 discarded) + Thali (8 discarded)
      // Previous 7 days (2026-09-25 to 2026-10-01): has Day 1 Thali (12 discarded) + Dosa (0 discarded)
      const res = await request(app)
        .get('/api/analytics/weekly-scorecard?referenceDate=2026-10-08')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const sc = res.body.scorecard;
      expect(sc.isComparable).toBe(true);
      expect(sc).toHaveProperty('previousWastePercentage');
      expect(sc).toHaveProperty('currentWastePercentage');
      expect(sc).toHaveProperty('rateDifference');
      expect(sc).toHaveProperty('observedTrend');
      expect(typeof sc.previousWastePercentage).toBe('number');
      expect(typeof sc.currentWastePercentage).toBe('number');
      // Verifies non-causal observed reporting language
      expect(sc.message).toMatch(/(reduction|increase|unchanged)/i);
    });
  });

  describe('5. Date/Meal-Period Filters, Previous Period Comparison, Alerts & Suggestions', () => {
    let snacksItemId;

    beforeAll(async () => {
      const sRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Filter Snacks Samosa',
          category: 'Snacks',
          servingPeriod: 'Snacks',
          price: 20
        });
      snacksItemId = sRes.body.data._id;

      // Previous period: 2026-11-01 & 2026-11-02 -> Prepared 100 each (200 total), Sold 70 each (140), Discarded 20 each (40 => 20.0%)
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-01',
          foodItem: snacksItemId,
          servingPeriod: 'Snacks',
          quantityPrepared: 100,
          quantitySold: 70,
          discardedQuantity: 20
        });
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-02',
          foodItem: snacksItemId,
          servingPeriod: 'Snacks',
          quantityPrepared: 100,
          quantitySold: 70,
          discardedQuantity: 20
        });

      // Current equivalent 2-day period: 2026-11-03 & 2026-11-04 -> Prepared 100 each (200 total), Sold 80 each (160), Discarded 10 each (20 => 10.0%)
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-03',
          foodItem: snacksItemId,
          servingPeriod: 'Snacks',
          quantityPrepared: 100,
          quantitySold: 80,
          discardedQuantity: 10
        });
      await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: '2026-11-04',
          foodItem: snacksItemId,
          servingPeriod: 'Snacks',
          quantityPrepared: 100,
          quantitySold: 80,
          discardedQuantity: 10
        });
    });

    test('TC-ANL-11: Overview filters by date range & servingPeriod and compares against previous equivalent period', async () => {
      const res = await request(app)
        .get('/api/analytics/overview?startDate=2026-11-03&endDate=2026-11-04&servingPeriod=Snacks')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.summary.totalPrepared).toBe(200);
      expect(res.body.summary.totalSold).toBe(160);
      // Actual discarded is 20 (NOT unsold 40!)
      expect(res.body.summary.totalDiscarded).toBe(20);
      expect(res.body.summary.actualDiscardedWasteRate).toBe(10);
      // Financial estimate uses actual discarded (20 * ₹20 = ₹400, NOT unsold 40 * ₹20)
      expect(res.body.summary.estimatedDiscardedWasteCost).toBe(400);

      const cmp = res.body.previousPeriodComparison;
      expect(cmp.hasPreviousData).toBe(true);
      expect(cmp.previousPeriod.wastePercentage).toBe(20);
      expect(cmp.currentPeriod.wastePercentage).toBe(10);
      expect(cmp.rateDelta).toBe(-10);
      expect(cmp.direction).toBe('decreased');
    });

    test('TC-ANL-12: Item-wise analytics respects servingPeriod, flags repeated high waste, and provides rule-based prep suggestion', async () => {
      const res = await request(app)
        .get('/api/analytics/item-wise?startDate=2026-11-01&endDate=2026-11-04&servingPeriod=Snacks&threshold=15')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.count).toBe(1);

      const item = res.body.data[0];
      expect(item.foodItem.name).toBe('Filter Snacks Samosa');
      expect(item.totalPrepared).toBe(400);
      expect(item.totalSold).toBe(300);
      // Actual discarded = 20 + 20 + 10 + 10 = 60 (unsold = 100)
      expect(item.totalDiscarded).toBe(60);
      expect(item.wastePercentage).toBe(15);
      expect(item.estimatedDiscardedWasteCost).toBe(1200); // 60 * 20
      expect(item.isHighWaste).toBe(true);
      // 2 sessions (Nov 1 & Nov 2) met/exceeded 15% threshold
      expect(item.highWasteDaysCount).toBe(2);
      expect(item.isRepeatedHighWaste).toBe(true);
      // Avg sold = 75 -> +5% buffer = 79 portions
      expect(item.avgPrepared).toBe(100);
      expect(item.avgSold).toBe(75);
      expect(item.suggestedPrepQuantity).toBe(79);
    });

    test('TC-ANL-13: Trends endpoint filters accurately by servingPeriod and date range', async () => {
      const res = await request(app)
        .get('/api/analytics/trends?interval=daily&startDate=2026-11-01&endDate=2026-11-04&servingPeriod=Snacks')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(4);
      expect(res.body.data[0].totalDiscarded).toBe(20);
      expect(res.body.data[3].totalDiscarded).toBe(10);
    });
  });
});

