import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  addDays,
  createCsv,
  getAcquiredOvertime,
  getEntryHsMinutes,
  getSchedule,
  shiftTime
} from '../core.js';

const scheduleSettings = {
  scheduleEnabled: true,
  referenceWeek: '2026-05-18',
  frenchHolidays: true
};

const entriesForWeek = (start) => Array.from({ length: 7 }, (_, index) => {
  const date = addDays(start, index);
  return getSchedule(date, scheduleSettings).entry;
}).filter(Boolean);

const continuousEntry = (date, start, end) => ({
  date,
  start,
  end,
  continuous: true,
  lunchStart: '',
  lunchEnd: ''
});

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

test('les semaines A et B appliquent les plages normales et le seuil de 39 h', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const weekA = entriesForWeek('2026-06-15');
  const weekB = entriesForWeek('2026-06-08');

  assert.equal(getAcquiredOvertime(weekA, settings, '2026'), 505);
  assert.equal(getAcquiredOvertime(weekB, settings, '2026'), 0);
  assert.equal(getAcquiredOvertime([...weekA, ...weekB], settings, '2026'), 505);
  assert.equal(getAcquiredOvertime(weekA, settings, '2025'), 0);
});

test('les journées invalides ne génèrent pas de HS', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const invalid = [{ date: '2026-06-15', start: '18:00', end: '18:00', continuous: true }];
  assert.equal(getAcquiredOvertime(invalid, settings, '2026'), 0);
});

test('le lundi est normal en grande semaine et RC en petite semaine', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const normalMonday = continuousEntry('2026-06-15', '08:00', '18:00');
  const restMonday = continuousEntry('2026-06-08', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(normalMonday, settings), 120);
  assert.equal(getEntryHsMinutes(restMonday, settings), 270);
});

test('le mardi compte la pause travaillée à 100 % et la pause normale à zéro', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const continuous = continuousEntry('2026-06-16', '08:00', '18:00');
  const withNormalPause = { ...continuous, continuous: false, lunchStart: '12:00', lunchEnd: '14:00' };
  assert.equal(getEntryHsMinutes(continuous, settings), 120);
  assert.equal(getEntryHsMinutes(withNormalPause, settings), 0);
});

test('le samedi est normal en grande semaine et RC en petite semaine', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const restSaturday = continuousEntry('2026-06-13', '09:00', '12:00');
  const normalSaturday = continuousEntry('2026-06-20', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(restSaturday, settings), 270);
  assert.equal(getEntryHsMinutes(normalSaturday, settings), 50);
});

test('le dimanche RL compte les heures hors plage à 200 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-21', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(entry, settings), 360);
});

test('un jour férié compte toutes les heures à 200 %', () => {
  const settings = { dailyMinutes: 480, weeklyMinutes: 2340, frenchHolidays: true };
  const entry = continuousEntry('2026-05-01', '08:00', '12:00');
  assert.equal(getEntryHsMinutes(entry, settings), 480);
});

test('le dimanche RL s’ajoute au dépassement hebdomadaire sans double compte', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const weekA = entriesForWeek('2026-06-15');
  const sunday = continuousEntry('2026-06-21', '09:00', '12:00');
  assert.equal(getAcquiredOvertime(weekA, settings, '2026'), 505);
  assert.equal(getAcquiredOvertime([...weekA, sunday], settings, '2026'), 865);
});

test('une journée dans sa plage normale ne génère pas de HS', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-15', '08:00', '10:00');
  assert.equal(getEntryHsMinutes(entry, settings), 0);
});

test('les heures hors plages et le dépassement hebdomadaire se combinent sans double compte', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entries = Array.from({ length: 5 }, (_, index) => (
    continuousEntry(addDays('2026-06-15', index), '08:00', '18:00')
  ));
  assert.equal(getAcquiredOvertime(entries, settings, '2026'), 1140);
});

test('le CSV additionne les mêmes HS que le compteur hebdomadaire', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entries = Array.from({ length: 5 }, (_, index) => (
    continuousEntry(addDays('2026-06-15', index), '08:00', '18:00')
  ));
  const lines = createCsv(entries, settings).trim().split('\r\n').slice(1);
  const total = lines.reduce((sum, line) => sum + Number(line.split(';').at(-1)), 0);
  assert.equal(total, 1140);
  assert.equal(total, getAcquiredOvertime(entries, settings, '2026'));
});

test('une minute hors plage et au-delà du seuil hebdomadaire ne compte qu’une fois', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 300 };
  const entry = continuousEntry('2026-06-16', '08:00', '18:00');
  assert.equal(getEntryHsMinutes(entry, settings), 360);
});

test('une nuit hors plage sépare le jour à 100 % et la nuit à 150 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-16', '19:00', '04:00');
  const withNightPause = { ...entry, continuous: false, lunchStart: '00:00', lunchEnd: '01:00' };
  assert.equal(getEntryHsMinutes(entry, settings), 720);
  assert.equal(getEntryHsMinutes(withNightPause, settings), 630);
});

test('un rappel hors RL, RC et férié reste à 100 % même la nuit', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = { ...continuousEntry('2026-06-16', '19:00', '04:00'), rappel: true };
  assert.equal(getEntryHsMinutes(entry, settings), 540);
});

test('une nuit change de taux à minuit entre le samedi RC et le dimanche RL', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-13', '19:00', '04:00');
  assert.equal(getEntryHsMinutes(entry, settings), 930);
});
