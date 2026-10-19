const express = require('express');
const router = express.Router();
const {
  getAllFoodItems,
  getFoodItemById,
  createFoodItem,
  updateFoodItem,
  deleteFoodItem
} = require('../controllers/foodItemController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateFoodItem } = require('../middleware/validate');

// Public or Authenticated menu viewing
router.get('/', protect, getAllFoodItems);
router.get('/:id', protect, getFoodItemById);

// Staff and Admin menu management
router.post(
  '/',
  protect,
  authorizeRoles('staff', 'admin'),
  validateFoodItem,
  createFoodItem
);

router.put(
  '/:id',
  protect,
  authorizeRoles('staff', 'admin'),
  updateFoodItem
);

router.delete(
  '/:id',
  protect,
  authorizeRoles('staff', 'admin'),
  deleteFoodItem
);

module.exports = router;
