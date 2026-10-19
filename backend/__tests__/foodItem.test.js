const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');

describe('Food Items Module', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let createdItemId;

  beforeAll(async () => {
    await connectDB();
    await User.deleteMany({});
    await FoodItem.deleteMany({});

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
});
