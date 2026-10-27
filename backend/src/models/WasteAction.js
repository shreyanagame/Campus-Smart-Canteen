const mongoose = require('mongoose');

const wasteActionSchema = new mongoose.Schema(
  {
    foodItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodItem',
      required: [true, 'Please specify the target food item']
    },
    actionTitle: {
      type: String,
      required: [true, 'Please provide an action title'],
      trim: true,
      maxlength: [160, 'Action title cannot exceed 160 characters']
    },
    actionType: {
      type: String,
      enum: [
        'Reduce Preparation',
        'Adjust Batch Timing',
        'Portion Size Review',
        'Improve Storage & Reuse',
        'Other'
      ],
      default: 'Reduce Preparation'
    },
    targetServingPeriod: {
      type: String,
      enum: ['All-Day', 'Breakfast', 'Lunch', 'Snacks', 'Dinner'],
      default: 'All-Day'
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed'],
      default: 'Pending'
    },
    plannedActionDetails: {
      type: String,
      trim: true,
      default: ''
    },
    baselineDiscardedPortions: {
      type: Number,
      min: [0, 'Baseline discarded portions cannot be negative'],
      default: 0
    },
    baselineWasteRate: {
      type: Number,
      min: [0, 'Baseline waste rate cannot be negative'],
      default: 0
    },
    targetReductionPercentage: {
      type: Number,
      min: [1, 'Target reduction must be at least 1%'],
      max: [100, 'Target reduction cannot exceed 100%'],
      default: 20
    },
    resolutionNotes: {
      type: String,
      trim: true,
      default: ''
    },
    completedAt: {
      type: Date
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true
  }
);

// Auto-populate food item on find
wasteActionSchema.pre(/^find/, function (next) {
  this.populate('foodItem', 'name category price portionUnit');
  this.populate('createdBy', 'name role email');
  next();
});

const WasteAction = mongoose.model('WasteAction', wasteActionSchema);

module.exports = WasteAction;
