const mongoose = require('mongoose');
const DailyRecord = require('../models/DailyRecord');
const FoodItem = require('../models/FoodItem');

const ALLOWED_FILTER_PERIODS = ['Breakfast', 'Lunch', 'Snacks'];

// Helper to normalize date, foodItem, and servingPeriod filters
const buildAnalyticsFilter = ({ startDate, endDate, foodItem, servingPeriod }) => {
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
  if (foodItem && mongoose.Types.ObjectId.isValid(foodItem)) {
    filter.foodItem = new mongoose.Types.ObjectId(foodItem);
  }
  if (servingPeriod && ALLOWED_FILTER_PERIODS.includes(servingPeriod)) {
    filter.servingPeriod = servingPeriod;
  }
  return filter;
};

// Backwards-compatible alias
const getDateFilter = (startDate, endDate) => buildAnalyticsFilter({ startDate, endDate });

// @desc    Get overall food waste & canteen operations summary
// @route   GET /api/analytics/overview
// @access  Private (Staff, Admin)
const getOverview = async (req, res, next) => {
  try {
    const { startDate, endDate, foodItem, servingPeriod } = req.query;
    const matchFilter = buildAnalyticsFilter({ startDate, endDate, foodItem, servingPeriod });

    const records = await DailyRecord.find(matchFilter).populate('foodItem').sort({ date: -1 });

    let totalPrepared = 0;
    let totalSold = 0;
    let totalLeftovers = 0;
    let totalDiscarded = 0;
    let totalRetained = 0;
    let totalUnresolved = 0;
    let totalRevenue = 0;
    let estimatedWasteCost = 0;
    let estimatedLeftoverCost = 0;
    let stockoutCount = 0;
    let daysWithDiscardedLogged = 0;
    let draftRecordsCount = 0;
    let finalizedRecordsCount = 0;
    let validPriceItemCount = 0;

    records.forEach((r) => {
      totalPrepared += r.quantityPrepared || 0;
      totalSold += r.quantitySold || 0;
      totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, (r.quantityPrepared || 0) - (r.quantitySold || 0)));
      totalDiscarded += r.discardedQuantity || 0;
      totalRetained += r.retainedQuantity || 0;
      const unres = r.unresolvedQuantity !== undefined
        ? r.unresolvedQuantity
        : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      totalUnresolved += unres;

      if (r.status === 'finalized') finalizedRecordsCount++;
      else draftRecordsCount++;

      if (r.isStockout) stockoutCount++;
      if (r.discardedQuantity > 0) daysWithDiscardedLogged++;

      const price = r.foodItem && typeof r.foodItem.price === 'number' ? r.foodItem.price : 0;
      if (price > 0) validPriceItemCount++;
      totalRevenue += (r.quantitySold || 0) * price;
      estimatedWasteCost += (r.discardedQuantity || 0) * price;
      estimatedLeftoverCost += (r.leftoverQuantity || 0) * price;
    });

    // Calculate safe percentages (handle zero preparation safely without division by zero)
    const leftoverPercentage = totalPrepared > 0 ? ((totalLeftovers / totalPrepared) * 100).toFixed(2) : '0.00';
    const wastePercentage = totalPrepared > 0 ? ((totalDiscarded / totalPrepared) * 100).toFixed(2) : '0.00';
    const hasValidMenuPriceData = validPriceItemCount > 0;

    // Data quality and completeness check:
    // If leftovers exist but totalDiscarded is 0 across all records, actual discarded data might be unrecorded
    const isActualWasteDataComplete = records.length === 0 || totalDiscarded > 0 || totalLeftovers === 0;
    const dataQualityNote = !isActualWasteDataComplete
      ? 'Notice: Actual discarded food quantities were recorded as 0 or not separately reported. Leftover food is reported separately and should not be assumed to be 100% discarded waste.'
      : 'Actual discarded food data is tracked separately from leftover portions.';

    // Previous equivalent period comparison using actual stored records
    const computePeriodRates = (recs) => {
      let prep = 0;
      let sold = 0;
      let disc = 0;
      recs.forEach((r) => {
        prep += r.quantityPrepared || 0;
        sold += r.quantitySold || 0;
        disc += r.discardedQuantity || 0;
      });
      const rate = prep > 0 ? Number(((disc / prep) * 100).toFixed(2)) : 0;
      return {
        recordCount: recs.length,
        totalPrepared: prep,
        totalSold: sold,
        totalDiscarded: disc,
        wastePercentage: rate
      };
    };

    const formatIso = (d) => d.toISOString().split('T')[0];
    let previousPeriodComparison = {
      hasPreviousData: false,
      direction: 'insufficient_data',
      comparisonLabel: 'No prior period records available',
      currentPeriod: null,
      previousPeriod: null,
      rateDelta: null
    };

    const nonDateFilter = buildAnalyticsFilter({ foodItem, servingPeriod });

    if (startDate && endDate) {
      const curStart = new Date(startDate);
      curStart.setUTCHours(0, 0, 0, 0);
      const curEnd = new Date(endDate);
      curEnd.setUTCHours(23, 59, 59, 999);
      const daySpan = Math.max(1, Math.round((curEnd.getTime() - curStart.getTime() + 1) / 86400000));

      const prevEnd = new Date(curStart.getTime() - 1);
      const prevStart = new Date(curStart);
      prevStart.setUTCDate(prevStart.getUTCDate() - daySpan);
      prevStart.setUTCHours(0, 0, 0, 0);

      const prevRecords = await DailyRecord.find({
        ...nonDateFilter,
        date: { $gte: prevStart, $lte: prevEnd }
      });

      const curStats = computePeriodRates(records);
      const prevStats = computePeriodRates(prevRecords);
      const hasPrev = prevRecords.length > 0 && prevStats.totalPrepared > 0 && curStats.totalPrepared > 0;
      const delta = hasPrev ? Number((curStats.wastePercentage - prevStats.wastePercentage).toFixed(2)) : null;

      previousPeriodComparison = {
        hasPreviousData: hasPrev,
        direction: !hasPrev ? 'insufficient_data' : delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'unchanged',
        comparisonLabel: `${daySpan}-day equivalent period`,
        currentPeriod: { startDate: formatIso(curStart), endDate: formatIso(curEnd), ...curStats },
        previousPeriod: { startDate: formatIso(prevStart), endDate: formatIso(prevEnd), ...prevStats },
        rateDelta: delta
      };
    } else if (records.length > 0) {
      // Anchor consecutive 7-day comparison on the latest recorded date in filtered dataset
      const latestDate = new Date(records[0].date);
      latestDate.setUTCHours(0, 0, 0, 0);
      const curEnd = new Date(latestDate);
      curEnd.setUTCHours(23, 59, 59, 999);
      const curStart = new Date(latestDate);
      curStart.setUTCDate(curStart.getUTCDate() - 6);
      curStart.setUTCHours(0, 0, 0, 0);

      const prevEnd = new Date(curStart.getTime() - 1);
      const prevStart = new Date(curStart);
      prevStart.setUTCDate(prevStart.getUTCDate() - 7);
      prevStart.setUTCHours(0, 0, 0, 0);

      const curWindowRecs = records.filter((r) => r.date >= curStart && r.date <= curEnd);
      const prevWindowRecs = records.filter((r) => r.date >= prevStart && r.date <= prevEnd);

      const curStats = computePeriodRates(curWindowRecs);
      const prevStats = computePeriodRates(prevWindowRecs);
      const hasPrev = prevWindowRecs.length > 0 && prevStats.totalPrepared > 0 && curStats.totalPrepared > 0;
      const delta = hasPrev ? Number((curStats.wastePercentage - prevStats.wastePercentage).toFixed(2)) : null;

      previousPeriodComparison = {
        hasPreviousData: hasPrev,
        direction: !hasPrev ? 'insufficient_data' : delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'unchanged',
        comparisonLabel: 'Latest 7-day window vs previous 7 days',
        currentPeriod: { startDate: formatIso(curStart), endDate: formatIso(curEnd), ...curStats },
        previousPeriod: { startDate: formatIso(prevStart), endDate: formatIso(prevEnd), ...prevStats },
        rateDelta: delta
      };
    }

    return res.status(200).json({
      success: true,
      period: {
        startDate: startDate || (records.length ? records[records.length - 1].date.toISOString().split('T')[0] : null),
        endDate: endDate || (records.length ? records[0].date.toISOString().split('T')[0] : null),
        servingPeriod: servingPeriod || 'All'
      },
      summary: {
        totalRecords: records.length,
        totalPrepared,
        totalSold,
        totalLeftovers,
        totalDiscarded,
        totalRetained,
        totalUnresolved,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedWasteCost: Math.round(estimatedWasteCost * 100) / 100,
        estimatedDiscardedWasteCost: Math.round(estimatedWasteCost * 100) / 100,
        estimatedLeftoverCost: Math.round(estimatedLeftoverCost * 100) / 100,
        leftoverPercentage: parseFloat(leftoverPercentage),
        leftoverRate: parseFloat(leftoverPercentage),
        wastePercentage: parseFloat(wastePercentage),
        discardedWastePercentage: parseFloat(wastePercentage),
        actualDiscardedWasteRate: parseFloat(wastePercentage),
        stockoutCount,
        draftRecordsCount,
        finalizedRecordsCount,
        hasValidMenuPriceData
      },
      previousPeriodComparison,
      dataQuality: {
        isActualWasteDataComplete,
        daysWithDiscardedLogged,
        totalUnresolved,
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
    const { startDate, endDate, servingPeriod, threshold } = req.query;
    const matchFilter = buildAnalyticsFilter({ startDate, endDate, servingPeriod });
    const parsedThreshold = Math.max(1, Math.min(100, parseFloat(threshold) || 20));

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
            servingPeriod: r.foodItem.servingPeriod,
            price: r.foodItem.price,
            portionUnit: r.foodItem.portionUnit
          },
          totalPrepared: 0,
          totalSold: 0,
          totalLeftovers: 0,
          totalDiscarded: 0,
          totalRetained: 0,
          totalUnresolved: 0,
          stockoutCount: 0,
          daysRecorded: 0,
          highWasteDaysCount: 0
        });
      }

      const agg = itemAggregates.get(itemId);
      const prep = r.quantityPrepared || 0;
      const disc = r.discardedQuantity || 0;
      agg.totalPrepared += prep;
      agg.totalSold += r.quantitySold || 0;
      agg.totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, prep - (r.quantitySold || 0)));
      agg.totalDiscarded += disc;
      agg.totalRetained += r.retainedQuantity || 0;
      const unres = r.unresolvedQuantity !== undefined
        ? r.unresolvedQuantity
        : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      agg.totalUnresolved += unres;
      if (r.isStockout) agg.stockoutCount++;
      agg.daysRecorded++;
      const sessionWastePct = prep > 0 ? (disc / prep) * 100 : 0;
      if (prep > 0 && sessionWastePct >= parsedThreshold) {
        agg.highWasteDaysCount++;
      }
    });

    const results = Array.from(itemAggregates.values()).map((item) => {
      const leftoverPct = item.totalPrepared > 0 ? ((item.totalLeftovers / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const wastePct = item.totalPrepared > 0 ? ((item.totalDiscarded / item.totalPrepared) * 100).toFixed(2) : '0.00';
      const numericWastePct = parseFloat(wastePct);
      const price = typeof item.foodItem.price === 'number' ? item.foodItem.price : 0;
      const wasteCost = item.totalDiscarded * price;
      const leftoverCost = item.totalLeftovers * price;

      const avgPrepared = item.daysRecorded > 0 ? Math.round((item.totalPrepared / item.daysRecorded) * 10) / 10 : 0;
      const avgSold = item.daysRecorded > 0 ? Math.round((item.totalSold / item.daysRecorded) * 10) / 10 : 0;
      const avgDiscarded = item.daysRecorded > 0 ? Math.round((item.totalDiscarded / item.daysRecorded) * 10) / 10 : 0;

      // Simple transparent rule-based preparation suggestion using historical averages (+5% buffer over avg sold)
      let suggestedPrepQuantity = null;
      let suggestionReason = 'Insufficient preparation records for a suggestion.';
      if (item.daysRecorded > 0 && item.totalPrepared > 0) {
        const bufferTarget = Math.max(1, Math.round(avgSold * 1.05));
        suggestedPrepQuantity = bufferTarget;
        if (numericWastePct >= parsedThreshold && avgPrepared > bufferTarget) {
          suggestionReason = `Avg sold ${avgSold} vs avg prepared ${avgPrepared}. Reduce next batch toward ${bufferTarget} portions (+5% demand buffer).`;
        } else if (numericWastePct < 5 && avgSold >= avgPrepared) {
          const peakTarget = Math.max(bufferTarget, Math.ceil(avgPrepared * 1.05));
          suggestedPrepQuantity = peakTarget;
          suggestionReason = `High sell-through (avg sold ${avgSold}/${avgPrepared}). Consider preparing ~${peakTarget} portions (+5% buffer).`;
        } else {
          suggestionReason = `Based on avg sold (${avgSold} portions/session + 5% buffer), target ~${bufferTarget} portions.`;
        }
      }

      const isHighWaste = item.totalPrepared > 0 && numericWastePct >= parsedThreshold;
      const isRepeatedHighWaste = item.daysRecorded >= 2 && item.highWasteDaysCount >= 2;

      return {
        ...item,
        leftoverPercentage: parseFloat(leftoverPct),
        leftoverRate: parseFloat(leftoverPct),
        wastePercentage: numericWastePct,
        discardedWastePercentage: numericWastePct,
        actualDiscardedWasteRate: numericWastePct,
        estimatedWasteCost: Math.round(wasteCost * 100) / 100,
        estimatedDiscardedWasteCost: Math.round(wasteCost * 100) / 100,
        estimatedLeftoverCost: Math.round(leftoverCost * 100) / 100,
        hasValidPrice: price > 0,
        avgPrepared,
        avgSold,
        avgDiscarded,
        suggestedPrepQuantity,
        suggestionReason,
        isHighWaste,
        isRepeatedHighWaste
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
    const { interval = 'daily', startDate, endDate, foodItem, servingPeriod } = req.query;
    const matchFilter = buildAnalyticsFilter({ startDate, endDate, foodItem, servingPeriod });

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
          totalRetained: 0,
          totalUnresolved: 0,
          recordsCount: 0
        });
      }

      const point = timelineMap.get(key);
      point.totalPrepared += r.quantityPrepared || 0;
      point.totalSold += r.quantitySold || 0;
      point.totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, (r.quantityPrepared || 0) - (r.quantitySold || 0)));
      point.totalDiscarded += r.discardedQuantity || 0;
      point.totalRetained += r.retainedQuantity || 0;
      const unres = r.unresolvedQuantity !== undefined
        ? r.unresolvedQuantity
        : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      point.totalUnresolved += unres;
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
        totalRetained: p.totalRetained,
        totalUnresolved: p.totalUnresolved,
        recordsCount: p.recordsCount,
        leftoverPercentage: parseFloat(leftoverPct),
        leftoverRate: parseFloat(leftoverPct),
        wastePercentage: parseFloat(wastePct),
        discardedWastePercentage: parseFloat(wastePct),
        actualDiscardedWasteRate: parseFloat(wastePct)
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
          totalRetained: 0,
          totalUnresolved: 0,
          daysRecorded: 0
        });
      }

      const item = itemMap.get(itemId);
      item.totalPrepared += r.quantityPrepared || 0;
      item.totalSold += r.quantitySold || 0;
      item.totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, (r.quantityPrepared || 0) - (r.quantitySold || 0)));
      item.totalDiscarded += r.discardedQuantity || 0;
      item.totalRetained += r.retainedQuantity || 0;
      const unres = r.unresolvedQuantity !== undefined
        ? r.unresolvedQuantity
        : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      item.totalUnresolved += unres;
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

