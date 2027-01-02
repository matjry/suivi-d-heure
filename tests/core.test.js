import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  addDays,
  calculateEntry,
  createCsv,
  formatDuration,
  formatDurationInput,
  formatSignedDuration,
  getWeekNumber,
  getWeekStart,
  hoursToMinutes,
  isDateKey,
  parseTime,
  summarizeEntries,
  validateEntry
} from '../core.js';

const continuousEntry = (date, start = '08:00', end = '17:00') => ({
  date,
  start,
  end,
  continuous: true,
  lunchStart: '',
  lunchEnd: ''
});

const lunchEntry = (date, start = '08:00', end = '17:00', lunchStart = '12:00', lunchEnd = '13:00') => ({
  date,
  start,
  end,
  continuous: false,
  lunchStart,
  lunchEnd
});

test('parseTime lit les heures valides et refuse les valeurs invalides', () => {
  assert.equal(parseTime('00:00'), 0);
  assert.equal(parseTime('08:30'), 510);
  assert.equal(parseTime('23:59'), 1439);
  assert.equal(parseTime('24:00'), null);
  assert.equal(parseTime('8:30'), null);
  assert.equal(parseTime('12:60'), null);
});

test('isDateKey refuse les dates impossibles', () => {
  assert.equal(isDateKey('2028-02-29'), true);
  assert.equal(isDateKey('2027-02-29'), false);
  assert.equal(isDateKey('15/06/2026'), false);
});

test('addDays et getWeekStart utilisent des semaines du lundi au dimanche', () => {
  assert.equal(addDays('2026-06-21', 1), '2026-06-22');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(getWeekStart('2026-06-15'), '2026-06-15');
  assert.equal(getWeekStart('2026-06-21'), '2026-06-15');
  assert.equal(getWeekStart('2026-01-01'), '2025-12-29');
});

test('getWeekNumber utilise la numérotation ISO y compris aux limites des années', () => {
  assert.equal(getWeekNumber('2026-12-28'), 53);
  assert.equal(getWeekNumber('2027-01-01'), 53);
  assert.equal(getWeekNumber('2027-01-04'), 1);
  assert.equal(getWeekNumber('2025-12-29'), 1);
  assert.throws(() => getWeekNumber('invalid'), RangeError);
});

test('formatDuration affiche les durées positives, nulles et signées', () => {
  assert.equal(formatDuration(0), '0 h 00');
  assert.equal(formatDuration(510), '8 h 30');
  assert.equal(formatDuration(-90), '-1 h 30');
  assert.equal(formatSignedDuration(90), '+1 h 30');
  assert.equal(formatSignedDuration(0), '0 h 00');
  assert.equal(formatDurationInput(480), '08:00');
  assert.equal(formatDurationInput(12126), '202:06');
});

test('hoursToMinutes accepte les formats décimaux et HH:MM', () => {
  assert.equal(hoursToMinutes('7,5'), 450);
  assert.equal(hoursToMinutes('35'), 2100);
  assert.equal(hoursToMinutes('169'), 10140);
  assert.equal(hoursToMinutes('200'), 12000);
  assert.equal(hoursToMinutes('08:00'), 480);
  assert.equal(hoursToMinutes('00:30'), 30);
  assert.equal(hoursToMinutes('202:06'), 12126);
  assert.equal(hoursToMinutes('202:60'), null);
  assert.equal(hoursToMinutes('202:6'), null);
  assert.equal(hoursToMinutes(''), null);
  assert.equal(hoursToMinutes('-1'), null);
});

test('validateEntry impose une pause pour une journée non continue', () => {
  const entry = lunchEntry('2026-06-15', '08:00', '17:00', '', '');
  assert.match(validateEntry(entry).join(' '), /pause/);
  assert.deepEqual(validateEntry(continuousEntry('2026-06-15')), []);
});

test('validateEntry contrôle la cohérence des horaires et de la pause', () => {
  assert.match(validateEntry(continuousEntry('2026-06-15', '08:00', '08:00')).join(' '), /différente/);
  assert.match(validateEntry(lunchEntry('2026-06-15', '08:00', '17:00', '11:00', '10:00')).join(' '), /fin de la pause/);
  assert.match(validateEntry(lunchEntry('2026-06-15', '08:00', '17:00', '07:00', '08:30')).join(' '), /comprise/);
});

