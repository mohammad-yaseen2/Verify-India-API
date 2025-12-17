// const axios = require('axios');
// const { cacheGet, cacheSet } = require('../cache/redis');

// const STATE_NAMES = {
//   '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
//   '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
//   '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
//   '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram',
//   '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
//   '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
//   '24': 'Gujarat', '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra',
//   '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
//   '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar',
//   '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh'
// };

// async function verifyGSTIN(gstin) {
//   try {
//     const cacheKey = `gst:${gstin}`;
//     const cached = await cacheGet(cacheKey);
//     if (cached) return { success: true, data: cached };

//     const response = await axios.post(
//       process.env.GST_PROVIDER_URL,
//       { id_number: gstin },
//       {
//         headers: {
//           'Authorization': `Bearer ${process.env.GST_PROVIDER_KEY}`,
//           'Content-Type': 'application/json'
//         },
//         timeout: 30000
//       }
//     );

//     if (!response.data || response.data.status_code !== 200) {
//       return { success: false, statusCode: 404, errorCode: 'GSTIN_NOT_FOUND', message: 'GSTIN not found' };
//     }

//     const d = response.data.data;

//     const data = {
//       gstin,
//       legal_name: d.legal_name || d.lgnm,
//       trade_name: d.trade_name || d.tradeNam,
//       status: d.status || d.sts,
//       registration_date: d.registration_date || d.rgdt,
//       last_updated: d.last_update || d.lstupdt,
//       business_type: d.business_type || d.ctb,
//       constitution: d.constitution || d.ctj,
//       state: d.state || STATE_NAMES[gstin.substring(0, 2)],
//       state_code: gstin.substring(0, 2),
//       pan: gstin.substring(2, 12),
//       address: {
//         building: d.address?.bno || d.pradr?.addr?.bno || '',
//         floor: d.address?.flno || d.pradr?.addr?.flno || '',
//         street: d.address?.st || d.pradr?.addr?.st || '',
//         locality: d.address?.loc || d.pradr?.addr?.loc || '',
//         city: d.address?.city || d.pradr?.addr?.city || '',
//         district: d.address?.dst || d.pradr?.addr?.dst || '',
//         state: d.address?.stcd || d.pradr?.addr?.stcd || '',
//         pincode: d.address?.pncd || d.pradr?.addr?.pncd || ''
//       },
//       nature_of_business: d.nature_of_business || d.nba || [],
//       filing_status: {
//         gstr1: d.filing_status?.gstr1 || 'Unknown',
//         gstr3b: d.filing_status?.gstr3b || 'Unknown',
//         last_filed_date: d.filing_status?.last_filed || null
//       }
//     };

//     await cacheSet(cacheKey, data, 86400);
//     return { success: true, data };

//   } catch (error) {
//     // Surface provider details when available to avoid generic 500s
//     if (error.code === 'ECONNABORTED') {
//       return { success: false, statusCode: 504, errorCode: 'PROVIDER_TIMEOUT', message: 'Service timeout' };
//     }

//     const providerStatus = error.response?.status || error.response?.data?.status_code;
//     const providerMessage = error.response?.data?.message || error.message;

//     if (providerStatus) {
//       return {
//         success: false,
//         statusCode: providerStatus,
//         errorCode: error.response?.data?.error_code || 'PROVIDER_ERROR',
//         message: providerMessage || 'Provider error'
//       };
//     }

//     return { success: false, statusCode: 500, errorCode: 'VERIFICATION_FAILED', message: 'Verification failed' };
//   }
// }

// module.exports = { verifyGSTIN };
const { cacheGet, cacheSet } = require('../cache/redis');
const { query } = require('../database/connection');

const STATE_NAMES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
  '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
  '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram',
  '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
  '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh'
};

async function verifyGSTIN(gstin) {
  try {
    const cacheKey = `gst:${gstin}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return { success: true, data: cached };

    // Look up GSTIN in the local database seeded from gst.csv
    const result = await query(
      'SELECT * FROM gst_registrations WHERE gstin = $1',
      [gstin]
    );

    if (!result.rows.length) {
      return { success: false, statusCode: 404, errorCode: 'GSTIN_NOT_FOUND', message: 'GSTIN not found' };
    }

    const d = result.rows[0];

    // nature_of_business in CSV is stored as a single string like "Manufacturing|Services"
    const natureOfBusinessArray = d.nature_of_business
      ? String(d.nature_of_business).split('|').map((v) => v.trim()).filter(Boolean)
      : [];

    const data = {
      gstin,
      legal_name: d.legal_name,
      trade_name: d.trade_name,
      status: d.status,
      registration_date: d.registration_date,
      last_updated: d.last_updated,
      business_type: d.business_type,
      constitution: d.constitution,
      state: d.state || STATE_NAMES[gstin.substring(0, 2)],
      state_code: gstin.substring(0, 2),
      pan: gstin.substring(2, 12),
      address: {
        building: d.address_building || '',
        floor: d.address_floor || '',
        street: d.address_street || '',
        locality: d.address_locality || '',
        city: d.address_city || '',
        district: d.address_district || '',
        state: d.address_state_code || '',
        pincode: d.address_pincode || ''
      },
      nature_of_business: natureOfBusinessArray,
      filing_status: {
        gstr1: d.filing_status_gstr1 || 'Unknown',
        gstr3b: d.filing_status_gstr3b || 'Unknown',
        last_filed_date: d.filing_last_filed_date || null
      }
    };

    await cacheSet(cacheKey, data, 86400);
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

module.exports = { verifyGSTIN };
