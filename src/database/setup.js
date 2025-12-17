const { runMigrations } = require('./migrationRunner');

async function setupDatabase() {
  try {
    await runMigrations('up');
    console.log('✅ Database migrations executed');
    return true;
  } catch (error) {
    console.error('❌ Database setup failed:', error);
    throw error;
  }
}

module.exports = { setupDatabase };
