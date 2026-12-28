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

globalThis.document = {
  getElementById: (id) => elements.get(id) || null
};
globalThis.localStorage = {
  getItem: () => null,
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

test('les gestionnaires des formulaires et de l’historique sont enregistrés', () => {
  assert.equal(typeof elements.get('entryForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('settingsForm').listeners.submit, 'function');
  assert.equal(typeof elements.get('historyList').listeners.click, 'function');
  assert.equal(typeof elements.get('exportButton').listeners.click, 'function');
});
