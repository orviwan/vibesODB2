import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveBackup, getBackups, deleteBackup, importBackupsJson } from '../../pwa/js/storage.js';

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

test('saveBackup never fabricates a VW VIN when VIN is unknown and assigns unique monotonic IDs sorted newest-first', async () => {
  store.clear();
  const first = await saveBackup({
    vin: null,
    moduleAddress: '0x09',
    did: '0x0600',
    featureName: 'Older Snapshot',
    rawHex: 'AA BB',
    timestamp: '2026-01-01T10:00:00.000Z'
  });
  const second = await saveBackup({
    vin: '',
    moduleAddress: '0x09',
    did: '0x0600',
    featureName: 'Newer Snapshot',
    rawHex: 'CC DD',
    timestamp: '2026-01-01T12:00:00.000Z'
  });

  assert.equal(first.vin, 'UNKNOWN');
  assert.notEqual(first.id, second.id, 'rapid saves must have distinct IDs');

  const all = await getBackups();
  assert.equal(all[0].featureName, 'Newer Snapshot', 'getBackups must return newest snapshot first');
  assert.equal(all[1].featureName, 'Older Snapshot');
});

test('importBackupsJson preserves featureName and rejects invalid hex payloads', async () => {
  store.clear();
  const imported = await importBackupsJson(JSON.stringify([
    {
      vin: 'WV1ZZZ7EZEH000001',
      module_address: '0x09',
      did: '0x0600',
      featureName: 'Factory BCM Baseline',
      raw_hex_data: 'B0 28 40 3C',
      timestamp: '2026-01-02T00:00:00.000Z'
    }
  ]));
  assert.equal(imported.length, 1);
  assert.equal(imported[0].featureName, 'Factory BCM Baseline');

  await assert.rejects(
    importBackupsJson(JSON.stringify([{ vin: 'WV1ZZZ7EZEH000001', raw_hex_data: 'NOT_HEX!!' }])),
    /invalid|hex/i
  );
});
