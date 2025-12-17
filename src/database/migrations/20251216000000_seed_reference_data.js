const IFSC_DATA = [
  {
    ifsc: 'HDFC0000001',
    bank_name: 'HDFC Bank',
    branch: 'HDFC BANK LTD',
    address: 'SANDOZ HOUSE, SHIVSAGAR ESTATE, WORLI, MUMBAI - 400018',
    city: 'MUMBAI',
    district: 'MUMBAI',
    state: 'MAHARASHTRA',
    contact: '022-24910409',
    upi_enabled: true,
    rtgs_enabled: true,
    neft_enabled: true,
    imps_enabled: true,
    micr_code: '400240001',
    swift_code: 'HDFCINBB',
  },
  {
    ifsc: 'SBIN0000001',
    bank_name: 'State Bank of India',
    branch: 'Main Branch',
    address: 'MUMBAI MAIN BRANCH, FORT, MUMBAI - 400001',
    city: 'MUMBAI',
    district: 'MUMBAI',
    state: 'MAHARASHTRA',
    contact: '022-22621111',
    upi_enabled: true,
    rtgs_enabled: true,
    neft_enabled: true,
    imps_enabled: true,
    micr_code: '400002000',
    swift_code: 'SBININBB',
  },
  {
    ifsc: 'ICIC0000001',
    bank_name: 'ICICI Bank',
    branch: 'Corporate Office',
    address: 'ICICI BANK TOWERS, BANDRA-KURLA COMPLEX, MUMBAI - 400051',
    city: 'MUMBAI',
    district: 'MUMBAI',
    state: 'MAHARASHTRA',
    contact: '022-33667777',
    upi_enabled: true,
    rtgs_enabled: true,
    neft_enabled: true,
    imps_enabled: true,
    micr_code: '400229002',
    swift_code: 'ICICINBB',
  },
];

const PINCODE_DATA = [
  {
    pincode: '400001',
    office_name: 'G.P.O.',
    office_type: 'Head Office',
    district: 'Mumbai',
    division: 'Mumbai',
    region: 'Mumbai',
    state: 'Maharashtra',
    latitude: 18.9398,
    longitude: 72.8355,
  },
];

async function up(client) {
  for (const row of IFSC_DATA) {
    await client.query(
      `
        INSERT INTO ifsc_codes
          (ifsc, bank_name, branch, address, city, district, state, contact, upi_enabled, rtgs_enabled, neft_enabled, imps_enabled, micr_code, swift_code)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        ON CONFLICT (ifsc) DO NOTHING;
      `,
      [
        row.ifsc,
        row.bank_name,
        row.branch,
        row.address,
        row.city,
        row.district,
        row.state,
        row.contact,
        row.upi_enabled,
        row.rtgs_enabled,
        row.neft_enabled,
        row.imps_enabled,
        row.micr_code,
        row.swift_code,
      ]
    );
  }

  for (const row of PINCODE_DATA) {
    await client.query(
      `
        INSERT INTO pincodes
          (pincode, office_name, office_type, district, division, region, state, latitude, longitude)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT DO NOTHING;
      `,
      [
        row.pincode,
        row.office_name,
        row.office_type,
        row.district,
        row.division,
        row.region,
        row.state,
        row.latitude,
        row.longitude,
      ]
    );
  }
}

async function down(client) {
  await client.query('DELETE FROM ifsc_codes WHERE ifsc = ANY($1)', [
    IFSC_DATA.map((r) => r.ifsc),
  ]);

  await client.query('DELETE FROM pincodes WHERE pincode = ANY($1)', [
    PINCODE_DATA.map((r) => r.pincode),
  ]);
}

module.exports = {
  id: '20251216000000_seed_reference_data',
  name: 'seed reference data',
  up,
  down,
};

