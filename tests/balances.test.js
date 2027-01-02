import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  addDays,
  calculateEntry,
  createCsv,
  getAcquiredOvertime,
  getDailyHsThreshold,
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

test('les défauts sont de 8 h par jour et une référence de 39 h par semaine', () => {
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

test('les semaines A et B ne créent pas de HS sans dépassement de la base quotidienne, même au-delà de 39 h', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const weekA = entriesForWeek('2026-06-15');
  const weekB = entriesForWeek('2026-06-08');
  const workedA = weekA.reduce((total, entry) => total + calculateEntry(entry, 480).workedMinutes, 0);

  assert.ok(workedA > settings.weeklyMinutes);
  assert.equal(getAcquiredOvertime(weekA, settings, '2026'), 0);
  assert.equal(getAcquiredOvertime(weekB, settings, '2026'), 0);
  assert.equal(getAcquiredOvertime([...weekA, ...weekB], settings, '2026'), 0);
  assert.equal(getAcquiredOvertime(weekA, settings, '2025'), 0);
});

test('les journées invalides ne génèrent pas de HS', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const invalid = [{ date: '2026-06-15', start: '18:00', end: '18:00', continuous: true }];
  assert.equal(getAcquiredOvertime(invalid, settings, '2026'), 0);
});

test('le lundi normal compte après 8 h et le lundi RC conserve son taux de 150 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const normalMonday = continuousEntry('2026-06-15', '08:00', '18:00');
  const restMonday = continuousEntry('2026-06-08', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(normalMonday, settings), 120);
  assert.equal(getEntryHsMinutes(restMonday, settings), 270);
});

test('le dépassement quotidien déduit la pause et commence après 8 h travaillées', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const continuous = continuousEntry('2026-06-16', '08:00', '18:00');
  const withNormalPause = { ...continuous, continuous: false, lunchStart: '12:00', lunchEnd: '14:00' };
  const withShortPause = { ...continuous, continuous: false, lunchStart: '12:00', lunchEnd: '13:00' };
  assert.equal(getEntryHsMinutes(continuous, settings), 120);
  assert.equal(getEntryHsMinutes(withNormalPause, settings), 0);
  assert.equal(getEntryHsMinutes(withShortPause, settings), 60);
});

test('le samedi normal ne compte pas ses heures hors plage et le samedi RC reste à 150 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const restSaturday = continuousEntry('2026-06-13', '09:00', '12:00');
  const normalSaturday = continuousEntry('2026-06-20', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(restSaturday, settings), 270);
  assert.equal(getEntryHsMinutes(normalSaturday, settings), 0);
});

test('le samedi prévu utilise 7 h 25 comme base et compte les minutes au-delà', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const exactSaturday = {
    date: '2026-06-20', start: '09:50', end: '18:00', continuous: false,
    lunchStart: '13:00', lunchEnd: '13:45'
  };
  const extendedSaturday = { ...exactSaturday, end: '18:30' };
  const monday = continuousEntry('2026-06-15', '08:00', '15:55');
  const saturday = continuousEntry('2026-06-20', '08:00', '15:55');

  assert.equal(getDailyHsThreshold('2026-06-20', settings), 445);
  assert.equal(getDailyHsThreshold('2026-06-15', settings), 480);
  assert.equal(calculateEntry(exactSaturday, 480).workedMinutes, 445);
  assert.equal(getEntryHsMinutes(exactSaturday, settings), 0);
  assert.equal(calculateEntry(extendedSaturday, 480).workedMinutes, 475);
  assert.equal(getEntryHsMinutes(extendedSaturday, settings), 30);
  assert.equal(getAcquiredOvertime([extendedSaturday], settings, '2026'), 30);
  assert.equal(getEntryHsMinutes(monday, settings), 0);
  assert.equal(getEntryHsMinutes(saturday, settings), 30);
  assert.match(createCsv([extendedSaturday], settings), /2026-06-20;09:50;18:30;non;13:00;13:45;45;475;30/);
});

