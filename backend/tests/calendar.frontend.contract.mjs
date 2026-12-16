import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calendarLocalDateTimeToIso, calendarLocalWindowToIso } from '../dist/app/workspace-app.js';

const backendDirectory = fileURLToPath(new URL('..', import.meta.url));

test('calendar form exposes native date/time controls and serializes the profile timezone contract', async () => {
  const source = await readFile(join(backendDirectory, 'src', 'app', 'workspace-app.tsx'), 'utf8');
  assert.match(source, /type="date"/);
  assert.match(source, /type="time"/);
  assert.match(source, /calendarLocalWindowToIso\(startsOn, startsTime, endsOn, endsTime, timezone\)/);
  assert.match(source, /aria-label="Başlangıç tarihi"/);
  assert.match(source, /aria-label="Bitiş saati"/);
});

test('calendar local wall-clock conversion is deterministic and rejects invalid input', () => {
  const window = calendarLocalWindowToIso('2026-12-17', '10:00', '2026-12-17', '11:00', 'Europe/Istanbul');
  assert.equal(window.startsAt, '2026-12-17T07:00:00.000Z');
  assert.equal(window.endsAt, '2026-12-17T08:00:00.000Z');
  assert.equal(calendarLocalDateTimeToIso('2026-12-17', '10:00', 'UTC'), '2026-12-17T10:00:00.000Z');
  assert.throws(() => calendarLocalDateTimeToIso('', '10:00', 'Europe/Istanbul'), /CALENDAR_LOCAL_TIME_REQUIRED/);
  assert.throws(() => calendarLocalDateTimeToIso('2026-12-17', '10:00', 'Not/AZone'), /CALENDAR_TIMEZONE_INVALID/);
  assert.throws(() => calendarLocalWindowToIso('2026-12-17', '11:00', '2026-12-17', '10:00', 'Europe/Istanbul'), /CALENDAR_TIME_RANGE_INVALID/);
});
