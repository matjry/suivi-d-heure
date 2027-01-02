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
const stored = JSON.stringify({
  settings: {
    dailyMinutes: 480,
    weeklyMinutes: 2340,
    scheduleEnabled: true,
    referenceWeek: '2026-05-18',
    frenchHolidays: true,
    leaveDayMinutes: 480,
    quotas: { CA: 25, CAS: 2, RTT: 16 },
    contractVersion: 2,
    hsBalanceVersion: 2,
    hsOpeningByYear: {}
  },
  entries: {
    '2026-06-15': {
      date: '2026-06-15', start: '08:00', end: '18:00', continuous: true,
      lunchStart: '', lunchEnd: '', gesttEligible: true, gestt: true
    },
    '2026-06-16': {
      date: '2026-06-16', start: '08:00', end: '17:00', continuous: false,
      lunchStart: '12:00', lunchEnd: '13:00', gesttEligible: true, gestt: false
    },
    '2026-06-20': {
      date: '2026-06-20', start: '09:50', end: '18:00', continuous: false,
      lunchStart: '13:00', lunchEnd: '13:45', gesttEligible: false, gestt: false
    },
    '2026-12-31': {
      date: '2026-12-31', start: '19:00', end: '04:00', continuous: true,
      lunchStart: '', lunchEnd: '', gesttEligible: true, gestt: true
    },
    '2027-06-15': {
      date: '2027-06-15', start: '08:00', end: '18:00', continuous: true,
      lunchStart: '', lunchEnd: '', gesttEligible: true, gestt: true
    }
  },
  leaves: {
    '2026-03-01': { type: 'HS', unit: 'hours', minutes: 60 },
    '2026-03-02': { type: 'HS', unit: 'am', minutes: 240 },
    '2026-03-03': { type: 'CA', unit: 'full', minutes: 480 },
    '2027-03-01': { type: 'HS', unit: 'hours', minutes: 120 }
  }
});

globalThis.document = {
  getElementById: (id) => elements.get(id) || null
};
globalThis.localStorage = {
  getItem: () => stored,
  setItem: () => {}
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

const clickYear = (year) => {
  elements.get('annualSummaryYears').listeners.click({
    target: {
      closest: (selector) => selector === 'button[data-annual-year]'
        ? { dataset: { annualYear: year } }
        : null
    }
  });
};

const annualValue = (label) => {
  const match = elements.get('annualSummaryPanel').innerHTML.match(
    new RegExp(`<dt>${label}</dt><dd>([^<]+)</dd>`)
  );
  return match?.[1];
};

test('le bouton 2026 ouvre le bilan annuel avec les cinq indicateurs', () => {
  assert.match(elements.get('annualSummaryYears').innerHTML, /data-annual-year="2026"/);
  assert.equal(elements.get('annualSummaryPanel').hidden, true);

  clickYear('2026');
  assert.equal(elements.get('annualSummaryPanel').hidden, false);
  assert.match(elements.get('annualSummaryPanel').innerHTML, /Bilan 2026/);
  assert.match(elements.get('annualSummaryYears').innerHTML, /data-annual-year="2026" aria-controls="annualSummaryPanel" aria-expanded="true"/);
  assert.equal(annualValue('Jours travaillés'), '4');
  assert.equal(annualValue('Heures travaillées'), '34 h 25');
  assert.equal(annualValue('HS acquises'), '4 h 00');
  assert.equal(annualValue('HS posées'), '5 h 00');
  assert.equal(annualValue('GESTT remplis'), '2');

  clickYear('2027');
  assert.equal(annualValue('Jours travaillés'), '1');
  assert.equal(annualValue('Heures travaillées'), '10 h 00');
  assert.equal(annualValue('HS acquises'), '2 h 00');
  assert.equal(annualValue('HS posées'), '2 h 00');
  assert.equal(annualValue('GESTT remplis'), '1');

  clickYear('2027');
  assert.equal(elements.get('annualSummaryPanel').hidden, true);
  assert.equal(elements.get('annualSummaryPanel').innerHTML, '');
});

test('l’historique affiche le numéro ISO avant la date de la semaine', () => {
  assert.match(elements.get('historyList').innerHTML, /Semaine 53 — du 28 déc/);
  assert.doesNotMatch(elements.get('historyList').innerHTML, /Semaine du 28 déc/);
});
