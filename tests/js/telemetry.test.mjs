import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeTransport } from './helpers.mjs';
import { TelemetryEngine } from '../../pwa/js/telemetry.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

test('a paused telemetry engine stops issuing commands until resumed', async () => {
  const t = new FakeTransport({ '010C': '41 0C 00 00', '010D': '41 0D 00' });
  const eng = new TelemetryEngine({ bleTransport: t, onUpdate: () => {}, onRateUpdate: () => {} });
  eng.start();
  await sleep(120);
  await eng.pause();
  const atPause = t.sent.length;
  await sleep(120);
  assert.equal(t.sent.length, atPause, 'no commands while paused');
  eng.resume();
  await sleep(120);
  assert.ok(t.sent.length > atPause, 'commands resume');
  eng.stop();
});

test('telemetry re-applies the broadcast header and engine filter after resuming', async () => {
  const t = new FakeTransport({ '010C': '41 0C 00 00', '010D': '41 0D 00' });
  const eng = new TelemetryEngine({ bleTransport: t, onUpdate: () => {}, onRateUpdate: () => {} });
  eng.start();
  await sleep(80);
  await eng.pause();
  await t.sendCommand('ATSH 70E');           // a diagnostic operation re-targets a module
  const mark = t.sent.length;
  eng.resume();
  await sleep(120);
  const after = t.sent.slice(mark);
  const iHdr = after.indexOf('ATSH 7DF');
  const iPid = after.findIndex(c => c === '010C');
  assert.ok(iHdr !== -1 && iHdr < iPid, `expected ATSH 7DF before the next PID, got ${after.join(' | ')}`);
  eng.stop();
});

test('pause() waits for the start-up header setup so no telemetry command lands after it resolves', async () => {
  const t = new FakeTransport({ '010C': '41 0C 00 00', '010D': '41 0D 00' });
  const slow = t.sendCommand.bind(t);
  t.sendCommand = async (c) => { await sleep(30); return slow(c); };
  const eng = new TelemetryEngine({ bleTransport: t, onUpdate: () => {}, onRateUpdate: () => {} });
  eng.start();                 // begins with ATSH 7DF / ATCRA 7E8 (each 30 ms)
  await eng.pause();
  const atPause = t.sent.length;
  await sleep(150);
  assert.equal(t.sent.length, atPause, `commands sent after pause resolved: ${t.sent.slice(atPause).join(' | ')}`);
  assert.ok(t.sent.includes('ATSH 7DF'), 'header setup must have completed before pause resolved');
  eng.stop();
});

test('start({ paused: true }) sends nothing, not even the header setup, until resumed', async () => {
  const t = new FakeTransport({ '010C': '41 0C 00 00', '010D': '41 0D 00' });
  const eng = new TelemetryEngine({ bleTransport: t, onUpdate: () => {}, onRateUpdate: () => {} });
  eng.start({ paused: true });
  await sleep(120);
  assert.deepEqual(t.sent, [], `commands sent while started paused: ${t.sent.join(' | ')}`);
  eng.resume();
  await sleep(120);
  assert.equal(t.sent[0], 'ATSH 7DF');
  assert.ok(t.sent.includes('010C'));
  eng.stop();
});

test('parsePidResponse reads unspaced replies (adapters with ATS0 or the simulator)', () => {
  const eng = new TelemetryEngine({ bleTransport: new FakeTransport(), onUpdate: () => {}, onRateUpdate: () => {} });
  eng.parsePidResponse('410C0C80');
  assert.equal(eng.latestMetrics.engine_rpm, 800);
  eng.parsePidResponse('410D34');
  assert.equal(eng.latestMetrics.vehicle_speed_kmh, 52);
  eng.parsePidResponse('41 0C 1F 40');
  assert.equal(eng.latestMetrics.engine_rpm, 2000);
});

test('parsePidResponse decodes fuel trims, timing advance, barometric pressure, ambient temp, and tracks peaks', () => {
  const e = new TelemetryEngine({ bleTransport: new FakeTransport() });
  // STFT B1 (06): 0x88 -> +6.3%; LTFT B1 (07): 0x78 -> -6.3%; Timing (0E): 0x9A -> +13.0 deg;
  // Baro (33): 0x65 -> 101 kPa; Ambient (46): 0x3A -> 18 C; Voltage (42): 0x37 0x78 -> 14.2 V
  e.parsePidResponse('41 06 88');
  e.parsePidResponse('41 07 78');
  e.parsePidResponse('41 0E 9A');
  e.parsePidResponse('41 33 65');
  e.parsePidResponse('41 46 3A');
  e.parsePidResponse('41 42 37 78');
  e.parsePidResponse('41 0C 2E E0'); // 3000 RPM
  e.parsePidResponse('41 0B C9');    // 201 kPa -> ~1.00 bar boost

  assert.equal(e.latestMetrics.stft_b1_pct, 6.3);
  assert.equal(e.latestMetrics.ltft_b1_pct, -6.3);
  assert.equal(e.latestMetrics.timing_advance_deg, 13.0);
  assert.equal(e.latestMetrics.barometric_kpa, 101);
  assert.equal(e.latestMetrics.ambient_temp_c, 18);
  assert.equal(e.latestMetrics.battery_voltage, 14.2);

  e._updatePeaks();
  assert.equal(e.peaks.maxRpm, 3000);
  assert.ok(e.peaks.maxBoostBar >= 0.99);

  e.resetPeaks();
  assert.equal(e.peaks.maxRpm, null);
});

test('exportCsv includes extended telemetry columns and neutralizes formula injection', () => {
  const e = new TelemetryEngine({ bleTransport: new FakeTransport() });
  e.startRecording();
  e.parsePidResponse('41 06 88'); // STFT +6.3
  e.parsePidResponse('41 07 78'); // LTFT -6.3
  e.parsePidResponse('41 0E 9A'); // Timing +13.0
  e.parsePidResponse('41 33 65'); // Baro 101 kPa
  e.parsePidResponse('41 46 3A'); // Ambient 18 C
  e.latestMetrics.engaged_gear = '=CMD()';
  e._recordSample();

  const csv = e.exportCsv();
  const [header, row] = csv.split('\n');
  assert.match(header, /STFT_B1_Pct/);
  assert.match(header, /LTFT_B1_Pct/);
  assert.match(header, /Timing_Advance_Deg/);
  assert.match(header, /Barometric_kPa/);
  assert.match(header, /Ambient_Temp_C/);
  assert.ok(row.includes('101'), `expected barometric 101 in row: ${row}`);
  assert.ok(!row.includes(',=CMD()'), `CSV formula injection must be neutralized: ${row}`);
});

test('simulator profiles all use synthetic VINs ending in 000001', async () => {
  const { SIM_PROFILES } = await import('../../pwa/js/simulator.js');
  for (const [id, prof] of Object.entries(SIM_PROFILES)) {
    assert.ok(prof.vin.endsWith('000001'), `simulator profile ${id} VIN ${prof.vin} must end in 000001`);
  }
});