test('le dimanche RL compte toutes les heures à 200 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-21', '09:00', '12:00');
  assert.equal(getEntryHsMinutes(entry, settings), 360);
});

test('un jour férié compte toutes les heures à 200 %', () => {
  const settings = { dailyMinutes: 480, weeklyMinutes: 2340, frenchHolidays: true };
  const entry = continuousEntry('2026-05-01', '08:00', '12:00');
  assert.equal(getEntryHsMinutes(entry, settings), 480);
});

test('le dimanche RL s’ajoute aux HS du dépassement quotidien', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const monday = continuousEntry('2026-06-15', '08:00', '18:00');
  const sunday = continuousEntry('2026-06-21', '09:00', '12:00');
  assert.equal(getAcquiredOvertime([monday], settings, '2026'), 120);
  assert.equal(getAcquiredOvertime([monday, sunday], settings, '2026'), 480);
});

test('des heures hors plage sous 8 h ne génèrent pas de HS', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-16', '06:00', '08:00');
  assert.equal(getEntryHsMinutes(entry, settings), 0);
});

test('cinq journées de 10 h produisent 10 h de HS sans supplément hebdomadaire', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entries = Array.from({ length: 5 }, (_, index) => (
    continuousEntry(addDays('2026-06-15', index), '08:00', '18:00')
  ));
  assert.equal(getAcquiredOvertime(entries, settings, '2026'), 600);
});

test('le CSV additionne les mêmes HS quotidiennes que le compteur', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entries = Array.from({ length: 5 }, (_, index) => (
    continuousEntry(addDays('2026-06-15', index), '08:00', '18:00')
  ));
  const lines = createCsv(entries, settings).trim().split('\r\n').slice(1);
  const total = lines.reduce((sum, line) => sum + Number(line.split(';').at(-1)), 0);
  assert.equal(total, 600);
  assert.equal(total, getAcquiredOvertime(entries, settings, '2026'));
});

test('la référence hebdomadaire configurée ne change pas les HS quotidiennes', () => {
  const entry = continuousEntry('2026-06-16', '08:00', '18:00');
  const lowReference = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 300 };
  const normalReference = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  assert.equal(getEntryHsMinutes(entry, lowReference), 120);
  assert.equal(getEntryHsMinutes(entry, normalReference), 120);
});

test('une nuit de 9 h ne compte que la dernière heure à 150 % et une pause ramène à 8 h', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-16', '19:00', '04:00');
  const withNightPause = { ...entry, continuous: false, lunchStart: '00:00', lunchEnd: '01:00' };
  assert.equal(getEntryHsMinutes(entry, settings), 90);
  assert.equal(getEntryHsMinutes(withNightPause, settings), 0);
});

test('un rappel normal ne compte que l’heure après 8 h à 100 %, même la nuit', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = { ...continuousEntry('2026-06-16', '19:00', '04:00'), rappel: true };
  assert.equal(getEntryHsMinutes(entry, settings), 60);
});

test('une nuit change de taux à minuit entre le samedi RC et le dimanche RL', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-06-13', '19:00', '04:00');
  assert.equal(getEntryHsMinutes(entry, settings), 930);
});

test('une journée normale du 31 décalée au 1er férié ne compte que l’heure après 8 h à 200 %', () => {
  const settings = { ...scheduleSettings, dailyMinutes: 480, weeklyMinutes: 2340 };
  const entry = continuousEntry('2026-12-31', '19:00', '04:00');
  const eightHours = continuousEntry('2026-12-31', '19:00', '03:00');

  assert.equal(calculateEntry(entry, 480).workedMinutes, 540);
  assert.equal(getEntryHsMinutes(eightHours, settings), 0);
  assert.equal(getEntryHsMinutes(entry, settings), 120);
  assert.equal(getAcquiredOvertime([entry], settings, '2026'), 120);
  assert.equal(getAcquiredOvertime([entry], settings, '2027'), 0);
  assert.match(createCsv([entry], settings), /2026-12-31;19:00;04:00;oui;;;0;540;120/);
});
