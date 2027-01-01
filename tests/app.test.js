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
    this.attributes = {};
    this.classList = { toggle: () => {} };
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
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
    weeklyMinutes: 2340,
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

const submitLeave = (type, unit, hours = '') => {
  elements.get('leaveType').value = type;
  elements.get('leaveType').listeners.change();
  elements.get('leaveUnit').value = unit;
  elements.get('leaveHours').value = hours;
  elements.get('leaveUnit').listeners.change();
  elements.get('leaveForm').listeners.submit({ preventDefault: () => {} });
};

const removeCurrentLeave = () => {
  const date = elements.get('entryDate').value;
  elements.get('currentLeave').listeners.click({
    target: {
      closest: (selector) => selector === 'button[data-remove-leave]' ? { dataset: { removeLeave: date } } : null
    }
  });
};

const setGestt = (date, checked) => {
  const target = {
    checked,
    dataset: { gesttDate: date },
    closest: (selector) => selector === 'input[data-gestt-date]' ? target : null
  };
  elements.get('historyList').listeners.change({ target });
};

test('l’application démarre avec la référence de 39 h et les quotas CA/CAS/RTT', () => {
  assert.match(elements.get('entryDate').value, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(elements.get('dailyHours').value, '08:00');
  assert.equal(elements.get('weeklyHours').value, '39:00');
  assert.equal(elements.get('leaveDayHours').value, '08:00');
  assert.equal(elements.get('initialHS').value, '00:00');
  assert.equal(elements.get('quotaCA').value, '25');
  assert.equal(elements.get('quotaCAS').value, '2');
  assert.equal(elements.get('quotaRTT').value, '16');
  assert.equal(elements.get('summaryWeekTotal').textContent, '0 h 00');
  assert.equal(elements.get('summaryMonthTotal').textContent, '0 h 00');
  assert.equal(elements.get('emptyHistory').hidden, false);
  assert.equal(elements.get('exportButton').disabled, true);
  assert.match(elements.get('balancesGrid').innerHTML, /25 j/);
  assert.match(elements.get('balancesGrid').innerHTML, /16 j/);
  assert.match(elements.get('balanceNote').textContent, /8 h 00/);
});

test('les gestionnaires des formulaires, de l’historique et de l’agenda sont enregistrés', () => {
  assert.equal(typeof elements.get('entryForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('settingsForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('historyList').listeners.click, 'function');
  assert.equal(typeof elements.get('historyList').listeners.change, 'function');
  assert.equal(typeof elements.get('agendaGrid').listeners.click, 'function');
  assert.equal(typeof elements.get('currentLeave').listeners.click, 'function');
  assert.equal(typeof elements.get('leaveForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('leaveUnit').listeners.change, 'function');
  assert.equal(typeof elements.get('previousMonth').listeners.click, 'function');
  assert.equal(typeof elements.get('nextMonth').listeners.click, 'function');
  for (const name of ['Agenda', 'Balances', 'Totals', 'Settings']) {
    assert.equal(typeof elements.get(`tab${name}`).listeners.click, 'function');
  }
});

test('les quatre onglets affichent uniquement leur page', () => {
  const names = ['Agenda', 'Balances', 'Totals', 'Settings'];
  for (const selected of names) {
    elements.get(`tab${selected}`).listeners.click();
    for (const name of names) {
      const active = name === selected;
      assert.equal(elements.get(`page${name}`).hidden, !active);
      assert.equal(elements.get(`tab${name}`).attributes['aria-selected'], String(active));
    }
  }
  elements.get('tabAgenda').listeners.click();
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
});

test('le vendredi de semaine B est prérempli jusqu’à 17 h 25', () => {
  select('2026-05-29');
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '17:25');
  assert.equal(elements.get('lunchStart').value, '12:00');
  assert.equal(elements.get('lunchEnd').value, '14:00');
  assert.match(elements.get('selectedDaySchedule').textContent, /Semaine B/);
});

test('le lundi de semaine B est au repos', () => {
  select('2026-06-08');
  assert.equal(elements.get('startTime').value, '');
  assert.equal(elements.get('endTime').value, '');
  assert.match(elements.get('selectedDaySchedule').textContent, /Semaine B — repos/);
});

test('les HS acceptent les demi-journées et les autres types restent en journée entière', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-18');

  submitLeave('HS', 'am');
  assert.equal(elements.get('startTime').value, '14:00');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.deepEqual(JSON.parse(stored).leaves['2026-05-18'], { type: 'HS', unit: 'am', minutes: 240 });
  assert.match(elements.get('agendaGrid').innerHTML, /HS AM/);

  submitLeave('HS', 'pm');
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '12:00');
  assert.deepEqual(JSON.parse(stored).leaves['2026-05-18'], { type: 'HS', unit: 'pm', minutes: 240 });

  submitLeave('CAS', 'full');
  assert.equal(elements.get('startTime').value, '');
  assert.equal(elements.get('endTime').value, '');
  assert.deepEqual(JSON.parse(stored).leaves['2026-05-18'], { type: 'CAS', unit: 'full', minutes: 480 });

  removeCurrentLeave();
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], undefined);
  context.mock.timers.tick(3200);
});

