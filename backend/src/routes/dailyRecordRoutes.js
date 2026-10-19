const express = require('express');
const router = express.Router();
const {
  createDailyRecord,
  getAllDailyRecords,
  getDailyRecordById,
  updateDailyRecord,
  deleteDailyRecord,
  getDailySummary
} = require('../controllers/dailyRecordController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateDailyRecord } = require('../middleware/validate');

// All daily record routes require authentication
router.use(protect);

// Summary endpoint
router.get('/summary/daily', authorizeRoles('staff', 'admin'), getDailySummary);

// Collection endpoints
router.get('/', authorizeRoles('staff', 'admin'), getAllDailyRecords);
router.post(
  '/',
  authorizeRoles('staff', 'admin'),
  validateDailyRecord,
  createDailyRecord
);

// Individual record endpoints
router.get('/:id', authorizeRoles('staff', 'admin'), getDailyRecordById);
router.put('/:id', authorizeRoles('staff', 'admin'), updateDailyRecord);
router.delete('/:id', authorizeRoles('admin'), deleteDailyRecord);

module.exports = router;
