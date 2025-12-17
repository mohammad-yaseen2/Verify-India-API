require('dotenv').config(); // <--- ADD THIS LINE FIRST
const { runMigrations, migrationStatus } = require('./migrationRunner');

const direction = (process.argv[2] || 'up').toLowerCase();

async function main() {
  try {
    if (direction === 'status') {
      const status = await migrationStatus();
      console.log('Migration status:');
      status.forEach((row) => {
        console.log(`${row.applied ? '✅' : '⬜'} ${row.id} - ${row.name}`);
      });
    } else {
      console.log(`Starting migrations (${direction})...`);
      await runMigrations(direction);
      console.log(`Migrations ${direction} completed`);
    }
    process.exit(0);
  } catch (error) {
    // This is where your SASL error is currently being caught
    console.error(`Migration ${direction} failed:`, error.message);
    process.exit(1);
  }
}

main();