test('une demi-journée de congé adapte aussi le samedi coupé', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-23');

  submitLeave('HS', 'am');
  assert.equal(elements.get('startTime').value, '13:45');
  assert.equal(elements.get('endTime').value, '18:00');

  removeCurrentLeave();
  submitLeave('HS', 'pm');
  assert.equal(elements.get('startTime').value, '09:50');
  assert.equal(elements.get('endTime').value, '13:00');

  removeCurrentLeave();
  assert.equal(elements.get('startTime').value, '09:50');
  assert.equal(elements.get('endTime').value, '18:00');
  context.mock.timers.tick(3200);
});

test('CA/CAS/RTT refusent les demi-journées et les heures, contrairement aux HS', () => {
  select('2026-05-18');
  elements.get('leaveType').value = 'CA';
  elements.get('leaveType').listeners.change();
  assert.equal(elements.get('leaveUnit').value, 'full');
  assert.doesNotMatch(elements.get('leaveUnit').innerHTML, /value="hours"/);

  submitLeave('CA', 'am');
  assert.match(elements.get('leaveError').textContent, /journée entière/);
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], undefined);

  submitLeave('RTT', 'hours', '2');
  assert.match(elements.get('leaveError').textContent, /Seuls les HS/);
  assert.equal(JSON.parse(stored).leaves['2026-05-18'], undefined);

  elements.get('leaveType').value = 'HS';
  elements.get('leaveType').listeners.change();
  assert.match(elements.get('leaveUnit').innerHTML, /value="hours"/);
});

test('les heures de congé HS réduisent la fin proposée et le solde HS', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-18');
  submitLeave('HS', 'hours', '02:00');

  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '16:00');
  assert.equal(elements.get('lunchStart').value, '12:00');
  assert.equal(elements.get('lunchEnd').value, '14:00');
  assert.deepEqual(JSON.parse(stored).leaves['2026-05-18'], { type: 'HS', unit: 'hours', minutes: 120 });
  assert.match(elements.get('scheduleHint').textContent, /Fin proposée ajustée de 2 h 00/);
  assert.match(elements.get('currentLeave').innerHTML, /HS — 2 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /-2 h 00/);

  removeCurrentLeave();
  assert.equal(elements.get('endTime').value, '18:00');
  context.mock.timers.tick(3200);
});

test('les compteurs CA/CAS/RTT déduisent les absences de leurs quotas', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-05-18');
  submitLeave('CA', 'full');
  select('2026-05-19');
  submitLeave('CAS', 'full');
  select('2026-05-20');
  submitLeave('RTT', 'full');

  const balances = elements.get('balancesGrid').innerHTML;
  assert.match(balances, /24 j/);
  assert.match(balances, /1 j/);
  assert.match(balances, /15 j/);
  assert.equal(elements.get('balanceYear').textContent, '2026');

  removeCurrentLeave();
  select('2026-05-19');
  removeCurrentLeave();
  select('2026-05-18');
  removeCurrentLeave();
  context.mock.timers.tick(3200);
});

