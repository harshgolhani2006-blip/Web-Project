
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.js';
import medicineRoutes from './routes/medicines.js';

dotenv.config();

const app = express();

// Security headers
app.use(helmet());

// CORS configuration
const allowedOrigins = (
  process.env.CLIENT_ORIGIN || 'http://localhost:5173'
)
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('CORS: Origin not allowed'));
    },
    credentials: true
  })
);

// Request size limit
app.use(express.json({ limit: '2mb' }));

// Rate limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many requests. Please try again later.'
  }
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many API requests. Please try again later.'
  }
});

// API routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/medicines', apiLimiter, medicineRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'CutStrip API'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    message: 'API route not found'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err.message);

  const status = err.status || 500;

  res.status(status).json({
    message:
      status >= 500
        ? 'Internal server error'
        : err.message
  });
});

// Start server
const port = process.env.PORT || 5000;

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is missing from environment variables.');
  process.exit(1);
}

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    app.listen(port, () => {
      console.log(`CutStrip API running on port ${port}`);
    });
  })
  .catch(error => {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  });