// @desc    Get Weekly Waste Reduction Scorecard (consecutive non-overlapping 7-day comparison)
// @route   GET /api/analytics/weekly-scorecard
// @access  Private (Staff, Admin)
const getWeeklyScorecard = async (req, res, next) => {
  try {
    const { referenceDate, foodItem } = req.query;

    // Use reference date if provided (e.g. '2026-10-27'), otherwise now
    const baseDate = referenceDate ? new Date(referenceDate) : new Date();
    baseDate.setUTCHours(0, 0, 0, 0);

    // Current 7-day period: [baseDate - 6 days, baseDate] inclusive (7 full calendar days)
    const currentEnd = new Date(baseDate);
    currentEnd.setUTCHours(23, 59, 59, 999);
    const currentStart = new Date(baseDate);
    currentStart.setUTCDate(currentStart.getUTCDate() - 6);
    currentStart.setUTCHours(0, 0, 0, 0);

    // Previous 7-day period: [baseDate - 13 days, baseDate - 7 days] inclusive (7 full calendar days, non-overlapping)
    const previousEnd = new Date(baseDate);
    previousEnd.setUTCDate(previousEnd.getUTCDate() - 7);
    previousEnd.setUTCHours(23, 59, 59, 999);
    const previousStart = new Date(baseDate);
    previousStart.setUTCDate(previousStart.getUTCDate() - 13);
    previousStart.setUTCHours(0, 0, 0, 0);

    const baseFilter = {};
    if (foodItem && mongoose.Types.ObjectId.isValid(foodItem)) {
      baseFilter.foodItem = new mongoose.Types.ObjectId(foodItem);
    }

    const [currentRecords, previousRecords] = await Promise.all([
      DailyRecord.find({
        ...baseFilter,
        date: { $gte: currentStart, $lte: currentEnd }
      }).populate('foodItem'),
      DailyRecord.find({
        ...baseFilter,
        date: { $gte: previousStart, $lte: previousEnd }
      }).populate('foodItem')
    ]);

    const aggregatePeriod = (records, start, end) => {
      let totalPrepared = 0;
      let totalSold = 0;
      let totalLeftovers = 0;
      let totalDiscarded = 0;
      let totalRetained = 0;
      let totalUnresolved = 0;

      records.forEach((r) => {
        totalPrepared += r.quantityPrepared || 0;
        totalSold += r.quantitySold || 0;
        totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, (r.quantityPrepared || 0) - (r.quantitySold || 0)));
        totalDiscarded += r.discardedQuantity || 0;
        totalRetained += r.retainedQuantity || 0;
        const unres = r.unresolvedQuantity !== undefined
          ? r.unresolvedQuantity
          : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
        totalUnresolved += unres;
      });

      const discardedWasteRate = totalPrepared > 0
        ? Number(((totalDiscarded / totalPrepared) * 100).toFixed(1))
        : 0;
      const leftoverRate = totalPrepared > 0
        ? Number(((totalLeftovers / totalPrepared) * 100).toFixed(1))
        : 0;

      const formatD = (d) => d.toISOString().split('T')[0];

      return {
        startDate: formatD(start),
        endDate: formatD(end),
        periodLabel: `${formatD(start)} → ${formatD(end)}`,
        recordCount: records.length,
        totalPrepared,
        totalSold,
        totalLeftovers,
        totalDiscarded,
        totalRetained,
        totalUnresolved,
        discardedWasteRate,
        leftoverRate
      };
    };

    const currentWeek = aggregatePeriod(currentRecords, currentStart, currentEnd);
    const previousWeek = aggregatePeriod(previousRecords, previousStart, previousEnd);

    // Strict comparability and safe reduction calculation
    let isComparable = true;
    let status = 'unchanged';
    let reductionPercentage = null;
    let message = '';

    if (currentWeek.recordCount === 0 && previousWeek.recordCount === 0) {
      isComparable = false;
      status = 'insufficient_data';
      reductionPercentage = null;
      message = 'No food records found in either 7-day period. Add daily records to generate comparison.';
    } else if (previousWeek.recordCount === 0) {
      isComparable = false;
      status = 'insufficient_data';
      reductionPercentage = null;
      message = 'Previous 7-day baseline has no recorded daily records. Periods are not comparable.';
    } else if (currentWeek.recordCount === 0) {
      isComparable = false;
      status = 'insufficient_data';
      reductionPercentage = null;
      message = 'Current 7-day period has no recorded daily records yet. Periods are not comparable.';
    } else if (previousWeek.totalPrepared === 0 || currentWeek.totalPrepared === 0) {
      isComparable = false;
      status = 'insufficient_data';
      reductionPercentage = null;
      message = 'One or both 7-day periods had zero food preparation recorded. Periods are not comparable.';
    } else {
      // Both periods have data and preparation > 0
      const diffDiscarded = previousWeek.totalDiscarded - currentWeek.totalDiscarded;

      if (previousWeek.totalDiscarded === 0 && currentWeek.totalDiscarded === 0) {
        status = 'zero_waste_maintained';
        reductionPercentage = 0;
        message = 'Zero discarded food waste sustained across both consecutive 7-day weeks!';
      } else if (previousWeek.totalDiscarded === 0 && currentWeek.totalDiscarded > 0) {
        status = 'new_waste_recorded';
        reductionPercentage = null; // Division by zero avoided, cannot report a misleading percentage
        message = `New actual discarded waste recorded (+${currentWeek.totalDiscarded} portions) vs 0 portions discarded in previous week.`;
      } else {
        const pct = Number(((diffDiscarded / previousWeek.totalDiscarded) * 100).toFixed(1));
        reductionPercentage = pct;

        if (pct > 0) {
          status = 'reduced';
          message = `${pct}% reduction in actual discarded food portions compared to previous week.`;
        } else if (pct < 0) {
          status = 'increased';
          message = `${Math.abs(pct)}% increase in actual discarded food portions compared to previous week.`;
        } else {
          status = 'unchanged';
          message = 'Actual discarded food portions remained unchanged compared to previous week.';
        }
      }
    }

    const differenceDiscarded = (previousWeek.recordCount > 0 && currentWeek.recordCount > 0)
      ? (previousWeek.totalDiscarded - currentWeek.totalDiscarded)
      : null;

    return res.status(200).json({
      success: true,
      scorecard: {
        isComparable,
        status,
        reductionPercentage,
        differenceDiscarded,
        rateDifference: Number((currentWeek.discardedWasteRate - previousWeek.discardedWasteRate).toFixed(1)),
        previousWastePercentage: previousWeek.discardedWasteRate,
        currentWastePercentage: currentWeek.discardedWasteRate,
        observedTrend: currentWeek.discardedWasteRate < previousWeek.discardedWasteRate
          ? 'improved'
          : (currentWeek.discardedWasteRate > previousWeek.discardedWasteRate ? 'worsened' : 'unchanged'),
        message,
        currentWeek,
        previousWeek
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Item-Wise Waste Accountability & Recurring Waste Insights
// @route   GET /api/analytics/item-accountability
// @access  Private (Staff, Admin)
const getItemAccountability = async (req, res, next) => {
  try {
    const { days = 30 } = req.query;
    const numDays = Math.max(1, Math.min(365, parseInt(days, 10) || 30));

    const cutoffDate = new Date();
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - numDays);
    cutoffDate.setUTCHours(0, 0, 0, 0);

    const [records, foodItems] = await Promise.all([
      DailyRecord.find({ date: { $gte: cutoffDate } }).populate('foodItem'),
      FoodItem.find({ isAvailable: true })
    ]);

    const itemMap = new Map();

    foodItems.forEach((fi) => {
      itemMap.set(fi._id.toString(), {
        foodItemId: fi._id,
        foodItemName: fi.name,
        category: fi.category,
        price: fi.price,
        portionUnit: fi.portionUnit,
        recordCount: 0,
        totalPrepared: 0,
        totalSold: 0,
        totalLeftovers: 0,
        totalDiscarded: 0,
        totalRetained: 0,
        totalUnresolved: 0,
        highWasteDaysCount: 0,
        disposalReasonsMap: {},
        datesRecorded: []
      });
    });

    records.forEach((r) => {
      if (!r.foodItem) return;
      const id = (r.foodItem._id || r.foodItem).toString();
      if (!itemMap.has(id)) {
        itemMap.set(id, {
          foodItemId: id,
          foodItemName: r.foodItem.name || 'Unknown Item',
          category: r.foodItem.category || 'General',
          price: r.foodItem.price || 0,
          portionUnit: r.foodItem.portionUnit || 'portion',
          recordCount: 0,
          totalPrepared: 0,
          totalSold: 0,
          totalLeftovers: 0,
          totalDiscarded: 0,
          totalRetained: 0,
          totalUnresolved: 0,
          highWasteDaysCount: 0,
          disposalReasonsMap: {},
          datesRecorded: []
        });
      }

      const item = itemMap.get(id);
      item.recordCount++;
      const prep = r.quantityPrepared || 0;
      const discarded = r.discardedQuantity || 0;
      item.totalPrepared += prep;
      item.totalSold += r.quantitySold || 0;
      item.totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, prep - (r.quantitySold || 0)));
      item.totalDiscarded += discarded;
      item.totalRetained += r.retainedQuantity || 0;
      const unres = r.unresolvedQuantity !== undefined
        ? r.unresolvedQuantity
        : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      item.totalUnresolved += unres;

      const dayDiscardRate = prep > 0 ? (discarded / prep) * 100 : 0;
      if (dayDiscardRate >= 20 || discarded >= 10) {
        item.highWasteDaysCount = (item.highWasteDaysCount || 0) + 1;
      }

      if (r.disposalReason) {
        item.disposalReasonsMap[r.disposalReason] = (item.disposalReasonsMap[r.disposalReason] || 0) + 1;
      }
      if (r.date) {
        item.datesRecorded.push(r.date.toISOString().split('T')[0]);
      }
    });

    const items = Array.from(itemMap.values())
      .filter((i) => i.recordCount > 0)
      .map((item) => {
        const discardedWasteRate = item.totalPrepared > 0
          ? Number(((item.totalDiscarded / item.totalPrepared) * 100).toFixed(1))
          : 0;
        const leftoverRate = item.totalPrepared > 0
          ? Number(((item.totalLeftovers / item.totalPrepared) * 100).toFixed(1))
          : 0;

        const disposalReasons = Object.entries(item.disposalReasonsMap).map(([reason, count]) => ({
          reason,
          count
        })).sort((a, b) => b.count - a.count);

        const topReason = disposalReasons.length > 0 ? disposalReasons[0].reason : '';

        const highWasteDaysCount = item.highWasteDaysCount || 0;
        const averageDailyDemand = item.recordCount > 0
          ? Math.round((item.totalSold / item.recordCount) * 10) / 10
          : 0;
        const averageDailyPrepared = item.recordCount > 0
          ? Math.round((item.totalPrepared / item.recordCount) * 10) / 10
          : 0;
        const averageDailyDiscarded = item.recordCount > 0
          ? Math.round((item.totalDiscarded / item.recordCount) * 10) / 10
          : 0;

        const isDataSufficient = item.recordCount >= 3;
        const isRecurringHighWaste = isDataSufficient && (highWasteDaysCount >= 2 || discardedWasteRate >= 20 || item.totalDiscarded >= 15);

        // Suggested preparation adjustment: cap preparation at actual demand + 5% buffer, reduce excess
        const suggestedPreparationCap = Math.round(averageDailyDemand * 1.05);
        const suggestedReductionPortions = Math.max(0, Math.round(averageDailyPrepared - suggestedPreparationCap));
        const suggestedReductionPercentage = averageDailyPrepared > 0
          ? Math.min(100, Math.round((suggestedReductionPortions / averageDailyPrepared) * 100))
          : 0;

        let accountabilityStatus = 'OPTIMAL';
        let recommendation = 'Observed discarded food waste is within normal operational targets.';

        if (!isDataSufficient) {
          accountabilityStatus = 'INSUFFICIENT_DATA';
          recommendation = `Insufficient historical data (${item.recordCount}/3 records). A minimum of 3 recorded days is required to evaluate recurring waste patterns and generate preparation suggestions.`;
        } else if (isRecurringHighWaste) {
          accountabilityStatus = 'HIGH_WASTE';
          if (topReason.toLowerCase().includes('overprepare') || topReason.toLowerCase().includes('over-prepare') || topReason.toLowerCase().includes('surplus')) {
            recommendation = `Consistently overprepared (${item.totalDiscarded} discarded portions across ${item.recordCount} days, ${highWasteDaysCount} high-waste day(s)). Actual daily demand averages ${averageDailyDemand} portions vs ${averageDailyPrepared} prepared. Recommend reducing preparation quantity by ${suggestedReductionPortions} portions (~${suggestedReductionPercentage}%) to cap daily preparation at ${suggestedPreparationCap} portions.`;
          } else if (topReason.toLowerCase().includes('spoil') || topReason.toLowerCase().includes('expire')) {
            recommendation = `High spoilage discard rate (${item.totalDiscarded} portions). Actual demand averages ${averageDailyDemand} portions. Suggest reviewing batch storage temperature and ingredient turnover.`;
          } else {
            recommendation = `Recurring high actual discarded waste rate (${discardedWasteRate}%). Actual demand averages ${averageDailyDemand} portions vs ${averageDailyPrepared} prepared. Recommend reducing preparation quantity by ${suggestedReductionPortions} portions (~${suggestedReductionPercentage}%) to cap daily preparation at ${suggestedPreparationCap} portions.`;
          }
        } else if (leftoverRate >= 20 && discardedWasteRate < 20) {
          accountabilityStatus = 'MODERATE_SURPLUS';
          recommendation = `High surplus leftovers (${leftoverRate}%) with low discards. Food is being retained; actual demand averages ${averageDailyDemand} portions. Review portion sizing and batch timing.`;
        } else if (discardedWasteRate > 0) {
          accountabilityStatus = 'LOW_WASTE';
          recommendation = `Low discarded waste (${discardedWasteRate}%). Average daily demand is ${averageDailyDemand} portions. Current preparation is well-aligned with demand.`;
        } else if (item.totalSold === item.totalPrepared && item.totalPrepared > 0) {
          accountabilityStatus = 'OPTIMAL';
          recommendation = `Frequently sells out with zero discards. Cautiously maintain preparation count around ${averageDailyPrepared} portions.`;
        }

        return {
          foodItemId: item.foodItemId,
          foodItemName: item.foodItemName,
          category: item.category,
          price: item.price,
          portionUnit: item.portionUnit,
          recordCount: item.recordCount,
          totalPrepared: item.totalPrepared,
          totalSold: item.totalSold,
          totalLeftovers: item.totalLeftovers,
          totalDiscarded: item.totalDiscarded,
          totalRetained: item.totalRetained,
          totalUnresolved: item.totalUnresolved,
          discardedWasteRate,
          leftoverRate,
          accountabilityStatus,
          isDataSufficient,
          highWasteDaysCount,
          averageDailyDemand,
          averageDailyPrepared,
          averageDailyDiscarded,
          suggestedReductionPortions,
          suggestedReductionPercentage,
          suggestedPreparationCap,
          disposalReasons,
          recommendation
        };
      })
      .sort((a, b) => {
        if (a.accountabilityStatus === 'HIGH_WASTE' && b.accountabilityStatus !== 'HIGH_WASTE') return -1;
        if (b.accountabilityStatus === 'HIGH_WASTE' && a.accountabilityStatus !== 'HIGH_WASTE') return 1;
        return b.totalDiscarded - a.totalDiscarded;
      });

    return res.status(200).json({
      success: true,
      windowDays: numDays,
      count: items.length,
      data: items
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOverview,
  getItemWiseAnalytics,
  getTrends,
  getMostWastedItems,
  getWeeklyScorecard,
  getItemAccountability
};