test('une journée continue du lundi normal de 08:00 à 18:00 compte immédiatement 2 h de HS', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-06-15');
  elements.get('startTime').value = '08:00';
  elements.get('endTime').value = '18:00';
  elements.get('continuousDay').checked = true;
  elements.get('continuousDay').listeners.change();
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select('2026-06-15');

  assert.match(elements.get('historyList').innerHTML, /\+2 h 00 de HS/);
  assert.match(elements.get('historyList').innerHTML, /data-gestt-date="2026-06-15"/);
  assert.match(elements.get('agendaGrid').innerHTML, /entry-dot gestt-missing/);
  assert.equal(JSON.parse(stored).entries['2026-06-15'].gestt, false);
  assert.match(elements.get('balancesGrid').innerHTML, /\+2 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /2 h 00 calculées \+ 0 h 00 initiales/);
  assert.doesNotMatch(elements.get('historyList').innerHTML, /\+3 h 00/);
  assert.doesNotMatch(elements.get('selectedDayStatus').textContent, /Repos compensateur/);
  assert.match(elements.get('selectedDayStatus').textContent, /Après 8 h 00 travaillées/);

  elements.get('tabTotals').listeners.click();
  elements.get('historyList').listeners.click({
    target: {
      closest: (selector) => selector === 'button[data-action]'
        ? { dataset: { action: 'edit', date: '2026-06-15' } }
        : null
    }
  });
  assert.equal(elements.get('pageAgenda').hidden, false);
  assert.equal(elements.get('pageTotals').hidden, true);
  assert.equal(elements.get('tabAgenda').attributes['aria-selected'], 'true');
  elements.get('cancelEdit').listeners.click();
  context.mock.timers.tick(3200);
});

test('la case GESTT met à jour le rond de l’agenda et persiste lors d’une modification', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const date = '2026-06-15';
  select(date);
  setGestt(date, true);

  assert.equal(JSON.parse(stored).entries[date].gestt, true);
  assert.match(elements.get('agendaGrid').innerHTML, /entry-dot gestt-done/);
  assert.match(elements.get('historyList').innerHTML, /gestt-control checked/);
  assert.match(elements.get('historyList').innerHTML, /data-gestt-date="2026-06-15" checked/);

  elements.get('historyList').listeners.click({
    target: {
      closest: (selector) => selector === 'button[data-action]'
        ? { dataset: { action: 'edit', date } }
        : null
    }
  });
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  assert.equal(JSON.parse(stored).entries[date].gestt, true);

  select(date);
  assert.match(elements.get('agendaGrid').innerHTML, /entry-dot gestt-done/);
  setGestt(date, false);
  assert.equal(JSON.parse(stored).entries[date].gestt, false);
  assert.match(elements.get('agendaGrid').innerHTML, /entry-dot gestt-missing/);
  assert.match(elements.get('historyList').innerHTML, /class="gestt-control"/);
  context.mock.timers.tick(3200);
});

test('les durées HH:MM acceptent 202:06 et les valeurs supérieures à 168 h', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-06-15');
  assert.match(html, /<input id="initialHS" type="text"/);
  assert.match(html, /<input id="weeklyHours" type="text"/);
  elements.get('initialHS').value = '202:06';
  elements.get('weeklyHours').value = '200:00';
  elements.get('settingsForm').listeners.submit({ preventDefault: () => {} });

  assert.equal(JSON.parse(stored).settings.hsOpeningByYear['2026'], 12126);
  assert.equal(JSON.parse(stored).settings.weeklyMinutes, 12000);
  assert.match(elements.get('balancesGrid').innerHTML, /\+204 h 06/);
  assert.match(elements.get('balancesGrid').innerHTML, /2 h 00 calculées \+ 202 h 06 initiales/);

  elements.get('initialHS').value = '00:00';
  elements.get('weeklyHours').value = '39:00';
  elements.get('settingsForm').listeners.submit({ preventDefault: () => {} });
  assert.equal(JSON.parse(stored).settings.hsOpeningByYear['2026'], 0);
  assert.equal(JSON.parse(stored).settings.weeklyMinutes, 2340);
  assert.match(elements.get('balancesGrid').innerHTML, /\+2 h 00/);
  context.mock.timers.tick(3200);
});