test('validateEntry accepte un départ et une pause après minuit', () => {
  assert.deepEqual(validateEntry(continuousEntry('2026-06-15', '19:00', '04:00')), []);
  assert.deepEqual(validateEntry(lunchEntry('2026-06-15', '19:00', '04:00', '23:00', '01:00')), []);
  assert.deepEqual(validateEntry(lunchEntry('2026-06-15', '19:00', '04:00', '00:00', '01:00')), []);
  assert.match(validateEntry(lunchEntry('2026-06-15', '19:00', '04:00', '05:00', '06:00')).join(' '), /comprise/);
});

test('calculateEntry déduit la pause et calcule le dépassement avec une journée contractuelle de 8 h', () => {
  assert.deepEqual(calculateEntry(lunchEntry('2026-06-15')), {
    pauseMinutes: 60,
    workedMinutes: 480,
    overtimeMinutes: 0
  });
  assert.deepEqual(calculateEntry(continuousEntry('2026-06-15', '08:00', '16:30')), {
    pauseMinutes: 0,
    workedMinutes: 510,
    overtimeMinutes: 30
  });
  assert.equal(calculateEntry(continuousEntry('2026-06-15', '08:00', '12:00')).overtimeMinutes, 0);
});

test('calculateEntry compte une nuit de 19:00 à 04:00 avec ou sans pause', () => {
  assert.deepEqual(calculateEntry(continuousEntry('2026-06-15', '19:00', '04:00')), {
    pauseMinutes: 0,
    workedMinutes: 540,
    overtimeMinutes: 60
  });
  assert.deepEqual(calculateEntry(lunchEntry('2026-06-15', '19:00', '04:00', '23:00', '00:00')), {
    pauseMinutes: 60,
    workedMinutes: 480,
    overtimeMinutes: 0
  });
  assert.equal(calculateEntry(lunchEntry('2026-06-15', '19:00', '04:00', '00:00', '01:00')).workedMinutes, 480);
});

test('une journée continue de 08:00 à 18:00 produit 2 h de dépassement et non 3 h', () => {
  const continuous = calculateEntry(continuousEntry('2026-06-15', '08:00', '18:00'));
  const withLunch = calculateEntry(lunchEntry('2026-06-15', '08:00', '18:00', '12:00', '14:00'));

  assert.equal(continuous.workedMinutes, 600);
  assert.equal(continuous.overtimeMinutes, 120);
  assert.equal(withLunch.workedMinutes, 480);
  assert.equal(withLunch.overtimeMinutes, 0);
});

test('summarizeEntries calcule la semaine glissante et le mois sans mélanger les semaines', () => {
  const entries = [
    continuousEntry('2026-06-15'),
    lunchEntry('2026-06-16'),
    continuousEntry('2026-06-21', '08:00', '12:00'),
    continuousEntry('2026-06-22'),
    continuousEntry('2026-05-31')
  ];
  const summary = summarizeEntries(entries, { dailyMinutes: 480, weeklyMinutes: 1200 }, '2026-06-17');

  assert.equal(summary.week.start, '2026-06-15');
  assert.equal(summary.week.end, '2026-06-21');
  assert.equal(summary.week.workedMinutes, 1260);
  assert.equal(summary.week.overtimeMinutes, 1290);
  assert.equal(summary.month.key, '2026-06');
  assert.equal(summary.month.workedMinutes, 1800);
  assert.equal(summary.month.dailyOvertimeMinutes, 2100);
});

test('summarizeEntries ne compte pas de HS sous 8 h sur un jour normal', () => {
  const summary = summarizeEntries([continuousEntry('2026-06-16', '08:00', '12:00')], DEFAULT_SETTINGS, '2026-06-16');
  assert.equal(summary.week.workedMinutes, 240);
  assert.equal(summary.week.overtimeMinutes, 0);
});

test('createCsv produit un export lisible avec les durées en minutes', () => {
  const csv = createCsv([
    lunchEntry('2026-06-16'),
    continuousEntry('2026-06-15')
  ]);
  const lines = csv.trim().split('\r\n');

  assert.equal(lines.length, 3);
  assert.match(lines[0], /Date;Arrivée;Départ/);
  assert.equal(lines[1], '2026-06-15;08:00;17:00;oui;;;0;540;810');
  assert.equal(lines[2], '2026-06-16;08:00;17:00;non;12:00;13:00;60;480;0');
});
