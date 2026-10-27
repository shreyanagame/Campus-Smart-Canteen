const express = require('express');
const router = express.Router();
const {
  createWasteAction,
  getAllWasteActions,
  getWasteActionById,
  updateWasteAction,
  deleteWasteAction
} = require('../controllers/wasteActionController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateWasteAction } = require('../middleware/validate');

// All waste action endpoints require authentication
router.use(protect);

// Staff and Admin can view actions
router.get('/', authorizeRoles('staff', 'admin'), getAllWasteActions);
router.get('/:id', authorizeRoles('staff', 'admin'), getWasteActionById);

// Admin only can create, update, or delete waste reduction actions
router.post('/', authorizeRoles('admin'), validateWasteAction, createWasteAction);
router.put('/:id', authorizeRoles('admin'), updateWasteAction);
router.delete('/:id', authorizeRoles('admin'), deleteWasteAction);

module.exports = router;
