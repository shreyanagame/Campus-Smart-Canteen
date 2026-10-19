const express = require('express');
const router = express.Router();
const { getDailyRecommendations } = require('../controllers/forecastController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

router.use(protect);
router.use(authorizeRoles('staff', 'admin'));

router.get('/', getDailyRecommendations);

module.exports = router;
