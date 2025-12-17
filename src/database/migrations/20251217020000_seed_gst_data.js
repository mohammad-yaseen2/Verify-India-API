const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

async function up(client) {
  // gst.csv lives in the top-level `data` folder of the project.
  // This resolves from: src/database/migrations -> project root -> data/gst.csv
  const csvFilePath = path.join(__dirname, '../../../data/gst.csv');

  if (!fs.existsSync(csvFilePath)) {
    console.warn(`⚠️  gst.csv not found at ${csvFilePath}. Skipping GST seed.`);
    return;
  }

  console.log('⏳ Starting GST data import...');

  return new Promise((resolve, reject) => {
    const promises = [];

    fs.createReadStream(csvFilePath)
      .pipe(csv())
      .on('data', (row) => {
        // Map CSV columns to database columns
        // CSV header:
        // gstin,legal_name,trade_name,status,registration_date,last_updated,
        // business_type,constitution,state,state_code,pan,
        // address_building,address_floor,address_street,address_locality,
        // address_city,address_district,address_state_code,address_pincode,
        // nature_of_business,filing_status_gstr1,filing_status_gstr3b,filing_last_filed_date

        const query = `
          INSERT INTO gst_registrations (
            gstin,
            legal_name,
            trade_name,
            status,
            registration_date,
            last_updated,
            business_type,
            constitution,
            state,
            state_code,
            pan,
            address_building,
            address_floor,
            address_street,
            address_locality,
            address_city,
            address_district,
            address_state_code,
            address_pincode,
            nature_of_business,
            filing_status_gstr1,
            filing_status_gstr3b,
            filing_last_filed_date
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11,
            $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21,
            $22, $23
          )
          ON CONFLICT (gstin) DO NOTHING;
        `;

        const values = [
          row.gstin || null,
          row.legal_name || null,
          row.trade_name || null,
          row.status || null,
          row.registration_date || null,      // 'YYYY-MM-DD' string; Postgres will cast to DATE
          row.last_updated || null,           // ISO string; Postgres will cast to TIMESTAMP
          row.business_type || null,
          row.constitution || null,
          row.state || null,
          row.state_code || null,
          row.pan || null,
          row.address_building || null,
          row.address_floor || null,
          row.address_street || null,
          row.address_locality || null,
          row.address_city || null,
          row.address_district || null,
          row.address_state_code || null,
          row.address_pincode || null,
          row.nature_of_business || null,     // e.g. "Manufacturing|Services"
          row.filing_status_gstr1 || null,
          row.filing_status_gstr3b || null,
          row.filing_last_filed_date || null  // 'YYYY-MM-DD'; Postgres will cast to DATE
        ];

        promises.push(client.query(query, values));
      })
      .on('end', async () => {
        try {
          await Promise.all(promises);
          console.log('✅ GST data import completed.');
          resolve();
        } catch (err) {
          reject(err);
        }
      })
      .on('error', reject);
  });
}

async function down(client) {
  // Optional: Clear the table on rollback
  await client.query('TRUNCATE TABLE gst_registrations;');
}

module.exports = {
  id: '20251217020000_seed_gst_data',
  name: 'seed gst data from csv',
  up,
  down,
};