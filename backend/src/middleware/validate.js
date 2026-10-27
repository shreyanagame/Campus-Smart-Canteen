const { body, validationResult } = require('express-validator');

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
    .isIn(['Breakfast', 'Lunch', 'Snacks', 'Beverages', 'Dessert', 'Other'])
    .withMessage('Category must be one of: Breakfast, Lunch, Snacks, Beverages, Dessert, Other'),
  body('price')
    .notEmpty()
    .withMessage('Price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('isAvailable')
    .optional()
    .isBoolean()
    .withMessage('isAvailable must be a boolean value'),
  body('description')
    .optional()
    .trim(),
  body('portionUnit')
    .optional()
    .trim(),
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
      if (!isNaN(discarded) && discarded > effectiveLeftovers) {
        throw new Error('Discarded quantity cannot exceed leftover quantity');
      }
      return true;
    }),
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

module.exports = {
  validateRegister,
  validateLogin,
  validateFoodItem,
  validateDailyRecord,
  validateCreateOrder,
  handleValidationErrors
};
