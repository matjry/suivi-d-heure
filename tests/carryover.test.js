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
    hsOpeningByYear: { '2026': 120 }
  },
  entries: {},
  leaves: {
    '2026-01-05': { type: 'CA', unit: 'full', minutes: 480 },
    '2026-01-06': { type: 'CAS', unit: 'full', minutes: 480 },
    '2026-01-07': { type: 'RTT', unit: 'full', minutes: 480 },
    '2026-02-01': { type: 'HS', unit: 'hours', minutes: 30 },
    '2027-01-04': { type: 'CA', unit: 'full', minutes: 480 },
    '2027-01-05': { type: 'RTT', unit: 'full', minutes: 480 }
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

const select = (date) => {
  elements.get('entryDate').value = date;
  elements.get('entryDate').listeners.input();
};

const cardValue = (type) => {
  const match = elements.get('balancesGrid').innerHTML.match(
    new RegExp(`<h3>${type}</h3>\\s*<span class="balance-value">([^<]+)</span>`)
  );
  return match?.[1];
};

const cardDetail = (type) => {
  const match = elements.get('balancesGrid').innerHTML.match(
    new RegExp(`<h3>${type}</h3>[\\s\\S]*?<p class="balance-detail">([^<]+)</p>`)
  );
  return match?.[1] || '';
};

test('les reliquats positifs CA, CAS et HS sont reportés sans report RTT', () => {
  select('2026-06-01');
  assert.equal(cardValue('CA'), '24 j');
  assert.equal(cardValue('CAS'), '1 j');
  assert.equal(cardValue('RTT'), '15 j');
  assert.equal(cardValue('HS'), '+1 h 30');
  assert.doesNotMatch(cardDetail('HS'), /report/);

  select('2027-06-01');
  assert.equal(cardValue('CA'), '48 j');
  assert.match(cardDetail('CA'), /24 j report/);
  assert.equal(cardValue('CAS'), '3 j');
  assert.match(cardDetail('CAS'), /1 j report/);
  assert.equal(cardValue('RTT'), '15 j');
  assert.doesNotMatch(cardDetail('RTT'), /report/);
  assert.equal(cardValue('HS'), '+1 h 30');
  assert.match(cardDetail('HS'), /1 h 30 report/);

  select('2028-06-01');
  assert.equal(cardValue('CA'), '73 j');
  assert.match(cardDetail('CA'), /48 j report/);
  assert.equal(cardValue('CAS'), '5 j');
  assert.equal(cardValue('RTT'), '16 j');
  assert.doesNotMatch(cardDetail('RTT'), /report/);
  assert.equal(cardValue('HS'), '+1 h 30');
  assert.match(cardDetail('HS'), /1 h 30 report/);
});
