const mongoose = require('mongoose');
const DailyRecord = require('../models/DailyRecord');
const FoodItem = require('../models/FoodItem');

// Helper to normalize date filter
const getDateFilter = (startDate, endDate) => {
  const filter = {};
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setUTCHours(0, 0, 0, 0);
      filter.date.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      filter.date.$lte = end;
    }
  }
  return filter;
};

// @desc    Get overall food waste & canteen operations summary
// @route   GET /api/analytics/overview
// @access  Private (Staff, Admin)
const getOverview = async (req, res, next) => {
  try {
    const { startDate, endDate, foodItem } = req.query;
    const matchFilter = getDateFilter(startDate, endDate);

    if (foodItem && mongoose.Types.ObjectId.isValid(foodItem)) {
      matchFilter.foodItem = new mongoose.Types.ObjectId(foodItem);
    }

    const records = await DailyRecord.find(matchFilter).populate('foodItem');

    let totalPrepared = 0;
    let totalSold = 0;
    let totalLeftovers = 0;
    let totalDiscarded = 0;
    let totalRevenue = 0;
    let estimatedWasteCost = 0;
    let estimatedLeftoverCost = 0;
    let stockoutCount = 0;
    let daysWithDiscardedLogged = 0;

    records.forEach((r) => {
      totalPrepared += r.quantityPrepared;
      totalSold += r.quantitySold;
      totalLeftovers += r.leftoverQuantity;
      totalDiscarded += r.discardedQuantity;
      if (r.isStockout) stockoutCount++;
      if (r.discardedQuantity > 0) daysWithDiscardedLogged++;

      const price = r.foodItem && r.foodItem.price ? r.foodItem.price : 0;
      totalRevenue += r.quantitySold * price;
      estimatedWasteCost += r.discardedQuantity * price;
      estimatedLeftoverCost += r.leftoverQuantity * price;
    });

    // Calculate safe percentages (handle zero preparation safely without division by zero)
    const leftoverPercentage = totalPrepared > 0 ? ((totalLeftovers / totalPrepared) * 100).toFixed(2) : '0.00';
    const wastePercentage = totalPrepared > 0 ? ((totalDiscarded / totalPrepared) * 100).toFixed(2) : '0.00';

    // Data quality and completeness check:
    // If leftovers exist but totalDiscarded is 0 across all records, actual discarded data might be unrecorded
    const isActualWasteDataComplete = records.length === 0 || totalDiscarded > 0 || totalLeftovers === 0;
    const dataQualityNote = !isActualWasteDataComplete
      ? 'Notice: Actual discarded food quantities were recorded as 0 or not separately reported. Leftover food is reported separately and should not be assumed to be 100% discarded waste.'
      : 'Actual discarded food data is tracked separately from leftover portions.';

    return res.status(200).json({
      success: true,
      period: {
        startDate: startDate || (records.length ? records[records.length - 1].date.toISOString().split('T')[0] : null),
        endDate: endDate || (records.length ? records[0].date.toISOString().split('T')[0] : null)
      },
      summary: {
        totalRecords: records.length,
        totalPrepared,
        totalSold,
        totalLeftovers,
        totalDiscarded,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedWasteCost: Math.round(estimatedWasteCost * 100) / 100,
        estimatedLeftoverCost: Math.round(estimatedLeftoverCost * 100) / 100,
        leftoverPercentage: parseFloat(leftoverPercentage),
        wastePercentage: parseFloat(wastePercentage),
        stockoutCount
      },
      dataQuality: {
        isActualWasteDataComplete,
        daysWithDiscardedLogged,
        note: dataQualityNote
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get item-wise waste and sales comparison
// @route   GET /api/analytics/item-wise
// @access  Private (Staff, Admin)
const getItemWiseAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const matchFilter = getDateFilter(startDate, endDate);

    const records = await DailyRecord.find(matchFilter).populate('foodItem');

    const itemAggregates = new Map();

    records.forEach((r) => {
      if (!r.foodItem) return;
      const itemId = r.foodItem._id.toString();

      if (!itemAggregates.has(itemId)) {
        itemAggregates.set(itemId, {
          foodItem: {
            id: r.foodItem._id,
            name: r.foodItem.name,
            category: r.foodItem.category,
            price: r.foodItem.price,
            portionUnit: r.foodItem.portionUnit
          },
          totalPrepared: 0,
          totalSold: 0,
          totalLeftovers: 0,
          totalDiscarded: 0,
          stockoutCount: 0,
          daysRecorded: 0
        });
      }

      const agg = itemAggregates.get(itemId);
      agg.totalPrepared += r.quantityPrepared;
      agg.totalSold += r.quantitySold;
      agg.totalLeftovers += r.leftoverQuantity;
      agg.totalDiscarded += r.discardedQuantity;
      if (r.isStockout) agg.stockoutCount++;
      agg.daysRecorded++;
    });

    const results = Array.from(itemAggregates.values()).map((item) => {
      const leftoverPct = item.totalPrepared > 0 ? ((item.totalLeftovers / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const wastePct = item.totalPrepared > 0 ? ((item.totalDiscarded / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const wasteCost = item.totalDiscarded * (item.foodItem.price || 0);

      return {
        ...item,
        leftoverPercentage: parseFloat(leftoverPct),
        wastePercentage: parseFloat(wastePct),
        estimatedWasteCost: Math.round(wasteCost * 100) / 100
      };
    });

    // Sort by total discarded descending, then leftovers descending
    results.sort((a, b) => b.totalDiscarded - a.totalDiscarded || b.totalLeftovers - a.totalLeftovers);

    return res.status(200).json({
      success: true,
      count: results.length,
      data: results
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get time-series trends (daily, weekly, monthly)
// @route   GET /api/analytics/trends
// @access  Private (Staff, Admin)
const getTrends = async (req, res, next) => {
  try {
    const { interval = 'daily', startDate, endDate, foodItem } = req.query;
    const matchFilter = getDateFilter(startDate, endDate);

    if (foodItem && mongoose.Types.ObjectId.isValid(foodItem)) {
      matchFilter.foodItem = new mongoose.Types.ObjectId(foodItem);
    }

    const records = await DailyRecord.find(matchFilter).sort({ date: 1 });

    const timelineMap = new Map();

    records.forEach((r) => {
      let key;
      const d = new Date(r.date);

      if (interval === 'monthly') {
        const year = d.getUTCFullYear();
        const month = String(d.getUTCMonth() + 1).padStart(2, '0');
        key = `${year}-${month}`;
      } else if (interval === 'weekly') {
        // Calculate ISO week
        const tempDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
        tempDate.setUTCDate(tempDate.getUTCDate() + 4 - (tempDate.getUTCDay() || 7));
        const yearStart = new Date(Date.UTC(tempDate.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil(((tempDate - yearStart) / 86400000 + 1) / 7);
        key = `${tempDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
      } else {
        // Default: daily
        key = d.toISOString().split('T')[0];
      }

      if (!timelineMap.has(key)) {
        timelineMap.set(key, {
          period: key,
          totalPrepared: 0,
          totalSold: 0,
          totalLeftovers: 0,
          totalDiscarded: 0,
          recordsCount: 0
        });
      }

      const point = timelineMap.get(key);
      point.totalPrepared += r.quantityPrepared;
      point.totalSold += r.quantitySold;
      point.totalLeftovers += r.leftoverQuantity;
      point.totalDiscarded += r.discardedQuantity;
      point.recordsCount++;
    });

    const trends = Array.from(timelineMap.values()).map((p) => {
      const leftoverPct = p.totalPrepared > 0 ? ((p.totalLeftovers / p.totalPrepared) * 100).toFixed(2) : '0.00';
      const wastePct = p.totalPrepared > 0 ? ((p.totalDiscarded / p.totalPrepared) * 100).toFixed(2) : '0.00';

      return {
        period: p.period,
        totalPrepared: p.totalPrepared,
        totalSold: p.totalSold,
        totalLeftovers: p.totalLeftovers,
        totalDiscarded: p.totalDiscarded,
        recordsCount: p.recordsCount,
        leftoverPercentage: parseFloat(leftoverPct),
        wastePercentage: parseFloat(wastePct)
      };
    });

    return res.status(200).json({
      success: true,
      interval,
      count: trends.length,
      data: trends
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get top most wasted food items
// @route   GET /api/analytics/most-wasted
// @access  Private (Staff, Admin)
const getMostWastedItems = async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 5;
    const { startDate, endDate } = req.query;
    const matchFilter = getDateFilter(startDate, endDate);

    const records = await DailyRecord.find(matchFilter).populate('foodItem');

    const itemMap = new Map();

    records.forEach((r) => {
      if (!r.foodItem) return;
      const itemId = r.foodItem._id.toString();

      if (!itemMap.has(itemId)) {
        itemMap.set(itemId, {
          foodItemId: r.foodItem._id,
          name: r.foodItem.name,
          category: r.foodItem.category,
          price: r.foodItem.price,
          portionUnit: r.foodItem.portionUnit,
          totalPrepared: 0,
          totalSold: 0,
          totalLeftovers: 0,
          totalDiscarded: 0,
          daysRecorded: 0
        });
      }

      const item = itemMap.get(itemId);
      item.totalPrepared += r.quantityPrepared;
      item.totalSold += r.quantitySold;
      item.totalLeftovers += r.leftoverQuantity;
      item.totalDiscarded += r.discardedQuantity;
      item.daysRecorded++;
    });

    const allItems = Array.from(itemMap.values()).map((item) => {
      const wastePct = item.totalPrepared > 0 ? ((item.totalDiscarded / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const leftoverPct = item.totalPrepared > 0 ? ((item.totalLeftovers / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const wasteCost = item.totalDiscarded * (item.price || 0);

      return {
        ...item,
        wastePercentage: parseFloat(wastePct),
        leftoverPercentage: parseFloat(leftoverPct),
        estimatedWasteCost: Math.round(wasteCost * 100) / 100
      };
    });

    // Top items by actual discarded quantity
    const byDiscarded = [...allItems]
      .sort((a, b) => b.totalDiscarded - a.totalDiscarded)
      .slice(0, limit);

    // Top items by leftover quantity
    const byLeftovers = [...allItems]
      .sort((a, b) => b.totalLeftovers - a.totalLeftovers)
      .slice(0, limit);

    // Top items by waste percentage (minimum 5 portions prepared to prevent 1-portion distortion)
    const byWastePercentage = [...allItems]
      .filter((i) => i.totalPrepared >= 5)
      .sort((a, b) => b.wastePercentage - a.wastePercentage)
      .slice(0, limit);

    return res.status(200).json({
      success: true,
      limit,
      byDiscarded,
      byLeftovers,
      byWastePercentage
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOverview,
  getItemWiseAnalytics,
  getTrends,
  getMostWastedItems
};
