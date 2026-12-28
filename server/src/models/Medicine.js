
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    name: {
      type: String,
      required: [true, 'Medicine name is required'],
      trim: true,
      maxlength: [120, 'Medicine name cannot exceed 120 characters']
    },

    category: {
      type: String,
      trim: true,
      default: 'Other',
      maxlength: 60
    },

    batch: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80
    },

    mfg: {
      type: Date,
      default: null
    },

    expiry: {
      type: Date,
      required: [true, 'Expiry date is required'],
      validate: {
        validator: function(value) {
          if (!value) return false;

          if (this.mfg && value < this.mfg) {
            return false;
          }

          return true;
        },
        message: 'Expiry date cannot be before manufacturing date'
      }
    },

    quantity: {
      type: Number,
      default: 1,
      min: [0, 'Quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a whole number'
      }
    },

    lowStockLimit: {
      type: Number,
      default: 5,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Low stock limit must be a whole number'
      }
    },

    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000
    }
  },
  {
    timestamps: true
  }
);

// Faster user-wise expiry searches
schema.index({ user: 1, expiry: 1 });

// User-wise medicine search
schema.index({ user: 1, name: 1 });

export default mongoose.model('Medicine', schema);
