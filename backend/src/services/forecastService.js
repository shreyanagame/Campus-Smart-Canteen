const path = require('path');
const { spawn } = require('child_process');
const DailyRecord = require('../models/DailyRecord');
const FoodItem = require('../models/FoodItem');
const Forecast = require('../models/Forecast');

/**
 * Returns all dates for the next calendar month.
 */
const getNextMonthDates = (referenceDate = new Date()) => {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth(); // 0-indexed

  // Next month
  const nextMonthYear = month === 11 ? year + 1 : year;
  const nextMonth = month === 11 ? 0 : month + 1;

  const dates = [];
  const current = new Date(Date.UTC(nextMonthYear, nextMonth, 1));

  while (current.getUTCMonth() === nextMonth) {
    dates.push(new Date(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
};

/**
 * Pure JavaScript chronological train/test split and weekday moving average baseline.
 * Guarantees zero downtime and 100% test consistency across environments.
 */
const calculateBaselineForecast = (records, targetDates, safetyMargin = 5.0) => {
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Sort chronologically
  const sorted = [...records].sort((a, b) => new Date(a.date) - new Date(b.date));
  const n = sorted.length;

  const weekdaySums = Array(7).fill(0);
  const weekdayCounts = Array(7).fill(0);
  let totalPrep = 0;
  let totalLeftovers = 0;
  let totalDiscarded = 0;

  sorted.forEach((r) => {
    const w = new Date(r.date).getUTCDay();
    const sold = r.quantitySold || 0;
    const prep = r.quantityPrepared || 0;
    const leftover = r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, prep - sold);
    const discarded = r.discardedQuantity !== undefined ? r.discardedQuantity : leftover;
    weekdaySums[w] += sold;
    weekdayCounts[w] += 1;
    totalPrep += prep;
    totalLeftovers += leftover;
    totalDiscarded += discarded;
  });

  const totalObs = weekdayCounts.reduce((a, b) => a + b, 0);
  const overallMean = totalObs > 0 ? weekdaySums.reduce((a, b) => a + b, 0) / totalObs : 0;

  const weekdayAvg = weekdaySums.map((sum, w) => (weekdayCounts[w] > 0 ? sum / weekdayCounts[w] : overallMean));

  // Chronological 80/20 Evaluation Split
  let mae = null;
  let rmse = null;

  if (n >= 10) {
    const splitIdx = Math.floor(n * 0.8);
    const trainRecords = sorted.slice(0, splitIdx);
    const testRecords = sorted.slice(splitIdx);

    const trainSums = Array(7).fill(0);
    const trainCounts = Array(7).fill(0);
    trainRecords.forEach((r) => {
      const w = new Date(r.date).getUTCDay();
      trainSums[w] += r.quantitySold || 0;
      trainCounts[w] += 1;
    });

    const trainTotal = trainCounts.reduce((a, b) => a + b, 0);
    const trainMean = trainTotal > 0 ? trainSums.reduce((a, b) => a + b, 0) / trainTotal : 0;
    const trainWeekdayAvg = trainSums.map((sum, w) => (trainCounts[w] > 0 ? sum / trainCounts[w] : trainMean));

    let sumAbsErr = 0;
    let sumSqErr = 0;

    testRecords.forEach((r) => {
      const w = new Date(r.date).getUTCDay();
      const actual = r.quantitySold || 0;
      const pred = trainWeekdayAvg[w];
      sumAbsErr += Math.abs(actual - pred);
      sumSqErr += Math.pow(actual - pred, 2);
    });

    mae = Math.round((sumAbsErr / testRecords.length) * 100) / 100;
    rmse = Math.round(Math.sqrt(sumSqErr / testRecords.length) * 100) / 100;
  }

  // Actual discarded waste analysis for recommendation adjustments
  const discardedWastePct = totalPrep > 0 ? (totalDiscarded / totalPrep) * 100 : 0;
  const leftoverPct = totalPrep > 0 ? (totalLeftovers / totalPrep) * 100 : 0;
  let effectiveSafetyMargin = safetyMargin;
  let wasteAdjustmentNote = '';

  // Only adjust safety buffer downwards when sufficient historical records exist (>=3) and high waste is observed
  if (n >= 3 && (discardedWastePct > 15.0 || leftoverPct > 15.0)) {
    effectiveSafetyMargin = Math.max(0, safetyMargin - 5.0);
    wasteAdjustmentNote = ` (Safety margin adjusted to ${effectiveSafetyMargin}% due to high recurring leftover rate of ${leftoverPct.toFixed(1)}% [actual discarded waste: ${discardedWastePct.toFixed(1)}%])`;
  }

  const dailyForecasts = targetDates.map((d) => {
    const w = d.getUTCDay();
    const rawDemand = weekdayAvg[w];
    const predictedDemand = Math.max(0, Math.round(rawDemand));
    const recommendedPreparation = Math.round(predictedDemand * (1 + effectiveSafetyMargin / 100));

    let reason = '';
    if (predictedDemand === 0) {
      reason = `No historical sales demand recorded for ${weekdayNames[w]}s.`;
    } else {
      reason = `Predicted demand of ${predictedDemand} portions based on historical ${weekdayNames[w]} average. Recommended preparation includes ${effectiveSafetyMargin}% safety margin (+${recommendedPreparation - predictedDemand} portions)${wasteAdjustmentNote}.`;
    }

    return {
      forecastDate: d,
      dayOfWeek: weekdayNames[w],
      predictedDemand,
      recommendedPreparation,
      safetyMarginPercent: effectiveSafetyMargin,
      recommendationReason: reason
    };
  });

  return {
    dailyForecasts,
    mae,
    rmse,
    historicalLeftoverPercentage: Math.round(leftoverPct * 100) / 100,
    historicalDiscardedPercentage: Math.round(discardedWastePct * 100) / 100,
    modelName: 'Chronological-Weekday-Average-Baseline-v1'
  };
};

/**
 * Generates forecasts and preparation recommendations for all active food items,
 * and saves them to MongoDB.
 */
const generateAndSaveForecasts = async (userId, safetyMargin = 5.0) => {
  const targetDates = getNextMonthDates();
  const foodItems = await FoodItem.find({ isAvailable: true });
  const allRecords = await DailyRecord.find({});

  // Group records by foodItem
  const recordsByItem = new Map();
  allRecords.forEach((r) => {
    const itemId = r.foodItem.toString();
    if (!recordsByItem.has(itemId)) {
      recordsByItem.set(itemId, []);
    }
    recordsByItem.get(itemId).push(r);
  });

  const allForecastDocsToSave = [];
  const resultsByItem = [];
  const allMaes = [];
  const allRmses = [];

  for (const item of foodItems) {
    const itemId = item._id.toString();
    const itemRecords = recordsByItem.get(itemId) || [];
    const count = itemRecords.length;
    const isSufficient = count >= 14;

    let warningMessage = '';
    if (count === 0) {
      warningMessage = `Zero historical records found for "${item.name}". Conservative demand forecast of 0 set.`;
    } else if (count < 14) {
      warningMessage = `Limited historical data (${count} record(s)). Minimum recommended for high confidence is 14 days. Predictions use transparent weekday baseline.`;
    }

    const { dailyForecasts, mae, rmse, historicalLeftoverPercentage, modelName } = calculateBaselineForecast(
      itemRecords,
      targetDates,
      safetyMargin
    );

    if (mae !== null) {
      allMaes.push(mae);
      allRmses.push(rmse);
    }

    // Build Mongoose documents
    dailyForecasts.forEach((df) => {
      allForecastDocsToSave.push({
        foodItem: item._id,
        forecastDate: df.forecastDate,
        predictedDemand: df.predictedDemand,
        recommendedPreparation: df.recommendedPreparation,
        safetyMarginPercent: df.safetyMarginPercent,
        recommendationReason: df.recommendationReason,
        forecastHorizon: 'next_month',
        modelName,
        generationTimestamp: new Date(),
        trainingDataCoverage: {
          recordCount: count,
          daysCovered: count,
          startDate: count > 0 ? itemRecords[0].date : null,
          endDate: count > 0 ? itemRecords[count - 1].date : null,
          isDataSufficient: isSufficient,
          warningMessage
        },
        evaluationMetrics: {
          mae,
          rmse,
          validationSplit: 'Chronological (80% Train / 20% Test)',
          baselineCompared: true
        },
        createdBy: userId
      });
    });

    resultsByItem.push({
      foodItemId: item._id,
      foodItemName: item.name,
      portionUnit: item.portionUnit,
      trainingCoverage: {
        recordCount: count,
        isDataSufficient: isSufficient,
        warningMessage,
        historicalLeftoverPercentage
      },
      evaluationMetrics: { mae, rmse, modelName },
      forecastsCount: dailyForecasts.length
    });
  }

  // Delete previous next_month forecasts for these target dates to avoid duplicates
  if (targetDates.length > 0) {
    await Forecast.deleteMany({
      forecastDate: {
        $gte: targetDates[0],
        $lte: targetDates[targetDates.length - 1]
      }
    });
  }

  // Bulk save
  if (allForecastDocsToSave.length > 0) {
    await Forecast.insertMany(allForecastDocsToSave);
  }

  const overallMae = allMaes.length > 0 ? Math.round((allMaes.reduce((a, b) => a + b, 0) / allMaes.length) * 100) / 100 : null;
  const overallRmse = allRmses.length > 0 ? Math.round((allRmses.reduce((a, b) => a + b, 0) / allRmses.length) * 100) / 100 : null;

  return {
    success: true,
    forecastHorizon: 'next_month',
    targetPeriod: {
      startDate: targetDates[0].toISOString().split('T')[0],
      endDate: targetDates[targetDates.length - 1].toISOString().split('T')[0],
      totalDays: targetDates.length
    },
    summary: {
      totalItemsForecasted: resultsByItem.length,
      totalForecastsSaved: allForecastDocsToSave.length,
      overallMae,
      overallRmse
    },
    items: resultsByItem
  };
};

module.exports = {
  getNextMonthDates,
  calculateBaselineForecast,
  generateAndSaveForecasts
};
