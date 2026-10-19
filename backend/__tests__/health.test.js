const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');

describe('Backend Foundation & Health Verification', () => {
  beforeAll(async () => {
    // Connect to test MongoDB database
    await connectDB();
  });

  afterAll(async () => {
    // Close mongoose connection after tests
    await mongoose.connection.close();
  });

  test('GET /health returns 200 OK and database connected status', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('status', 'OK');
    expect(response.body).toHaveProperty('services');
    expect(response.body.services.database.status).toBe('connected');
  });

  test('GET /api/health also returns 200 OK', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('OK');
  });

  test('GET / unknown route returns 404 JSON response', async () => {
    const response = await request(app).get('/api/non-existent-route-1234');
    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('success', false);
    expect(response.body.message).toContain('API endpoint not found');
  });
});
