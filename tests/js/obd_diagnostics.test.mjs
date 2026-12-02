import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeTransport } from './helpers.mjs';
import {
  parseReadinessBytes,
  parseSupportedPidsBitmask,
  readEmissionsReadiness,
  readFreezeFrame,
  readSupportedPids,
  readVehicleCalibration
} from '../../pwa/js/obd_diagnostics.js';
import { SimulatedBleTransport } from '../../pwa/js/simulator.js';
import { ensureDtcDatabaseLoaded } from '../../pwa/js/dtc_db.js';

test('parseReadinessBytes decodes Spark (petrol) MIL, DTC count, and monitors accurately', () => {
  // A=0x82 (MIL ON, 2 DTCs), B=0x07 (Spark ignition bit3=0; Misfire/Fuel/Comp supported; all complete bits4-6=0)
  // C=0xE5 (Catalyst, EVAP, O2, O2 Heater, EGR supported), D=0x04 (EVAP incomplete)
  const r = parseReadinessBytes(0x82, 0x07, 0xE5, 0x04);
  assert.equal(r.milOn, true);
  assert.equal(r.dtcCount, 2);
  assert.equal(r.ignitionType, 'spark');

  const byId = Object.fromEntries(r.monitors.map(m => [m.id, m]));
  assert.equal(byId.misfire.status, 'ready');
  assert.equal(byId.catalyst.status, 'ready');
  assert.equal(byId.evap.status, 'incomplete');
  assert.equal(byId.heated_catalyst.status, 'unsupported');
});

test('parseReadinessBytes decodes Compression (diesel) monitors including DPF and NOx/SCR', () => {
  // A=0x00 (MIL OFF, 0 DTCs), B=0x0F (Compression bit3=1; continuous supported & complete)
  // C=0xEB (NMHC, NOx/SCR, Boost, Exhaust Gas Sensor, PM Filter, EGR supported), D=0x40 (PM Filter incomplete)
  const r = parseReadinessBytes(0x00, 0x0F, 0xEB, 0x40);
  assert.equal(r.milOn, false);
  assert.equal(r.dtcCount, 0);
  assert.equal(r.ignitionType, 'compression');

  const byId = Object.fromEntries(r.monitors.map(m => [m.id, m]));
  assert.equal(byId.pm_filter.status, 'incomplete');
  assert.equal(byId.nox_scr.status, 'ready');
  assert.equal(byId.boost_pressure.status, 'ready');
  assert.equal(byId.egr_vvt.status, 'ready');
});

test('parseSupportedPidsBitmask extracts supported Mode 01 PIDs in ascending order', () => {
  // 0xBE 0x3F 0xA8 0x13 -> classic VAG PID 0100 bitmask (includes 01, 04, 05, 0B, 0C, 0D, 0F, 10, 11, 20)
  const pids = parseSupportedPidsBitmask(0x00, [0xBE, 0x3F, 0xA8, 0x13]);
  assert.ok(pids.includes('01'));
  assert.ok(pids.includes('04'));
  assert.ok(pids.includes('05'));
  assert.ok(pids.includes('0C'));
  assert.ok(pids.includes('0D'));
  assert.ok(pids.includes('20'));
  assert.ok(!pids.includes('02'));
});

test('readEmissionsReadiness clears RX filter, queries 7DF, and parses readiness + counters', async () => {
  const t = new FakeTransport({
    '0101': '41 01 00 0F EB 00',
    '0121': '41 21 00 00',
    '0130': '41 30 1A',
    '0131': '41 31 04 D2',
    '014D': '41 4D 00 00'
  });
  const res = await readEmissionsReadiness(t);
  assert.equal(res.supported, true);
  assert.equal(res.ignitionType, 'compression');
  assert.equal(res.counters.warmupsSinceClear, 26);
  assert.equal(res.counters.distanceSinceClearKm, 1234);
  assert.equal(res.counters.distanceWithMilKm, 0);
  const idxFilter = t.sent.indexOf('ATCRA');
  const idxHdr = t.sent.indexOf('ATSH 7DF');
  const idxPid = t.sent.indexOf('0101');
  assert.ok(idxFilter !== -1 && idxHdr !== -1 && idxPid > idxHdr);
});

test('readFreezeFrame decodes Mode 02 DTC and engine operating snapshot', async () => {
  await ensureDtcDatabaseLoaded();
  const t = new FakeTransport({
    '020200': '42 02 00 02 99',
    '020400': '42 04 00 99',
    '020500': '42 05 00 82',
    '020B00': '42 0B 00 96',
    '020C00': '42 0C 00 1B 58',
    '020D00': '42 0D 00 5A',
    '020F00': '42 0F 00 40',
    '021100': '42 11 00 80'
  });
  const ff = await readFreezeFrame(t);
  assert.equal(ff.hasFreezeFrame, true);
  assert.equal(ff.dtc.code, 'P0299');
  assert.equal(ff.dtc.isKnown, true);
  assert.equal(ff.metrics.coolantTempC, 90);
  assert.equal(ff.metrics.rpm, 1750);
  assert.equal(ff.metrics.speedKmh, 90);
  assert.equal(ff.metrics.mapKpa, 150);
  assert.equal(ff.metrics.iatC, 24);
});

test('readSupportedPids and readVehicleCalibration work against SimulatedBleTransport', async () => {
  const sim = new SimulatedBleTransport('transporter_t51');
  await sim.connect();
  const pids = await readSupportedPids(sim);
  assert.ok(pids.pids.length >= 10, `expected >= 10 supported PIDs, got ${pids.pids.length}`);

  const cal = await readVehicleCalibration(sim);
  assert.ok(cal.calid && cal.calid.length >= 4, `expected CALID from simulator, got ${JSON.stringify(cal)}`);
  assert.ok(cal.ecuName && cal.ecuName.length >= 3, `expected ECU Name from simulator, got ${JSON.stringify(cal)}`);
});
