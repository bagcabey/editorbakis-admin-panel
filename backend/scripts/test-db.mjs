import { createTemporaryDatabase, dropTemporaryDatabase, runProcess } from './test-db-runtime.mjs';

function fail(message) {
  throw new Error(message);
}

function hasKeepFlag() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== '--keep' && !/^tests\/[\w.-]+\.mjs$/u.test(arg));
  if (unknown.length) fail(`Bilinmeyen seçenek: ${unknown.join(', ')}`);
  return args.includes('--keep');
}

const keep = hasKeepFlag();
// Dosya verilirse yalnız o testler koşar: node scripts/test-db.mjs tests/x.integration.mjs
const testFiles = process.argv.slice(2).filter((arg) => arg.startsWith('tests/'));
let temporary;
let exitCode = 1;

try {
  temporary = await createTemporaryDatabase();

  console.log(`yerel test veritabanı oluşturuldu: ${temporary.name}`);
  const migrateCode = await runProcess(process.execPath, ['scripts/migrate.mjs'], { env: temporary.environment });
  if (migrateCode !== 0) fail(`MIGRATION_FAILED:${migrateCode}`);

  if (testFiles.length) {
    exitCode = await runProcess(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.domain.json'], { env: temporary.environment });
    if (exitCode === 0) exitCode = await runProcess(process.execPath, ['--test', ...testFiles], { env: temporary.environment });
  } else {
    const npmCommand = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'npm';
    const npmArgs = process.platform === 'win32' ? ['/d', '/s', '/c', 'npm test'] : ['test'];
    exitCode = await runProcess(npmCommand, npmArgs, { env: temporary.environment });
  }
} catch (error) {
  console.error(`test:db başarısız: ${error instanceof Error ? error.message : String(error)}`);
  exitCode = 1;
} finally {
  if (temporary && !keep) {
    try {
      await dropTemporaryDatabase(temporary.adminUrl, temporary.name);
      console.log(`geçici test veritabanı düşürüldü: ${temporary.name}`);
    } catch (error) {
      console.error(`geçici test veritabanı düşürülemedi (${temporary.name}): ${error instanceof Error ? error.message : String(error)}`);
      exitCode = 1;
    }
  } else if (temporary && keep) {
    console.log(`test veritabanı korundu (--keep): ${temporary.name}`);
  }
}

process.exitCode = exitCode;
