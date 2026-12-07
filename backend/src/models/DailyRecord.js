const mongoose = require('mongoose');

// Rule-based waste suggestions based on configurable threshold (default 20%)
const getWasteSuggestion = (arg1) => {
  const waste = typeof arg1 === 'number'
    ? (Number(arg1) || 0)
    : (arg1 && typeof arg1 === 'object' && arg1.discardedWasteRate !== undefined
        ? (Number(arg1.discardedWasteRate) || 0)
        : 0);

  if (waste >= 20) {
    return 'High food waste. Consider preparing fewer portions next time.';
  } else if (waste > 0) {
    return 'Some food is left over. Review the quantity prepared.';
  } else {
    return 'Great! No leftover food recorded.';
  }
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
      enum: {
        values: [
          '',
          'Overcooked',
          'Spoiled',
          'Expired',
          'Unsold',
          'Over-prepared Batch',
          'End of Day Spoilage',
          'Cooking / Temperature Issue',
          'Customer Plate Return',
          'Other'
        ],
        message: '{VALUE} is not a valid disposal reason'
      },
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
  return getWasteSuggestion(this.wastePercentage);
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

  // Calculate leftover quantity automatically as Quantity Prepared - Quantity Sold wherever needed internally
  if (this.quantitySold !== undefined && !isNaN(this.quantitySold)) {
    this.leftoverQuantity = Math.max(0, prep - Number(this.quantitySold));
  } else if (this.leftoverQuantity !== undefined && !isNaN(this.leftoverQuantity)) {
    // Backwards compatibility if only leftoverQuantity was provided
    this.quantitySold = Math.max(0, prep - Number(this.leftoverQuantity));
  } else {
    this.leftoverQuantity = 0;
    this.quantitySold = prep;
  }

  // If discardedQuantity is not explicitly set, since all leftover food is discarded at the end of the day, default discarded to leftovers
  if (this.discardedQuantity === undefined || this.discardedQuantity === null) {
    this.discardedQuantity = this.leftoverQuantity;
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

  // Validate that discardedQuantity does not exceed prepared quantity
  if (discarded > prep) {
    this.invalidate('discardedQuantity', 'Discarded quantity cannot exceed prepared quantity');
  }

  // Validate that discardedQuantity does not exceed leftover quantity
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

  // Calculate food waste percentage using: (Quantity Discarded / Quantity Prepared) * 100
  if (prep > 0) {
    this.wastePercentage = Number(((discarded / prep) * 100).toFixed(2));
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
DailyRecord.ALLOWED_DISPOSAL_REASONS = [
  'Overcooked',
  'Spoiled',
  'Expired',
  'Unsold',
  'Over-prepared Batch',
  'End of Day Spoilage',
  'Cooking / Temperature Issue',
  'Customer Plate Return',
  'Other'
];

module.exports = DailyRecord;

