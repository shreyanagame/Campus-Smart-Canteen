const Notification = require('../models/Notification');
const User = require('../models/User');
const Order = require('../models/Order');
const DailyRecord = require('../models/DailyRecord');

/**
 * Configurable thresholds with safe defaults.
 */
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

const getHighWasteThreshold = () => {
  const raw = process.env.HIGH_WASTE_THRESHOLD;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return 20;
};

/**
 * Normalize a Date or date string to YYYY-MM-DD (UTC) and UTC start-of-day Date.
 */
const normalizeUTCDate = (dateInput = new Date()) => {
  const d = new Date(dateInput);
  d.setUTCHours(0, 0, 0, 0);
  return {
    dateObj: d,
    dateStr: d.toISOString().split('T')[0]
  };
};

/**
 * Create notifications for a list of target users while respecting dedupeKey uniqueness.
 */
const createNotificationsForUsers = async ({
  users,
  title,
  message,
  type,
  dedupeKey,
  metadata = {}
}) => {
  if (!users || users.length === 0) {
    return [];
  }

  let targetUsers = users;

  if (dedupeKey) {
    const userIds = users.map((u) => u._id);
    const existingRecipientIds = await Notification.find({
      recipient: { $in: userIds },
      dedupeKey
    }).distinct('recipient');

    const existingSet = new Set(existingRecipientIds.map((id) => id.toString()));
    targetUsers = users.filter((u) => !existingSet.has(u._id.toString()));
  }

  if (targetUsers.length === 0) {
    return [];
  }

  const created = [];
  for (const user of targetUsers) {
    try {
      const doc = await Notification.create({
        recipient: user._id,
        role: user.role,
        title,
        message,
        type,
        isRead: false,
        ...(dedupeKey ? { dedupeKey } : {}),
        metadata
      });
      created.push(doc);
    } catch (err) {
      // Safely ignore duplicate key race conditions
      if (err.code !== 11000) {
        console.error('[NotificationService Error]', err.message);
      }
    }
  }

  return created;
};

/**
 * A. New Order Notification
 * Triggered when a student or faculty member successfully places an order.
 * Notifies all active Staff users.
 */
const notifyNewOrder = async (order, foodItem, orderingUser) => {
  try {
    if (!order || !foodItem || !orderingUser) return [];
    if (!['student', 'faculty'].includes(orderingUser.role)) {
      return [];
    }

    const staffUsers = await User.find({
      role: 'staff',
      accountStatus: 'active'
    }).select('_id role');

    if (staffUsers.length === 0) return [];

    const { dateStr: pickupDateStr } = normalizeUTCDate(order.pickupDate);
    const roleLabel = orderingUser.role === 'faculty' ? 'Faculty' : 'Student';

    const title = `New Order: ${foodItem.name}`;
    const message = `${orderingUser.name} (${roleLabel}) placed an order for ${order.quantity} × ${foodItem.name} (Total: ₹${order.totalAmount}, Coupon: ${order.couponCode}, Pickup: ${pickupDateStr}).`;

    return await createNotificationsForUsers({
      users: staffUsers,
      title,
      message,
      type: 'new_order',
      dedupeKey: `new_order:${order._id.toString()}`,
      metadata: {
        orderId: order._id,
        foodItemId: foodItem._id,
        foodItemName: foodItem.name,
        quantity: order.quantity,
        totalAmount: order.totalAmount,
        couponCode: order.couponCode,
        pickupDate: pickupDateStr,
        orderedByRole: orderingUser.role
      }
    });
  } catch (err) {
    console.error('[NotificationService] notifyNewOrder failed:', err.message);
    return [];
  }
};

/**
 * B. Low Food Availability Alert
 * Tracks remaining portions using existing DailyRecord fields: (quantityPrepared - quantitySold).
 * Notifies Staff and Admin when remaining portions reach <= configurable threshold.
 * Prevents duplicate alerts for the same food item, date, and serving period condition.
 */
