const mongoose = require('mongoose');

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
      required: [true, 'Please specify quantity sold'],
      min: [0, 'Sold quantity cannot be negative']
    },
    leftoverQuantity: {
      type: Number,
      required: [true, 'Leftover quantity is required'],
      min: [0, 'Leftover quantity cannot be negative']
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
    timestamps: true
  }
);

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

  // Validate that quantitySold does not exceed quantityPrepared
  if (this.quantitySold > this.quantityPrepared) {
    this.invalidate('quantitySold', 'Sold quantity cannot exceed prepared quantity');
  }

  // Calculate or verify leftover quantity
  if (this.quantityPrepared !== undefined && this.quantitySold !== undefined) {
    this.leftoverQuantity = this.quantityPrepared - this.quantitySold;
  }

  // Validate that discardedQuantity does not exceed leftoverQuantity
  if (this.discardedQuantity > this.leftoverQuantity) {
    this.invalidate('discardedQuantity', 'Discarded/wasted quantity cannot exceed leftover quantity');
  }

  // Stockout flag automatically set if prepared items ran out completely and prepared > 0
  if (this.quantityPrepared > 0 && this.quantitySold >= this.quantityPrepared) {
    this.isStockout = true;
  }

  next();
});

const DailyRecord = mongoose.model('DailyRecord', dailyRecordSchema);

module.exports = DailyRecord;
