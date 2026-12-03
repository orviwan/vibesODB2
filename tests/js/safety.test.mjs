import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeTransport } from './helpers.mjs';
import { SafetyPipeline } from '../../pwa/js/safety.js';

const BASE = { vin: 'WV1ZZZ7EZEH000001', did: '0600', baselineHex: 'AA BB', modifiedHex: 'AA BC', baselineCaptured: true };

test('audit reports failures in an errors array as well as error', async () => {
  const p = new SafetyPipeline(new FakeTransport(), null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x03' });
  assert.equal(r.passed, false);
  assert.ok(Array.isArray(r.errors) && r.errors.length === 1);
  assert.equal(r.errors[0], r.error);
});

test('blacklist matches module addresses written without the 0x prefix or in upper case', async () => {
  const p = new SafetyPipeline(new FakeTransport(), null);
  for (const m of ['03', '0X15', '44']) {
    const r = await p.preWriteAudit({ ...BASE, targetModule: m });
    assert.equal(r.passed, false, `${m} should be blacklisted`);
    assert.match(r.error, /blacklisted/i);
  }
});

test('a truncated RPM reply does not pass the engine interlock', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C' });
  const p = new SafetyPipeline(t, null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
  assert.equal(r.passed, false);
  assert.match(r.error, /interlock/i);
});

test('the RX filter is cleared before the broadcast RPM query', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C 00 00' });
  const p = new SafetyPipeline(t, null);
  await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
  const iFilter = t.sent.indexOf('ATCRA');
  const iRpm = t.sent.indexOf('01 0C');
  assert.ok(iFilter !== -1 && iFilter < iRpm, `expected ATCRA before 01 0C, got ${t.sent.join(' | ')}`);
});

test('audit fails when no live baseline has been captured from the vehicle', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C 00 00' });
  const p = new SafetyPipeline(t, null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09', baselineCaptured: false });
  assert.equal(r.passed, false);
  assert.match(r.error, /baseline/i);
});

test('audit passes with engine off, matching lengths and a captured baseline', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C 00 00' });
  const p = new SafetyPipeline(t, null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
  assert.equal(r.passed, true, JSON.stringify(r));
  assert.deepEqual(r.errors, []);
});

test('audit refuses Long Coding writes when the live baseline is all zeros (Adaptation-only / unparameterized ECU)', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C 00 00' });
  const p = new SafetyPipeline(t, null);
  const zeroBaseline = Array(30).fill('00').join(' ');
  const modified = ['04', ...Array(29).fill('00')].join(' ');
  const r = await p.preWriteAudit({
    ...BASE,
    targetModule: '0x09',
    baselineHex: zeroBaseline,
    modifiedHex: modified,
    baselineCaptured: true
  });
  assert.equal(r.passed, false);
  assert.match(r.error, /all-zero|adaptation/i);
});

test('unspaced running RPM reply (ATS0 adapter format 410C0C80) MUST fail the engine interlock', async () => {
  const t = new FakeTransport({ '01 0C': '410C0C80' }); // 800 RPM without spaces
  const p = new SafetyPipeline(t, null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
  assert.equal(r.passed, false, 'engine running at 800 RPM with ATS0 must be rejected');
  assert.match(r.error, /engine running|interlock/i);
});

test('unspaced stopped RPM reply (ATS0 adapter format 410C0000) passes the engine interlock', async () => {
  const t = new FakeTransport({ '01 0C': '410C0000' });
  const p = new SafetyPipeline(t, null);
  const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
  assert.equal(r.passed, true, JSON.stringify(r));
});

test('non-RPM or NRC replies to 01 0C MUST fail closed instead of passing the engine interlock', async () => {
  for (const reply of ['7F 01 12', 'BUS INIT', 'STOPPED', '']) {
    const t = new FakeTransport({ '01 0C': reply });
    const p = new SafetyPipeline(t, null);
    const r = await p.preWriteAudit({ ...BASE, targetModule: '0x09' });
    assert.equal(r.passed, false, `unexpected reply ${JSON.stringify(reply)} must fail closed`);
    assert.match(r.error, /interlock/i);
  }
});

test('empty or non-hex coding payloads are rejected by preWriteAudit', async () => {
  const t = new FakeTransport({ '01 0C': '41 0C 00 00' });
  const p = new SafetyPipeline(t, null);
  const emptyRes = await p.preWriteAudit({ ...BASE, targetModule: '0x09', baselineHex: '', modifiedHex: '' });
  assert.equal(emptyRes.passed, false, 'empty payload must be rejected');
  const badHexRes = await p.preWriteAudit({ ...BASE, targetModule: '0x09', baselineHex: 'AA BB', modifiedHex: 'ZZ ZZ' });
  assert.equal(badHexRes.passed, false, 'non-hex payload must be rejected');
});

