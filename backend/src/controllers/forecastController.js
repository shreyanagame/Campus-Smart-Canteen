const Forecast = require('../models/Forecast');
const FoodItem = require('../models/FoodItem');
const Order = require('../models/Order');
const { generateAndSaveForecasts } = require('../services/forecastService');

// @desc    Trigger next-month demand forecast generation
// @route   POST /api/forecasts/generate
// @access  Private (Staff, Admin)
const triggerForecastGeneration = async (req, res, next) => {
  try {
    const safetyMargin = req.body.safetyMargin ? parseFloat(req.body.safetyMargin) : 5.0;

    const result = await generateAndSaveForecasts(req.user._id, safetyMargin);

    return res.status(200).json({
      success: true,
      message: `Next month demand forecasts successfully generated for ${result.summary.totalItemsForecasted} food items (${result.summary.totalForecastsSaved} daily predictions).`,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get forecasts with optional date range and food item filters
// @route   GET /api/forecasts
// @access  Private (Staff, Admin)
const getForecasts = async (req, res, next) => {
  try {
    const { date, startDate, endDate, foodItem } = req.query;
    const filter = {};

    if (date) {
      const d = new Date(date);
      d.setUTCHours(0, 0, 0, 0);
      filter.forecastDate = d;
    } else if (startDate || endDate) {
      filter.forecastDate = {};
      if (startDate) {
        const s = new Date(startDate);
        s.setUTCHours(0, 0, 0, 0);
        filter.forecastDate.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setUTCHours(23, 59, 59, 999);
        filter.forecastDate.$lte = e;
      }
    }

    if (foodItem) {
      filter.foodItem = foodItem;
    }

    const forecasts = await Forecast.find(filter)
      .populate('foodItem', 'name category price portionUnit')
      .populate('createdBy', 'name role')
      .sort({ forecastDate: 1, 'foodItem.name': 1 });

    return res.status(200).json({
      success: true,
      count: forecasts.length,
      data: forecasts
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get forecast evaluation summary and model performance metrics
// @route   GET /api/forecasts/summary
// @access  Private (Staff, Admin)
const getForecastSummary = async (req, res, next) => {
  try {
    const latestForecasts = await Forecast.find({})
      .populate('foodItem', 'name category portionUnit')
      .sort({ createdAt: -1 });

    if (latestForecasts.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No forecasts have been generated yet. Please trigger generation first.',
        summary: null
      });
    }

    // Deduplicate by foodItem to inspect latest evaluation metrics
    const itemMap = new Map();
    latestForecasts.forEach((f) => {
      if (!f.foodItem) return;
      const id = f.foodItem._id.toString();
      if (!itemMap.has(id)) {
        itemMap.set(id, {
          foodItemId: f.foodItem._id,
          name: f.foodItem.name,
          category: f.foodItem.category,
          portionUnit: f.foodItem.portionUnit,
          modelName: f.modelName,
          mae: f.evaluationMetrics ? f.evaluationMetrics.mae : null,
          rmse: f.evaluationMetrics ? f.evaluationMetrics.rmse : null,
          trainingCoverage: f.trainingDataCoverage,
          generationTimestamp: f.generationTimestamp
        });
      }
    });

    const items = Array.from(itemMap.values());
    const validMaes = items.filter((i) => i.mae !== null).map((i) => i.mae);
    const validRmses = items.filter((i) => i.rmse !== null).map((i) => i.rmse);

    const overallMae = validMaes.length > 0 ? Math.round((validMaes.reduce((a, b) => a + b, 0) / validMaes.length) * 100) / 100 : null;
    const overallRmse = validRmses.length > 0 ? Math.round((validRmses.reduce((a, b) => a + b, 0) / validRmses.length) * 100) / 100 : null;

    return res.status(200).json({
      success: true,
      summary: {
        totalItemsForecasted: items.length,
        totalForecastRows: latestForecasts.length,
        overallMae,
        overallRmse,
        modelName: items[0]?.modelName || 'Weekday-Average-Baseline-v1',
        generationTimestamp: items[0]?.generationTimestamp || null,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get preparation recommendations for a specific target date
// @route   GET /api/recommendations
// @access  Private (Staff, Admin)
const getDailyRecommendations = async (req, res, next) => {
  try {
    let targetDate;
    if (req.query.date) {
      targetDate = new Date(req.query.date);
    } else {
      // Default to tomorrow
      targetDate = new Date();
      targetDate.setUTCDate(targetDate.getUTCDate() + 1);
    }
    targetDate.setUTCHours(0, 0, 0, 0);

    const forecasts = await Forecast.find({ forecastDate: targetDate })
      .populate('foodItem', 'name category price portionUnit isAvailable');

    let totalSuggestedPreparation = 0;
    let totalPredictedDemand = 0;
    let totalActivePreorders = 0;

    const recommendations = await Promise.all(
      forecasts.map(async (f) => {
        // Query active pre-orders (excluding cancelled orders)
        const activePreorders = f.foodItem?._id
          ? await Order.getActivePreordersCount(f.foodItem._id, targetDate)
          : 0;

        totalActivePreorders += activePreorders;
        totalPredictedDemand += f.predictedDemand;

        // Preparation recommendations guarantee covering all active pre-orders
        const recommendedPreparation = Math.max(f.recommendedPreparation, activePreorders);
        totalSuggestedPreparation += recommendedPreparation;

        let recommendationReason = f.recommendationReason;
        if (activePreorders > 0) {
          recommendationReason += ` Includes ${activePreorders} active pre-order portion(s). Preparation floored to fulfill confirmed student/faculty demand.`;
        }

        return {
          foodItemId: f.foodItem?._id,
          foodItemName: f.foodItem?.name || 'Unknown Item',
          category: f.foodItem?.category || 'General',
          portionUnit: f.foodItem?.portionUnit || 'plate',
          price: f.foodItem?.price || 0,
          forecastDate: f.forecastDate.toISOString().split('T')[0],
          predictedDemand: f.predictedDemand,
          activePreorders,
          recommendedPreparation,
          safetyMarginPercent: f.safetyMarginPercent,
          recommendationReason,
          trainingCoverage: f.trainingDataCoverage
        };
      })
    );

    return res.status(200).json({
      success: true,
      targetDate: targetDate.toISOString().split('T')[0],
      count: recommendations.length,
      totals: {
        totalPredictedDemand,
        totalActivePreorders,
        totalSuggestedPreparation
      },
      recommendations
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  triggerForecastGeneration,
  getForecasts,
  getForecastSummary,
  getDailyRecommendations
};
