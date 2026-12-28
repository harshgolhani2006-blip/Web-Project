
import { Router } from 'express';
import mongoose from 'mongoose';
import Medicine from '../models/Medicine.js';
import auth from '../middleware/auth.js';

const router = Router();

// Validate medicine data
function validateMedicine(body) {
  if (typeof body.name !== 'string' || !body.name.trim()) {
    return 'Medicine name is required';
  }

  if (body.name.trim().length > 120) {
    return 'Medicine name cannot exceed 120 characters';
  }

  if (!body.expiry || Number.isNaN(new Date(body.expiry).getTime())) {
    return 'A valid expiry date is required';
  }

  if (body.mfg && Number.isNaN(new Date(body.mfg).getTime())) {
    return 'Invalid manufacturing date';
  }

  if (
    body.mfg &&
    new Date(body.mfg) > new Date(body.expiry)
  ) {
    return 'Manufacturing date cannot be after expiry date';
  }

  if (
    body.quantity !== undefined &&
    (!Number.isInteger(Number(body.quantity)) ||
      Number(body.quantity) < 0)
  ) {
    return 'Quantity must be a non-negative whole number';
  }

  if (
    body.lowStockLimit !== undefined &&
    (!Number.isInteger(Number(body.lowStockLimit)) ||
      Number(body.lowStockLimit) < 0)
  ) {
    return 'Low stock limit must be a non-negative whole number';
  }

  if (
    body.category !== undefined &&
    (typeof body.category !== 'string' ||
      body.category.length > 60)
  ) {
    return 'Invalid medicine category';
  }

  if (
    body.batch !== undefined &&
    (typeof body.batch !== 'string' ||
      body.batch.length > 80)
  ) {
    return 'Invalid batch number';
  }

  if (
    body.notes !== undefined &&
    (typeof body.notes !== 'string' ||
      body.notes.length > 1000)
  ) {
    return 'Notes cannot exceed 1000 characters';
  }

  return null;
}

// Allow only approved fields
function medicineData(body) {
  return {
    name: body.name.trim(),
    category: body.category?.trim() || 'Other',
    batch: body.batch?.trim() || '',
    mfg: body.mfg ? new Date(body.mfg) : null,
    expiry: new Date(body.expiry),
    quantity:
      body.quantity !== undefined
        ? Number(body.quantity)
        : 1,
    lowStockLimit:
      body.lowStockLimit !== undefined
        ? Number(body.lowStockLimit)
        : 5,
    notes: body.notes?.trim() || ''
  };
}

// Public QR API
// Only selected medicine information is exposed.
router.get('/public/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid medicine ID'
      });
    }

    const medicine = await Medicine.findById(req.params.id)
      .select('name expiry mfg batch quantity');

    if (!medicine) {
      return res.status(404).json({
        message: 'Medicine not found'
      });
    }

    res.json({ medicine });
  } catch (error) {
    next(error);
  }
});

// All routes below require authentication
router.use(auth);

// Get all medicines
router.get('/', async (req, res, next) => {
  try {
    const medicines = await Medicine.find({
      user: req.userId
    }).sort({ expiry: 1 });

    res.json({ medicines });
  } catch (error) {
    next(error);
  }
});

// Add medicine
router.post('/', async (req, res, next) => {
  try {
    const issue = validateMedicine(req.body);

    if (issue) {
      return res.status(400).json({
        message: issue
      });
    }

    const medicine = await Medicine.create({
      ...medicineData(req.body),
      user: req.userId
    });

    res.status(201).json({ medicine });
  } catch (error) {
    next(error);
  }
});

// Update medicine
router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid medicine ID'
      });
    }

    const issue = validateMedicine(req.body);

    if (issue) {
      return res.status(400).json({
        message: issue
      });
    }

    const medicine = await Medicine.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.userId
      },
      medicineData(req.body),
      {
        new: true,
        runValidators: true
      }
    );

    if (!medicine) {
      return res.status(404).json({
        message: 'Medicine not found'
      });
    }

    res.json({ medicine });
  } catch (error) {
    next(error);
  }
});

// Delete medicine
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid medicine ID'
      });
    }

    const medicine = await Medicine.findOneAndDelete({
      _id: req.params.id,
      user: req.userId
    });

    if (!medicine) {
      return res.status(404).json({
        message: 'Medicine not found'
      });
    }

    res.json({
      message: 'Medicine deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

export default router;
