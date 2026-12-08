const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const FoodItem = require('../src/models/FoodItem');
const Order = require('../src/models/Order');
const DailyRecord = require('../src/models/DailyRecord');
const Forecast = require('../src/models/Forecast');

describe('Staff Dashboard Backend Enhancements', () => {
  let adminToken;
  let staffToken;
  let studentToken;
  let facultyToken;
  let allItemId;
  let studentOnlyItemId;
  let facultyOnlyItemId;

  beforeAll(async () => {
    await connectDB();
    await Promise.all([
      User.deleteMany({}),
      FoodItem.deleteMany({}),
      Order.deleteMany({}),
      DailyRecord.deleteMany({}),
      Forecast.deleteMany({})
    ]);

    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'StaffEnh Admin',
      email: 'admin_stf@campus.edu',
      password: 'Password123',
      role: 'admin'
    });
    adminToken = adminRes.body.token;

    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Staff Member',
        email: 'staff_stf@campus.edu',
        password: 'Password123',
        role: 'staff'
      });

    const staffLogin = await request(app).post('/api/auth/login').send({
      email: 'staff_stf@campus.edu',
      password: 'Password123'
    });
    staffToken = staffLogin.body.token;

    const sRes = await request(app).post('/api/auth/register').send({
      name: 'Student Tester',
      email: 'student_stf@campus.edu',
      password: 'Password123',
      role: 'student'
    });
    studentToken = sRes.body.token;

    const fRes = await request(app).post('/api/auth/register').send({
      name: 'Faculty Tester',
      email: 'faculty_stf@campus.edu',
      password: 'Password123',
      role: 'faculty'
    });
    facultyToken = fRes.body.token;
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      FoodItem.deleteMany({}),
      Order.deleteMany({}),
      DailyRecord.deleteMany({}),
      Forecast.deleteMany({})
    ]);
    await mongoose.connection.close();
  });

  test('1. Food Item availableFor filters student vs faculty menu while staff sees all', async () => {
    const [rAll, rStu, rFac] = await Promise.all([
      request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Campus Poha',
          servingPeriod: 'Breakfast',
          price: 30,
          portionUnit: 'Plate',
          availablePortions: 15,
          availableFor: 'all'
        }),
      request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Student Combo Bowl',
          servingPeriod: 'Lunch',
          price: 60,
          portionUnit: 'Bowl',
          availablePortions: 10,
          availableFor: 'student'
        }),
      request(app)
        .post('/api/food-items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Faculty Special Thali',
          servingPeriod: 'Lunch',
          price: 110,
          portionUnit: 'Plate',
          availablePortions: 10,
          availableFor: 'faculty'
        })
    ]);

    expect(rAll.status).toBe(201);
    expect(rStu.status).toBe(201);
    expect(rFac.status).toBe(201);

    allItemId = rAll.body.data._id;
    studentOnlyItemId = rStu.body.data._id;
    facultyOnlyItemId = rFac.body.data._id;

    const stuMenu = await request(app)
      .get('/api/food-items?includeSoldOut=true')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(stuMenu.status).toBe(200);
    const stuIds = stuMenu.body.data.map((i) => i._id);
    expect(stuIds).toContain(allItemId);
    expect(stuIds).toContain(studentOnlyItemId);
    expect(stuIds).not.toContain(facultyOnlyItemId);

    const facMenu = await request(app)
      .get('/api/food-items?includeSoldOut=true')
      .set('Authorization', `Bearer ${facultyToken}`);
    expect(facMenu.status).toBe(200);
    const facIds = facMenu.body.data.map((i) => i._id);
    expect(facIds).toContain(allItemId);
    expect(facIds).toContain(facultyOnlyItemId);
    expect(facIds).not.toContain(studentOnlyItemId);

    const staffMenu = await request(app)
      .get('/api/food-items')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffMenu.status).toBe(200);
    expect(staffMenu.body.data.length).toBe(3);
  });

  test('2. Staff can record walk-in orders, filter prebook vs walkin, and update preparing/ready/paymentStatus', async () => {
    // Student cannot create walk-in order
    const forbidden = await request(app)
      .post('/api/orders/walkin')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ foodItemId: allItemId, quantity: 1 });
    expect(forbidden.status).toBe(403);

    // Staff records walk-in order in preparing status
    const walkinRes = await request(app)
      .post('/api/orders/walkin')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        foodItemId: allItemId,
        quantity: 2,
        customerName: 'Rohan Counter',
        paymentStatus: 'paid',
        status: 'preparing',
        notes: 'Extra sev'
      });
    expect(walkinRes.status).toBe(201);
    expect(walkinRes.body.order.orderType).toBe('walkin');
    expect(walkinRes.body.order.paymentStatus).toBe('paid');
    expect(walkinRes.body.order.status).toBe('preparing');
    expect(walkinRes.body.order.customerName).toBe('Rohan Counter');

    const walkinId = walkinRes.body.order._id;

    // Verify stock deducted (15 -> 13)
    const itemAfter = await FoodItem.findById(allItemId);
    expect(itemAfter.availablePortions).toBe(13);

    // Filter walk-in orders
    const listWalkin = await request(app)
      .get('/api/orders?orderType=walkin')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(listWalkin.status).toBe(200);
    expect(listWalkin.body.orders.some((o) => o._id === walkinId)).toBe(true);

    // Transition preparing -> ready -> completed
    const readyRes = await request(app)
      .put(`/api/orders/${walkinId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'ready', paymentStatus: 'paid' });
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.order.status).toBe('ready');

    const compRes = await request(app)
      .put(`/api/orders/${walkinId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'completed', paymentStatus: 'paid' });
    expect(compRes.status).toBe(200);
    expect(compRes.body.order.status).toBe('completed');
  });

  test('3. Recommendations include previousSales, previousLeftoverQuantity, and prebookedOrders from DB', async () => {
    await DailyRecord.create({
      date: new Date('2026-12-01T00:00:00.000Z'),
      foodItem: allItemId,
      servingPeriod: 'Breakfast',
      quantityPrepared: 50,
      quantitySold: 42,
      leftoverQuantity: 8,
      discardedQuantity: 6,
      retainedQuantity: 2,
      status: 'finalized'
    });

    const genRes = await request(app)
      .post('/api/forecasts/generate')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ safetyMargin: 5 });
    expect(genRes.status).toBe(200);

    const sampleForecast = await Forecast.findOne({ foodItem: allItemId });
    const targetDateStr = sampleForecast.forecastDate.toISOString().split('T')[0];

    const recRes = await request(app)
      .get(`/api/recommendations?date=${targetDateStr}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(recRes.status).toBe(200);

    const pohaRec = recRes.body.recommendations.find((r) => r.foodItemName === 'Campus Poha');
    expect(pohaRec).toBeDefined();
    expect(pohaRec.previousSales).toBe(42);
    expect(pohaRec.previousLeftoverQuantity).toBe(8);
    expect(typeof pohaRec.prebookedOrders).toBe('number');
    expect(typeof pohaRec.predictedDemand).toBe('number');
    expect(typeof pohaRec.recommendedPreparation).toBe('number');
  });
});