const checkAndNotifyLowAvailability = async (record, foodItem) => {
  try {
    if (!record) return [];

    const prep = Number(record.quantityPrepared);
    const sold = Number(record.quantitySold);

    // Handle zero or invalid prepared quantity safely
    if (!Number.isFinite(prep) || prep <= 0 || !Number.isFinite(sold)) {
      return [];
    }

    const remaining = Math.max(0, prep - sold);
    const threshold = getLowStockThreshold();

    if (remaining > threshold) {
      return [];
    }

    const recipients = await User.find({
      role: { $in: ['staff', 'admin'] },
      accountStatus: 'active'
    }).select('_id role');

    if (recipients.length === 0) return [];

    const { dateStr } = normalizeUTCDate(record.date);
    const foodItemId = foodItem?._id ? foodItem._id.toString() : record.foodItem.toString();
    const itemName = foodItem?.name || 'Food Item';
    const servingPeriod = record.servingPeriod || 'Lunch';

    const dedupeKey = `low_availability:${foodItemId}:${dateStr}:${servingPeriod}`;
    const title = `Low Food Availability: ${itemName}`;
    const message =
      remaining === 0
        ? `${itemName} (${servingPeriod} on ${dateStr}) has 0 remaining portions (Prepared: ${prep}, Sold: ${sold}).`
        : `Only ${remaining} portion(s) remaining for ${itemName} (${servingPeriod} on ${dateStr}; Prepared: ${prep}, Sold: ${sold}, Threshold: ${threshold}).`;

    return await createNotificationsForUsers({
      users: recipients,
      title,
      message,
      type: 'low_availability',
      dedupeKey,
      metadata: {
        foodItemId,
        foodItemName: itemName,
        date: dateStr,
        servingPeriod,
        quantityPrepared: prep,
        quantitySold: sold,
        remainingPortions: remaining,
        threshold
      }
    });
  } catch (err) {
    console.error('[NotificationService] checkAndNotifyLowAvailability failed:', err.message);
    return [];
  }
};

/**
 * C. High Food Waste Alert
 * After daily food records are saved or updated:
 *   Discarded Quantity = Prepared Quantity - Sold Quantity
 *   Waste Rate = (Discarded Quantity / Prepared Quantity) * 100
 * Notifies Admin when waste rate >= configurable threshold.
 * Prevents duplicate alerts for the same food item and date.
 */
const checkAndNotifyHighWaste = async (record, foodItem) => {
  try {
    if (!record) return [];

    const prep = Number(record.quantityPrepared);
    const sold = Number(record.quantitySold);

    // Handle prepared quantity equal to zero safely
    if (!Number.isFinite(prep) || prep <= 0 || !Number.isFinite(sold)) {
      return [];
    }

    const discardedQty = Math.max(0, prep - sold);
    const wasteRate = Number(((discardedQty / prep) * 100).toFixed(2));
    const threshold = getHighWasteThreshold();

    if (wasteRate < threshold) {
      return [];
    }

    const admins = await User.find({
      role: 'admin',
      accountStatus: 'active'
    }).select('_id role');

    if (admins.length === 0) return [];

    const { dateStr } = normalizeUTCDate(record.date);
    const foodItemId = foodItem?._id ? foodItem._id.toString() : record.foodItem.toString();
    const itemName = foodItem?.name || 'Food Item';

    const dedupeKey = `high_waste:${foodItemId}:${dateStr}`;
    const title = `High Food Waste Alert: ${itemName}`;
    const message = `${itemName} reached ${wasteRate}% waste on ${dateStr} (${discardedQty} discarded of ${prep} prepared; Sold: ${sold}, Threshold: ${threshold}%).`;

    return await createNotificationsForUsers({
      users: admins,
      title,
      message,
      type: 'high_waste',
      dedupeKey,
      metadata: {
        foodItemId,
        foodItemName: itemName,
        date: dateStr,
        quantityPrepared: prep,
        quantitySold: sold,
        discardedQuantity: discardedQty,
        wasteRate,
        threshold
      }
    });
  } catch (err) {
    console.error('[NotificationService] checkAndNotifyHighWaste failed:', err.message);
    return [];
  }
};

