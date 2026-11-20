const User = require('../models/User');
const generateToken = require('../utils/generateToken');

// @desc    Register a new user (Student / Faculty self-registration; bootstrap admin if no users exist)
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password, role, department, phone } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email address already exists'
      });
    }

    let assignedRole = role || 'student';

    // Security check: Restrict self-registration as staff or admin
    if (['staff', 'admin'].includes(assignedRole)) {
      const userCount = await User.countDocuments();

      if (assignedRole === 'admin') {
        // If there are already users, self-registration as admin is disallowed
        // (must be created by an existing admin)
        if (userCount > 0) {
          return res.status(403).json({
            success: false,
            message: 'Self-registration as staff or admin is restricted. Please register as student/faculty or contact administrator.'
          });
        }
        console.log(`[Bootstrap] Initial admin user account created for: ${email}`);
      } else if (assignedRole === 'staff') {
        const staffAccessCode = req.body.staffAccessCode;
        const validStaffCode = process.env.STAFF_ACCESS_CODE || 'CANTEEN_STAFF_2026';

        // Staff registration is permitted if userCount === 0 (bootstrap) or valid staff code is provided
        if (userCount === 0 || (staffAccessCode && staffAccessCode === validStaffCode)) {
          console.log(`[Auth] Staff user account created for: ${email}`);
        } else {
          return res.status(403).json({
            success: false,
            message: 'Self-registration as staff or admin is restricted. Please register as student/faculty or contact administrator.'
          });
        }
      }
    }

    // Create user
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash: password,
      role: assignedRole,
      department: department || '',
      phone: phone || '',
      accountStatus: 'active'
    });

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        accountStatus: user.accountStatus,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password, role } = req.body;

    // Find user and explicitly include passwordHash
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check account status
    if (user.accountStatus !== 'active') {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.accountStatus}. Please contact canteen administrator.`
      });
    }

    // Check role match if role was specified
    if (role && user.role !== role) {
      const formatRole = (r) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : '');
      return res.status(401).json({
        success: false,
        message: `Account type mismatch: this account is registered as ${formatRole(user.role)}, not ${formatRole(role)}.`
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        accountStatus: user.accountStatus
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged in user profile
// @route   GET /api/auth/me
// @access  Private (All authenticated roles)
const getMe = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      user: req.user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private (All authenticated roles)
const updateProfile = async (req, res, next) => {
  try {
    const { name, department, phone } = req.body;
    const user = await User.findById(req.user._id);

    if (name) user.name = name;
    if (department !== undefined) user.department = department;
    if (phone !== undefined) user.phone = phone;

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        phone: user.phone
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateProfile
};
