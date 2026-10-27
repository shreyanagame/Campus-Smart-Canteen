const express = require('express');
const router = express.Router();
const {
  createOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getActivePreordersSummary
} = require('../controllers/orderController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateCreateOrder } = require('../middleware/validate');

// All order routes require authentication
router.use(protect);

// Pre-order creation & personal order history (All roles: student, faculty, staff, admin)
router.post('/', validateCreateOrder, createOrder);
router.get('/my-orders', getMyOrders);

// Kitchen demand summary (Staff and Admin only)
router.get('/summary', authorizeRoles('staff', 'admin'), getActivePreordersSummary);

// Individual order inspection & cancellation
router.get('/:id', getOrderById);
router.put('/:id/cancel', cancelOrder);

module.exports = router;
