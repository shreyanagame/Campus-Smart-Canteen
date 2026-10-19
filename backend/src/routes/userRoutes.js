const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  createUser,
  updateUserRole,
  updateUserStatus
} = require('../controllers/userController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateRegister } = require('../middleware/validate');

// All routes here require valid JWT AND admin role privileges
router.use(protect);
router.use(authorizeRoles('admin'));

router.get('/', getAllUsers);
router.post('/', validateRegister, createUser);
router.put('/:id/role', updateUserRole);
router.put('/:id/status', updateUserStatus);

module.exports = router;
