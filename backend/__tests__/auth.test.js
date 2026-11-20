const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

describe('Authentication & Role-Based Access Control (RBAC)', () => {
  let adminToken;
  let studentToken;
  let staffToken;
  let testUserId;

  beforeAll(async () => {
    await connectDB();
    // Clean up test collections
    await User.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
    await mongoose.connection.close();
  });

  describe('1. Registration (/api/auth/register)', () => {
    test('TC-AUTH-01: First registered user can bootstrap as admin', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'System Admin',
          email: 'admin@campus.edu',
          password: 'AdminPassword123',
          role: 'admin',
          department: 'Administration'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.role).toBe('admin');
      expect(res.body.user).not.toHaveProperty('passwordHash');

      adminToken = res.body.token;
    });

    test('TC-AUTH-02: Self-registration as staff/admin is blocked once users exist', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Sneaky Staff',
          email: 'sneaky@campus.edu',
          password: 'Password123',
          role: 'staff'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Self-registration as staff or admin is restricted');
    });

    test('TC-AUTH-02B: Staff self-registration succeeds when valid staffAccessCode is provided', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Authorized Staff',
          email: 'authstaff@campus.edu',
          password: 'Password123',
          role: 'staff',
          staffAccessCode: 'CANTEEN_STAFF_2026'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('staff');
    });

    test('TC-AUTH-03: Register student successfully with default role', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Student',
          email: 'alice@campus.edu',
          password: 'StudentPass123',
          department: 'Computer Science'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.role).toBe('student');
      expect(res.body.user).not.toHaveProperty('passwordHash');

      studentToken = res.body.token;
      testUserId = res.body.user.id;
    });

    test('TC-AUTH-04: Prevent duplicate email registration', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Duplicate',
          email: 'alice@campus.edu',
          password: 'AnotherPassword123'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });

    test('TC-AUTH-05: Reject invalid inputs (short password, bad email)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Bob',
          email: 'not-an-email',
          password: '123'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body).toHaveProperty('errors');
      expect(res.body.errors.length).toBeGreaterThan(0);
    });
  });

  describe('2. Login (/api/auth/login)', () => {
    test('TC-AUTH-06: Successful login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'StudentPass123'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.email).toBe('alice@campus.edu');
    });

    test('TC-AUTH-07: Reject login with incorrect password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'WrongPassword'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Invalid email or password');
    });

    test('TC-AUTH-08: Reject login for unregistered email', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'unknown@campus.edu',
          password: 'SomePassword123'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Invalid email or password');
    });

    test('TC-AUTH-08B: Student can successfully log in with matching role "student"', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'StudentPass123',
          role: 'student'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('student');
    });

    test('TC-AUTH-08C: Reject login when student account attempts to log in as "faculty"', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'StudentPass123',
          role: 'faculty'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Account type mismatch');
      expect(res.body.message).toContain('registered as Student, not Faculty');
    });

    test('TC-AUTH-08D: Faculty user registration and login with role "faculty" succeeds', async () => {
      // Register a faculty member
      const regRes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Prof. Rajesh Sharma',
          email: 'prof.sharma@campus.edu',
          password: 'FacultyPass123',
          role: 'faculty',
          department: 'Information Technology'
        });

      expect(regRes.status).toBe(201);
      expect(regRes.body.user.role).toBe('faculty');

      // Login as faculty with role 'faculty'
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'prof.sharma@campus.edu',
          password: 'FacultyPass123',
          role: 'faculty'
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.user.role).toBe('faculty');
    });

    test('TC-AUTH-08E: Reject login when faculty account attempts to log in as "student"', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'prof.sharma@campus.edu',
          password: 'FacultyPass123',
          role: 'student'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Account type mismatch');
      expect(res.body.message).toContain('registered as Faculty, not Student');
    });

    test('TC-AUTH-08F: Reject login when student attempts to log in as "admin"', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'StudentPass123',
          role: 'admin'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Account type mismatch');
    });
  });

  describe('3. Token Verification & Profile (/api/auth/me)', () => {
    test('TC-AUTH-09: Fetch profile using valid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe('alice@campus.edu');
    });

    test('TC-AUTH-10: Reject request when token is missing', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('token is missing');
    });

    test('TC-AUTH-11: Reject request with forged / invalid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid_signature_or_forged_token');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid or expired authentication token');
    });
  });

  describe('4. Role-Based Permissions (RBAC)', () => {
    test('TC-AUTH-12: Student cannot access Admin-only /api/users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-AUTH-13: Admin can access /api/users and view user directory', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.users)).toBe(true);
      expect(res.body.count).toBeGreaterThanOrEqual(2);
    });

    test('TC-AUTH-14: Admin creates Staff account', async () => {
      const res = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Chef Gordon',
          email: 'chef@campus.edu',
          password: 'ChefPassword123',
          role: 'staff',
          department: 'Canteen Kitchen'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('staff');

      // Now log in as staff to get staffToken
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'chef@campus.edu',
          password: 'ChefPassword123'
        });
      staffToken = loginRes.body.token;
    });

    test('TC-AUTH-15: Staff cannot access Admin-only /api/users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Forbidden');
    });

    test('TC-AUTH-16: Admin suspends user and suspended user is blocked from logging in', async () => {
      // Admin suspends Alice
      const suspendRes = await request(app)
        .put(`/api/users/${testUserId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'suspended' });

      expect(suspendRes.status).toBe(200);
      expect(suspendRes.body.user.accountStatus).toBe('suspended');

      // Alice tries to login
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@campus.edu',
          password: 'StudentPass123'
        });

      expect(loginRes.status).toBe(403);
      expect(loginRes.body.success).toBe(false);
      expect(loginRes.body.message).toContain('suspended');
    });
  });
});