/**
 * Convenience helper to evaluate both record-based alerts after creating/updating a DailyRecord.
 */
const evaluateDailyRecordNotifications = async (record, foodItem) => {
  await Promise.all([
    checkAndNotifyLowAvailability(record, foodItem),
    checkAndNotifyHighWaste(record, foodItem)
  ]);
};

/**
 * D. Daily Sales and Waste Summary
 * Generates one daily summary notification for Admin for a given date.
 * Includes total orders, total sales, prepared quantity, sold quantity, discarded quantity, and waste percentage.
 * Prevents duplicate summaries for the same date.
 */
const generateDailySummaryNotification = async (targetDate = new Date()) => {
  try {
    const { dateObj, dateStr } = normalizeUTCDate(targetDate);

    const admins = await User.find({
      role: 'admin',
      accountStatus: 'active'
    }).select('_id role');

    if (admins.length === 0) {
      return { createdCount: 0, date: dateStr, skipped: true, reason: 'No active admin users' };
    }

    // Aggregate active orders for target date
    const activeOrders = await Order.find({
      pickupDate: dateObj,
      status: { $ne: 'cancelled' }
    }).select('quantity totalAmount');

    const totalOrders = activeOrders.length;
    const orderSales = activeOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    // Aggregate daily records for target date
    const records = await DailyRecord.find({ date: dateObj }).populate('foodItem', 'price');

    let preparedQuantity = 0;
    let soldQuantity = 0;
    let discardedQuantity = 0;
    let recordSales = 0;

    records.forEach((r) => {
      const prep = Number(r.quantityPrepared) || 0;
      const sold = Number(r.quantitySold) || 0;
      const disc = r.discardedQuantity !== undefined
        ? Number(r.discardedQuantity) || 0
        : Math.max(0, prep - sold);
      const unitPrice = r.foodItem && typeof r.foodItem.price === 'number' ? r.foodItem.price : 0;

      preparedQuantity += prep;
      soldQuantity += sold;
      discardedQuantity += disc;
      recordSales += sold * unitPrice;
    });

    const totalSales = Math.round((recordSales > 0 ? recordSales : orderSales) * 100) / 100;
    const wastePercentage = preparedQuantity > 0
      ? Number(((discardedQuantity / preparedQuantity) * 100).toFixed(2))
      : 0;

    const dedupeKey = `daily_summary:${dateStr}`;
    const title = `Daily Sales & Waste Summary (${dateStr})`;
    const message = `Summary for ${dateStr} — Orders: ${totalOrders}, Total Sales: ₹${totalSales.toFixed(2)}, Prepared: ${preparedQuantity}, Sold: ${soldQuantity}, Discarded: ${discardedQuantity}, Waste: ${wastePercentage}%.`;

    const created = await createNotificationsForUsers({
      users: admins,
      title,
      message,
      type: 'daily_summary',
      dedupeKey,
      metadata: {
        date: dateStr,
        totalOrders,
        totalSales,
        orderSales: Math.round(orderSales * 100) / 100,
        preparedQuantity,
        soldQuantity,
        discardedQuantity,
        wastePercentage
      }
    });

    return {
      createdCount: created.length,
      date: dateStr,
      summary: {
        totalOrders,
        totalSales,
        preparedQuantity,
        soldQuantity,
        discardedQuantity,
        wastePercentage
      }
    };
  } catch (err) {
    console.error('[NotificationService] generateDailySummaryNotification failed:', err.message);
    return { createdCount: 0, error: err.message };
  }
};

module.exports = {
  getLowStockThreshold,
  getHighWasteThreshold,
  notifyNewOrder,
  checkAndNotifyLowAvailability,
  checkAndNotifyHighWaste,
  evaluateDailyRecordNotifications,
  generateDailySummaryNotification
};
