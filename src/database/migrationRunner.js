const fs = require('fs');
const path = require('path');
const { pool } = require('./connection');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const MIGRATIONS_TABLE = 'schema_migrations';

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      id SERIAL PRIMARY KEY,
      migration_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      run_on TIMESTAMP DEFAULT NOW()
    );
  `);
}

function loadMigrations() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.js'))
    .sort();

  return files.map((file) => {
    // eslint-disable-next-line import/no-dynamic-require, global-require
    const migration = require(path.join(MIGRATIONS_DIR, file));
    if (!migration.id || typeof migration.up !== 'function' || typeof migration.down !== 'function') {
      throw new Error(`Migration ${file} is missing required exports`);
    }
    return { ...migration, file };
  });
}

async function getAppliedMigrations(client) {
  const { rows } = await client.query(`SELECT migration_id FROM ${MIGRATIONS_TABLE} ORDER BY run_on ASC`);
  return new Set(rows.map((row) => row.migration_id));
}

async function runMigrations(direction = 'up') {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await ensureMigrationsTable(client);

    const migrations = loadMigrations();
    const applied = await getAppliedMigrations(client);

    if (direction === 'up') {
      for (const migration of migrations) {
        if (applied.has(migration.id)) continue;
        await migration.up(client);
        await client.query(
          `INSERT INTO ${MIGRATIONS_TABLE} (migration_id, name) VALUES ($1, $2)`,
          [migration.id, migration.name || migration.file]
        );
        console.log(`⬆️  Applied migration ${migration.id}`);
      }
    } else if (direction === 'down') {
      const appliedList = Array.from(applied).reverse();
      const map = migrations.reduce((acc, m) => acc.set(m.id, m), new Map());

      for (const migrationId of appliedList) {
        const migration = map.get(migrationId);
        if (!migration) continue;
        await migration.down(client);
        await client.query(`DELETE FROM ${MIGRATIONS_TABLE} WHERE migration_id = $1`, [migrationId]);
        console.log(`⬇️  Reverted migration ${migration.id}`);
      }
    } else {
      throw new Error(`Unknown migration direction: ${direction}`);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function migrationStatus() {
  const client = await pool.connect();

  try {
    await ensureMigrationsTable(client);
    const migrations = loadMigrations();
    const applied = await getAppliedMigrations(client);

    return migrations.map((migration) => ({
      id: migration.id,
      name: migration.name || migration.file,
      applied: applied.has(migration.id),
    }));
  } finally {
    client.release();
  }
}

module.exports = { runMigrations, migrationStatus };


