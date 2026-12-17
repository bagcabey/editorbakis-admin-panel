import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = join(fileURLToPath(new URL('.', import.meta.url)), '..');

test('all numbered SQL migrations are registered in every release manifest', async () => {
  const [files, runner, verifier, postgresGate, smoke] = await Promise.all([
    readdir(backendDirectory),
    readFile(join(backendDirectory, 'scripts', 'migrate.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'scripts', 'verify-production.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'tests', 'postgres.integration.mjs'), 'utf8'),
    readFile(join(backendDirectory, 'tests', 'release-smoke.mjs'), 'utf8'),
  ]);

  const migrations = files.filter((filename) => /^\d{3}_.+\.sql$/u.test(filename)).sort();
  assert.ok(migrations.length >= 1, 'en az bir SQL migration bulunmalı');

  for (const filename of migrations) {
    const escaped = filename.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const matcher = new RegExp(`['"]${escaped}['"]`, 'u');
    assert.match(runner, matcher, `migration runner kaydı eksik: ${filename}`);
    assert.match(verifier, matcher, `production verifier kaydı eksik: ${filename}`);
    assert.match(postgresGate, matcher, `PostgreSQL gate kaydı eksik: ${filename}`);
    assert.match(smoke, matcher, `release smoke kaydı eksik: ${filename}`);
  }
});
