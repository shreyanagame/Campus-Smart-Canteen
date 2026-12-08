const FoodItem = require('../models/FoodItem');
const DailyRecord = require('../models/DailyRecord');
const Order = require('../models/Order');

const getLowStockThreshold = () => {
  const raw = process.env.LOW_STOCK_THRESHOLD;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return 5;
};

const computeAvailabilityStatus = (item, threshold = getLowStockThreshold()) => {
  const hasNumericStock = typeof item.availablePortions === 'number' && !Number.isNaN(item.availablePortions);
  if (!item.isAvailable || (hasNumericStock && item.availablePortions <= 0)) {
    return 'Sold Out';
  }
  if (hasNumericStock && item.availablePortions <= threshold) {
    return 'Low Stock';
  }
  return 'Available';
};

const formatFoodItem = (doc, threshold = getLowStockThreshold(), soldToday = 0) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    soldToday,
    availabilityStatus: computeAvailabilityStatus(obj, threshold)
  };
};

const getSoldTodayMap = async (foodItemIds = null) => {
  const todayUTC = new Date();
  todayUTC.setUTCHours(0, 0, 0, 0);

  const matchStage = {
    pickupDate: todayUTC,
    status: { $in: ['confirmed', 'completed'] }
  };
  if (Array.isArray(foodItemIds) && foodItemIds.length > 0) {
    matchStage.foodItem = { $in: foodItemIds };
  }

  const rows = await Order.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$foodItem',
        soldToday: { $sum: '$quantity' }
      }
    }
  ]);

  const map = new Map();
  rows.forEach((row) => {
    if (row._id) {
      map.set(row._id.toString(), row.soldToday || 0);
    }
  });
  return map;
};

