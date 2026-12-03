import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUNDLED_SCHEMAS,
  LIGHTING_REGULATION_NOTICE,
  featureVerification,
  hexStringToBytes,
  isRegulatedFeature
} from '../../pwa/js/schemas.js';

test('exterior lighting and regulated safety/warning features are flagged as regulated', () => {
  assert.equal(isRegulatedFeature({ category: 'Daytime Running Lights' }), true);
  assert.equal(isRegulatedFeature({ category: 'Exterior Lighting' }), true);
  assert.equal(isRegulatedFeature({ category: 'Warnings & Chimes' }), true);
  assert.equal(isRegulatedFeature({ category: 'Central Locking' }), false);
  assert.match(LIGHTING_REGULATION_NOTICE, /UNECE|lighting regulations/i);
});

test('no bundled schema exposes a toggle to disable mandatory seatbelt warning chimes', () => {
  for (const [key, schema] of Object.entries(BUNDLED_SCHEMAS)) {
    for (const f of schema.features) {
      assert.notEqual(f.id, 'seatbelt_chime_warning', `${key} must not ship a seatbelt-chime defeat toggle`);
    }
  }
});

test('hexStringToBytes rejects invalid or odd-length hex instead of silently emitting 0x00', () => {
  assert.deepEqual(Array.from(hexStringToBytes('AA 0F')), [0xAA, 0x0F]);
  assert.throws(() => hexStringToBytes('ZZ 00'), /invalid hex/i);
  assert.throws(() => hexStringToBytes('ABC'), /even|invalid hex/i);
});

test('a feature with no verified vehicles is reported as unverified', () => {
  assert.equal(featureVerification({}).verified, false);
  assert.equal(featureVerification({ verified_on: [] }).verified, false);
  const v = featureVerification({ verified_on: ['VW Transporter T5.1 2012'] });
  assert.equal(v.verified, true);
  assert.match(v.label, /T5\.1/);
});

test('every bundled feature carries an explicit verified_on list', () => {
  for (const [key, schema] of Object.entries(BUNDLED_SCHEMAS)) {
    for (const f of schema.features) {
      assert.ok(Array.isArray(f.verified_on), `${key}/${f.id} is missing verified_on`);
    }
  }
});
