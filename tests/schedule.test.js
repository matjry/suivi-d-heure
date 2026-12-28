import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  calculateEntry,
  getAlternatingWeek,
  getFrenchHoliday,
  getMonthGrid,
  getSchedule,
  validateEntry
} from '../core.js';

const settings = {
  scheduleEnabled: true,
  referenceWeek: '2026-05-18'
};

const weekEntries = (start) => Array.from({ length: 7 }, (_, index) => {
  const date = addDays(start, index);
  return getSchedule(date, settings).entry;
}).filter(Boolean);

test('l’alternance A/B fonctionne dans les deux sens à partir de la semaine de référence', () => {
  assert.equal(getAlternatingWeek('2026-05-18', settings.referenceWeek), 'A');
  assert.equal(getAlternatingWeek('2026-05-24', settings.referenceWeek), 'A');
  assert.equal(getAlternatingWeek('2026-05-25', settings.referenceWeek), 'B');
  assert.equal(getAlternatingWeek('2026-05-11', settings.referenceWeek), 'B');
  assert.equal(getAlternatingWeek('2026-05-04', settings.referenceWeek), 'A');
  assert.equal(getAlternatingWeek('2026-06-15', settings.referenceWeek), 'A');
  assert.equal(getAlternatingWeek('2026-06-08', settings.referenceWeek), 'B');
  assert.equal(getAlternatingWeek('2026-05-18', ''), null);
});

test('la semaine A prévoit 8 h du lundi au vendredi et 7 h 25 le samedi coupé', () => {
  const monday = getSchedule('2026-05-18', settings);
  assert.equal(monday.week, 'A');
  assert.deepEqual(monday.periods, [['08:00', '18:00']]);
  assert.deepEqual(monday.pause, ['12:00', '14:00']);
  assert.equal(calculateEntry(monday.entry).workedMinutes, 480);

  const saturday = getSchedule('2026-05-23', settings);
  assert.deepEqual(saturday.periods, [['09:50', '13:00'], ['13:45', '18:00']]);
  assert.equal(saturday.entry.start, '09:50');
  assert.equal(saturday.entry.end, '18:00');
  assert.equal(saturday.entry.lunchStart, '13:00');
  assert.equal(saturday.entry.lunchEnd, '13:45');
  assert.equal(calculateEntry(saturday.entry).pauseMinutes, 45);
  assert.equal(calculateEntry(saturday.entry).workedMinutes, 445);
  assert.deepEqual(validateEntry(saturday.entry), []);
  assert.equal(getSchedule('2026-05-24', settings).entry, null);
});

test('la semaine B prévoit 8 h du mardi au jeudi et 7 h 25 le vendredi, avec lundi et samedi au repos', () => {
  const monday = getSchedule('2026-06-08', settings);
  assert.equal(monday.week, 'B');
  assert.equal(monday.entry, null);

  const tuesday = getSchedule('2026-06-09', settings);
  assert.equal(tuesday.week, 'B');
  assert.equal(calculateEntry(tuesday.entry).workedMinutes, 480);

  const friday = getSchedule('2026-06-12', settings);
  assert.deepEqual(friday.periods, [['08:00', '17:25']]);
  assert.deepEqual(friday.pause, ['12:00', '14:00']);
  assert.equal(calculateEntry(friday.entry).workedMinutes, 445);
  assert.equal(getSchedule('2026-06-13', settings).entry, null);
  assert.equal(getSchedule('2026-06-14', settings).entry, null);
});

test('les modèles hebdomadaires totalisent 47 h 25 en A et 31 h 25 en B', () => {
  const weekA = weekEntries('2026-06-15').reduce((total, entry) => total + calculateEntry(entry).workedMinutes, 0);
  const weekB = weekEntries('2026-06-08').reduce((total, entry) => total + calculateEntry(entry).workedMinutes, 0);

  assert.equal(weekA, 2845);
  assert.equal(weekB, 1885);
});

test('la désactivation ou une référence absente supprime les horaires automatiques', () => {
  assert.equal(getSchedule('2026-05-18', { ...settings, scheduleEnabled: false }), null);
  assert.equal(getSchedule('2026-05-18', { scheduleEnabled: true, referenceWeek: '' }), null);
});

test('les jours fériés français fixes et mobiles sont calculés', () => {
  assert.equal(getFrenchHoliday('2026-01-01'), 'Jour de l’an');
  assert.equal(getFrenchHoliday('2026-04-06'), 'Lundi de Pâques');
  assert.equal(getFrenchHoliday('2026-05-01'), 'Fête du Travail');
  assert.equal(getFrenchHoliday('2026-05-08'), 'Victoire 1945');
  assert.equal(getFrenchHoliday('2026-05-14'), 'Ascension');
  assert.equal(getFrenchHoliday('2026-05-25'), 'Lundi de Pentecôte');
  assert.equal(getFrenchHoliday('2026-07-14'), 'Fête nationale');
  assert.equal(getFrenchHoliday('2026-08-15'), 'Assomption');
  assert.equal(getFrenchHoliday('2026-11-01'), 'Toussaint');
  assert.equal(getFrenchHoliday('2026-11-11'), 'Armistice 1918');
  assert.equal(getFrenchHoliday('2026-12-25'), 'Noël');
  assert.equal(getFrenchHoliday('2027-03-29'), 'Lundi de Pâques');
  assert.equal(getFrenchHoliday('2027-05-06'), 'Ascension');
  assert.equal(getFrenchHoliday('2027-05-17'), 'Lundi de Pentecôte');
  assert.equal(getFrenchHoliday('2026-05-02'), null);
});

test('la grille mensuelle contient 42 cases du lundi au dimanche', () => {
  const grid = getMonthGrid('2026-05');
  assert.equal(grid.length, 42);
  assert.equal(grid[0], '2026-04-27');
  assert.equal(grid[41], '2026-06-07');
  assert.equal(grid.filter((date) => date.startsWith('2026-05')).length, 31);
  assert.throws(() => getMonthGrid('2026-13'), RangeError);
});
