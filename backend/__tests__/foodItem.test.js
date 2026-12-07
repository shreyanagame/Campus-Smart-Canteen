const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const DailyRecord = require('../src/models/DailyRecord');
const Order = require('../src/models/Order');

describe('Food Items Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let createdItemId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Order.deleteMany({});

    // Register initial admin
    const adminRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Admin User',
        email: 'admin_food@campus.edu',
        password: 'Password123',
        role: 'admin'
      });
    adminToken = adminRes.body.token;

    // Admin creates staff
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Staff Chef',
        email: 'staff_food@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    // Staff logs in
    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'staff_food@campus.edu',
        password: 'Password123'
      });
    staffToken = staffRes.body.token;

    // Student registers
    const studentRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Student User',
        email: 'student_food@campus.edu',
        password: 'Password123'
      });
    studentToken = studentRes.body.token;
  });

  afterAll(async () => {
    await User.deleteMany({});
    await FoodItem.deleteMany({});
    await DailyRecord.deleteMany({});
    await Order.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Authorization & Role Protection', () => {
    test('TC-FOOD-01: Student is forbidden from creating a food item', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          name: 'Unauthorized Pizza',
          price: 150,
          category: 'Lunch'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-FOOD-02: Staff can create a valid food item', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Veg Thali',
          category: 'Lunch',
          servingPeriod: 'Lunch',
          price: 80,
          description: 'Rice, Dal, 2 Roti, Sabzi, and Salad',
          portionUnit: 'plate'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Veg Thali');
      expect(res.body.data.price).toBe(80);
      createdItemId = res.body.data._id;
    });

    test('TC-FOOD-03: Admin can also create a food item', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Masala Dosa',
          category: 'Breakfast',
          servingPeriod: 'Breakfast',
          price: 50,
          description: 'Crispy dosa with sambar and chutney',
          portionUnit: 'plate'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });
  });

  describe('2. Input Validation & Business Rules', () => {
    test('TC-FOOD-04: Reject food item with negative price', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Negative Burger',
          price: -25,
          category: 'Snacks'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation failed');
    });

    test('TC-FOOD-05: Reject duplicate food item name', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Veg Thali',
          price: 90,
          category: 'Lunch'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });

    test('TC-FOOD-06: Reject food item with invalid category', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Space Food',
          price: 100,
          category: 'NotACategory'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('3. Reading & Updating Food Items', () => {
    test('TC-FOOD-07: Students can view food items menu', async () => {
      const res = await request(app)
        .get('/api/food-items')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.count).toBeGreaterThanOrEqual(2);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    test('TC-FOOD-08: Staff can update price and availability of food item', async () => {
      const res = await request(app)
        .put(`/api/food-items/${createdItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          price: 85,
          isAvailable: false
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.price).toBe(85);
      expect(res.body.data.isAvailable).toBe(false);
    });

    test('TC-FOOD-09: Student cannot update food item', async () => {
      const res = await request(app)
        .put(`/api/food-items/${createdItemId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ price: 10 });

      expect(res.status).toBe(403);
    });
  });

  describe('4. Staff Food Item Management & Manual Entry Scenarios', () => {
    let manualItemId;

    test('TC-FOOD-10: Staff can manually enter and save a new custom food item (Poha)', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Poha',
          category: 'Breakfast',
          servingPeriod: 'Breakfast',
          price: 30,
          portionUnit: 'plate',
          description: 'Traditional flattened rice breakfast with peanuts',
          isAvailable: true
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Poha');
      expect(res.body.data.category).toBe('Breakfast');
      expect(res.body.data.servingPeriod).toBe('Breakfast');
      expect(res.body.data.price).toBe(30);
      expect(res.body.data.isAvailable).toBe(true);
      manualItemId = res.body.data._id;
    });

    test('TC-FOOD-11: Newly created item appears in the staff management list', async () => {
      const res = await request(app)
        .get('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.find((item) => item.name === 'Poha');
      expect(found).toBeDefined();
      expect(found.servingPeriod).toBe('Breakfast');
      expect(found.isAvailable).toBe(true);
    });

    test('TC-FOOD-12: Staff can edit item name, category, price, serving period and availability', async () => {
      const res = await request(app)
        .put(`/api/food-items/${manualItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Special Kanda Poha',
          category: 'Breakfast',
          servingPeriod: 'Breakfast',
          price: 35,
          isAvailable: false
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Special Kanda Poha');
      expect(res.body.data.price).toBe(35);
      expect(res.body.data.isAvailable).toBe(false);
    });

    test('TC-FOOD-13: Unavailable item is hidden from student ordering menu', async () => {
      const res = await request(app)
        .get('/api/food-items')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.find((item) => item._id === manualItemId);
      expect(found).toBeUndefined(); // Must not appear for students
    });

    test('TC-FOOD-14: Staff can make unavailable item available again', async () => {
      const res = await request(app)
        .put(`/api/food-items/${manualItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          isAvailable: true
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isAvailable).toBe(true);

      // Verify it is now visible to students again
      const studentRes = await request(app)
        .get('/api/food-items')
        .set('Authorization', `Bearer ${studentToken}`);

      const found = studentRes.body.data.find((item) => item._id === manualItemId);
      expect(found).toBeDefined();
      expect(found.name).toBe('Special Kanda Poha');
    });

    test('TC-FOOD-15: Individual delete safely deletes food item without historical references', async () => {
      // Create a temporary standalone item
      const createRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Temporary Cold Drink',
          category: 'Beverages',
          servingPeriod: 'All-Day',
          price: 20
        });

      const tempId = createRes.body.data._id;

      const deleteRes = await request(app)
        .delete(`/api/food-items/${tempId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.deleted).toBe(true);

      const check = await FoodItem.findById(tempId);
      expect(check).toBeNull();
    });

    test('TC-FOOD-16: Deleting item with historical references deactivates it to preserve records and orders', async () => {
      // Create a historical daily record referencing Special Kanda Poha
      await DailyRecord.create({
        date: new Date('2026-10-15'),
        foodItem: manualItemId,
        servingPeriod: 'Breakfast',
        quantityPrepared: 50,
        quantitySold: 45,
        discardedQuantity: 5
      });

      // Staff attempts to delete Special Kanda Poha
      const deleteRes = await request(app)
        .delete(`/api/food-items/${manualItemId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.deactivated).toBe(true);
      expect(deleteRes.body.message).toContain('deactivated');

      // Verify item still exists in MongoDB but is marked isAvailable: false
      const itemInDB = await FoodItem.findById(manualItemId);
      expect(itemInDB).not.toBeNull();
      expect(itemInDB.isAvailable).toBe(false);

      // Verify historical DailyRecord remains intact
      const record = await DailyRecord.findOne({ foodItem: manualItemId });
      expect(record).not.toBeNull();
      expect(record.quantityPrepared).toBe(50);
    });

    test('TC-FOOD-17: Deleting item with customer orders deactivates it and preserves order integrity', async () => {
      // Create another item with an order
      const itemRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Upma',
          category: 'Breakfast',
          servingPeriod: 'Breakfast',
          price: 25
        });
      const upmaId = itemRes.body.data._id;

      // Student places an order for Upma
      await Order.create({
        user: new mongoose.Types.ObjectId(),
        foodItem: upmaId,
        quantity: 2,
        unitPrice: 25,
        totalAmount: 50,
        couponCode: 'CANTEEN-UPMA01',
        pickupDate: new Date('2026-10-16'),
        status: 'confirmed'
      });

      // Staff deletes Upma
      const deleteRes = await request(app)
        .delete(`/api/food-items/${upmaId}`)
        .set('Authorization', `Bearer ${staffToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.deactivated).toBe(true);

      // Verify Order remains intact
      const savedOrder = await Order.findOne({ foodItem: upmaId });
      expect(savedOrder).not.toBeNull();
      expect(savedOrder.totalAmount).toBe(50);

      // Verify food item is deactivated
      const upmaInDB = await FoodItem.findById(upmaId);
      expect(upmaInDB.isAvailable).toBe(false);
    });
  });

  describe('5. Smart Availability & Available Portions Logic', () => {
    let smartItemId;

    test('TC-FOOD-18: Rejects negative availablePortions on creation (400)', async () => {
      const res = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Invalid Stock Item',
          servingPeriod: 'Breakfast',
          price: 40,
          portionUnit: 'Plate',
          availablePortions: -5
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('TC-FOOD-19: Creating item with servingPeriod only syncs category and computes Available / Low Stock / Sold Out', async () => {
      const createRes = await request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Paneer Paratha',
          servingPeriod: 'Breakfast',
          price: 45,
          portionUnit: 'Plate',
          availablePortions: 12,
          image: 'https://example.com/paratha.jpg'
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.category).toBe('Breakfast');
      expect(createRes.body.data.servingPeriod).toBe('Breakfast');
      expect(createRes.body.data.availablePortions).toBe(12);
      expect(createRes.body.data.availabilityStatus).toBe('Available');
      expect(createRes.body.data.isAvailable).toBe(true);
      expect(createRes.body.data.image).toBe('https://example.com/paratha.jpg');
      smartItemId = createRes.body.data._id;

      // Update to Low Stock (1..5 portions)
      const lowRes = await request(app)
        .put(`/api/food-items/${smartItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ availablePortions: 3 });

      expect(lowRes.status).toBe(200);
      expect(lowRes.body.data.availabilityStatus).toBe('Low Stock');
      expect(lowRes.body.data.isAvailable).toBe(true);

      // Update to Sold Out (0 portions)
      const soldOutRes = await request(app)
        .put(`/api/food-items/${smartItemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ availablePortions: 0 });

      expect(soldOutRes.status).toBe(200);
      expect(soldOutRes.body.data.availabilityStatus).toBe('Sold Out');
      expect(soldOutRes.body.data.isAvailable).toBe(false);
    });

    test('TC-FOOD-20: Student Menu with includeSoldOut=true sees Sold Out item with 0 portions', async () => {
      const res = await request(app)
        .get('/api/food-items?includeSoldOut=true')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      const found = res.body.data.find((i) => i._id === smartItemId);
      expect(found).toBeDefined();
      expect(found.availabilityStatus).toBe('Sold Out');
      expect(found.availablePortions).toBe(0);
    });
  });
});
