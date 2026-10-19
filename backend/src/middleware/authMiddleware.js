const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to authenticate JWT Bearer token
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const secret = process.env.JWT_SECRET || 'fallback_development_secret_key_12345';
      const decoded = jwt.verify(token, secret);

      const user = await User.findById(decoded.id).select('-passwordHash');

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User belonging to this token no longer exists'
        });
      }

      if (user.accountStatus !== 'active') {
        return res.status(403).json({
          success: false,
          message: `Account is ${user.accountStatus}. Please contact canteen administrator.`
        });
      }

      req.user = user;
      next();
    } catch (error) {
      console.error('[AuthMiddleware Error]', error.message);
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired authentication token'
      });
    }
  } else {
    return res.status(401).json({
      success: false,
      message: 'Authentication token is missing. Please provide Authorization Bearer token.'
    });
  }
};

// Middleware to enforce Role-Based Access Control (RBAC)
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access requires one of [${roles.join(', ')}] role privileges. Your role is '${req.user ? req.user.role : 'unauthenticated'}'.`
      });
    }
    next();
  };
};

module.exports = {
  protect,
  authorizeRoles
};
