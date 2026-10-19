const express = require('express');
const router = express.Router();
const {
  triggerForecastGeneration,
  getForecasts,
  getForecastSummary,
  getDailyRecommendations
} = require('../controllers/forecastController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

// All forecasting and recommendation routes require Staff or Admin role
router.use(protect);
router.use(authorizeRoles('staff', 'admin'));

// Forecast endpoints
router.post('/generate', triggerForecastGeneration);
router.get('/summary', getForecastSummary);
router.get('/', getForecasts);

module.exports = router;
