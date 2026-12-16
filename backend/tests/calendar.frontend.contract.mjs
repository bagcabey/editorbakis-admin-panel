import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calendarFormValuesFromFormData, calendarLocalDateTimeToIso, calendarLocalWindowToIso } from '../dist/app/workspace-app.js';

const backendDirectory = fileURLToPath(new URL('..', import.meta.url));

test('calendar form exposes native date/time controls and serializes the profile timezone contract', async () => {
  const source = await readFile(join(backendDirectory, 'src', 'app', 'workspace-app.tsx'), 'utf8');
  assert.match(source, /type="date"/);
  assert.match(source, /type="time"/);
  assert.match(source, /calendarLocalWindowToIso\(snapshot\.startsOn, snapshot\.startsTime, snapshot\.endsOn, snapshot\.endsTime, timezone\)/);
  assert.match(source, /new FormData\(event\.currentTarget\)/);
  assert.match(source, /calendarFormValuesFromFormData/);
  assert.match(source, /name="startsOn"/);
  assert.match(source, /name="startsTime"/);
  assert.match(source, /onInput=\{\(event\) => setStartsOn\(event\.currentTarget\.value\)\}/);
  assert.match(source, /onInput=\{\(event\) => setStartsTime\(event\.currentTarget\.value\)\}/);
  assert.match(source, /onChange=\{\(event\) => setStartsOn\(event\.currentTarget\.value\)\}/);
  assert.match(source, /onChange=\{\(event\) => setStartsTime\(event\.currentTarget\.value\)\}/);
  assert.match(source, /aria-label="Başlangıç tarihi"/);
  assert.match(source, /aria-label="Bitiş saati"/);
});

test('calendar submission reads the current native input values before serializing', () => {
  const fields = {
    title: 'Kediler çalışma bloğu',
    eventKind: 'work',
    startsOn: '2026-12-17',
    startsTime: '10:00',
    endsOn: '2026-12-17',
    endsTime: '11:00',
    description: 'Klavye ile girildi',
  };
  const snapshot = calendarFormValuesFromFormData({ get: (name) => fields[name] ?? null });
  assert.deepEqual(snapshot, fields);
  assert.deepEqual(calendarFormValuesFromFormData({ get: () => ({}) }), {
    title: '',
    eventKind: '',
    startsOn: '',
    startsTime: '',
    endsOn: '',
    endsTime: '',
    description: '',
  });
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
