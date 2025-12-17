const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

async function up(client) {
    // IFSC.csv lives in the top-level `data` folder of the project.
    // This resolves from: src/database/migrations -> project root -> data/IFSC.csv
    const csvFilePath = path.join(__dirname, '../../../data/IFSC.csv');
    
    // Check if file exists before proceeding
    if (!fs.existsSync(csvFilePath)) {
        console.warn(`⚠️  IFSC.csv not found at ${csvFilePath}. Skipping seed.`);
        return;
    }

    console.log('⏳ Starting IFSC data import...');

    return new Promise((resolve, reject) => {
        const promises = [];

        fs.createReadStream(csvFilePath)
            .pipe(csv())
            .on('data', (row) => {
                // Map CSV columns to Database columns
                const query = `
                    INSERT INTO ifsc_codes (
                        ifsc, bank_name, branch, address, city, district, state, 
                        upi_enabled, rtgs_enabled, neft_enabled, imps_enabled
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                    ON CONFLICT (ifsc) DO NOTHING;
                `;

                const values = [
                    row.IFSC || row.ifsc,
                    row.BANK || row.bank_name,
                    row.BRANCH || row.branch,
                    row.ADDRESS || row.address,
                    row.CITY || row.city,
                    row.DISTRICT || row.district,
                    row.STATE || row.state,
                    row.UPI === 'true', // Convert string to boolean if necessary
                    row.RTGS === 'true',
                    row.NEFT === 'true',
                    row.IMPS === 'true'
                ];

                promises.push(client.query(query, values));
            })
            .on('end', async () => {
                try {
                    await Promise.all(promises);
                    console.log('✅ IFSC data import completed.');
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
    await client.query('TRUNCATE TABLE ifsc_codes;');
}

module.exports = {
    id: '20231217000000_seed_ifsc_data',
    name: 'seed ifsc data from csv',
    up,
    down,
};