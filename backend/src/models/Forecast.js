const mongoose = require('mongoose');

const forecastSchema = new mongoose.Schema(
  {
    foodItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodItem',
      required: [true, 'Food item reference is required']
    },
    forecastDate: {
      type: Date,
      required: [true, 'Forecast date is required']
    },
    predictedDemand: {
      type: Number,
      required: [true, 'Predicted demand quantity is required'],
      min: [0, 'Predicted demand cannot be negative']
    },
    recommendedPreparation: {
      type: Number,
      required: [true, 'Recommended preparation quantity is required'],
      min: [0, 'Recommended preparation cannot be negative']
    },
    safetyMarginPercent: {
      type: Number,
      default: 5,
      min: 0,
      max: 100
    },
    recommendationReason: {
      type: String,
      trim: true,
      default: ''
    },
    forecastHorizon: {
      type: String,
      default: 'next_month'
    },
    modelName: {
      type: String,
      default: 'Weekday-Average-Baseline-v1'
    },
    generationTimestamp: {
      type: Date,
      default: Date.now
    },
    trainingDataCoverage: {
      recordCount: { type: Number, default: 0 },
      daysCovered: { type: Number, default: 0 },
      startDate: { type: Date },
      endDate: { type: Date },
      isDataSufficient: { type: Boolean, default: false },
      warningMessage: { type: String, default: '' }
    },
    evaluationMetrics: {
      mae: { type: Number, default: null },
      rmse: { type: Number, default: null },
      validationSplit: { type: String, default: 'Chronological (80% Train / 20% Test)' },
      baselineCompared: { type: Boolean, default: true }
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

// Compound index on forecastDate and foodItem for fast lookup and uniqueness per date
forecastSchema.index({ forecastDate: 1, foodItem: 1 }, { unique: true });

// Normalize forecastDate to UTC midnight
forecastSchema.pre('validate', function (next) {
  if (this.forecastDate) {
    const d = new Date(this.forecastDate);
    d.setUTCHours(0, 0, 0, 0);
    this.forecastDate = d;
  }
  next();
});

const Forecast = mongoose.model('Forecast', forecastSchema);

module.exports = Forecast;
