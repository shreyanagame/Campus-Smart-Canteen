const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const Order = require('../src/models/Order');

describe('Meal Pre-Orders Module (Student Pre-Order Persistence)', () => {
  let adminToken;
  let staffToken;
  let student1Token;
  let student1Id;
  let student2Token;
  let student2Id;
  let availableItemId;
  let unavailableItemId;
  let createdOrder1Id;
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await Order.deleteMany({});

    // 1. Initial admin bootstrap
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Admin PreOrder',
        email: 'admin_order@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // 2. Admin creates staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Chef Staff',
        email: 'staff_order@campus.edu',
        password: 'Password123',
        role: 'staff'
      });
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_order@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // 3. Register Student 1
    const s1Res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice Student',
        email: 'alice_order@campus.edu',
        password: 'Password123',
        role: 'student'
      });
    student1Token = s1Res.body.token;
    student1Id = s1Res.body.user.id;

    // 4. Register Student 2
    const s2Res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Bob Student',
        email: 'bob_order@campus.edu',
        password: 'Password123',
        role: 'student'
      });
    student2Token = s2Res.body.token;
    student2Id = s2Res.body.user.id;

    // 5. Create available food item
    const item1 = await FoodItem.create({
      name: 'Paneer Butter Masala',
      category: 'Lunch',
      price: 120,
      portionUnit: 'plate',
      isAvailable: true
    });
    availableItemId = item1._id.toString();

    // 6. Create unavailable food item
    const item2 = await FoodItem.create({
      name: 'Special Mango Shake',
      category: 'Beverages',
      price: 60,
      portionUnit: 'glass',
      isAvailable: false
    });
    unavailableItemId = item2._id.toString();
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await Order.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Pre-Order Creation (/api/orders)', () => {
    test('TC-ORDER-01: Authenticated student can place pre-order for available item', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: availableItemId,
          quantity: 2,
          pickupDate: tomorrowStr,
          notes: 'Less spicy please'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.order).toBeDefined();
      expect(res.body.order.quantity).toBe(2);
      expect(res.body.order.unitPrice).toBe(120);
      expect(res.body.order.totalAmount).toBe(240);
      expect(res.body.order.couponCode).toMatch(/^CANTEEN-[A-F0-9]+$/);
      expect(res.body.order.status).toBe('confirmed');
      expect(res.body.order.foodItem.name).toBe('Paneer Butter Masala');

      createdOrder1Id = res.body.order._id;
    });

    test('TC-ORDER-02: Reject order creation without authentication token', async () => {
      const res = await request(app)
        .post('/api/orders')
        .send({
          foodItemId: availableItemId,
          quantity: 1
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('TC-ORDER-03: Reject order for out-of-stock / unavailable food items', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: unavailableItemId,
          quantity: 1
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('unavailable');
    });

    test('TC-ORDER-04: Reject invalid inputs (non-existent item, zero or negative quantity)', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res1 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: nonExistentId.toString(),
          quantity: 1
        });

      expect(res1.status).toBe(404);
      expect(res1.body.success).toBe(false);

      const res2 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: availableItemId,
          quantity: 0
        });

      expect(res2.status).toBe(400);
      expect(res2.body.success).toBe(false);
    });
  });

  describe('2. Order Retrieval & Authorization Isolation', () => {
    test('TC-ORDER-05: Student can retrieve their own pre-orders', async () => {
      const res = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.orders)).toBe(true);
      expect(res.body.orders.length).toBeGreaterThanOrEqual(1);
      expect(res.body.orders[0]._id.toString()).toBe(createdOrder1Id);
    });

    test('TC-ORDER-06: Student 2 has zero orders initially and cannot see Student 1 orders in list', async () => {
      const res = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${student2Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.orders.length).toBe(0);
    });

    test('TC-ORDER-07: Student 2 cannot access Student 1 order by ID (403 Forbidden)', async () => {
      const res = await request(app)
        .get(`/api/orders/${createdOrder1Id}`)
        .set('Authorization', `Bearer ${student2Token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-ORDER-08: Owner student and Staff/Admin can view order by ID', async () => {
      const ownerRes = await request(app)
        .get(`/api/orders/${createdOrder1Id}`)
        .set('Authorization', `Bearer ${student1Token}`);

      expect(ownerRes.status).toBe(200);
      expect(ownerRes.body.order._id.toString()).toBe(createdOrder1Id);

      const staffRes = await request(app)
        .get(`/api/orders/${createdOrder1Id}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(staffRes.status).toBe(200);
      expect(staffRes.body.order._id.toString()).toBe(createdOrder1Id);
    });
  });

  describe('3. Order Cancellation & Food Preparation Calculations (Requirement 8)', () => {
    test('TC-ORDER-09: Student 2 cannot cancel Student 1 order (403 Forbidden)', async () => {
      const res = await request(app)
        .put(`/api/orders/${createdOrder1Id}/cancel`)
        .set('Authorization', `Bearer ${student2Token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-ORDER-10: Active pre-orders count reflects confirmed orders', async () => {
      // Prior to cancellation, Order 1 has 2 portions for tomorrow
      const activeCount = await Order.getActivePreordersCount(availableItemId, tomorrowStr);
      expect(activeCount).toBe(2);
    });

    test('TC-ORDER-11: Owner student can cancel their confirmed pre-order', async () => {
      const res = await request(app)
        .put(`/api/orders/${createdOrder1Id}/cancel`)
        .set('Authorization', `Bearer ${student1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.order.status).toBe('cancelled');
    });

    test('TC-ORDER-12: Cancelled orders are excluded from active pre-orders count (Requirement 8)', async () => {
      // After cancellation, Order.getActivePreordersCount must return 0
      const activeCount = await Order.getActivePreordersCount(availableItemId, tomorrowStr);
      expect(activeCount).toBe(0);
    });

    test('TC-ORDER-13: Reject cancelling an already cancelled order', async () => {
      const res = await request(app)
        .put(`/api/orders/${createdOrder1Id}/cancel`)
        .set('Authorization', `Bearer ${student1Token}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already cancelled');
    });

    test('TC-ORDER-14: Staff and Admin can view active pre-orders summary, Student cannot', async () => {
      // Create a fresh active order for Student 2
      await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student2Token}`)
        .send({
          foodItemId: availableItemId,
          quantity: 3,
          pickupDate: tomorrowStr
        });

      // Staff query
      const staffRes = await request(app)
        .get(`/api/orders/summary?date=${tomorrowStr}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(staffRes.status).toBe(200);
      expect(staffRes.body.success).toBe(true);
      expect(staffRes.body.totalPortionsDemanded).toBe(3);
      expect(staffRes.body.totalActiveOrders).toBe(1);

      // Student attempt should be rejected with 403 Forbidden
      const studentRes = await request(app)
        .get(`/api/orders/summary?date=${tomorrowStr}`)
        .set('Authorization', `Bearer ${student1Token}`);

      expect(studentRes.status).toBe(403);
      expect(studentRes.body.success).toBe(false);
    });
  });
});
