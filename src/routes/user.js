const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { query } = require('../database/connection');
const { ApiError } = require('../middleware/errorHandler');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: 'MISSING_TOKEN', message: 'Authorization token required' }
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' }
      });
    }
    req.userId = user.userId;
    next();
  });
}

router.use(authenticateToken);

router.get('/usage', async (req, res, next) => {
  try {
    const userId = req.userId;

    const usageResult = await query(
      `SELECT 
        COUNT(*) as total_calls,
        COUNT(*) FILTER (WHERE success = true) as successful_calls,
        COUNT(*) FILTER (WHERE success = false) as failed_calls,
        SUM(credits_used) as credits_used
       FROM api_calls 
       WHERE user_id = $1 AND called_at >= DATE_TRUNC('month', NOW())`,
      [userId]
    );

    const endpointResult = await query(
      `SELECT endpoint, COUNT(*) as count
       FROM api_calls 
       WHERE user_id = $1 AND called_at >= DATE_TRUNC('month', NOW())
       GROUP BY endpoint`,
      [userId]
    );

    const userResult = await query(
      'SELECT monthly_quota, calls_this_month FROM users WHERE id = $1',
      [userId]
    );

    const user = userResult.rows[0];
    const usage = usageResult.rows[0];
    const byEndpoint = {};
    endpointResult.rows.forEach(row => {
      byEndpoint[row.endpoint] = parseInt(row.count);
    });

    res.json({
      success: true,
      data: {
        period: 'month',
        total_calls: parseInt(usage.total_calls) || 0,
        successful_calls: parseInt(usage.successful_calls) || 0,
        failed_calls: parseInt(usage.failed_calls) || 0,
        credits_used: parseInt(usage.credits_used) || 0,
        quota: user.monthly_quota,
        remaining: Math.max(0, user.monthly_quota - user.calls_this_month),
        by_endpoint: byEndpoint
      }
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
