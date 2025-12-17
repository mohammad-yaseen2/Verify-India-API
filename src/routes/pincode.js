const express = require('express');
const router = express.Router();
const { authenticateApiKey } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const { query } = require('../database/connection');
const { cacheGet, cacheSet, cacheDelete } = require('../cache/redis');
const { logApiCall } = require('../services/analytics');

const STATE_CODES = {
  'Andhra Pradesh': 'AP', 'Arunachal Pradesh': 'AR', 'Assam': 'AS', 'Bihar': 'BR',
  'Chhattisgarh': 'CG', 'Delhi': 'DL', 'Goa': 'GA', 'Gujarat': 'GJ', 'Haryana': 'HR',
  'Himachal Pradesh': 'HP', 'Jharkhand': 'JH', 'Karnataka': 'KA', 'Kerala': 'KL',
  'Madhya Pradesh': 'MP', 'Maharashtra': 'MH', 'Manipur': 'MN', 'Meghalaya': 'ML',
  'Mizoram': 'MZ', 'Nagaland': 'NL', 'Odisha': 'OD', 'Punjab': 'PB', 'Rajasthan': 'RJ',
  'Sikkim': 'SK', 'Tamil Nadu': 'TN', 'Telangana': 'TS', 'Tripura': 'TR',
  'Uttar Pradesh': 'UP', 'Uttarakhand': 'UK', 'West Bengal': 'WB'
};

router.use(authenticateApiKey);
router.use(rateLimit);

router.get('/:pincode', async (req, res, next) => {
  const startTime = Date.now();
  let success = false;

  try {
    const { pincode } = req.params;

    if (!/^\d{6}$/.test(pincode)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_PINCODE', message: 'Pincode must be 6 digits' }
      });
    }

    const cacheKey = `pincode:${pincode}`;
    let data = await cacheGet(cacheKey);

    if (!data) {
      const result = await query('SELECT * FROM pincodes WHERE pincode = $1', [pincode]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: { code: 'PINCODE_NOT_FOUND', message: 'Pincode not found' }
        });
      }

      data = result.rows;
      await cacheSet(cacheKey, data, 604800);
    }

    success = true;
    const primary = data[0];

    res.json({
      success: true,
      data: {
        pincode,
        locations: data.map(row => ({
          office_name: row.office_name,
          office_type: row.office_type,
          district: row.district,
          state: row.state,
          latitude: parseFloat(row.latitude) || null,
          longitude: parseFloat(row.longitude) || null
        })),
        primary: {
          district: primary.district,
          state: primary.state,
          state_code: STATE_CODES[primary.state] || ''
        }
      },
      meta: {
        request_id: `req_pin_${Date.now()}`,
        credits_used: 1,
        credits_remaining: req.user.remaining - 1
      }
    });

  } catch (error) {
    next(error);
  } finally {
    await logApiCall({
      userId: req.user.id,
      apiKeyId: req.user.apiKeyId,
      endpoint: '/v1/pincode',
      method: 'GET',
      params: { pincode: req.params.pincode },
      status: success ? 200 : 500,
      duration: Date.now() - startTime,
      success,
      isTestKey: req.user.isTestKey
    });
  }
});

router.post('/', async (req, res, next) => {
  const startTime = Date.now();
  let success = false;

  try {
    const { pincode, office_name, office_type, district, division, region, state, latitude, longitude } = req.body;

    if (!pincode || !/^\d{6}$/.test(pincode)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_PINCODE', message: 'Pincode must be a 6-digit number.' } });
    }
    if (!office_name || office_name.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_OFFICE_NAME', message: 'Office name is required.' } });
    }
    if (!office_type || office_type.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_OFFICE_TYPE', message: 'Office type is required.' } });
    }
    if (!district || district.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DISTRICT', message: 'District is required.' } });
    }
    if (!division || division.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_DIVISION', message: 'Division is required.' } });
    }
    if (!region || region.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_REGION', message: 'Region is required.' } });
    }
    if (!state || state.trim() === '') {
      return res.status(400).json({ success: false, error: { code: 'INVALID_STATE', message: 'State is required.' } });
    }
    if (latitude !== undefined && (isNaN(parseFloat(latitude)) || parseFloat(latitude) < -90 || parseFloat(latitude) > 90)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_LATITUDE', message: 'Latitude must be a number between -90 and 90.' } });
    }
    if (longitude !== undefined && (isNaN(parseFloat(longitude)) || parseFloat(longitude) < -180 || parseFloat(longitude) > 180)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_LONGITUDE', message: 'Longitude must be a number between -180 and 180.' } });
    }

    const insertQuery = `
      INSERT INTO pincodes (pincode, office_name, office_type, district, division, region, state, latitude, longitude)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (pincode) DO UPDATE SET
        office_name = EXCLUDED.office_name,
        office_type = EXCLUDED.office_type,
        district = EXCLUDED.district,
        division = EXCLUDED.division,
        region = EXCLUDED.region,
        state = EXCLUDED.state,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        updated_at = NOW()
      RETURNING *;
    `;

    const values = [
      pincode,
      office_name,
      office_type,
      district,
      division,
      region,
      state,
      latitude ? parseFloat(latitude) : null,
      longitude ? parseFloat(longitude) : null
    ];

    const result = await query(insertQuery, values);
    
    // Invalidate cache for this pincode
    await cacheDelete(`pincode:${pincode}`);

    success = true;
    res.status(201).json({
      success: true,
      message: 'Pincode data stored successfully',
      data: result.rows[0]
    });

  } catch (error) {
    next(error);
  } finally {
    await logApiCall({
      userId: req.user.id,
      apiKeyId: req.user.apiKeyId,
      endpoint: '/v1/pincode',
      method: 'POST',
      params: req.body,
      status: success ? 201 : 500,
      duration: Date.now() - startTime,
      success,
      isTestKey: req.user.isTestKey
    });
  }
});

module.exports = router;