
const axios = require('axios');
axios.defaults.headers.common['Authorization'] = `Bearer ${process.env.BANK_PROVIDER_KEY}`;
axios.defaults.headers.post['Content-Type'] = 'application/json';
const { cacheGet, cacheSet } = require('../cache/redis');
const { query } = require('../database/connection');

async function verifyBankAccount(accountNumber, ifsc, name = null) {
  try {
    const cacheKey = `bank:${ifsc}:${accountNumber}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      if (name) {
        cached.name_match = cached.name_at_bank === name.toUpperCase();
        cached.name_match_score = cached.name_match ? 100 : 0;
      }
      return { success: true, data: cached };
    }

    // Get bank details from IFSC
    const ifscResult = await query('SELECT bank_name, branch FROM ifsc_codes WHERE ifsc = $1', [ifsc.toUpperCase()]);
    
    if (ifscResult.rows.length === 0) {
      return { success: false, statusCode: 400, errorCode: 'INVALID_IFSC', message: 'IFSC not found' };
    }

    const bankInfo = ifscResult.rows[0];

    // Temporarily mock external bank provider response for testing
    const mockResponseData = {
        status_code: 200,
        data: {
            account_exists: true,
            name_at_bank: name || "DUMMY ACCOUNT HOLDER",
            account_holder_name: name || "DUMMY ACCOUNT HOLDER",
            branch: bankInfo.branch
        }
    };
    const response = { data: mockResponseData };

    // Commenting out the actual external API call for now
    // const response = await axios.post(
    //   process.env.BANK_PROVIDER_URL,
    //   {
    //     account_number: accountNumber,
    //     ifsc: ifsc.toUpperCase(),
    //     name: name
    //   },
    //   {
    //     headers: {
    //       'Authorization': `Bearer ${process.env.BANK_PROVIDER_KEY}`,
    //       'Content-Type': 'application/json'
    //     },
    //     timeout: 30000
    //   }
    // );

    if (!response.data || response.data.status_code !== 200) {
      return { success: false, statusCode: 404, errorCode: 'ACCOUNT_NOT_FOUND', message: 'Account not found' };
    }

    const d = response.data.data;

    const data = {
      account_number: accountNumber,
      ifsc: ifsc.toUpperCase(),
      account_exists: d.account_exists !== false,
      name_at_bank: d.name_at_bank || d.account_holder_name || '',
      name_match: name ? (d.name_at_bank || d.account_holder_name || '').toUpperCase() === name.toUpperCase() : null,
      name_match_score: name ? (d.name_at_bank || d.account_holder_name || '').toUpperCase() === name.toUpperCase() ? 100 : 0 : null,
      bank_name: bankInfo.bank_name,
      branch: bankInfo.branch || d.branch || ''
    };

    await cacheSet(cacheKey, data, 86400);

    // Persist bank verification result to Postgres (best-effort, non-blocking)
    try {
      await query(
        `INSERT INTO bank_verifications (
          account_number,
          ifsc,
          name,
          account_exists,
          name_match,
          name_match_score,
          bank_name,
          branch,
          requested_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          data.account_number,
          data.ifsc,
          data.name_at_bank,
          data.account_exists,
          data.name_match,
          data.name_match_score,
          data.bank_name,
          data.branch,
          null, // requested_by (user id) - can be wired from route later if needed
        ]
      );
    } catch (dbError) {
      console.error('Failed to store bank verification in database:', dbError.message || dbError);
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

module.exports = { verifyBankAccount };