// @desc    Get all food items (menu)
// @route   GET /api/food-items
// @access  Public / Authenticated
const getAllFoodItems = async (req, res, next) => {
  try {
    const { category, servingPeriod, isAvailable, includeSoldOut, search } = req.query;
    const filter = {};
    const threshold = getLowStockThreshold();

    if (category) {
      filter.category = category;
    }
    if (servingPeriod) {
      filter.servingPeriod = servingPeriod;
    }

    if (isAvailable !== undefined) {
      filter.isAvailable = isAvailable === 'true';
    } else if (req.user && (req.user.role === 'student' || req.user.role === 'faculty')) {
      if (includeSoldOut === 'true') {
        // Show active items plus quantity-depleted (Sold Out) items on Student Menu
        filter.$or = [{ isAvailable: true }, { availablePortions: 0 }];
      } else {
        // Default: students/faculty only see currently available food items
        filter.isAvailable = true;
      }
    }

    if (req.user && (req.user.role === 'student' || req.user.role === 'faculty')) {
      const audienceOr = [
        { availableFor: 'all' },
        { availableFor: req.user.role },
        { availableFor: { $exists: false } }
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: audienceOr }];
        delete filter.$or;
      } else {
        filter.$or = audienceOr;
      }
    }

    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const foodItems = await FoodItem.find(filter).sort({ servingPeriod: 1, name: 1 });
    const soldTodayMap = await getSoldTodayMap(foodItems.map((i) => i._id));
    const formatted = foodItems.map((item) =>
      formatFoodItem(item, threshold, soldTodayMap.get(item._id.toString()) || 0)
    );

    return res.status(200).json({
      success: true,
      count: formatted.length,
      lowStockThreshold: threshold,
      data: formatted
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

    const soldTodayMap = await getSoldTodayMap([foodItem._id]);
    const soldToday = soldTodayMap.get(foodItem._id.toString()) || 0;

    return res.status(200).json({
      success: true,
      data: formatFoodItem(foodItem, getLowStockThreshold(), soldToday)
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
    const {
      name,
      category,
      price,
      description,
      isAvailable,
      portionUnit,
      servingPeriod,
      availablePortions,
      availableFor,
      image
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Food item name is required'
      });
    }

    // Check if food item with same name already exists (case-insensitive)
    const existing = await FoodItem.findOne({
      name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A food item named "${name.trim()}" already exists`
      });
    }

    // Determine serving period and category (avoiding duplicate entry in UI while preserving compatibility)
    let resolvedServingPeriod = servingPeriod;
    if (!resolvedServingPeriod) {
      if (['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(category)) {
        resolvedServingPeriod = category;
      } else {
        resolvedServingPeriod = 'Lunch';
      }
    }

    const resolvedCategory = category || (['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(resolvedServingPeriod) ? resolvedServingPeriod : 'Lunch');

    // Parse and validate availablePortions if provided
    let resolvedPortions = null;
    let resolvedIsAvailable = isAvailable !== undefined ? Boolean(isAvailable) : true;

    if (availablePortions !== undefined && availablePortions !== null && availablePortions !== '') {
      const num = Number(availablePortions);
      if (!Number.isInteger(num) || num < 0) {
        return res.status(400).json({
          success: false,
          message: 'Available portions must be a non-negative integer'
        });
      }
      resolvedPortions = num;
      // Smart availability: 0 portions -> Sold Out (isAvailable = false)
      if (resolvedPortions === 0) {
        resolvedIsAvailable = false;
      } else if (isAvailable === undefined) {
        resolvedIsAvailable = true;
      }
    }

    const foodItem = await FoodItem.create({
      name: name.trim(),
      category: resolvedCategory,
      servingPeriod: resolvedServingPeriod,
      price: parseFloat(price),
      description: description ? description.trim() : '',
      isAvailable: resolvedIsAvailable,
      availablePortions: resolvedPortions,
      image: typeof image === 'string' ? image.trim() : '',
      portionUnit: portionUnit ? portionUnit.trim() : 'plate',
      availableFor: ['all', 'student', 'faculty'].includes(availableFor) ? availableFor : 'all',
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: 'Food item created successfully',
      data: formatFoodItem(foodItem)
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
    const {
      name,
      category,
      price,
      description,
      isAvailable,
      portionUnit,
      servingPeriod,
      availablePortions,
      availableFor,
      image
    } = req.body;

    const foodItem = await FoodItem.findById(req.params.id);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    // If name is being updated, check if new name conflicts with another item
    if (name && name.trim().toLowerCase() !== foodItem.name.toLowerCase()) {
      const existing = await FoodItem.findOne({
        name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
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

    if (servingPeriod) {
      const allowedPeriods = ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'];
      if (!allowedPeriods.includes(servingPeriod)) {
        return res.status(400).json({
          success: false,
          message: `Invalid meal period "${servingPeriod}"`
        });
      }
      foodItem.servingPeriod = servingPeriod;
      if (!category && ['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(servingPeriod)) {
        foodItem.category = servingPeriod;
      }
    }

    if (category) {
      foodItem.category = category;
    }

    if (price !== undefined) {
      const parsedPrice = parseFloat(price);
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({
          success: false,
          message: 'Price must be a non-negative number'
        });
      }
      foodItem.price = parsedPrice;
    }

    if (description !== undefined) {
      foodItem.description = description ? description.trim() : '';
    }

    if (portionUnit !== undefined && portionUnit.trim()) {
      foodItem.portionUnit = portionUnit.trim();
    }

    if (image !== undefined) {
      foodItem.image = typeof image === 'string' ? image.trim() : '';
    }

    if (availableFor !== undefined) {
      if (!['all', 'student', 'faculty'].includes(availableFor)) {
        return res.status(400).json({
          success: false,
          message: `Invalid availableFor audience "${availableFor}"`
        });
      }
      foodItem.availableFor = availableFor;
    }

    if (availablePortions !== undefined) {
      if (availablePortions === null || availablePortions === '') {
        foodItem.availablePortions = null;
        if (isAvailable !== undefined) {
          foodItem.isAvailable = Boolean(isAvailable);
        }
      } else {
        const num = Number(availablePortions);
        if (!Number.isInteger(num) || num < 0) {
          return res.status(400).json({
            success: false,
            message: 'Available portions must be a non-negative integer'
          });
        }
        foodItem.availablePortions = num;
        if (num === 0) {
          foodItem.isAvailable = false;
        } else {
          foodItem.isAvailable = isAvailable !== undefined ? Boolean(isAvailable) : true;
        }
      }
    } else if (isAvailable !== undefined) {
      foodItem.isAvailable = Boolean(isAvailable);
    }

    await foodItem.save();

    return res.status(200).json({
      success: true,
      message: 'Food item updated successfully',
      data: formatFoodItem(foodItem)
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
      if (typeof foodItem.availablePortions === 'number') {
        foodItem.availablePortions = 0;
      }
      await foodItem.save();

      const refDetails = [];
      if (recordsCount > 0) refDetails.push(`${recordsCount} daily record(s)`);
      if (ordersCount > 0) refDetails.push(`${ordersCount} order(s)`);

      return res.status(200).json({
        success: true,
        deactivated: true,
        message: `Food item has historical references (${refDetails.join(', ')}). It has been deactivated from active menu instead of deleting to preserve historical records.`,
        data: formatFoodItem(foodItem)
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
