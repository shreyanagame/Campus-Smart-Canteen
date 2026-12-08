const { body, param, query, validationResult } = require('express-validator');

const ALLOWED_DISPOSAL_REASONS = [
  'Overcooked',
  'Spoiled',
  'Expired',
  'Unsold',
  'Over-prepared Batch',
  'End of Day Spoilage',
  'Cooking / Temperature Issue',
  'Customer Plate Return',
  'Other'
];

// Helper to format validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map((err) => ({
        field: err.path || err.param,
        message: err.msg
      }))
    });
  }
  next();
};

const validateRegister = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('role')
    .optional()
    .isIn(['student', 'faculty', 'staff', 'admin'])
    .withMessage('Role must be one of: student, faculty, staff, admin'),
  body('department')
    .optional()
    .trim(),
  body('phone')
    .optional()
    .trim(),
  handleValidationErrors
];

const validateLogin = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  body('role')
    .optional()
    .isIn(['student', 'faculty', 'staff', 'admin'])
    .withMessage('Role must be one of: student, faculty, staff, admin'),
  handleValidationErrors
];

const validateFoodItem = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Food item name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Food item name must be between 2 and 100 characters'),
  body('category')
    .optional()
    .isIn(['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Beverages', 'Dessert', 'Other'])
    .withMessage('Category must be one of: Breakfast, Lunch, Snacks, Dinner, Beverages, Dessert, Other'),
  body('servingPeriod')
    .optional()
    .isIn(['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'])
    .withMessage('Serving period must be one of: Breakfast, Lunch, Snacks, Dinner, All-Day'),
  body('price')
    .notEmpty()
    .withMessage('Price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('isAvailable')
    .optional()
    .isBoolean()
    .withMessage('isAvailable must be a boolean value'),
  body('availablePortions')
    .optional({ nullable: true })
    .isInt({ min: 0 })
    .withMessage('Available portions must be a non-negative integer'),
  body('image')
    .optional()
    .isString()
    .withMessage('Image must be a valid string'),
  body('description')
    .optional()
    .trim(),
  body('portionUnit')
    .optional()
    .trim(),
  body('availableFor')
    .optional()
    .isIn(['all', 'student', 'faculty'])
    .withMessage('availableFor must be one of: all, student, faculty'),
  handleValidationErrors
];

const validateDailyRecord = [
  body('date')
    .notEmpty()
    .withMessage('Date is required')
    .isISO8601()
    .withMessage('Date must be in valid ISO format (e.g. YYYY-MM-DD)'),
  body('foodItem')
    .notEmpty()
    .withMessage('Food item ID is required')
    .isMongoId()
    .withMessage('Invalid food item ID format'),
  body('quantityPrepared')
    .notEmpty()
    .withMessage('Quantity prepared is required')
    .isInt({ min: 0 })
    .withMessage('Quantity prepared must be a non-negative integer'),
  body('quantitySold')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Quantity sold must be a non-negative integer')
    .custom((value, { req }) => {
      const prepared = parseInt(req.body.quantityPrepared, 10);
      const sold = parseInt(value, 10);
      if (!isNaN(prepared) && !isNaN(sold) && sold > prepared) {
        throw new Error('Quantity sold cannot exceed quantity prepared');
      }
      return true;
    }),
  body('leftoverQuantity')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Leftover quantity must be a non-negative integer')
    .custom((value, { req }) => {
      const prepared = parseInt(req.body.quantityPrepared, 10);
      const leftovers = parseInt(value, 10);
      if (!isNaN(prepared) && !isNaN(leftovers) && leftovers > prepared) {
        throw new Error('Leftover quantity cannot exceed prepared quantity');
      }
      return true;
    }),
  body().custom((body) => {
    if (body.quantitySold === undefined && body.leftoverQuantity === undefined) {
      throw new Error('Either leftoverQuantity or quantitySold must be provided');
    }
    return true;
  }),
  body('discardedQuantity')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Discarded quantity must be a non-negative integer')
    .custom((value, { req }) => {
      const prepared = parseInt(req.body.quantityPrepared, 10);
      const sold = parseInt(req.body.quantitySold, 10);
      const leftover = parseInt(req.body.leftoverQuantity, 10);
      const discarded = parseInt(value, 10);
      const effectiveLeftovers = !isNaN(leftover)
        ? leftover
        : !isNaN(prepared) && !isNaN(sold)
        ? prepared - sold
        : Infinity;
      if (!isNaN(prepared) && !isNaN(discarded) && discarded > prepared) {
        throw new Error('Discarded quantity cannot exceed prepared quantity');
      }
      if (!isNaN(discarded) && discarded > effectiveLeftovers) {
        throw new Error('Discarded quantity cannot exceed leftover quantity');
      }
      return true;
    }),
  body('retainedQuantity')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Retained quantity must be a non-negative integer'),
  body().custom((body) => {
    const prepared = parseInt(body.quantityPrepared, 10);
    const sold = parseInt(body.quantitySold, 10);
    const leftover = parseInt(body.leftoverQuantity, 10);
    const discarded = parseInt(body.discardedQuantity, 10) || 0;
    const retained = parseInt(body.retainedQuantity, 10) || 0;
    const effectiveLeftovers = !isNaN(leftover)
      ? leftover
      : !isNaN(prepared) && !isNaN(sold)
      ? prepared - sold
      : Infinity;

    if (discarded + retained > effectiveLeftovers) {
      throw new Error('Discarded and retained portions combined cannot exceed total leftover portions');
    }
    return true;
  }),
  body('servingPeriod')
    .optional()
    .isIn(['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'])
    .withMessage('Serving period must be one of: Breakfast, Lunch, Snacks, Dinner, All-Day'),
  body('status')
    .optional()
    .isIn(['draft', 'finalized'])
    .withMessage('Status must be either draft or finalized'),
  body('disposalReason')
    .optional({ values: 'falsy' })
    .trim()
    .isIn(ALLOWED_DISPOSAL_REASONS)
    .withMessage(`Disposal reason must be one of: ${ALLOWED_DISPOSAL_REASONS.join(', ')}`),
  body('confirmedPreorders')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Confirmed preorders must be a non-negative integer'),
  body('isHolidayOrEvent')
    .optional()
    .isBoolean()
    .withMessage('isHolidayOrEvent must be boolean'),
  body('notes')
    .optional()
    .trim(),
  handleValidationErrors
];

