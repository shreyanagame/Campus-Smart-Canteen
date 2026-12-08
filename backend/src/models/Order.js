const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Order must belong to a user']
    },
    foodItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodItem',
      required: [true, 'Order must reference a food item']
    },
    quantity: {
      type: Number,
      required: [true, 'Please specify order quantity'],
      min: [1, 'Quantity must be at least 1'],
      max: [50, 'Quantity cannot exceed 50 per order'],
      default: 1
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Unit price cannot be negative']
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative']
    },
    couponCode: {
      type: String,
      required: [true, 'Coupon code is required'],
      unique: true,
      trim: true,
      uppercase: true
    },
    pickupDate: {
      type: Date,
      required: [true, 'Pickup date is required']
    },
    pickupWindow: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'],
        message: '{VALUE} is not a valid order status'
      },
      default: 'confirmed'
    },
    orderType: {
      type: String,
      enum: {
        values: ['prebook', 'walkin'],
        message: '{VALUE} is not a valid order type'
      },
      default: 'prebook'
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ['pending', 'paid', 'refunded'],
        message: '{VALUE} is not a valid payment status'
      },
      default: 'pending'
    },
    customerName: {
      type: String,
      trim: true,
      default: ''
    },
    stockDeducted: {
      type: Boolean,
      default: false
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Performance indexes (couponCode unique index is created automatically by unique:true in schema)
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ pickupDate: 1, foodItem: 1, status: 1 });

// Pre-validate hook to normalize pickupDate to UTC start of day
orderSchema.pre('validate', function (next) {
  if (this.pickupDate) {
    const d = new Date(this.pickupDate);
    d.setUTCHours(0, 0, 0, 0);
    this.pickupDate = d;
  }
  next();
});

/**
 * Static helper: Calculate total active pre-order portions for a specific food item and date.
 * Excludes cancelled orders to ensure cancelled orders are not counted as active demand.
 */
orderSchema.statics.getActivePreordersCount = async function (foodItemId, pickupDate) {
  const d = new Date(pickupDate);
  d.setUTCHours(0, 0, 0, 0);

  const result = await this.aggregate([
    {
      $match: {
        foodItem: new mongoose.Types.ObjectId(foodItemId),
        pickupDate: d,
        status: { $ne: 'cancelled' }
      }
    },
    {
      $group: {
        _id: null,
        totalQuantity: { $sum: '$quantity' }
      }
    }
  ]);

  return result.length > 0 ? result[0].totalQuantity : 0;
};

/**
 * Static helper: Aggregates all active pre-orders grouped by food item for a specific date.
 * Excludes cancelled orders.
 */
orderSchema.statics.getActivePreordersSummaryForDate = async function (pickupDate) {
  const d = new Date(pickupDate);
  d.setUTCHours(0, 0, 0, 0);

  return await this.aggregate([
    {
      $match: {
        pickupDate: d,
        status: { $ne: 'cancelled' }
      }
    },
    {
      $group: {
        _id: '$foodItem',
        activeOrdersCount: { $sum: 1 },
        totalQuantity: { $sum: '$quantity' },
        totalValue: { $sum: '$totalAmount' }
      }
    },
    {
      $lookup: {
        from: 'fooditems',
        localField: '_id',
        foreignField: '_id',
        as: 'foodItem'
      }
    },
    {
      $unwind: '$foodItem'
    },
    {
      $project: {
        foodItemId: '$_id',
        name: '$foodItem.name',
        category: '$foodItem.category',
        portionUnit: '$foodItem.portionUnit',
        price: '$foodItem.price',
        activeOrdersCount: 1,
        totalQuantity: 1,
        totalValue: 1
      }
    }
  ]);
};

const Order = mongoose.model('Order', orderSchema);

module.exports = Order;
