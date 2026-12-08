const express = require('express');
const router = express.Router();
const {
  createOrder,
  createWalkinOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  getActivePreordersSummary
} = require('../controllers/orderController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  validateCreateOrder,
  validateOrdersQuery,
  validateUpdateOrderStatus,
  validateWalkinOrder
} = require('../middleware/validate');

// All order routes require authentication
router.use(protect);

// Pre-order creation & personal order history (All roles: student, faculty, staff, admin)
router.post('/', validateCreateOrder, createOrder);
router.get('/my-orders', getMyOrders);

// Kitchen demand summary & staff order management (Staff and Admin only)
router.get('/summary', authorizeRoles('staff', 'admin'), getActivePreordersSummary);
router.post('/walkin', authorizeRoles('staff', 'admin'), validateWalkinOrder, createWalkinOrder);
router.get('/', authorizeRoles('staff', 'admin'), validateOrdersQuery, getAllOrders);
router.put('/:id/status', authorizeRoles('staff', 'admin'), validateUpdateOrderStatus, updateOrderStatus);

// Individual order inspection & cancellation
router.get('/:id', getOrderById);
router.put('/:id/cancel', cancelOrder);

module.exports = router;
