const mongoose = require('mongoose');

const foodItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide food item name'],
      trim: true,
      minlength: [2, 'Food item name must be at least 2 characters'],
      maxlength: [100, 'Food item name cannot exceed 100 characters']
    },
    category: {
      type: String,
      required: [true, 'Please specify a category'],
      enum: {
        values: ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Beverages', 'Dessert', 'Other'],
        message: '{VALUE} is not a valid category'
      },
      default: 'Lunch'
    },
    servingPeriod: {
      type: String,
      enum: {
        values: ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'],
        message: '{VALUE} is not a valid serving period'
      },
      default: 'Lunch'
    },
    price: {
      type: Number,
      required: [true, 'Please provide price'],
      min: [0, 'Price cannot be negative']
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    isAvailable: {
      type: Boolean,
      default: true
    },
    availablePortions: {
      type: Number,
      min: [0, 'Available portions cannot be negative'],
      default: null
    },
    image: {
      type: String,
      trim: true,
      default: ''
    },
    portionUnit: {
      type: String,
      trim: true,
      default: 'plate'
    },
    availableFor: {
      type: String,
      enum: {
        values: ['all', 'student', 'faculty'],
        message: '{VALUE} is not a valid target audience'
      },
      default: 'all'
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

// Case-insensitive index for item name
foodItemSchema.index({ name: 1 });

const FoodItem = mongoose.model('FoodItem', foodItemSchema);

module.exports = FoodItem;