test('un jour de repos travaillé crédite 150 % des heures dans le compteur', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  select('2026-06-13');
  elements.get('startTime').value = '09:00';
  elements.get('endTime').value = '12:00';
  elements.get('continuousDay').checked = true;
  elements.get('continuousDay').listeners.change();
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select('2026-06-13');

  assert.match(elements.get('historyList').innerHTML, /\+4 h 30 de HS/);
  assert.match(elements.get('selectedDayStatus').textContent, /RC.*150 %/);
  assert.match(elements.get('balancesGrid').innerHTML, /\+6 h 30/);
  assert.match(elements.get('balancesGrid').innerHTML, /6 h 30 calculées \+ 0 h 00 initiales/);
  context.mock.timers.tick(3200);
});

test('GESTT reste masqué sur un prérempli inchangé et apparaît après modification', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const date = '2026-06-16';
  select(date);
  assert.equal(elements.get('startTime').value, '08:00');
  assert.equal(elements.get('endTime').value, '18:00');
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select(date);

  let saved = JSON.parse(stored).entries[date];
  assert.equal(saved.gesttEligible, false);
  assert.equal(saved.gestt, false);
  assert.match(elements.get('balancesGrid').innerHTML, /\+6 h 30/);
  assert.doesNotMatch(elements.get('historyList').innerHTML, new RegExp(`data-gestt-date="${date}"`));
  const plannedDay = elements.get('agendaGrid').innerHTML.split('<button')
    .find((chunk) => chunk.includes(`data-agenda-date="${date}"`));
  assert.ok(plannedDay);
  assert.doesNotMatch(plannedDay.split('</button>')[0], /entry-dot/);

  elements.get('endTime').value = '19:00';
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select(date);

  saved = JSON.parse(stored).entries[date];
  assert.equal(saved.gesttEligible, true);
  assert.equal(saved.gestt, false);
  assert.match(elements.get('balancesGrid').innerHTML, /\+7 h 30/);
  assert.match(elements.get('historyList').innerHTML, new RegExp(`data-gestt-date="${date}"`));
  const modifiedDay = elements.get('agendaGrid').innerHTML.split('<button')
    .find((chunk) => chunk.includes(`data-agenda-date="${date}"`));
  assert.match(modifiedDay.split('</button>')[0], /entry-dot gestt-missing/);
  context.mock.timers.tick(3200);
});

test('une nuit de 9 h ne compte que 1 h 30 après 8 h, avec le report automatique 2026', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const date = '2027-06-15';
  select(date);
  elements.get('startTime').value = '19:00';
  elements.get('endTime').value = '04:00';
  elements.get('continuousDay').checked = true;
  elements.get('continuousDay').listeners.change();
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select(date);

  const saved = JSON.parse(stored).entries[date];
  assert.equal(saved.start, '19:00');
  assert.equal(saved.end, '04:00');
  assert.equal(elements.get('formError').hidden, true);
  assert.match(elements.get('historyList').innerHTML, /19:00 → 04:00 \(lendemain\)/);
  assert.match(elements.get('historyList').innerHTML, /9 h 00/);
  assert.match(elements.get('historyList').innerHTML, /\+1 h 30 de HS/);
  assert.match(elements.get('balancesGrid').innerHTML, /\+9 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /1 h 30 calculées \+ 0 h 00 initiales \+ 7 h 30 report/);
  context.mock.timers.tick(3200);
});

test('un rappel normal de 9 h ne compte que 1 h après 8 h à 100 %', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const date = '2028-06-15';
  select(date);
  elements.get('startTime').value = '19:00';
  elements.get('endTime').value = '04:00';
  elements.get('continuousDay').checked = true;
  elements.get('continuousDay').listeners.change();
  elements.get('rappelService').checked = true;
  elements.get('entryForm').listeners.submit({ preventDefault: () => {} });
  select(date);

  assert.equal(JSON.parse(stored).entries[date].rappel, true);
  assert.match(elements.get('historyList').innerHTML, /Rappel au service/);
  assert.match(elements.get('selectedDayStatus').textContent, /Rappel.*100 %/);
  assert.match(elements.get('historyList').innerHTML, /\+1 h 00 de HS/);
  assert.match(elements.get('balancesGrid').innerHTML, /\+10 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /1 h 00 calculées \+ 0 h 00 initiales \+ 9 h 00 report/);
  context.mock.timers.tick(3200);
});
