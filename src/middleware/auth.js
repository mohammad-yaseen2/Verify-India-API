const crypto = require('crypto');
const { query } = require('../database/connection');
const { cacheGet, cacheSet } = require('../cache/redis');

async function authenticateApiKey(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
      return res.status(401).json({
        success: false,
        error: { code: 'MISSING_API_KEY', message: 'API key required' }
      });
    }

    if (!apiKey.startsWith('vf_live_') && !apiKey.startsWith('vf_test_')) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_API_KEY_FORMAT', message: 'Invalid API key format' }
      });
    }

    const cacheKey = `apikey:${apiKey}`;
    let keyData = await cacheGet(cacheKey);

    if (!keyData) {
      const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

      const result = await query(
        `SELECT ak.*, u.plan, u.monthly_quota, u.calls_this_month, u.is_active as user_active
         FROM api_keys ak
         JOIN users u ON ak.user_id = u.id
         WHERE ak.key_hash = $1 AND ak.is_active = true`,
        [keyHash]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_API_KEY', message: 'Invalid or inactive API key' }
        });
      }

      keyData = result.rows[0];
      await cacheSet(cacheKey, keyData, 300);
    }

    if (!keyData.user_active) {
      return res.status(403).json({
        success: false,
        error: { code: 'ACCOUNT_INACTIVE', message: 'Account inactive' }
      });
    }

    if (keyData.calls_this_month >= keyData.monthly_quota) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'QUOTA_EXCEEDED',
          message: 'Monthly quota exceeded',
          details: { used: keyData.calls_this_month, limit: keyData.monthly_quota }
        }
      });
    }

    req.user = {
      id: keyData.user_id,
      plan: keyData.plan,
      apiKeyId: keyData.id,
      isTestKey: keyData.is_test_key,
      quota: keyData.monthly_quota,
      used: keyData.calls_this_month,
      remaining: keyData.monthly_quota - keyData.calls_this_month
    };

    next();
  } catch (error) {
    console.error('Auth error:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'AUTH_ERROR', message: 'Authentication failed' }
    });
  }
}

module.exports = { authenticateApiKey };
