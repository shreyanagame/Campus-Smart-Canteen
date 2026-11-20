const FoodItem = require('../models/FoodItem');
const DailyRecord = require('../models/DailyRecord');
const Order = require('../models/Order');

// @desc    Get all food items (menu)
// @route   GET /api/food-items
// @access  Public / Authenticated
const getAllFoodItems = async (req, res, next) => {
  try {
    const { category, servingPeriod, isAvailable, search } = req.query;
    const filter = {};

    if (category) {
      filter.category = category;
    }
    if (servingPeriod) {
      filter.servingPeriod = servingPeriod;
    }
    if (isAvailable !== undefined) {
      filter.isAvailable = isAvailable === 'true';
    } else if (req.user && (req.user.role === 'student' || req.user.role === 'faculty')) {
      // Students and faculty only see available food items for ordering
      filter.isAvailable = true;
    }
    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const foodItems = await FoodItem.find(filter).sort({ category: 1, name: 1 });

    return res.status(200).json({
      success: true,
      count: foodItems.length,
      data: foodItems
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single food item by ID
// @route   GET /api/food-items/:id
// @access  Public / Authenticated
const getFoodItemById = async (req, res, next) => {
  try {
    const foodItem = await FoodItem.findById(req.params.id);

    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    return res.status(200).json({
      success: true,
      data: foodItem
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new food item
// @route   POST /api/food-items
// @access  Private (Staff, Admin)
const createFoodItem = async (req, res, next) => {
  try {
    const { name, category, price, description, isAvailable, portionUnit, servingPeriod } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Food item name is required'
      });
    }

    // Check if food item with same name already exists (case-insensitive)
    const existing = await FoodItem.findOne({
      name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A food item named "${name.trim()}" already exists`
      });
    }

    // Determine serving period: use provided value or infer from category if standard meal session
    let resolvedServingPeriod = servingPeriod;
    if (!resolvedServingPeriod) {
      if (['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(category)) {
        resolvedServingPeriod = category;
      } else {
        resolvedServingPeriod = 'Lunch';
      }
    }

    const foodItem = await FoodItem.create({
      name: name.trim(),
      category: category || 'Lunch',
      servingPeriod: resolvedServingPeriod,
      price: parseFloat(price),
      description: description ? description.trim() : '',
      isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true,
      portionUnit: portionUnit ? portionUnit.trim() : 'plate',
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: 'Food item created successfully',
      data: foodItem
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a food item
// @route   PUT /api/food-items/:id
// @access  Private (Staff, Admin)
const updateFoodItem = async (req, res, next) => {
  try {
    const { name, category, price, description, isAvailable, portionUnit, servingPeriod } = req.body;

    let foodItem = await FoodItem.findById(req.params.id);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    // If name is being updated, check if new name conflicts with another item
    if (name && name.trim().toLowerCase() !== foodItem.name.toLowerCase()) {
      const existing = await FoodItem.findOne({
        name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
        _id: { $ne: req.params.id }
      });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `Another food item named "${name.trim()}" already exists`
        });
      }
      foodItem.name = name.trim();
    }

    if (category) foodItem.category = category;
    if (servingPeriod) foodItem.servingPeriod = servingPeriod;
    if (price !== undefined) foodItem.price = parseFloat(price);
    if (description !== undefined) foodItem.description = description ? description.trim() : '';
    if (isAvailable !== undefined) foodItem.isAvailable = Boolean(isAvailable);
    if (portionUnit) foodItem.portionUnit = portionUnit.trim();

    await foodItem.save();

    return res.status(200).json({
      success: true,
      message: 'Food item updated successfully',
      data: foodItem
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a food item (or deactivate if historical records exist)
// @route   DELETE /api/food-items/:id
// @access  Private (Staff, Admin)
const deleteFoodItem = async (req, res, next) => {
  try {
    const foodItem = await FoodItem.findById(req.params.id);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    // Check if food item is referenced in historical daily records or customer orders
    const recordsCount = await DailyRecord.countDocuments({ foodItem: req.params.id });
    const ordersCount = await Order.countDocuments({ foodItem: req.params.id });

    if (recordsCount > 0 || ordersCount > 0) {
      // Soft-delete / deactivate to preserve historical data integrity
      foodItem.isAvailable = false;
      await foodItem.save();

      const refDetails = [];
      if (recordsCount > 0) refDetails.push(`${recordsCount} daily record(s)`);
      if (ordersCount > 0) refDetails.push(`${ordersCount} order(s)`);

      return res.status(200).json({
        success: true,
        deactivated: true,
        message: `Food item has historical references (${refDetails.join(', ')}). It has been deactivated from active menu instead of deleting to preserve historical records.`,
        data: foodItem
      });
    }

    await FoodItem.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      deleted: true,
      message: 'Food item deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllFoodItems,
  getFoodItemById,
  createFoodItem,
  updateFoodItem,
  deleteFoodItem
};
