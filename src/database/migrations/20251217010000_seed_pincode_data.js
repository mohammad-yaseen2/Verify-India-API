const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

// Helper to safely parse and clamp decimal values to a given scale and range
function cleanDecimal(value, scale = 8, maxAbs) {
  if (!value || value === 'NA') return null;

  const num = parseFloat(value);
  if (Number.isNaN(num)) return null;

  // If we expect a reasonable geographic coordinate, drop clearly invalid values
  if (typeof maxAbs === 'number' && Math.abs(num) > maxAbs) {
    return null;
  }

  // Clamp to the allowed scale (e.g. DECIMAL(10, 8) or DECIMAL(11, 8))
  const fixed = Number(num.toFixed(scale));
  return fixed;
}

async function up(client) {
  // pincode.csv lives in the top-level `data` folder of the project.
  // This resolves from: src/database/migrations -> project root -> data/pincode.csv
  const csvFilePath = path.join(__dirname, '../../../data/pincode.csv');

  // Check if file exists before proceeding
  if (!fs.existsSync(csvFilePath)) {
    console.warn(`⚠️  pincode.csv not found at ${csvFilePath}. Skipping seed.`);
    return;
  }

  console.log('⏳ Starting pincode data import...');

  return new Promise((resolve, reject) => {
    const promises = [];

    fs.createReadStream(csvFilePath)
      .pipe(csv())
      .on('data', (row) => {
        // Convert/clean values from CSV
        const pincode = String(row.pincode || '').padStart(6, '0');

        // Latitude expected roughly between -90 and 90, longitude between -180 and 180
        const latitude = cleanDecimal(row.latitude, 8, 90);
        const longitude = cleanDecimal(row.longitude, 8, 180);

        const query = `
          INSERT INTO pincodes (
            pincode,
            office_name,
            office_type,
            district,
            division,
            region,
            state,
            latitude,
            longitude
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
        `;

        const values = [
          pincode,
          row.officename || null,
          row.officetype || null,
          row.district || null,
          row.divisionname || null,
          // Prefer regionname, fall back to circlename if needed
          row.regionname || row.circlename || null,
          row.statename || null,
          latitude,
          longitude,
        ];

        promises.push(client.query(query, values));
      })
      .on('end', async () => {
        try {
          await Promise.all(promises);
          console.log('✅ Pincode data import completed.');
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
  await client.query('TRUNCATE TABLE pincodes;');
}

module.exports = {
  id: '20251217010000_seed_pincode_data',
  name: 'seed pincode data from csv',
  up,
  down,
};