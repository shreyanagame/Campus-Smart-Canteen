const mongoose = require('mongoose');
const DailyRecord = require('../models/DailyRecord');
const FoodItem = require('../models/FoodItem');
const Order = require('../models/Order');
const { evaluateDailyRecordNotifications } = require('../services/notificationService');

// Helper to normalize any date string to UTC start of day (00:00:00.000)
const normalizeDate = (dateStr) => {
  const d = new Date(dateStr);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// @desc    Create a daily canteen record
// @route   POST /api/daily-records
// @access  Private (Staff, Admin)
const createDailyRecord = async (req, res, next) => {
  try {
    const {
      date,
      foodItem,
      servingPeriod = 'Lunch',
      quantityPrepared,
      quantitySold,
      leftoverQuantity,
      discardedQuantity,
      retainedQuantity = 0,
      disposalReason = '',
      status,
      confirmedPreorders = 0,
      isHolidayOrEvent = false,
      notes = ''
    } = req.body;

    // Validate that foodItem exists
    const item = await FoodItem.findById(foodItem);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found'
      });
    }

    const normalizedDate = normalizeDate(date);

    if (disposalReason && !DailyRecord.ALLOWED_DISPOSAL_REASONS.includes(disposalReason.trim())) {
      return res.status(400).json({
        success: false,
        message: `Invalid disposal reason: "${disposalReason}". Allowed values: ${DailyRecord.ALLOWED_DISPOSAL_REASONS.join(', ')}`
      });
    }

    // Prevent duplicate daily record for the same food item on the same date and serving period
    const existing = await DailyRecord.findOne({
      date: normalizedDate,
      foodItem,
      servingPeriod
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A daily record already exists for "${item.name}" on ${normalizedDate.toISOString().split('T')[0]} (${servingPeriod}). Please update the existing record instead of creating a duplicate.`
      });
    }

    const prep = parseInt(quantityPrepared, 10);
    if (isNaN(prep) || prep < 0) {
      return res.status(400).json({
        success: false,
        message: 'Prepared quantity must be a non-negative integer'
      });
    }

    let leftovers;
    let sold;

    if (leftoverQuantity !== undefined && quantitySold === undefined) {
      leftovers = parseInt(leftoverQuantity, 10);
      sold = prep - leftovers;
    } else if (quantitySold !== undefined && leftoverQuantity === undefined) {
      sold = parseInt(quantitySold, 10);
      leftovers = prep - sold;
    } else if (leftoverQuantity !== undefined && quantitySold !== undefined) {
      leftovers = parseInt(leftoverQuantity, 10);
      sold = parseInt(quantitySold, 10);
    } else {
      leftovers = 0;
      sold = prep;
    }

    // Validation checks
    if (isNaN(leftovers) || leftovers < 0) {
      return res.status(400).json({
        success: false,
        message: 'Leftover quantity cannot be negative'
      });
    }

    if (leftovers > prep) {
      return res.status(400).json({
        success: false,
        message: 'Leftover quantity cannot exceed quantity prepared'
      });
    }

    if (isNaN(sold) || sold < 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity sold cannot be negative'
      });
    }

    if (sold > prep) {
      return res.status(400).json({
        success: false,
        message: 'Quantity sold cannot exceed quantity prepared'
      });
    }

    let discarded;
    if (discardedQuantity !== undefined) {
      discarded = parseInt(discardedQuantity, 10);
    } else {
      // Since all leftover food is discarded at the end of the day, default discarded to leftovers
      discarded = leftovers;
    }

    if (isNaN(discarded) || discarded < 0) {
      return res.status(400).json({
        success: false,
        message: 'Discarded quantity cannot be negative'
      });
    }

    if (discarded > prep) {
      return res.status(400).json({
        success: false,
        message: 'Discarded quantity cannot exceed quantity prepared'
      });
    }

    if (discarded > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Discarded/wasted quantity cannot exceed leftover quantity'
      });
    }

    const retained = parseInt(retainedQuantity, 10) || 0;
    if (isNaN(retained) || retained < 0) {
      return res.status(400).json({
        success: false,
        message: 'Retained/reused quantity cannot be negative'
      });
    }

    if (retained > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Retained quantity cannot exceed leftover quantity'
      });
    }

    if (discarded + retained > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Discarded and retained portions combined cannot exceed total leftover portions'
      });
    }

    const unresolved = Math.max(0, leftovers - (discarded + retained));
    const effectiveStatus = status || 'draft';

    let preorders = parseInt(confirmedPreorders, 10);
    if (isNaN(preorders) || preorders === 0) {
      preorders = await Order.getActivePreordersCount(foodItem, normalizedDate);
    }

    const wastePercentage = prep > 0 ? Number(((discarded / prep) * 100).toFixed(2)) : 0;
    const leftoverRate = prep > 0 ? Number(((leftovers / prep) * 100).toFixed(2)) : 0;
    const discardedWastePercentage = prep > 0 ? Number(((discarded / prep) * 100).toFixed(2)) : 0;

    const record = await DailyRecord.create({
      date: normalizedDate,
      foodItem,
      servingPeriod,
      status: effectiveStatus,
      quantityPrepared: prep,
      quantitySold: sold,
      leftoverQuantity: leftovers,
      discardedQuantity: discarded,
      retainedQuantity: retained,
      unresolvedQuantity: unresolved,
      disposalReason: disposalReason || '',
      wastePercentage,
      discardedWastePercentage,
      leftoverRate,
      confirmedPreorders: preorders,
      isStockout: prep > 0 && sold >= prep,
      isHolidayOrEvent: Boolean(isHolidayOrEvent),
      notes: notes || '',
      createdBy: req.user._id
    });

    const populatedRecord = await DailyRecord.findById(record._id)
      .populate('foodItem', 'name category price portionUnit')
      .populate('createdBy', 'name role email');

    // Evaluate automated Low Food Availability & High Food Waste alerts
    await evaluateDailyRecordNotifications(record, item);

    return res.status(201).json({
      success: true,
      message: 'Daily canteen record created successfully',
      suggestion: populatedRecord.suggestion,
      data: populatedRecord
    });
  } catch (error) {
    // Handle MongoDB unique index error if race condition occurs
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate record: A record already exists for this food item on this date and serving period'
      });
    }
    next(error);
  }
};

// @desc    Get all daily canteen records with optional filters
// @route   GET /api/daily-records
// @access  Private (Staff, Admin)
const getAllDailyRecords = async (req, res, next) => {
  try {
    const { startDate, endDate, foodItem, date } = req.query;
    const filter = {};

    if (date) {
      filter.date = normalizeDate(date);
    } else if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = normalizeDate(startDate);
      if (endDate) filter.date.$lte = normalizeDate(endDate);
    }

    if (foodItem) {
      filter.foodItem = foodItem;
    }

    const records = await DailyRecord.find(filter)
      .populate('foodItem', 'name category price portionUnit')
      .populate('createdBy', 'name role email')
      .sort({ date: -1, 'foodItem.name': 1 });

    return res.status(200).json({
      success: true,
      count: records.length,
      data: records
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single daily record by ID
// @route   GET /api/daily-records/:id
// @access  Private (Staff, Admin)
const getDailyRecordById = async (req, res, next) => {
  try {
    const record = await DailyRecord.findById(req.params.id)
      .populate('foodItem', 'name category price portionUnit')
      .populate('createdBy', 'name role email');

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Daily record not found'
      });
    }

    return res.status(200).json({
      success: true,
      data: record
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update an existing daily record
// @route   PUT /api/daily-records/:id
// @access  Private (Staff, Admin)
const updateDailyRecord = async (req, res, next) => {
  try {
    const record = await DailyRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Daily record not found'
      });
    }

    const {
      servingPeriod,
      quantityPrepared,
      quantitySold,
      leftoverQuantity,
      discardedQuantity,
      retainedQuantity,
      disposalReason,
      status,
      confirmedPreorders,
      isHolidayOrEvent,
      notes
    } = req.body;

    const prep = quantityPrepared !== undefined ? parseInt(quantityPrepared, 10) : record.quantityPrepared;
    let sold;
    let leftovers;

    if (leftoverQuantity !== undefined && quantitySold === undefined) {
      leftovers = parseInt(leftoverQuantity, 10);
      sold = prep - leftovers;
    } else if (quantitySold !== undefined && leftoverQuantity === undefined) {
      sold = parseInt(quantitySold, 10);
      leftovers = prep - sold;
    } else if (leftoverQuantity !== undefined && quantitySold !== undefined) {
      leftovers = parseInt(leftoverQuantity, 10);
      sold = parseInt(quantitySold, 10);
    } else {
      sold = record.quantitySold;
      leftovers = record.leftoverQuantity;
    }

    if (isNaN(prep) || prep < 0) {
      return res.status(400).json({
        success: false,
        message: 'Prepared quantity must be a non-negative integer'
      });
    }

    if (isNaN(sold) || sold < 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity sold cannot be negative'
      });
    }

    if (isNaN(leftovers) || leftovers < 0) {
      return res.status(400).json({
        success: false,
        message: 'Leftover quantity cannot be negative'
      });
    }

    if (sold > prep) {
      return res.status(400).json({
        success: false,
        message: 'Quantity sold cannot exceed quantity prepared'
      });
    }

    if (leftovers > prep) {
      return res.status(400).json({
        success: false,
        message: 'Leftover quantity cannot exceed quantity prepared'
      });
    }

    let discarded = discardedQuantity !== undefined ? parseInt(discardedQuantity, 10) : record.discardedQuantity;
    if (discardedQuantity === undefined && leftoverQuantity !== undefined && (record.discardedQuantity === 0 || record.discardedQuantity === undefined)) {
      discarded = leftovers;
    }

    if (isNaN(discarded) || discarded < 0) {
      return res.status(400).json({
        success: false,
        message: 'Discarded quantity cannot be negative'
      });
    }

    if (discarded > prep) {
      return res.status(400).json({
        success: false,
        message: 'Discarded quantity cannot exceed quantity prepared'
      });
    }

    if (discarded > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Discarded/wasted quantity cannot exceed leftover quantity'
      });
    }

    const retained = retainedQuantity !== undefined ? parseInt(retainedQuantity, 10) : (record.retainedQuantity || 0);

    if (isNaN(retained) || retained < 0) {
      return res.status(400).json({
        success: false,
        message: 'Retained/reused quantity cannot be negative'
      });
    }

    if (retained > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Retained quantity cannot exceed leftover quantity'
      });
    }

    if (discarded + retained > leftovers) {
      return res.status(400).json({
        success: false,
        message: 'Discarded and retained portions combined cannot exceed total leftover portions'
      });
    }

    const unresolved = Math.max(0, leftovers - (discarded + retained));
    const effectiveStatus = status || (unresolved === 0 ? 'finalized' : (record.status || 'draft'));

    const wastePercentage = prep > 0 ? Number(((discarded / prep) * 100).toFixed(2)) : 0;
    const leftoverRate = prep > 0 ? Number(((leftovers / prep) * 100).toFixed(2)) : 0;
    const discardedWastePercentage = prep > 0 ? Number(((discarded / prep) * 100).toFixed(2)) : 0;

    if (servingPeriod) record.servingPeriod = servingPeriod;
    record.status = effectiveStatus;
    record.quantityPrepared = prep;
    record.quantitySold = sold;
    record.leftoverQuantity = leftovers;
    record.discardedQuantity = discarded;
    record.retainedQuantity = retained;
    record.unresolvedQuantity = unresolved;
    if (disposalReason !== undefined && disposalReason !== '' && !DailyRecord.ALLOWED_DISPOSAL_REASONS.includes(disposalReason.trim())) {
      return res.status(400).json({
        success: false,
        message: `Invalid disposal reason: "${disposalReason}". Allowed values: ${DailyRecord.ALLOWED_DISPOSAL_REASONS.join(', ')}`
      });
    }

    if (disposalReason !== undefined) record.disposalReason = disposalReason.trim();
    record.wastePercentage = wastePercentage;
    record.discardedWastePercentage = discardedWastePercentage;
    record.leftoverRate = leftoverRate;
    if (confirmedPreorders !== undefined) record.confirmedPreorders = parseInt(confirmedPreorders, 10);
    if (isHolidayOrEvent !== undefined) record.isHolidayOrEvent = Boolean(isHolidayOrEvent);
    if (notes !== undefined) record.notes = notes;
    record.isStockout = prep > 0 && sold >= prep;

    await record.save();

    const updated = await DailyRecord.findById(record._id)
      .populate('foodItem', 'name category price portionUnit')
      .populate('createdBy', 'name role email');

    // Re-evaluate automated Low Food Availability & High Food Waste alerts after update
    await evaluateDailyRecordNotifications(record, updated.foodItem);

    return res.status(200).json({
      success: true,
      message: 'Daily record updated successfully',
      suggestion: updated.suggestion,
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a daily record
// @route   DELETE /api/daily-records/:id
// @access  Private (Staff, Admin)
const deleteDailyRecord = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid daily record ID'
      });
    }

    const record = await DailyRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Daily record not found'
      });
    }

    await DailyRecord.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: 'Daily record deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get preparation and sales summary for a specific date
// @route   GET /api/daily-records/summary/daily
// @access  Private (Staff, Admin)
const getDailySummary = async (req, res, next) => {
  try {
    const queryDate = req.query.date ? normalizeDate(req.query.date) : normalizeDate(new Date());

    const records = await DailyRecord.find({ date: queryDate })
      .populate('foodItem', 'name category price portionUnit');

    let totalPrepared = 0;
    let totalSold = 0;
    let totalLeftovers = 0;
    let totalDiscarded = 0;
    let totalRetained = 0;
    let totalUnresolved = 0;
    let totalRevenue = 0;
    let estimatedDiscardedWasteCost = 0;
    let estimatedLeftoverCost = 0;
    let draftCount = 0;
    let finalizedCount = 0;

    records.forEach((r) => {
      totalPrepared += r.quantityPrepared || 0;
      totalSold += r.quantitySold || 0;
      totalLeftovers += (r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, (r.quantityPrepared || 0) - (r.quantitySold || 0)));
      totalDiscarded += r.discardedQuantity || 0;
      totalRetained += r.retainedQuantity || 0;
      totalUnresolved += r.unresolvedQuantity !== undefined ? r.unresolvedQuantity : Math.max(0, (r.leftoverQuantity || 0) - ((r.discardedQuantity || 0) + (r.retainedQuantity || 0)));
      if (r.status === 'finalized') finalizedCount++;
      else draftCount++;

      const price = (r.foodItem && r.foodItem.price) ? r.foodItem.price : 0;
      totalRevenue += (r.quantitySold || 0) * price;
      estimatedDiscardedWasteCost += (r.discardedQuantity || 0) * price;
      estimatedLeftoverCost += (r.leftoverQuantity || 0) * price;
    });

    const leftoverPercentage = totalPrepared > 0 ? ((totalLeftovers / totalPrepared) * 100).toFixed(2) : 0;
    const discardedPercentage = totalPrepared > 0 ? ((totalDiscarded / totalPrepared) * 100).toFixed(2) : 0;
    const wastePercentage = totalPrepared > 0 ? parseFloat(((totalDiscarded / totalPrepared) * 100).toFixed(2)) : 0;
    const suggestion = DailyRecord.getWasteSuggestion({
      discardedWasteRate: parseFloat(discardedPercentage),
      leftoverRate: parseFloat(leftoverPercentage),
      isStockout: totalPrepared > 0 && totalSold >= totalPrepared,
      threshold: 20
    });

    const activePreorders = await Order.getActivePreordersSummaryForDate(queryDate);

    return res.status(200).json({
      success: true,
      date: queryDate.toISOString().split('T')[0],
      itemsCount: records.length,
      summary: {
        totalPrepared,
        totalSold,
        totalLeftovers,
        totalDiscarded,
        totalRetained,
        totalUnresolved,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedDiscardedWasteCost: Math.round(estimatedDiscardedWasteCost * 100) / 100,
        estimatedLeftoverCost: Math.round(estimatedLeftoverCost * 100) / 100,
        wastePercentage,
        suggestion,
        leftoverPercentage: parseFloat(leftoverPercentage),
        discardedPercentage: parseFloat(discardedPercentage),
        discardedWastePercentage: parseFloat(discardedPercentage),
        draftCount,
        finalizedCount
      },
      activePreorders,
      records
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Import historical canteen records from CSV
// @route   POST /api/daily-records/import-csv
// @access  Private (Staff, Admin)
const importCSV = async (req, res, next) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: 'No CSV file uploaded. Please attach a valid .csv file in the "file" field.'
      });
    }

    const { processCanteenCSV } = require('../services/csvImportService');
    const result = await processCanteenCSV(req.file.buffer, req.user._id);

    const statusCode = result.successfulRows > 0 ? 200 : (result.failedRows > 0 ? 400 : 200);

    return res.status(statusCode).json({
      success: result.successfulRows > 0,
      message: `CSV import completed: ${result.successfulRows} row(s) imported successfully, ${result.failedRows} row(s) rejected.`,
      summary: {
        totalRows: result.totalRows,
        successfulRows: result.successfulRows,
        failedRows: result.failedRows,
        insertedCount: result.insertedCount
      },
      errors: result.errors
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDailyRecord,
  getAllDailyRecords,
  getDailyRecordById,
  updateDailyRecord,
  deleteDailyRecord,
  getDailySummary,
  importCSV
};

