const mongoose = require('mongoose');

// Rule-based waste suggestions based on configurable threshold (default 20%)
const getWasteSuggestion = (wastePercentage) => {
  const waste = Number(wastePercentage) || 0;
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
    wastePercentage: {
      type: Number,
      default: 0,
      min: [0, 'Waste percentage cannot be negative']
    },
    discardedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Discarded quantity cannot be negative']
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

// Compound unique index on date and foodItem to prevent duplicate records on the same day
dailyRecordSchema.index({ date: 1, foodItem: 1 }, { unique: true });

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

  // Validate that discardedQuantity does not exceed leftoverQuantity
  if (this.discardedQuantity > this.leftoverQuantity) {
    this.invalidate('discardedQuantity', 'Discarded/wasted quantity cannot exceed leftover quantity');
  }

  // Calculate waste percentage safely: (leftoverQuantity / prepared) * 100
  if (prep > 0 && this.leftoverQuantity !== undefined) {
    this.wastePercentage = Number(((this.leftoverQuantity / prep) * 100).toFixed(2));
  } else {
    this.wastePercentage = 0;
  }

  // Stockout flag automatically set if prepared items ran out completely and prepared > 0
  if (prep > 0 && this.quantitySold >= prep) {
    this.isStockout = true;
  } else {
    this.isStockout = false;
  }

  next();
});

const DailyRecord = mongoose.model('DailyRecord', dailyRecordSchema);
DailyRecord.getWasteSuggestion = getWasteSuggestion;

module.exports = DailyRecord;

