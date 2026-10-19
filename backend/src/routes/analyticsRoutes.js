const express = require('express');
const router = express.Router();
const {
  getOverview,
  getItemWiseAnalytics,
  getTrends,
  getMostWastedItems
} = require('../controllers/analyticsController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

// All analytics routes are restricted to Canteen Staff and Admin
router.use(protect);
router.use(authorizeRoles('staff', 'admin'));

router.get('/overview', getOverview);
router.get('/item-wise', getItemWiseAnalytics);
router.get('/trends', getTrends);
router.get('/most-wasted', getMostWastedItems);

module.exports = router;
