
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

export default function auth(req, res, next) {
  const secret = process.env.JWT_SECRET;

  // Check JWT secret
  if (!secret || secret.length < 32) {
    console.error('JWT_SECRET is missing or too weak.');

    return res.status(500).json({
      message: 'Server authentication configuration error.'
    });
  }

  // Read authorization header
  const header = req.headers.authorization || '';

  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Please sign in first.'
    });
  }

  const token = header.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      message: 'Invalid authentication token.'
    });
  }

  try {
    const data = jwt.verify(token, secret, {
      algorithms: ['HS256']
    });

    if (
      !data.userId ||
      !mongoose.isValidObjectId(data.userId)
    ) {
      return res.status(401).json({
        message: 'Invalid user session. Please sign in again.'
      });
    }

    req.userId = data.userId;

    next();

  } catch (error) {
    return res.status(401).json({
      message: 'Session expired. Please sign in again.'
    });
  }
}
