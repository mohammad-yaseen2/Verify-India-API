const axios = require('axios');
const { cacheGet, cacheSet } = require('../cache/redis');
const { query } = require('../database/connection');

const PAN_TYPES = {
  'P': 'Individual',
  'C': 'Company',
  'H': 'HUF',
  'A': 'AOP',
  'B': 'BOI',
  'G': 'Government',
  'J': 'Artificial Juridical Person',
  'L': 'Local Authority',
  'F': 'Firm/Partnership',
  'T': 'Trust'
};

async function verifyPAN(pan, name = null, dob = null) {
  try {
    const cacheKey = `pan:${pan}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      if (name) {
        cached.name_match = cached.name === name.toUpperCase();
        cached.name_match_score = cached.name_match ? 100 : 0;
      }
      return { success: true, data: cached };
    }

  

    const parts = name.trim().split(" ");
    
    const firstName = parts[0] || "DUMMY";
    const lastName = parts.slice(1).join(" ") || "NAME";

    const mockResponseData = {
        status_code: 200,
        data: {
            name: name || "DUMMY NAME",
            status: "ACTIVE",
            type: PAN_TYPES[pan[3]] || 'Individual',
            full_name: name || "DUMMY NAME",
            last_name: lastName,
            first_name: firstName,
        }
    };
    const response = { data: mockResponseData };

    // Commenting out the actual external API call for now
    // const response = await axios.post(
    //     process.env.PAN_PROVIDER_URL,
    //     {
    //         id_number: pan,
    //         name: name,
    //         dob: dob
    //     },
    //     {
    //         headers: {
    //             'Authorization': `Bearer ${process.env.PAN_PROVIDER_KEY}`,
    //             'Content-Type': 'application/json'
    //         },
    //         timeout: 30000
    //     }
    // );

    if (!response.data || response.data.status_code !== 200) {
      return { success: false, statusCode: 404, errorCode: 'PAN_NOT_FOUND', message: 'PAN not found' };
    }

    const d = response.data.data;
    const panType = PAN_TYPES[pan[3]] || 'Unknown';

    const data = {
      pan,
      name: d.name || d.full_name || '',
      status: d.status || 'Valid',
      type: d.type || panType,
      name_match: name ? (d.name || d.full_name || '').toUpperCase() === name.toUpperCase() : null,
      name_match_score: name ? (d.name || d.full_name || '').toUpperCase() === name.toUpperCase() ? 100 : 0 : null,
      last_name: d.last_name || d.surname || '',
      first_name: d.first_name || '',
      middle_name: d.middle_name || '',
      title: d.title || ''
    };

    await cacheSet(cacheKey, data, 86400);

    // Persist PAN verification result to Postgres (best-effort, non-blocking)
    try {
      await query(
        `INSERT INTO pan_verifications (
          pan,
          name,
          status,
          pan_type,
          name_match,
          name_match_score,
          requested_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          data.pan,
          data.name,
          data.status,
          data.type,
          data.name_match,
          data.name_match_score,
          null, // requested_by (user id) - can be wired from route later if needed
        ]
      );
    } catch (dbError) {
      console.error('Failed to store PAN verification in database:', dbError.message || dbError);
    }

    return { success: true, data };

  } catch (error) {
    // Surface provider details when available to avoid generic 500s
    if (error.code === 'ECONNABORTED') {
      return { success: false, statusCode: 504, errorCode: 'PROVIDER_TIMEOUT', message: 'Service timeout' };
    }

    const providerStatus = error.response?.status || error.response?.data?.status_code;
    const providerMessage = error.response?.data?.message || error.message;

    if (providerStatus) {
      return {
        success: false,
        statusCode: providerStatus,
        errorCode: error.response?.data?.error_code || 'PROVIDER_ERROR',
        message: providerMessage || 'Provider error'
      };
    }

    return { success: false, statusCode: 500, errorCode: 'VERIFICATION_FAILED', message: 'Verification failed' };
  }
}

module.exports = { verifyPAN };

