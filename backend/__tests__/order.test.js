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
  const baseDateStr = new Date().toISOString().split('T')[0];
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const DATE_ONLY_FAKE_TIMERS = {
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
  };

  beforeAll(async () => {
    jest.useFakeTimers(DATE_ONLY_FAKE_TIMERS);
    jest.setSystemTime(new Date(`${baseDateStr}T01:00:00.000Z`)); // 06:30:00 AM IST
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
    jest.useRealTimers();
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

  describe('4. Staff Order Management & Status Workflow (/api/orders)', () => {
    let facultyToken;
    let facultyOrderId;
    let pendingOrderId;

    beforeAll(async () => {
      // Register a Faculty user and place a faculty order
      const facRes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Prof. Order Test',
          email: 'faculty_order@campus.edu',
          password: 'Password123',
          role: 'faculty'
        });
      facultyToken = facRes.body.token;

      const facOrderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({
          foodItemId: availableItemId,
          quantity: 1,
          pickupDate: tomorrowStr
        });
      facultyOrderId = facOrderRes.body.order._id;

      // Seed a legacy/pending order directly in MongoDB to test Pending -> Confirmed -> Completed
      const pendingOrder = await Order.create({
        user: student1Id,
        foodItem: availableItemId,
        quantity: 2,
        unitPrice: 120,
        totalAmount: 240,
        couponCode: 'CANTEEN-PEND01',
        pickupDate: tomorrowStr,
        status: 'pending'
      });
      pendingOrderId = pendingOrder._id.toString();
    });

    test('TC-ORDER-15: Student and Faculty are forbidden from viewing all orders (403)', async () => {
      const sRes = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`);
      expect(sRes.status).toBe(403);

      const fRes = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${facultyToken}`);
      expect(fRes.status).toBe(403);
    });

    test('TC-ORDER-16: Staff can view all Student and Faculty orders including cancelled orders', async () => {
      const res = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.orders)).toBe(true);
      const ids = res.body.orders.map((o) => o._id.toString());
      expect(ids).toContain(createdOrder1Id); // cancelled student order preserved
      expect(ids).toContain(facultyOrderId);  // faculty order
      expect(ids).toContain(pendingOrderId);  // pending student order

      const facultyOrder = res.body.orders.find((o) => o._id.toString() === facultyOrderId);
      expect(facultyOrder.user.email).toBe('faculty_order@campus.edu');
      expect(facultyOrder.user.role).toBe('faculty');
      expect(facultyOrder.foodItem.name).toBe('Paneer Butter Masala');
    });

    test('TC-ORDER-17: Staff can filter orders by status (pending, confirmed, cancelled)', async () => {
      const pendingRes = await request(app)
        .get('/api/orders?status=pending')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(pendingRes.status).toBe(200);
      expect(pendingRes.body.orders.every((o) => o.status === 'pending')).toBe(true);

      const cancelledRes = await request(app)
        .get('/api/orders?status=cancelled')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(cancelledRes.status).toBe(200);
      expect(cancelledRes.body.orders.some((o) => o._id.toString() === createdOrder1Id)).toBe(true);
    });

    test('TC-ORDER-18: Student and Faculty cannot update order status (403)', async () => {
      const sRes = await request(app)
        .put(`/api/orders/${pendingOrderId}/status`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ status: 'confirmed' });
      expect(sRes.status).toBe(403);

      const fRes = await request(app)
        .put(`/api/orders/${facultyOrderId}/status`)
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({ status: 'completed' });
      expect(fRes.status).toBe(403);
    });

    test('TC-ORDER-19: Staff can advance Pending -> Confirmed -> Completed and changes persist in MongoDB & student history', async () => {
      // Pending -> Confirmed
      const confirmRes = await request(app)
        .put(`/api/orders/${pendingOrderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'confirmed' });
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.order.status).toBe('confirmed');

      // Confirmed -> Completed
      const completeRes = await request(app)
        .put(`/api/orders/${pendingOrderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.order.status).toBe('completed');

      // Verify persisted in Student's my-orders history
      const myOrdersRes = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${student1Token}`);
      const updated = myOrdersRes.body.orders.find((o) => o._id.toString() === pendingOrderId);
      expect(updated.status).toBe('completed');
    });

    test('TC-ORDER-20: Cancelled and Completed orders cannot be modified via status endpoint (400)', async () => {
      const modCancelled = await request(app)
        .put(`/api/orders/${createdOrder1Id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'confirmed' });
      expect(modCancelled.status).toBe(400);

      const modCompleted = await request(app)
        .put(`/api/orders/${pendingOrderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'pending' });
      expect(modCompleted.status).toBe(400);
    });
  });

  describe('5. Available Portions Synchronization & Overselling Prevention', () => {
    let limitedItemId;

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Limited Misal Pav',
          servingPeriod: 'Breakfast',
          price: 50,
          portionUnit: 'Plate',
          availablePortions: 6
        });
      limitedItemId = res.body.data._id;
    });

    test('TC-ORDER-21: Rejects ordering more portions than available (400)', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: limitedItemId,
          quantity: 10,
          pickupDate: tomorrowStr
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Only 6 portion(s) available');
    });

    test('TC-ORDER-22: Successful order reduces availablePortions in MongoDB and transitions to Low Stock', async () => {
      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: limitedItemId,
          quantity: 2,
          pickupDate: tomorrowStr
        });

      expect(orderRes.status).toBe(201);

      const itemRes = await request(app)
        .get(`/api/food-items/${limitedItemId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(itemRes.status).toBe(200);
      expect(itemRes.body.data.availablePortions).toBe(4);
      expect(itemRes.body.data.availabilityStatus).toBe('Low Stock');
      expect(itemRes.body.data.isAvailable).toBe(true);
    });

    test('TC-ORDER-23: Concurrent orders cannot oversell remaining portions', async () => {
      // 4 portions remain; two concurrent requests each ask for 3 portions
      const [r1, r2] = await Promise.all([
        request(app)
          .post('/api/orders')
          .set('Authorization', `Bearer ${student1Token}`)
          .send({ foodItemId: limitedItemId, quantity: 3, pickupDate: tomorrowStr }),
        request(app)
          .post('/api/orders')
          .set('Authorization', `Bearer ${student2Token}`)
          .send({ foodItemId: limitedItemId, quantity: 3, pickupDate: tomorrowStr })
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([201, 400]);

      const itemAfter = await FoodItem.findById(limitedItemId);
      expect(itemAfter.availablePortions).toBe(1);
    });

    test('TC-ORDER-24: Ordering last portion sets Sold Out and subsequent orders fail; cancelling restores portions', async () => {
      const lastOrderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          foodItemId: limitedItemId,
          quantity: 1,
          pickupDate: tomorrowStr
        });
      expect(lastOrderRes.status).toBe(201);
      const lastOrderId = lastOrderRes.body.order._id;

      const soldOutItem = await FoodItem.findById(limitedItemId);
      expect(soldOutItem.availablePortions).toBe(0);
      expect(soldOutItem.isAvailable).toBe(false);

      // Ordering when Sold Out must fail
      const failRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student2Token}`)
        .send({
          foodItemId: limitedItemId,
          quantity: 1,
          pickupDate: tomorrowStr
        });
      expect(failRes.status).toBe(400);
      expect(failRes.body.message).toContain('Sold Out');

      // Cancelling restores portion and availability
      const cancelRes = await request(app)
        .put(`/api/orders/${lastOrderId}/cancel`)
        .set('Authorization', `Bearer ${student1Token}`);
      expect(cancelRes.status).toBe(200);

      const restoredItem = await FoodItem.findById(limitedItemId);
      expect(restoredItem.availablePortions).toBe(1);
      expect(restoredItem.isAvailable).toBe(true);
    });

    test('TC-ORDER-25: pending->confirmed deducts once, completed does not double-deduct, concurrent cancels restore once', async () => {
      // Reset limitedItemId stock to 4 portions
      await FoodItem.findByIdAndUpdate(limitedItemId, { availablePortions: 4, isAvailable: true });

      const todayStr = new Date().toISOString().split('T')[0];

      // Create a pending order directly (simulating a pre-confirmation order with stockDeducted=false)
      const pendingOrder = await Order.create({
        user: student1Id,
        foodItem: limitedItemId,
        quantity: 2,
        unitPrice: 40,
        totalAmount: 80,
        couponCode: 'CPN-PEND-25A',
        pickupDate: new Date(`${todayStr}T00:00:00.000Z`),
        status: 'pending',
        stockDeducted: false,
      });

      // Confirming pending order deducts stock once (4 -> 2)
      const confirmRes = await request(app)
        .put(`/api/orders/${pendingOrder._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'confirmed' });
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.order.stockDeducted).toBe(true);

      let itemAfterConfirm = await FoodItem.findById(limitedItemId);
      expect(itemAfterConfirm.availablePortions).toBe(2);

      // Completing a confirmed order does NOT deduct stock again
      const completeRes = await request(app)
        .put(`/api/orders/${pendingOrder._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);

      itemAfterConfirm = await FoodItem.findById(limitedItemId);
      expect(itemAfterConfirm.availablePortions).toBe(2);

      // Confirming a pending order exceeding available stock returns 400 and never makes stock negative
      const oversellPending = await Order.create({
        user: student1Id,
        foodItem: limitedItemId,
        quantity: 5,
        unitPrice: 40,
        totalAmount: 200,
        couponCode: 'CPN-PEND-25B',
        pickupDate: new Date(`${todayStr}T00:00:00.000Z`),
        status: 'pending',
        stockDeducted: false,
      });

      const failConfirmRes = await request(app)
        .put(`/api/orders/${oversellPending._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'confirmed' });
      expect(failConfirmRes.status).toBe(400);

      // Cancelling an un-deducted pending order must NOT falsely add stock
      const cancelPendingRes = await request(app)
        .put(`/api/orders/${oversellPending._id}/cancel`)
        .set('Authorization', `Bearer ${student1Token}`);
      expect(cancelPendingRes.status).toBe(200);

      let itemAfterPendingCancel = await FoodItem.findById(limitedItemId);
      expect(itemAfterPendingCancel.availablePortions).toBe(2);

      // Create a confirmed order for 2 portions (2 -> 0) and fire two concurrent cancel requests
      const confirmedRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: limitedItemId, quantity: 2, pickupDate: todayStr });
      expect(confirmedRes.status).toBe(201);
      const confirmedOrderId = confirmedRes.body.order._id;

      const [c1, c2] = await Promise.all([
        request(app)
          .put(`/api/orders/${confirmedOrderId}/cancel`)
          .set('Authorization', `Bearer ${student1Token}`),
        request(app)
          .put(`/api/orders/${confirmedOrderId}/cancel`)
          .set('Authorization', `Bearer ${student1Token}`),
      ]);
      expect([c1.status, c2.status].sort()).toEqual([200, 400]);

      // Stock should be restored exactly once back to 2 (not 4)
      const itemAfterConcurrentCancel = await FoodItem.findById(limitedItemId);
      expect(itemAfterConcurrentCancel.availablePortions).toBe(2);
    });

    test('TC-ORDER-26: soldToday sums today confirmed+completed orders and cannot be overridden manually', async () => {
      const todayStr = new Date().toISOString().split('T')[0];

      const freshItemRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Sold Today Test Bowl',
          servingPeriod: 'Lunch',
          price: 60,
          portionUnit: 'Bowl',
          availablePortions: 10,
        });
      expect(freshItemRes.status).toBe(201);
      const itemId = freshItemRes.body.data._id;

      // Attempt manual soldToday override -> ignored by backend
      const putRes = await request(app)
        .put(`/api/food-items/${itemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ soldToday: 999 });
      expect(putRes.status).toBe(200);
      expect(putRes.body.data.soldToday).toBe(0);

      // Place 2 confirmed orders today (qty 2 and qty 3) and 1 cancelled order (qty 1)
      const o1 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: itemId, quantity: 2, pickupDate: todayStr });
      expect(o1.status).toBe(201);

      const o2 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student2Token}`)
        .send({ foodItemId: itemId, quantity: 3, pickupDate: todayStr });
      expect(o2.status).toBe(201);

      // Complete o1 so we verify confirmed + completed are both counted
      const completeO1 = await request(app)
        .put(`/api/orders/${o1.body.order._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'completed' });
      expect(completeO1.status).toBe(200);

      const o3Cancel = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: itemId, quantity: 1, pickupDate: todayStr });
      expect(o3Cancel.status).toBe(201);
      await request(app)
        .put(`/api/orders/${o3Cancel.body.order._id}/cancel`)
        .set('Authorization', `Bearer ${student1Token}`);

      // Add a pending order today -> must NOT be counted in soldToday
      await Order.create({
        user: student1Id,
        foodItem: itemId,
        quantity: 4,
        unitPrice: 60,
        totalAmount: 240,
        couponCode: 'CPN-PEND-26',
        pickupDate: new Date(`${todayStr}T00:00:00.000Z`),
        status: 'pending',
        stockDeducted: false,
      });

      const listRes = await request(app)
        .get('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(listRes.status).toBe(200);
      const found = listRes.body.data.find((i) => i._id === itemId);
      expect(found).toBeDefined();
      expect(found.soldToday).toBe(5);
      expect(found.availablePortions).toBe(5);
    });
  });

  describe('6. Meal Ordering Schedule, Deadlines (Asia/Kolkata) & Pickup Windows', () => {
    let breakfastId;
    let lunchId;
    let snacksId;
    let dinnerId;
    let facToken;
    let breakfastOrderId;
    let lunchOrderId;
    let snacksOrderId;

    beforeAll(async () => {
      jest.setSystemTime(new Date(`${baseDateStr}T01:00:00.000Z`)); // 06:30:00 AM IST

      const facRes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Prof. Schedule',
          email: 'faculty_schedule@campus.edu',
          password: 'Password123',
          role: 'faculty'
        });
      facToken = facRes.body.token;

      const [bRes, lRes, sRes, dRes] = await Promise.all([
        request(app)
          .post('/api/food-items')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ name: 'Schedule Poha', servingPeriod: 'Breakfast', price: 30, portionUnit: 'Plate', availablePortions: 10 }),
        request(app)
          .post('/api/food-items')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ name: 'Schedule Thali', servingPeriod: 'Lunch', price: 80, portionUnit: 'Plate', availablePortions: 10 }),
        request(app)
          .post('/api/food-items')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ name: 'Schedule Samosa', servingPeriod: 'Snacks', price: 25, portionUnit: 'Plate', availablePortions: 10 }),
        request(app)
          .post('/api/food-items')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ name: 'Schedule Dinner Curry', servingPeriod: 'Dinner', price: 90, portionUnit: 'Bowl', availablePortions: 10 })
      ]);

      breakfastId = bRes.body.data._id;
      lunchId = lRes.body.data._id;
      snacksId = sRes.body.data._id;
      dinnerId = dRes.body.data._id;
    });

    test('TC-ORDER-27: Breakfast ordering succeeds at 7:29:59 AM IST (Pickup Window: 8:00 AM onwards) and closes at/after 7:30 AM IST', async () => {
      // 07:29:59 AM IST -> open
      jest.setSystemTime(new Date(`${baseDateStr}T01:59:59.000Z`));
      const okRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: breakfastId, quantity: 1 });
      expect(okRes.status).toBe(201);
      expect(okRes.body.order.pickupWindow).toBe('8:00 AM onwards');
      breakfastOrderId = okRes.body.order._id;

      // Exact deadline 07:30:00 AM IST -> closed
      jest.setSystemTime(new Date(`${baseDateStr}T02:00:00.000Z`));
      const exactRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: breakfastId, quantity: 1 });
      expect(exactRes.status).toBe(400);
      expect(exactRes.body.message).toContain('7:30 AM');

      // After deadline 07:31:00 AM IST -> closed for Breakfast, still open for Lunch
      jest.setSystemTime(new Date(`${baseDateStr}T02:01:00.000Z`));
      const lateRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facToken}`)
        .send({ foodItemId: breakfastId, quantity: 1 });
      expect(lateRes.status).toBe(400);
      expect(lateRes.body.code).toBe('ORDER_DEADLINE_PASSED');
    });

    test('TC-ORDER-28: Lunch ordering succeeds at 11:59:59 AM IST (Pickup Window: 1:15 PM onwards) and closes at/after 12:00 PM IST', async () => {
      // 11:59:59 AM IST -> open (Faculty test)
      jest.setSystemTime(new Date(`${baseDateStr}T06:29:59.000Z`));
      const okRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facToken}`)
        .send({ foodItemId: lunchId, quantity: 2 });
      expect(okRes.status).toBe(201);
      expect(okRes.body.order.pickupWindow).toBe('1:15 PM onwards');
      lunchOrderId = okRes.body.order._id;

      // Exact deadline 12:00:00 PM IST -> closed
      jest.setSystemTime(new Date(`${baseDateStr}T06:30:00.000Z`));
      const exactRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: lunchId, quantity: 1 });
      expect(exactRes.status).toBe(400);
      expect(exactRes.body.message).toContain('12:00 PM');

      // After deadline 12:05:00 PM IST -> closed for Lunch, stock NOT deducted
      jest.setSystemTime(new Date(`${baseDateStr}T06:35:00.000Z`));
      const lateRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facToken}`)
        .send({ foodItemId: lunchId, quantity: 1 });
      expect(lateRes.status).toBe(400);

      const lunchDoc = await FoodItem.findById(lunchId);
      expect(lunchDoc.availablePortions).toBe(8);
    });

    test('TC-ORDER-29: Snacks ordering succeeds at 3:29:59 PM IST (Pickup Window: 4:00 PM onwards) and closes at/after 3:30 PM IST', async () => {
      // 15:29:59 IST -> open
      jest.setSystemTime(new Date(`${baseDateStr}T09:59:59.000Z`));
      const okRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: snacksId, quantity: 1 });
      expect(okRes.status).toBe(201);
      expect(okRes.body.order.pickupWindow).toBe('4:00 PM onwards');
      snacksOrderId = okRes.body.order._id;

      // Exact deadline 15:30:00 IST -> closed
      jest.setSystemTime(new Date(`${baseDateStr}T10:00:00.000Z`));
      const exactRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: snacksId, quantity: 1 });
      expect(exactRes.status).toBe(400);
      expect(exactRes.body.message).toContain('3:30 PM');

      // After deadline 16:00:00 IST -> closed
      jest.setSystemTime(new Date(`${baseDateStr}T10:30:00.000Z`));
      const lateRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: snacksId, quantity: 1 });
      expect(lateRes.status).toBe(400);
    });

    test('TC-ORDER-30: Dinner ordering is rejected at all times (removed from ordering schedule)', async () => {
      jest.setSystemTime(new Date(`${baseDateStr}T01:00:00.000Z`)); // 06:30 AM IST
      const morningDinnerRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ foodItemId: dinnerId, quantity: 1 });
      expect(morningDinnerRes.status).toBe(400);
      expect(morningDinnerRes.body.code).toBe('MEAL_PERIOD_UNSUPPORTED');

      jest.setSystemTime(new Date(`${baseDateStr}T13:30:00.000Z`)); // 07:00 PM IST
      const eveningDinnerRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${facToken}`)
        .send({ foodItemId: dinnerId, quantity: 1 });
      expect(eveningDinnerRes.status).toBe(400);
      expect(eveningDinnerRes.body.code).toBe('MEAL_PERIOD_UNSUPPORTED');
    });

    test('TC-ORDER-31: Existing orders remain in Student/Faculty/Staff history after deadlines with consistent stored pickupWindow', async () => {
      jest.setSystemTime(new Date(`${baseDateStr}T10:30:00.000Z`)); // 4:00 PM IST (all deadlines closed)

      // Even if a food item is later edited to another period, historical order keeps its stored pickupWindow
      await FoodItem.findByIdAndUpdate(breakfastId, { servingPeriod: 'Snacks', category: 'Snacks' });

      const studentHistory = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${student1Token}`);
      expect(studentHistory.status).toBe(200);
      const bOrder = studentHistory.body.orders.find((o) => o._id === breakfastOrderId);
      const sOrder = studentHistory.body.orders.find((o) => o._id === snacksOrderId);
      expect(bOrder).toBeDefined();
      expect(bOrder.pickupWindow).toBe('8:00 AM onwards');
      expect(sOrder).toBeDefined();
      expect(sOrder.pickupWindow).toBe('4:00 PM onwards');

      const facultyHistory = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${facToken}`);
      expect(facultyHistory.status).toBe(200);
      const lOrder = facultyHistory.body.orders.find((o) => o._id === lunchOrderId);
      expect(lOrder).toBeDefined();
      expect(lOrder.pickupWindow).toBe('1:15 PM onwards');

      const staffOrders = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffOrders.status).toBe(200);
      expect(staffOrders.body.orders.find((o) => o._id === breakfastOrderId).pickupWindow).toBe('8:00 AM onwards');
      expect(staffOrders.body.orders.find((o) => o._id === lunchOrderId).pickupWindow).toBe('1:15 PM onwards');
      expect(staffOrders.body.orders.find((o) => o._id === snacksOrderId).pickupWindow).toBe('4:00 PM onwards');

      // Staff can still mark existing confirmed order Completed after deadline
      const completeRes = await request(app)
        .put(`/api/orders/${breakfastOrderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.order.status).toBe('completed');
      expect(completeRes.body.order.pickupWindow).toBe('8:00 AM onwards');
    });
  });
});
