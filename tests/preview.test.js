import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pdf = readFileSync(new URL('../docs/apercu-application.pdf', import.meta.url));

test('l’aperçu PDF contient trois pages avec l’agenda et les horaires personnalisés', () => {
  const content = pdf.toString('latin1');
  assert.equal(pdf.subarray(0, 8).toString('ascii'), '%PDF-1.4');
  assert.match(content, /\/Type \/Pages \/Kids \[.*?\] \/Count 3/);
  assert.ok(content.includes('Agenda'));
  assert.ok(content.includes('Férié'));
  assert.ok(content.includes('09:50'));
  assert.ok(content.includes('13:45'));
  assert.ok(content.includes('HS \x97 demi-journée'));
  assert.ok(content.includes('HS AM'));
  assert.ok(!content.includes('RTT AM'));
  assert.ok(content.includes('CA/CAS/RTT : jour entier'));
  assert.ok(content.includes('Objectif : 39 h 00'));
  assert.ok(content.includes('CA 25 j'));
  assert.ok(content.includes('CAS 2 j'));
  assert.ok(content.includes('RTT 16 j'));
  assert.ok(content.includes('Base quotidienne : 8 h'));
  assert.ok(content.includes('8 h/jour'));
  assert.ok(!content.includes('+1 h 00 de dépassement'));
});
