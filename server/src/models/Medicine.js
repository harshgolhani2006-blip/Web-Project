import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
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
    required: true
  },
  quantity: {
    type: Number,
    default: 1,
    min: 1
  },
  notes: {
    type: String,
    default: '',
    maxlength: 1000
  }
}, { timestamps: true });

schema.index({ user: 1, expiry: 1 });

export default mongoose.model('Medicine', schema);