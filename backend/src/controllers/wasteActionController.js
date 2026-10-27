const WasteAction = require('../models/WasteAction');
const FoodItem = require('../models/FoodItem');
const DailyRecord = require('../models/DailyRecord');

// Helper to evaluate post-action waste reduction impact
const evaluateActionImpact = async (action) => {
  const targetId = action.foodItem?._id || action.foodItem;
  if (!targetId) {
    return {
      impact: 'pending_data',
      improvementNote: 'Target food item reference is missing.',
      postActionRecordCount: 0,
      postActionDiscardedAvg: 0
    };
  }

  // Look for daily records created on or after the action creation date
  const actionDate = new Date(action.createdAt);
  actionDate.setUTCHours(0, 0, 0, 0);

  const postRecords = await DailyRecord.find({
    foodItem: targetId,
    date: { $gte: actionDate }
  }).sort({ date: 1 });

  if (postRecords.length === 0) {
    return {
      impact: 'pending_data',
      improvementNote: 'Awaiting subsequent daily kitchen records to measure reduction impact.',
      postActionRecordCount: 0,
      postActionDiscardedAvg: 0
    };
  }

  let totalPrep = 0;
  let totalDiscarded = 0;
  postRecords.forEach((r) => {
    totalPrep += r.quantityPrepared || 0;
    totalDiscarded += r.discardedQuantity || 0;
  });

  const postAvgDiscarded = Number((totalDiscarded / postRecords.length).toFixed(1));
  const postDiscardedRate = totalPrep > 0 ? Number(((totalDiscarded / totalPrep) * 100).toFixed(1)) : 0;
  const baseline = action.baselineDiscardedPortions || 0;

  let impact = 'no_improvement';
  let improvementNote = 'Waste has not decreased compared to baseline.';

  if (baseline > 0 && postAvgDiscarded < baseline) {
    const saved = Number((baseline - postAvgDiscarded).toFixed(1));
    impact = 'improved';
    improvementNote = `Waste improved: Discarded portions dropped from ~${baseline} to ~${postAvgDiscarded} portions/day (~${saved} portions saved).`;
  } else if (baseline === 0 && postAvgDiscarded === 0) {
    impact = 'improved';
    improvementNote = 'Zero discarded waste maintained following action implementation.';
  }

  return {
    impact,
    improvementNote,
    postActionRecordCount: postRecords.length,
    postActionDiscardedAvg: postAvgDiscarded,
    postActionDiscardedRate: postDiscardedRate
  };
};

