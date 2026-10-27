const mongoose = require('mongoose');

// Rule-based waste suggestions prioritizing actual discarded waste
const getWasteSuggestion = (arg1, maybeOptions) => {
  // Backwards compatibility if called with a single number (e.g. from existing unit tests)
  if (typeof arg1 === 'number') {
    const waste = Number(arg1) || 0;
    if (waste >= 20) {
      return 'High food waste. Consider preparing fewer portions next time.';
    } else if (waste > 0) {
      return 'Some food is left over. Review the quantity prepared.';
    } else {
      return 'Great! No leftover food recorded.';
    }
  }

  const options = (typeof arg1 === 'object' && arg1 !== null) ? arg1 : (maybeOptions || {});
  const {
    discardedWasteRate = 0,
    leftoverRate = 0,
    isStockout = false,
    status = 'finalized',
    unresolvedQuantity = 0,
    threshold = 20
  } = options;

  if (status === 'draft' || unresolvedQuantity > 0) {
    return 'Missing disposal details: record has unresolved leftovers. Please finalize discarded and retained quantities.';
  }
  if (discardedWasteRate >= threshold) {
    return 'High actual discarded waste. Consider reducing preparation for the next comparable serving period.';
  }
  if (discardedWasteRate < 5 && isStockout) {
    return 'Low discarded waste with stockout recorded. Consider cautiously increasing preparation.';
  }
  if (leftoverRate >= threshold && discardedWasteRate < threshold) {
    return 'High leftovers with low discarded waste. Review safe storage, reuse practices, and preparation timing.';
  }
  if (discardedWasteRate > 0) {
    return 'Some food was discarded. Review portion sizes and kitchen handling.';
  }
  return 'Great! No leftover food recorded.';
};

const dailyRecordSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Please provide the record date']
    },
    foodItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodItem',
      required: [true, 'Please select a food item']
    },
    servingPeriod: {
      type: String,
      enum: ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'],
      default: 'Lunch'
    },
    status: {
      type: String,
      enum: ['draft', 'finalized'],
      default: 'draft'
    },
    quantityPrepared: {
      type: Number,
      required: [true, 'Please specify quantity prepared'],
      min: [0, 'Prepared quantity cannot be negative']
    },
    quantitySold: {
      type: Number,
      min: [0, 'Sold quantity cannot be negative']
    },
    leftoverQuantity: {
      type: Number,
      min: [0, 'Leftover quantity cannot be negative']
    },
    discardedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Discarded quantity cannot be negative']
    },
    retainedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Retained/reused quantity cannot be negative']
    },
    unresolvedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Unresolved leftover quantity cannot be negative']
    },
    disposalReason: {
      type: String,
      trim: true,
      default: ''
    },
    // Retained for backward compatibility with existing tests
    wastePercentage: {
      type: Number,
      default: 0,
      min: [0, 'Waste percentage cannot be negative']
    },
    // Explicit metric for actual discarded food rate
    discardedWastePercentage: {
      type: Number,
      default: 0,
      min: [0, 'Discarded waste percentage cannot be negative']
    },
    // Explicit metric for leftover rate
    leftoverRate: {
      type: Number,
      default: 0,
      min: [0, 'Leftover rate cannot be negative']
    },
    confirmedPreorders: {
      type: Number,
      default: 0,
      min: [0, 'Confirmed pre-orders cannot be negative']
    },
    isStockout: {
      type: Boolean,
      default: false
    },
    isHolidayOrEvent: {
      type: Boolean,
      default: false
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual for rule-based suggestion
dailyRecordSchema.virtual('suggestion').get(function () {
  // If discarded and retained were not recorded at all (legacy or initial creation with leftovers only)
  if (this.discardedQuantity === 0 && this.retainedQuantity === 0 && !this.disposalReason && this.status !== 'finalized') {
    return getWasteSuggestion(this.wastePercentage);
  }
  return getWasteSuggestion({
    discardedWasteRate: this.discardedWastePercentage,
    leftoverRate: this.leftoverRate,
    isStockout: this.isStockout,
    status: this.status,
    unresolvedQuantity: this.unresolvedQuantity,
    threshold: 20
  });
});

// Compound unique index on date, foodItem, and servingPeriod to prevent duplicate records
dailyRecordSchema.index({ date: 1, foodItem: 1, servingPeriod: 1 }, { unique: true });

// Schema-level validation before saving
dailyRecordSchema.pre('validate', function (next) {
  // Normalize date to start of day UTC (00:00:00.000)
  if (this.date) {
    const d = new Date(this.date);
    d.setUTCHours(0, 0, 0, 0);
    this.date = d;
  }

  const prep = Number(this.quantityPrepared);

  // If leftoverQuantity is provided, calculate quantitySold = prep - leftover
  if (this.leftoverQuantity !== undefined && (this.quantitySold === undefined || isNaN(this.quantitySold))) {
    this.quantitySold = Math.max(0, prep - Number(this.leftoverQuantity));
  } else if (this.quantitySold !== undefined && (this.leftoverQuantity === undefined || isNaN(this.leftoverQuantity))) {
    this.leftoverQuantity = Math.max(0, prep - Number(this.quantitySold));
  } else if (this.leftoverQuantity === undefined && this.quantitySold === undefined) {
    this.leftoverQuantity = 0;
    this.quantitySold = prep;
  }

  // Validate that quantitySold does not exceed quantityPrepared
  if (this.quantitySold > prep) {
    this.invalidate('quantitySold', 'Sold quantity cannot exceed prepared quantity');
  }

  // Validate that leftoverQuantity does not exceed quantityPrepared
  if (this.leftoverQuantity > prep) {
    this.invalidate('leftoverQuantity', 'Leftover quantity cannot exceed prepared quantity');
  }

  const leftover = Number(this.leftoverQuantity) || 0;
  const discarded = Number(this.discardedQuantity) || 0;
  const retained = Number(this.retainedQuantity) || 0;

  // Validate that discardedQuantity does not exceed leftoverQuantity
  if (discarded > leftover) {
    this.invalidate('discardedQuantity', 'Discarded/wasted quantity cannot exceed leftover quantity');
  }

  // Validate that retainedQuantity does not exceed leftoverQuantity
  if (retained > leftover) {
    this.invalidate('retainedQuantity', 'Retained/reused quantity cannot exceed leftover quantity');
  }

  // Validate that discarded + retained <= leftover (cannot double count)
  if (discarded + retained > leftover) {
    this.invalidate('discardedQuantity', 'Discarded and retained portions combined cannot exceed total leftover portions');
  }

  // Calculate unresolved leftover quantity without silently assigning to waste
  this.unresolvedQuantity = Math.max(0, leftover - (discarded + retained));

  // Calculate rates safely: prevent division by zero
  if (prep > 0) {
    this.wastePercentage = Number(((leftover / prep) * 100).toFixed(2));
    this.leftoverRate = Number(((leftover / prep) * 100).toFixed(2));
    this.discardedWastePercentage = Number(((discarded / prep) * 100).toFixed(2));
  } else {
    this.wastePercentage = 0;
    this.leftoverRate = 0;
    this.discardedWastePercentage = 0;
  }

  // Stockout flag automatically set if prepared items ran out completely and prepared > 0
  if (prep > 0 && this.quantitySold >= prep) {
    this.isStockout = true;
  } else if (this.isStockout === undefined) {
    this.isStockout = false;
  }

  // Default status to draft if not explicitly set
  if (!this.status) {
    this.status = 'draft';
  }

  next();
});

const DailyRecord = mongoose.model('DailyRecord', dailyRecordSchema);
DailyRecord.getWasteSuggestion = getWasteSuggestion;

module.exports = DailyRecord;

