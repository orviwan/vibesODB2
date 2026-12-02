import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveBackup, getBackups, deleteBackup } from '../../pwa/js/storage.js';

// Provide minimal localStorage + window shim in Node test environment
const store = new Map();
globalThis.window = {};
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};

test('saveBackup preserves rawHexData alias and featureName so auto-captured baselines are never blank', async () => {
  store.clear();
  const saved = await saveBackup({
    vin: 'WV1ZZZ7EZEH000001',
    moduleAddress: '0x09',
    did: '0x0600',
    featureName: 'Initial Connect Baseline Snapshot',
    rawHexData: 'B028403C08242400'
  });
  assert.equal(saved.raw_hex_data, 'B028403C08242400');
  assert.equal(saved.featureName, 'Initial Connect Baseline Snapshot');

  const all = await getBackups();
  assert.equal(all.length, 1);
  assert.equal(all[0].raw_hex_data, 'B028403C08242400');

  await deleteBackup(saved.id);
  assert.equal((await getBackups()).length, 0);
});
