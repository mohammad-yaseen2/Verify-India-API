const panBankSchema = `
-- Table: pan_verifications
CREATE TABLE IF NOT EXISTS pan_verifications (
  id SERIAL PRIMARY KEY,
  pan VARCHAR(10) NOT NULL,
  name VARCHAR(255),
  status VARCHAR(50),
  pan_type VARCHAR(50),
  name_match BOOLEAN,
  name_match_score INTEGER,
  requested_by INTEGER REFERENCES users(id),
  requested_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pan_verifications_pan ON pan_verifications(pan);

-- Table: bank_verifications
CREATE TABLE IF NOT EXISTS bank_verifications (
  id SERIAL PRIMARY KEY,
  account_number VARCHAR(34) NOT NULL,
  ifsc VARCHAR(11) NOT NULL,
  name VARCHAR(255),
  account_exists BOOLEAN,
  name_match BOOLEAN,
  name_match_score INTEGER,
  bank_name VARCHAR(255),
  branch VARCHAR(255),
  requested_by INTEGER REFERENCES users(id),
  requested_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bank_verifications_ifsc_account
  ON bank_verifications(ifsc, account_number);
`;

async function up(client) {
  await client.query(panBankSchema);
}

async function down(client) {
  await client.query(`
    DROP TABLE IF EXISTS bank_verifications;
    DROP TABLE IF EXISTS pan_verifications;
  `);
}

module.exports = {
  id: '20251217030000_add_pan_bank_verifications',
  name: 'add pan and bank verification tables',
  up,
  down,
};



