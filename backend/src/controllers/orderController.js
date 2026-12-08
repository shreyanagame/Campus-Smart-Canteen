const crypto = require('crypto');
const Order = require('../models/Order');
const FoodItem = require('../models/FoodItem');
const User = require('../models/User');
const { notifyNewOrder } = require('../services/notificationService');
const {
  getISTDateTimeParts,
  resolveOrderMealPeriod,
  getMealPeriodOrderStatus,
  getPickupWindowForOrder
} = require('../utils/mealSchedule');

const attachPickupWindow = (orderDoc) => {
  if (!orderDoc) return orderDoc;
  const obj = typeof orderDoc.toObject === 'function' ? orderDoc.toObject() : { ...orderDoc };
  obj.pickupWindow = getPickupWindowForOrder(obj);
  return obj;
};

/**
 * Generate a unique coupon code with format CANTEEN-XXXXXX
 */
const generateCouponCode = () => {
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CANTEEN-${randomPart}`;
};

// @desc    Create a new meal pre-order
// @route   POST /api/orders
// @access  Private (All authenticated users: student, faculty, staff, admin)
const createOrder = async (req, res, next) => {
  try {
    const { foodItemId, quantity = 1, pickupDate, notes = '' } = req.body;

    const foodItem = await FoodItem.findById(foodItemId);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    const mealPeriod = resolveOrderMealPeriod(foodItem);
    const scheduleStatus = getMealPeriodOrderStatus(mealPeriod, new Date());
    if (!scheduleStatus.allowed) {
      return res.status(400).json({
        success: false,
        message: scheduleStatus.message,
        code: scheduleStatus.isRemovedFromSchedule ? 'MEAL_PERIOD_UNSUPPORTED' : 'ORDER_DEADLINE_PASSED',
        mealPeriod: scheduleStatus.mealPeriod,
        deadline: scheduleStatus.deadlineLabel,
        pickupWindow: scheduleStatus.pickupWindow
      });
    }

    const orderQty = parseInt(quantity, 10);
    if (Number.isNaN(orderQty) || orderQty < 1) {
      return res.status(400).json({
        success: false,
        message: 'Order quantity must be at least 1'
      });
    }

    const hasTrackedPortions = typeof foodItem.availablePortions === 'number';

    if (!foodItem.isAvailable || (hasTrackedPortions && foodItem.availablePortions <= 0)) {
      return res.status(400).json({
        success: false,
        message: `"${foodItem.name}" is currently Sold Out or unavailable for ordering`
      });
    }

    let decrementedStock = false;
    if (hasTrackedPortions) {
      if (orderQty > foodItem.availablePortions) {
        return res.status(400).json({
          success: false,
          message: `Only ${foodItem.availablePortions} portion(s) available for "${foodItem.name}". You cannot order ${orderQty}.`
        });
      }

      // Atomic conditional decrement to prevent overselling on concurrent orders
      const updatedFoodItem = await FoodItem.findOneAndUpdate(
        {
          _id: foodItem._id,
          isAvailable: true,
          availablePortions: { $gte: orderQty }
        },
        [
          {
            $set: {
              availablePortions: { $subtract: ['$availablePortions', orderQty] },
              isAvailable: {
                $gt: [{ $subtract: ['$availablePortions', orderQty] }, 0]
              }
            }
          }
        ],
        { new: true }
      );

      if (!updatedFoodItem) {
        const latest = await FoodItem.findById(foodItem._id);
        const remaining = latest && typeof latest.availablePortions === 'number' ? latest.availablePortions : 0;
        return res.status(400).json({
          success: false,
          message:
            remaining <= 0
              ? `"${foodItem.name}" is currently Sold Out`
              : `Insufficient portions available for "${foodItem.name}". Only ${remaining} portion(s) remaining.`
        });
      }
      decrementedStock = true;
    }

    // Target date defaults to today (Asia/Kolkata) UTC start of day if not specified
    const istParts = getISTDateTimeParts(new Date());
    const targetDate = pickupDate ? new Date(pickupDate) : new Date(`${istParts.dateStr}T00:00:00.000Z`);
    targetDate.setUTCHours(0, 0, 0, 0);

    const totalAmount = Math.round(foodItem.price * orderQty * 100) / 100;

    // Retry coupon generation if collision occurs
    let couponCode = generateCouponCode();
    let collisionCheck = await Order.findOne({ couponCode });
    while (collisionCheck) {
      couponCode = generateCouponCode();
      collisionCheck = await Order.findOne({ couponCode });
    }

    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        foodItem: foodItem._id,
        quantity: orderQty,
        unitPrice: foodItem.price,
        totalAmount,
        couponCode,
        pickupDate: targetDate,
        pickupWindow: scheduleStatus.pickupWindow,
        status: 'confirmed',
        stockDeducted: decrementedStock,
        notes: notes || ''
      });
    } catch (createErr) {
      if (decrementedStock) {
        await FoodItem.findByIdAndUpdate(foodItem._id, {
          $inc: { availablePortions: orderQty },
          $set: { isAvailable: true }
        });
      }
      throw createErr;
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('foodItem', 'name category servingPeriod price portionUnit description image availablePortions isAvailable')
      .populate('user', 'name email role department');

    // Trigger automated notification for Staff on successful Student/Faculty order
    await notifyNewOrder(order, foodItem, req.user);

    return res.status(201).json({
      success: true,
      message: 'Meal pre-order placed successfully',
      order: attachPickupWindow(populatedOrder)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all pre-orders for the currently authenticated user
// @route   GET /api/orders/my-orders
// @access  Private (All authenticated users)
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('foodItem', 'name category servingPeriod price portionUnit description isAvailable')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders: orders.map(attachPickupWindow)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single pre-order by ID
// @route   GET /api/orders/:id
// @access  Private (Owner of order, or Staff/Admin)
const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('foodItem', 'name category servingPeriod price portionUnit description')
      .populate('user', 'name email role department');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // RBAC: Verify ownership or elevated privileges
    const isOwner = order.user._id.toString() === req.user._id.toString();
    const isPrivileged = ['staff', 'admin'].includes(req.user.role);

    if (!isOwner && !isPrivileged) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to view another student\'s pre-order'
      });
    }

    return res.status(200).json({
      success: true,
      order: attachPickupWindow(order)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel an active pre-order
// @route   PUT /api/orders/:id/cancel
// @access  Private (Owner of order or Admin)
const cancelOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // RBAC: Verify ownership or admin privileges
    const isOwner = order.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to cancel another student\'s pre-order'
      });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'This pre-order is already cancelled'
      });
    }

    if (order.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Completed pre-orders cannot be cancelled'
      });
    }

    // Atomically transition to cancelled so concurrent requests cannot restore stock twice
    const previousOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        status: { $nin: ['cancelled', 'completed'] }
      },
      {
        $set: {
          status: 'cancelled',
          stockDeducted: false
        }
      },
      { new: false }
    );

    if (!previousOrder) {
      return res.status(400).json({
        success: false,
        message: 'This order cannot be cancelled in its current state'
      });
    }

    // Restore available portions only if stock was deducted for an active confirmed order
    const hadDeductedStock =
      previousOrder.status === 'confirmed' && previousOrder.stockDeducted !== false;
    if (hadDeductedStock) {
      await FoodItem.findOneAndUpdate(
        { _id: previousOrder.foodItem, availablePortions: { $type: 'number' } },
        {
          $inc: { availablePortions: previousOrder.quantity },
          $set: { isAvailable: true }
        }
      );
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('foodItem', 'name category servingPeriod price portionUnit')
      .populate('user', 'name email');

    return res.status(200).json({
      success: true,
      message: 'Pre-order cancelled successfully. Cancelled orders will not count toward active kitchen demand.',
      order: attachPickupWindow(populatedOrder)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get active pre-orders summary for a specific date (Kitchen Prep Planning)
// @route   GET /api/orders/summary
// @access  Private (Staff, Admin)
const getActivePreordersSummary = async (req, res, next) => {
  try {
    let targetDate;
    if (req.query.date) {
      targetDate = new Date(req.query.date);
    } else {
      targetDate = new Date();
    }
    targetDate.setUTCHours(0, 0, 0, 0);

    const summary = await Order.getActivePreordersSummaryForDate(targetDate);

    let totalActiveOrders = 0;
    let totalPortionsDemanded = 0;
    let totalPreorderValue = 0;

    summary.forEach((item) => {
      totalActiveOrders += item.activeOrdersCount;
      totalPortionsDemanded += item.totalQuantity;
      totalPreorderValue += item.totalValue;
    });

    return res.status(200).json({
      success: true,
      targetDate: targetDate.toISOString().split('T')[0],
      totalActiveOrders,
      totalPortionsDemanded,
      totalPreorderValue: Math.round(totalPreorderValue * 100) / 100,
      items: summary
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Record a counter walk-in order (Staff/Admin Order Management)
// @route   POST /api/orders/walkin
// @access  Private (Staff, Admin)
const createWalkinOrder = async (req, res, next) => {
  try {
    const {
      foodItemId,
      quantity = 1,
      customerName = 'Walk-in Customer',
      paymentStatus = 'paid',
      status = 'completed',
      notes = ''
    } = req.body;

    const foodItem = await FoodItem.findById(foodItemId);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    const orderQty = parseInt(quantity, 10);
    if (Number.isNaN(orderQty) || orderQty < 1) {
      return res.status(400).json({
        success: false,
        message: 'Order quantity must be at least 1'
      });
    }

    const hasTrackedPortions = typeof foodItem.availablePortions === 'number';
    if (!foodItem.isAvailable || (hasTrackedPortions && foodItem.availablePortions <= 0)) {
      return res.status(400).json({
        success: false,
        message: `"${foodItem.name}" is currently Sold Out or unavailable`
      });
    }

    let decrementedStock = false;
    if (hasTrackedPortions) {
      if (orderQty > foodItem.availablePortions) {
        return res.status(400).json({
          success: false,
          message: `Only ${foodItem.availablePortions} portion(s) available for "${foodItem.name}".`
        });
      }

      const updatedFoodItem = await FoodItem.findOneAndUpdate(
        {
          _id: foodItem._id,
          isAvailable: true,
          availablePortions: { $gte: orderQty }
        },
        [
          {
            $set: {
              availablePortions: { $subtract: ['$availablePortions', orderQty] },
              isAvailable: {
                $gt: [{ $subtract: ['$availablePortions', orderQty] }, 0]
              }
            }
          }
        ],
        { new: true }
      );

      if (!updatedFoodItem) {
        const latest = await FoodItem.findById(foodItem._id);
        const remaining = latest && typeof latest.availablePortions === 'number' ? latest.availablePortions : 0;
        return res.status(400).json({
          success: false,
          message:
            remaining <= 0
              ? `"${foodItem.name}" is currently Sold Out`
              : `Insufficient portions available for "${foodItem.name}". Only ${remaining} portion(s) remaining.`
        });
      }
      decrementedStock = true;
    }

    const istParts = getISTDateTimeParts(new Date());
    const targetDate = new Date(`${istParts.dateStr}T00:00:00.000Z`);
    targetDate.setUTCHours(0, 0, 0, 0);

    const totalAmount = Math.round(foodItem.price * orderQty * 100) / 100;

    let couponCode = generateCouponCode();
    let collisionCheck = await Order.findOne({ couponCode });
    while (collisionCheck) {
      couponCode = generateCouponCode();
      collisionCheck = await Order.findOne({ couponCode });
    }

    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        foodItem: foodItem._id,
        quantity: orderQty,
        unitPrice: foodItem.price,
        totalAmount,
        couponCode,
        pickupDate: targetDate,
        pickupWindow: 'Counter Walk-In',
        status,
        orderType: 'walkin',
        paymentStatus,
        customerName: (customerName || 'Walk-in Customer').trim() || 'Walk-in Customer',
        stockDeducted: decrementedStock,
        notes: notes || ''
      });
    } catch (createErr) {
      if (decrementedStock) {
        await FoodItem.findByIdAndUpdate(foodItem._id, {
          $inc: { availablePortions: orderQty },
          $set: { isAvailable: true }
        });
      }
      throw createErr;
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('foodItem', 'name category servingPeriod price portionUnit description image availablePortions isAvailable')
      .populate('user', 'name email role department');

    return res.status(201).json({
      success: true,
      message: 'Walk-in order recorded successfully',
      order: attachPickupWindow(populatedOrder)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all pre-orders and walk-in orders (Staff/Admin Order Management)
// @route   GET /api/orders
// @access  Private (Staff, Admin)
const getAllOrders = async (req, res, next) => {
  try {
    const { status, orderType, date } = req.query;
    const campusUserIds = await User.find({
      role: { $in: ['student', 'faculty'] }
    }).distinct('_id');

    const andConditions = [
      {
        $or: [
          { user: { $in: campusUserIds } },
          { orderType: 'walkin' }
        ]
      }
    ];

    if (status && status !== 'all') {
      andConditions.push({ status });
    }

    if (orderType && orderType !== 'all') {
      if (orderType === 'prebook') {
        andConditions.push({
          $or: [{ orderType: 'prebook' }, { orderType: { $exists: false } }]
        });
      } else {
        andConditions.push({ orderType });
      }
    }

    if (date) {
      const start = new Date(date);
      if (!Number.isNaN(start.getTime())) {
        start.setUTCHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setUTCHours(23, 59, 59, 999);
        andConditions.push({
          $or: [
            { createdAt: { $gte: start, $lte: end } },
            { pickupDate: start }
          ]
        });
      }
    }

    const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const orders = await Order.find(filter)
      .populate('foodItem', 'name category price portionUnit servingPeriod')
      .populate('user', 'name email role department')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders: orders.map(attachPickupWindow)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update order status & optional payment status
// @route   PUT /api/orders/:id/status
// @access  Private (Staff, Admin)
const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, paymentStatus } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cancelled orders are preserved in history and cannot be modified'
      });
    }

    if (order.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Completed orders are already finalized and cannot be modified'
      });
    }

    if (status === order.status) {
      if (paymentStatus && ['pending', 'paid', 'refunded'].includes(paymentStatus) && paymentStatus !== order.paymentStatus) {
        order.paymentStatus = paymentStatus;
        await order.save();
      }
      const sameOrder = await Order.findById(order._id)
        .populate('foodItem', 'name category price portionUnit servingPeriod')
        .populate('user', 'name email role department');

      return res.status(200).json({
        success: true,
        message: `Order updated successfully`,
        order: attachPickupWindow(sameOrder)
      });
    }

    const allowedTransitions = {
      pending: ['confirmed', 'preparing', 'ready', 'completed', 'cancelled'],
      confirmed: ['preparing', 'ready', 'completed', 'cancelled'],
      preparing: ['ready', 'completed', 'cancelled'],
      ready: ['completed', 'cancelled']
    };

    const validNext = allowedTransitions[order.status] || [];
    if (!validNext.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from "${order.status}" to "${status}".`
      });
    }

    let deductedOnConfirm = false;
    let restoredOnCancel = false;

    // Deduct stock ONLY when an un-deducted pending order transitions to an active/completed status
    if (order.status === 'pending' && ['confirmed', 'preparing', 'ready', 'completed'].includes(status) && !order.stockDeducted) {
      const foodItem = await FoodItem.findById(order.foodItem);
      if (foodItem && typeof foodItem.availablePortions === 'number') {
        const updatedFoodItem = await FoodItem.findOneAndUpdate(
          {
            _id: foodItem._id,
            isAvailable: true,
            availablePortions: { $gte: order.quantity }
          },
          [
            {
              $set: {
                availablePortions: { $subtract: ['$availablePortions', order.quantity] },
                isAvailable: {
                  $gt: [{ $subtract: ['$availablePortions', order.quantity] }, 0]
                }
              }
            }
          ],
          { new: true }
        );

        if (!updatedFoodItem) {
          const latest = await FoodItem.findById(foodItem._id);
          const remaining = latest && typeof latest.availablePortions === 'number' ? latest.availablePortions : 0;
          return res.status(400).json({
            success: false,
            message:
              remaining <= 0
                ? `"${foodItem.name}" is currently Sold Out and cannot be confirmed`
                : `Insufficient portions available for "${foodItem.name}". Only ${remaining} portion(s) remaining.`
          });
        }
        deductedOnConfirm = true;
      }
    }

    // Restore stock if staff cancels an order whose stock was already deducted
    if (status === 'cancelled' && order.stockDeducted) {
      await FoodItem.findOneAndUpdate(
        { _id: order.foodItem, availablePortions: { $type: 'number' } },
        {
          $inc: { availablePortions: order.quantity },
          $set: { isAvailable: true }
        }
      );
      order.stockDeducted = false;
      restoredOnCancel = true;
    }

    order.status = status;
    if (deductedOnConfirm) {
      order.stockDeducted = true;
    }
    if (paymentStatus && ['pending', 'paid', 'refunded'].includes(paymentStatus)) {
      order.paymentStatus = paymentStatus;
    } else if (status === 'cancelled' && order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
    }

    try {
      await order.save();
    } catch (saveErr) {
      if (deductedOnConfirm) {
        await FoodItem.findByIdAndUpdate(order.foodItem, {
          $inc: { availablePortions: order.quantity },
          $set: { isAvailable: true }
        });
      }
      if (restoredOnCancel) {
        await FoodItem.findOneAndUpdate(
          { _id: order.foodItem, availablePortions: { $type: 'number', $gte: order.quantity } },
          { $inc: { availablePortions: -order.quantity } }
        );
      }
      throw saveErr;
    }

    const populatedOrder = await Order.findById(order._id)
      .populate('foodItem', 'name category price portionUnit servingPeriod')
      .populate('user', 'name email role department');

    return res.status(200).json({
      success: true,
      message: `Order status updated to "${status}" successfully`,
      order: attachPickupWindow(populatedOrder)
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createOrder,
  createWalkinOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  getActivePreordersSummary
};
