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
  leaves: { '2026-05-18': 'am' },
  hsAcquired: { '2025-06-15': 60 }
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

test('une ancienne demi-journée est migrée en HS avec le bon horaire et le bon solde', () => {
  elements.get('entryDate').value = '2026-05-18';
  elements.get('entryDate').listeners.input();

  assert.equal(elements.get('startTime').value, '14:00');
  assert.equal(elements.get('endTime').value, '18:00');
  assert.equal(elements.get('dailyHours').value, '08:00');
  assert.match(elements.get('currentLeave').innerHTML, /HS — demi-journée le matin/);
  assert.match(elements.get('balancesGrid').innerHTML, /-3 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /1 h 00 report/);
  assert.equal(elements.get('quotaCA').value, '25');
  assert.equal(elements.get('quotaCAS').value, '2');
  assert.equal(elements.get('quotaRTT').value, '16');
});

test('les anciennes HS manuelles deviennent un solde initial annuel sans doublon', () => {
  elements.get('entryDate').value = '2025-06-15';
  elements.get('entryDate').listeners.input();

  assert.equal(elements.get('initialHSYear').textContent, '2025');
  assert.equal(elements.get('initialHS').value, '01:00');
  assert.match(elements.get('balancesGrid').innerHTML, /\+1 h 00/);
  assert.match(elements.get('balancesGrid').innerHTML, /0 h 00 calculées \+ 1 h 00 initiales/);

  elements.get('settingsForm').listeners.submit({ preventDefault: () => {} });
  const saved = JSON.parse(stored);
  assert.equal(saved.settings.hsBalanceVersion, 2);
  assert.equal(saved.settings.hsOpeningByYear['2025'], 60);
  assert.equal(saved.hsAcquired, undefined);
});
