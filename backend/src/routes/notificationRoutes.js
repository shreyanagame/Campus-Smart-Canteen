const express = require('express');
const router = express.Router();
const {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification
} = require('../controllers/notificationController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  validateNotificationsQuery,
  validateNotificationId
} = require('../middleware/validate');

// All notification routes require JWT authentication and Staff or Admin role
router.use(protect);
router.use(authorizeRoles('staff', 'admin'));

router.get('/', validateNotificationsQuery, getNotifications);
router.get('/unread-count', getUnreadCount);
router.put('/read-all', markAllAsRead);
router.put('/:id/read', validateNotificationId, markAsRead);
router.delete('/:id', validateNotificationId, deleteNotification);

module.exports = router;