// @desc    Create a waste reduction action (Admin only)
// @route   POST /api/waste-actions
// @access  Private (Admin)
const createWasteAction = async (req, res, next) => {
  try {
    const {
      foodItem,
      actionTitle,
      actionType = 'Reduce Preparation',
      targetServingPeriod = 'All-Day',
      status = 'Pending',
      plannedActionDetails = '',
      targetReductionPercentage = 20,
      baselineDiscardedPortions,
      baselineWasteRate
    } = req.body;

    const item = await FoodItem.findById(foodItem);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    let calculatedBaseline = baselineDiscardedPortions;
    let calculatedRate = baselineWasteRate;

    // If baseline not explicitly passed, compute from recent daily records
    if (calculatedBaseline === undefined || calculatedRate === undefined) {
      const recentRecords = await DailyRecord.find({ foodItem })
        .sort({ date: -1 })
        .limit(7);

      if (recentRecords.length > 0) {
        let totalPrep = 0;
        let totalDiscarded = 0;
        recentRecords.forEach((r) => {
          totalPrep += r.quantityPrepared || 0;
          totalDiscarded += r.discardedQuantity || 0;
        });

        calculatedBaseline = Number((totalDiscarded / recentRecords.length).toFixed(1));
        calculatedRate = totalPrep > 0 ? Number(((totalDiscarded / totalPrep) * 100).toFixed(1)) : 0;
      } else {
        calculatedBaseline = 0;
        calculatedRate = 0;
      }
    }

    const action = await WasteAction.create({
      foodItem,
      actionTitle,
      actionType,
      targetServingPeriod,
      status,
      plannedActionDetails,
      targetReductionPercentage: parseInt(targetReductionPercentage, 10) || 20,
      baselineDiscardedPortions: calculatedBaseline,
      baselineWasteRate: calculatedRate,
      createdBy: req.user._id
    });

    const populated = await WasteAction.findById(action._id);
    const impactEvaluation = await evaluateActionImpact(populated);

    return res.status(201).json({
      success: true,
      message: 'Waste reduction action logged successfully',
      data: {
        ...populated.toObject(),
        impactAnalysis: impactEvaluation
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all waste reduction actions with post-action impact analysis
// @route   GET /api/waste-actions
// @access  Private (Staff, Admin)
const getAllWasteActions = async (req, res, next) => {
  try {
    const { status, foodItem } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (foodItem) filter.foodItem = foodItem;

    const actions = await WasteAction.find(filter).sort({ createdAt: -1 });

    const evaluatedActions = await Promise.all(
      actions.map(async (act) => {
        const impactAnalysis = await evaluateActionImpact(act);
        return {
          ...act.toObject(),
          impactAnalysis
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: evaluatedActions.length,
      data: evaluatedActions
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single waste reduction action
// @route   GET /api/waste-actions/:id
// @access  Private (Staff, Admin)
const getWasteActionById = async (req, res, next) => {
  try {
    const action = await WasteAction.findById(req.params.id);
    if (!action) {
      return res.status(404).json({
        success: false,
        message: 'Waste reduction action not found'
      });
    }

    const impactAnalysis = await evaluateActionImpact(action);

    return res.status(200).json({
      success: true,
      data: {
        ...action.toObject(),
        impactAnalysis
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update waste reduction action (Admin only)
// @route   PUT /api/waste-actions/:id
// @access  Private (Admin)
const updateWasteAction = async (req, res, next) => {
  try {
    let action = await WasteAction.findById(req.params.id);
    if (!action) {
      return res.status(404).json({
        success: false,
        message: 'Waste reduction action not found'
      });
    }

    const {
      actionTitle,
      actionType,
      targetServingPeriod,
      status,
      plannedActionDetails,
      targetReductionPercentage,
      resolutionNotes
    } = req.body;

    if (actionTitle !== undefined) action.actionTitle = actionTitle;
    if (actionType !== undefined) action.actionType = actionType;
    if (targetServingPeriod !== undefined) action.targetServingPeriod = targetServingPeriod;
    if (plannedActionDetails !== undefined) action.plannedActionDetails = plannedActionDetails;
    if (targetReductionPercentage !== undefined) action.targetReductionPercentage = targetReductionPercentage;
    if (resolutionNotes !== undefined) action.resolutionNotes = resolutionNotes;

    if (status !== undefined) {
      action.status = status;
      if (status === 'Completed' && !action.completedAt) {
        action.completedAt = new Date();
      } else if (status !== 'Completed') {
        action.completedAt = undefined;
      }
    }

    await action.save();

    const updated = await WasteAction.findById(action._id);
    const impactAnalysis = await evaluateActionImpact(updated);

    return res.status(200).json({
      success: true,
      message: 'Waste reduction action updated successfully',
      data: {
        ...updated.toObject(),
        impactAnalysis
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete waste reduction action (Admin only)
// @route   DELETE /api/waste-actions/:id
// @access  Private (Admin)
const deleteWasteAction = async (req, res, next) => {
  try {
    const action = await WasteAction.findById(req.params.id);
    if (!action) {
      return res.status(404).json({
        success: false,
        message: 'Waste reduction action not found'
      });
    }

    await WasteAction.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: 'Waste reduction action deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createWasteAction,
  getAllWasteActions,
  getWasteActionById,
  updateWasteAction,
  deleteWasteAction
};
