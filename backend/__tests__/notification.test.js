const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const Order = require('../src/models/Order');
const DailyRecord = require('../src/models/DailyRecord');
const Notification = require('../src/models/Notification');
const {
  runDailySummaryJob,
  initScheduledDailySummary,
  _resetForTesting
} = require('../src/jobs/scheduledDailySummary');

describe('Automated In-App Notification System Module', () => {
  let adminToken;
  let adminId;
  let staffToken;
  let staffId;
  let studentToken;
  let facultyToken;
  let itemAvailableId;
  let itemUnavailableId;
  let itemZeroPrepId;

  const todayStr = new Date().toISOString().split('T')[0];

  beforeAll(async () => {
    jest.useFakeTimers({
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout'
      ]
    });
    jest.setSystemTime(new Date(`${todayStr}T01:00:00.000Z`)); // 06:30:00 AM IST
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await Order.deleteMany({});
    await DailyRecord.deleteMany({});
    await Notification.deleteMany({});
    await Notification.syncIndexes();

    // 1. Bootstrap Admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Notif Admin',
        email: 'admin_notif@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;
    adminId = adminRes.body.user.id;

    // 2. Create Staff
    const staffCreateRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Notif Chef Staff',
        email: 'staff_notif@campus.edu',
        password: 'Password123',
        role: 'staff'
      });
    staffId = staffCreateRes.body.user.id;

    const staffLoginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_notif@campus.edu',
        password: 'Password123'
      });
    staffToken = staffLoginRes.body.token;

    // 3. Register Student
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Notif Student',
        email: 'student_notif@campus.edu',
        password: 'Password123',
        role: 'student'
      });
    studentToken = studentRes.body.token;

    // 4. Register Faculty
    const facultyRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Notif Faculty',
        email: 'faculty_notif@campus.edu',
        password: 'Password123',
        role: 'faculty'
      });
    facultyToken = facultyRes.body.token;

    // 5. Create Food Items
    const availRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Veg Biryani',
        category: 'Lunch',
        servingPeriod: 'Lunch',
        price: 90,
        portionUnit: 'plate',
        isAvailable: true
      });
    itemAvailableId = availRes.body.data._id;

    const zeroPrepRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Poha Bowl',
        category: 'Breakfast',
        servingPeriod: 'Breakfast',
        price: 30,
        portionUnit: 'bowl',
        isAvailable: true
      });
    itemZeroPrepId = zeroPrepRes.body.data._id;

    const unavailRes = await request(app)
      .post('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Seasonal Dessert',
        category: 'Dessert',
        servingPeriod: 'Snacks',
        price: 50,
        portionUnit: 'cup',
        isAvailable: false
      });
    itemUnavailableId = unavailRes.body.data._id;
  });

  afterAll(async () => {
    jest.useRealTimers();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await Order.deleteMany({});
    await DailyRecord.deleteMany({});
    await Notification.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Role-Based Access Control & Validation', () => {
    test('TC-NOTIF-01: Unauthenticated request is rejected (401)', async () => {
      const res = await request(app).get('/api/notifications');
      expect(res.status).toBe(401);
    });

    test('TC-NOTIF-02: Student cannot access notifications or unread count (403)', async () => {
      const listRes = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(listRes.status).toBe(403);

      const countRes = await request(app)
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(countRes.status).toBe(403);

      const readAllRes = await request(app)
        .put('/api/notifications/read-all')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(readAllRes.status).toBe(403);
    });

    test('TC-NOTIF-03: Faculty cannot access Staff/Admin notifications (403)', async () => {
      const res = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${facultyToken}`);
      expect(res.status).toBe(403);
    });

    test('TC-NOTIF-04: Rejects invalid notification ID or invalid query params (400)', async () => {
      const badIdRes = await request(app)
        .put('/api/notifications/not-a-mongo-id/read')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.success).toBe(false);

      const badQueryRes = await request(app)
        .get('/api/notifications?type=invalid_type')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(badQueryRes.status).toBe(400);
    });
  });

  describe('2. Automated Notification A: New Order Notification', () => {
    test('TC-NOTIF-05: Student placing valid order notifies Staff (and not Admin)', async () => {
      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          foodItemId: itemAvailableId,
          quantity: 2,
          pickupDate: todayStr
        });
      expect(orderRes.status).toBe(201);

      const staffNotifs = await request(app)
        .get('/api/notifications?type=new_order')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffNotifs.status).toBe(200);
      expect(staffNotifs.body.data.length).toBe(1);
      expect(staffNotifs.body.data[0].title).toContain('Veg Biryani');
      expect(staffNotifs.body.data[0].message).toContain('Notif Student');
      expect(staffNotifs.body.data[0].message).toContain('2 × Veg Biryani');
      expect(staffNotifs.body.data[0].role).toBe('staff');
      expect(staffNotifs.body.data[0].isRead).toBe(false);

      const adminNotifs = await request(app)
        .get('/api/notifications?type=new_order')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminNotifs.body.data.length).toBe(0);
    });

    test('TC-NOTIF-06: Faculty placing valid order notifies Staff', async () => {
      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({
          foodItemId: itemAvailableId,
          quantity: 1,
          pickupDate: todayStr
        });
      expect(orderRes.status).toBe(201);

      const staffNotifs = await request(app)
        .get('/api/notifications?type=new_order')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffNotifs.body.data.length).toBe(2);
    });

    test('TC-NOTIF-07: Failed order (unavailable food item) does NOT create notification', async () => {
      const failRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          foodItemId: itemUnavailableId,
          quantity: 1,
          pickupDate: todayStr
        });
      expect(failRes.status).toBe(400);

      const staffNotifs = await request(app)
        .get('/api/notifications?type=new_order')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffNotifs.body.data.length).toBe(2);
    });
  });

  describe('3. Automated Notification B & C: Low Availability & High Waste Alerts', () => {
    let lowStockRecordId;

    test('TC-NOTIF-08: DailyRecord with remaining <= threshold triggers Low Availability for Staff and Admin without duplicates', async () => {
      // Prepared 50, Sold 46 -> Remaining = 4 (<= default 5), Waste = 8% (< default 20%)
      const recRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: todayStr,
          foodItem: itemAvailableId,
          servingPeriod: 'Lunch',
          quantityPrepared: 50,
          quantitySold: 46
        });
      expect(recRes.status).toBe(201);
      lowStockRecordId = recRes.body.data._id;

      const staffLow = await request(app)
        .get('/api/notifications?type=low_availability')
        .set('Authorization', `Bearer ${staffToken}`);
      const adminLow = await request(app)
        .get('/api/notifications?type=low_availability')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(staffLow.body.data.length).toBe(1);
      expect(adminLow.body.data.length).toBe(1);
      expect(staffLow.body.data[0].message).toContain('4 portion(s) remaining');

      // High waste should NOT trigger (8% < 20%)
      const adminWaste = await request(app)
        .get('/api/notifications?type=high_waste')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminWaste.body.data.length).toBe(0);

      // Update the same record to remaining = 2 (still <= 5): must NOT duplicate low_availability
      const updRes = await request(app)
        .put(`/api/daily-records/${lowStockRecordId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          quantityPrepared: 50,
          quantitySold: 48,
          discardedQuantity: 2
        });
      expect(updRes.status).toBe(200);

      const staffLowAfter = await request(app)
        .get('/api/notifications?type=low_availability')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffLowAfter.body.data.length).toBe(1);
    });

    test('TC-NOTIF-09: DailyRecord with waste >= 20% notifies Admin without duplicates for same item and date', async () => {
      // Prepared 100, Sold 60 -> Discarded = 40 (40% >= 20%), Remaining = 40 (> 5 so no low availability)
      const recRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: todayStr,
          foodItem: itemUnavailableId,
          servingPeriod: 'Snacks',
          quantityPrepared: 100,
          quantitySold: 60
        });
      expect(recRes.status).toBe(201);

      const adminWaste = await request(app)
        .get('/api/notifications?type=high_waste')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminWaste.body.data.length).toBe(1);
      expect(adminWaste.body.data[0].title).toContain('Seasonal Dessert');
      expect(adminWaste.body.data[0].message).toContain('40%');

      // Staff should NOT receive high_waste alerts (Admin-only per spec)
      const staffWaste = await request(app)
        .get('/api/notifications?type=high_waste')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffWaste.body.data.length).toBe(0);

      // Saving another serving period for the same food item & date with high waste must NOT duplicate for same item & date
      const recRes2 = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: todayStr,
          foodItem: itemUnavailableId,
          servingPeriod: 'Dinner',
          quantityPrepared: 50,
          quantitySold: 25
        });
      expect(recRes2.status).toBe(201);

      const adminWasteAfter = await request(app)
        .get('/api/notifications?type=high_waste')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminWasteAfter.body.data.length).toBe(1);
    });

    test('TC-NOTIF-10: Prepared quantity equal to 0 is handled safely without division by zero or false alerts', async () => {
      const zeroRes = await request(app)
        .post('/api/daily-records')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          date: todayStr,
          foodItem: itemZeroPrepId,
          servingPeriod: 'Breakfast',
          quantityPrepared: 0,
          quantitySold: 0
        });
      expect(zeroRes.status).toBe(201);

      // Counts for low_availability and high_waste remain unchanged
      const adminLow = await request(app)
        .get('/api/notifications?type=low_availability')
        .set('Authorization', `Bearer ${adminToken}`);
      const adminWaste = await request(app)
        .get('/api/notifications?type=high_waste')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminLow.body.data.length).toBe(1);
      expect(adminWaste.body.data.length).toBe(1);
    });
  });

  describe('4. Automated Notification D: Daily Sales & Waste Summary', () => {
    test('TC-NOTIF-11: Daily summary generates 1 Admin notification with accurate metrics and prevents duplicates for same date', async () => {
      const jobRes1 = await runDailySummaryJob(new Date());
      expect(jobRes1.success).toBe(true);
      expect(jobRes1.createdCount).toBe(1);

      // Re-running for same date must not create duplicate summary
      const jobRes2 = await runDailySummaryJob(new Date());
      expect(jobRes2.success).toBe(true);
      expect(jobRes2.createdCount).toBe(0);

      const adminSummary = await request(app)
        .get('/api/notifications?type=daily_summary')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminSummary.body.data.length).toBe(1);

      const notif = adminSummary.body.data[0];
      expect(notif.message).toContain('Orders: 2');
      expect(notif.message).toContain('Prepared: 200');
      expect(notif.message).toContain('Sold: 133');
      expect(notif.message).toContain('Discarded: 67');
      expect(notif.message).toContain('Waste: 33.5%');

      // Staff should not receive admin-only daily summary
      const staffSummary = await request(app)
        .get('/api/notifications?type=daily_summary')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffSummary.body.data.length).toBe(0);
    });

    test('TC-NOTIF-12: Scheduled daily summary cron respects opt-out and singleton guard', () => {
      _resetForTesting();
      process.env.ENABLE_SCHEDULED_DAILY_SUMMARY = 'false';
      expect(initScheduledDailySummary()).toBeNull();
      delete process.env.ENABLE_SCHEDULED_DAILY_SUMMARY;

      const task = initScheduledDailySummary();
      expect(task).not.toBeNull();
      expect(initScheduledDailySummary()).toBeNull();
      if (task) task.stop();
      _resetForTesting();
    });
  });

  describe('5. Unread Count, Ownership Isolation, Mark Read & Delete APIs', () => {
    test('TC-NOTIF-13: User cannot read/mark/delete notifications belonging to another user (403)', async () => {
      const adminList = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${adminToken}`);
      const adminNotifId = adminList.body.data[0]._id;

      // Staff attempts to mark Admin's notification as read -> 403
      const markRes = await request(app)
        .put(`/api/notifications/${adminNotifId}/read`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(markRes.status).toBe(403);

      // Staff attempts to delete Admin's notification -> 403
      const delRes = await request(app)
        .delete(`/api/notifications/${adminNotifId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(delRes.status).toBe(403);
    });

    test('TC-NOTIF-14: Unread count, mark single read, mark all read, and delete work accurately', async () => {
      // Staff currently has 3 unread (2 new_order + 1 low_availability)
      const countBefore = await request(app)
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(countBefore.status).toBe(200);
      expect(countBefore.body.unreadCount).toBe(3);

      const staffList = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${staffToken}`);
      const firstId = staffList.body.data[0]._id;

      // Mark one as read
      const markOne = await request(app)
        .put(`/api/notifications/${firstId}/read`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(markOne.status).toBe(200);
      expect(markOne.body.data.isRead).toBe(true);

      const countMid = await request(app)
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(countMid.body.unreadCount).toBe(2);

      // Mark all as read
      const markAll = await request(app)
        .put('/api/notifications/read-all')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(markAll.status).toBe(200);
      expect(markAll.body.modifiedCount).toBe(2);

      const countAfter = await request(app)
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(countAfter.body.unreadCount).toBe(0);

      // Delete one notification
      const delRes = await request(app)
        .delete(`/api/notifications/${firstId}`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(delRes.status).toBe(200);

      const staffListAfter = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffListAfter.body.count).toBe(2);
    });
  });
});
