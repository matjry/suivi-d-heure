import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  addDays,
  getAcquiredOvertime,
  getSchedule,
  shiftTime
} from '../core.js';

const scheduleSettings = {
  scheduleEnabled: true,
  referenceWeek: '2026-05-18'
};

const entriesForWeek = (start) => Array.from({ length: 7 }, (_, index) => {
  const date = addDays(start, index);
  return getSchedule(date, scheduleSettings).entry;
}).filter(Boolean);

test('les contrats par défaut sont de 8 h par jour et 39 h par semaine', () => {
  assert.equal(DEFAULT_SETTINGS.dailyMinutes, 480);
  assert.equal(DEFAULT_SETTINGS.weeklyMinutes, 2340);
});

test('shiftTime ajuste les horaires sans sortir de la journée', () => {
  assert.equal(shiftTime('18:00', -120), '16:00');
  assert.equal(shiftTime('08:00', -30), '07:30');
  assert.equal(shiftTime('13:45', 15), '14:00');
  assert.equal(shiftTime('00:15', -30), null);
  assert.equal(shiftTime('23:50', 20), null);
  assert.equal(shiftTime('invalid', 30), null);
});

test('les HS acquises correspondent aux dépassements du contrat de 39 h', () => {
  const settings = { dailyMinutes: 420, weeklyMinutes: 2340 };
  const weekA = entriesForWeek('2026-06-15');
  const weekB = entriesForWeek('2026-06-08');

  assert.equal(getAcquiredOvertime(weekA, settings, '2026'), 505);
  assert.equal(getAcquiredOvertime(weekB, settings, '2026'), 0);
  assert.equal(getAcquiredOvertime([...weekA, ...weekB], settings, '2026'), 505);
  assert.equal(getAcquiredOvertime(weekA, settings, '2025'), 0);
});

test('les journées invalides ne génèrent pas de HS', () => {
  const settings = { dailyMinutes: 420, weeklyMinutes: 2340 };
  const invalid = [{ date: '2026-06-15', start: '18:00', end: '08:00', continuous: true }];
  assert.equal(getAcquiredOvertime(invalid, settings, '2026'), 0);
});
