import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

class FakeElement {
  constructor(id) {
    this.id = id;
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.required = false;
    this.checked = false;
    this.textContent = '';
    this.innerHTML = '';
    this.listeners = {};
    this.classList = { toggle: () => {} };
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  scrollIntoView() {}

  reset() {}
}

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
const elements = new Map(ids.map((id) => [id, new FakeElement(id)]));
let stored = JSON.stringify({
  settings: {
    dailyMinutes: 420,
    weeklyMinutes: 2100,
    scheduleEnabled: true,
    referenceWeek: '2026-05-18',
    frenchHolidays: true
  },
  entries: {},
  leaves: {}
});

globalThis.document = {
  getElementById: (id) => elements.get(id) || null
};
globalThis.localStorage = {
  getItem: () => stored,
  setItem: (key, value) => {
    stored = value;
  }
};
globalThis.window = {
  addEventListener: () => {},
  isSecureContext: false,
  confirm: () => true
};
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true },
  configurable: true
});

await import('../app.js');

const select = (date) => {
  elements.get('entryDate').value = date;
  elements.get('entryDate').listeners.input();
};

const leaveEvent = (value) => ({
  target: {
    closest: () => ({ dataset: { leave: value } })
  }
});

test('l’application démarre avec les réglages par défaut et un historique vide', () => {
  assert.match(elements.get('entryDate').value, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(elements.get('dailyHours').value, '7');
  assert.equal(elements.get('weeklyHours').value, '35');
  assert.equal(elements.get('summaryWeekTotal').textContent, '0 h 00');
  assert.equal(elements.get('summaryMonthTotal').textContent, '0 h 00');
  assert.equal(elements.get('emptyHistory').hidden, false);
  assert.equal(elements.get('exportButton').disabled, true);
  assert.equal(elements.get('lunchStart').required, true);
  assert.equal(elements.get('networkStatus').textContent, 'En ligne');
});

test('les gestionnaires des formulaires, de l’historique et de l’agenda sont enregistrés', () => {
  assert.equal(typeof elements.get('entryForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('settingsForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('historyList').listeners.click, 'function');
  assert.equal(typeof elements.get('agendaGrid').listeners.click, 'function');
  assert.equal(typeof elements.get('dayDetails').listeners.click, 'function');
  assert.equal(typeof elements.get('previousMonth').listeners.click, 'function');
  assert.equal(typeof elements.get('nextMonth').listeners.click, 'function');
  assert.equal(typeof elements.get('exportButton').listeners.click, 'function');
});

test('le samedi de semaine A est prérempli avec ses deux périodes et sa pause', () => {
  select('2026-05-23');
  assert.equal(elements.get('startTime').value, '09:50');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.equal(elements.get('lunchStart').value, '13:00');
  assert.equal(elements.get('lunchEnd').value, '13:45');
  assert.equal(elements.get('continuousDay').checked, false);
  assert.equal(elements.get('agendaMonth').textContent, 'Mai 2026');
  assert.match(elements.get('selectedDaySchedule').textContent, /09:50–13:00 puis 13:45–18:00/);
  assert.match(elements.get('agendaGrid').innerHTML, /holiday/);
});

test('un jour férié est jaune dans l’agenda et ne préremplit aucun horaire', () => {
  select('2026-05-01');
  assert.equal(elements.get('startTime').value, '');
  assert.equal(elements.get('endTime').value, '');
  assert.match(elements.get('scheduleHint').textContent, /Fête du Travail/);
  assert.doesNotMatch(elements.get('scheduleHint').textContent, /08:00/);
  assert.equal(elements.get('selectedDaySchedule').textContent, 'Aucun horaire prérempli.');
  assert.match(elements.get('agendaGrid').innerHTML, /data-agenda-date="2026-05-01"[^>]*>/);
});

test('le vendredi de semaine B est prérempli jusqu’à 17 h 25', () => {
  select('2026-05-29');
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '17:25');
  assert.equal(elements.get('lunchStart').value, '12:00');
  assert.equal(elements.get('lunchEnd').value, '14:00');
  assert.match(elements.get('selectedDaySchedule').textContent, /Semaine B/);
});

test('les congés matin, après-midi et journée entière adaptent puis restaurent l’horaire', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-18');

  elements.get('dayDetails').listeners.click(leaveEvent('am'));
  assert.equal(elements.get('startTime').value, '14:00');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.equal(elements.get('continuousDay').checked, true);
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], 'am');
  assert.match(elements.get('agendaGrid').innerHTML, /leave-am/);

  elements.get('dayDetails').listeners.click(leaveEvent('pm'));
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '12:00');
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], 'pm');

  elements.get('dayDetails').listeners.click(leaveEvent('full'));
  assert.equal(elements.get('startTime').value, '');
  assert.equal(elements.get('endTime').value, '');
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], 'full');

  elements.get('dayDetails').listeners.click(leaveEvent('remove'));
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.equal(elements.get('lunchStart').value, '12:00');
  assert.equal(elements.get('lunchEnd').value, '14:00');
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], undefined);
  context.mock.timers.tick(3200);
});

test('une demi-journée de congé adapte aussi le samedi coupé', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-23');

  elements.get('dayDetails').listeners.click(leaveEvent('am'));
  assert.equal(elements.get('startTime').value, '13:45');
  assert.equal(elements.get('endTime').value, '18:00');

  elements.get('dayDetails').listeners.click(leaveEvent('remove'));
  elements.get('dayDetails').listeners.click(leaveEvent('pm'));
  assert.equal(elements.get('startTime').value, '09:50');
  assert.equal(elements.get('endTime').value, '13:00');

  elements.get('dayDetails').listeners.click(leaveEvent('remove'));
  assert.equal(elements.get('startTime').value, '09:50');
  assert.equal(elements.get('endTime').value, '18:00');
  context.mock.timers.tick(3200);
});