const validateCreateOrder = [
  body('foodItemId')
    .notEmpty()
    .withMessage('Food item ID is required')
    .isMongoId()
    .withMessage('Invalid food item ID format'),
  body('quantity')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Quantity must be an integer between 1 and 50'),
  body('pickupDate')
    .optional()
    .isISO8601()
    .withMessage('Pickup date must be a valid ISO8601 date string'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Notes cannot exceed 200 characters'),
  handleValidationErrors
];

const validateWasteAction = [
  body('foodItem')
    .notEmpty()
    .withMessage('Target food item is required')
    .isMongoId()
    .withMessage('Invalid food item ID format'),
  body('actionTitle')
    .trim()
    .notEmpty()
    .withMessage('Action title is required')
    .isLength({ min: 3, max: 160 })
    .withMessage('Action title must be between 3 and 160 characters'),
  body('actionType')
    .optional()
    .isIn([
      'Reduce Preparation',
      'Adjust Batch Timing',
      'Portion Size Review',
      'Improve Storage & Reuse',
      'Other'
    ])
    .withMessage('Invalid action type'),
  body('targetServingPeriod')
    .optional()
    .isIn(['All-Day', 'Breakfast', 'Lunch', 'Snacks', 'Dinner'])
    .withMessage('Invalid serving period'),
  body('status')
    .optional()
    .isIn(['Pending', 'In Progress', 'Completed'])
    .withMessage('Status must be Pending, In Progress, or Completed'),
  body('targetReductionPercentage')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Target reduction percentage must be between 1 and 100'),
  handleValidationErrors
];

const validateNotificationsQuery = [
  query('unreadOnly')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('unreadOnly must be true or false'),
  query('type')
    .optional()
    .isIn(['new_order', 'low_availability', 'high_waste', 'daily_summary'])
    .withMessage('Invalid notification type filter'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be an integer between 1 and 100'),
  handleValidationErrors
];

const validateNotificationId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid notification ID format'),
  handleValidationErrors
];

const validateOrdersQuery = [
  query('status')
    .optional()
    .isIn(['all', 'pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'])
    .withMessage('Status filter must be one of: all, pending, confirmed, preparing, ready, completed, cancelled'),
  query('orderType')
    .optional()
    .isIn(['all', 'prebook', 'walkin'])
    .withMessage('Order type filter must be one of: all, prebook, walkin'),
  handleValidationErrors
];

const validateUpdateOrderStatus = [
  param('id')
    .isMongoId()
    .withMessage('Invalid order ID format'),
  body('status')
    .notEmpty()
    .withMessage('Order status is required')
    .isIn(['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'])
    .withMessage('Status must be one of: pending, confirmed, preparing, ready, completed, cancelled'),
  body('paymentStatus')
    .optional()
    .isIn(['pending', 'paid', 'refunded'])
    .withMessage('Payment status must be one of: pending, paid, refunded'),
  handleValidationErrors
];

const validateWalkinOrder = [
  body('foodItemId')
    .notEmpty()
    .withMessage('Food item ID is required')
    .isMongoId()
    .withMessage('Invalid food item ID format'),
  body('quantity')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Quantity must be an integer between 1 and 50'),
  body('customerName')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Customer name cannot exceed 100 characters'),
  body('paymentStatus')
    .optional()
    .isIn(['pending', 'paid'])
    .withMessage('Payment status must be pending or paid'),
  body('status')
    .optional()
    .isIn(['pending', 'confirmed', 'preparing', 'ready', 'completed'])
    .withMessage('Status must be one of: pending, confirmed, preparing, ready, completed'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Notes cannot exceed 200 characters'),
  handleValidationErrors
];

module.exports = {
  validateRegister,
  validateLogin,
  validateFoodItem,
  validateDailyRecord,
  validateCreateOrder,
  validateWasteAction,
  validateNotificationsQuery,
  validateNotificationId,
  validateOrdersQuery,
  validateUpdateOrderStatus,
  validateWalkinOrder,
  handleValidationErrors
};
