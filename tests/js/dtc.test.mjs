import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeSaeJ2012,
  encodeSaeDtcBytes,
  decodeUdsDtcBytes,
  decodeDtcStatusByte,
  lookupDtc,
  searchDtcDatabase,
  ensureDtcDatabaseLoaded,
  getDtcDatabaseStats,
  registerCustomDtcs,
  clearCustomDtcs,
  UDS_FTB_CODES,
  VAG_SYMPTOM_CODES
} from '../../pwa/js/dtc_db.js';
import { SimulatedBleTransport } from '../../pwa/js/simulator.js';
import { UdsClient } from '../../pwa/js/uds.js';

test('SAE J2012 round-trip encodes and decodes P, C, B and U codes with FTB', () => {
  const cases = [
    { str: 'P0101', ftb: 0x00, bytes: [0x01, 0x01, 0x00], base: 'P0101' },
    { str: 'P0299', ftb: 0x00, bytes: [0x02, 0x99, 0x00], base: 'P0299' },
    { str: 'P2015', ftb: 0x00, bytes: [0x20, 0x15, 0x00], base: 'P2015' },
    { str: 'B104A15', ftb: 0x15, bytes: [0x90, 0x4A, 0x15], base: 'B104A' },
    { str: 'C10AC07', ftb: 0x07, bytes: [0x50, 0xAC, 0x07], base: 'C10AC' },
    { str: 'U010087', ftb: 0x87, bytes: [0xC1, 0x00, 0x87], base: 'U0100' },
    { str: 'U111300', ftb: 0x00, bytes: [0xD1, 0x13, 0x00], base: 'U1113' }
  ];

  for (const c of cases) {
    const encoded = encodeSaeDtcBytes(c.str, c.ftb);
    assert.deepEqual(Array.from(encoded), c.bytes, `encode failed for ${c.str}`);
    assert.equal(decodeSaeJ2012(c.bytes[0], c.bytes[1]), c.base, `decode failed for ${c.str}`);
  }
});

test('expanded bundled DTC JSON dictionary loads at least 200 original entries', async () => {
  await ensureDtcDatabaseLoaded();
  const stats = getDtcDatabaseStats();
  assert.ok(stats.totalCodes >= 200, `expected >= 200 codes, got ${stats.totalCodes}`);

  for (const code of ['P0101', 'P0234', 'P0299', 'P0401', 'P2002', 'P2015', 'P2463', 'U0100', 'U0121', 'U0140', 'B104A', '00532', '01117']) {
    const entry = lookupDtc(code);
    assert.equal(entry.isKnown, true, `expected ${code} to be known in bundled DTC DB`);
    assert.ok(entry.title && !entry.title.startsWith('Standard Diagnostic Trouble Code'), `expected specific title for ${code}`);
    assert.ok(entry.meaning && entry.meaning.length > 20, `expected meaningful explanation for ${code}`);
  }
});

test('unlisted codes decode FTB and subsystem honestly without fabricated causes or fixes', async () => {
  await ensureDtcDatabaseLoaded();
  // 0xAF 0x99 0x11 -> B2F99 with FTB 0x11 (Circuit short to ground)
  const res = decodeUdsDtcBytes(0xAF, 0x99, 0x11, 0x2F, '0x09');
  assert.equal(res.isKnown, false);
  assert.equal(res.code, 'B2F99-11');
  assert.equal(res.baseCode, 'B2F99');
  assert.match(res.symptom || '', /short to ground/i);
  assert.deepEqual(res.causes, [], 'unlisted codes must not invent generic causes');
  assert.deepEqual(res.fixes, [], 'unlisted codes must not invent generic fixes');
});

test('KWP2000 intermittent symptom bit 0x80 is stripped when decoding symptom label', async () => {
  await ensureDtcDatabaseLoaded();
  // 0x88 = intermittent (0x80) + 008 (Implausible Signal)
  const parsed = lookupDtc(1117, null, 0x88, { protocol: 'KWP2000' });
  assert.equal(parsed.code, '01117');
  assert.match(parsed.symptom || '', /implausible signal/i);
  assert.equal(parsed.isIntermittent, true);
});

test('KWP2000 VAG 16384-offset powertrain codes cross-reference SAE P-codes', async () => {
  await ensureDtcDatabaseLoaded();
  // 16683 = 16384 + 299 -> P0299; 16502 = 16384 + 118 -> P0118; 18010 -> P1602
  const p0299 = lookupDtc(16683, null, 0x02, { protocol: 'KWP2000', moduleAddress: '0x01' });
  assert.equal(p0299.isKnown, true);
  assert.equal(p0299.saeCode, 'P0299');
  assert.match(p0299.title, /underboost|boost/i);

  const p1602 = lookupDtc(18010, null, 0x02, { protocol: 'KWP2000', moduleAddress: '0x01' });
  assert.equal(p1602.saeCode, 'P1602');
});

test('Transporter T5.1 simulator BCM UDS scan decodes B104A-15 and 00532 accurately', async () => {
  await ensureDtcDatabaseLoaded();
  const sim = new SimulatedBleTransport('transporter_t51');
  await sim.connect();
  const uds = new UdsClient(sim);
  const dtcs = await uds.readModuleDTCs('0x09');

  const codes = dtcs.map(d => d.code);
  assert.ok(codes.includes('B104A-15'), `expected B104A-15 in ${JSON.stringify(codes)}`);
  assert.ok(codes.includes('00532'), `expected 00532 in ${JSON.stringify(codes)}`);

  const rainFault = dtcs.find(d => d.code === 'B104A-15');
  assert.equal(rainFault.isKnown, true);
  assert.match(rainFault.title, /rain|light/i);
  assert.match(rainFault.symptom || '', /short to (battery|plus)|open/i);
});

test('custom user DTC entries override unlisted codes and can be cleared', () => {
  clearCustomDtcs();
  registerCustomDtcs({
    'P1999': {
      title: 'Custom Test Cooling Valve Circuit',
      meaning: 'User-supplied reference entry for test verification.'
    }
  });
  const hit = lookupDtc('P1999');
  assert.equal(hit.isKnown, true);
  assert.equal(hit.source, 'custom');
  assert.equal(hit.title, 'Custom Test Cooling Valve Circuit');

  clearCustomDtcs();
  const after = lookupDtc('P1999');
  assert.equal(after.isKnown, false);
});

test('clean-room DTC database provides >= 1500 authentic codes across all SAE and VAG families', async () => {
  await ensureDtcDatabaseLoaded();
  const stats = getDtcDatabaseStats();
  assert.ok(stats.totalCodes >= 1500, `expected >= 1500 clean-room codes, got ${stats.totalCodes}`);

  const mustExist = [
    // SAE P0xxx generic
    'P0001', 'P0011', 'P0016', 'P0087', 'P0100', 'P0118', 'P0171', 'P0201', 'P0299',
    'P0300', 'P0301', 'P0325', 'P0335', 'P0340', 'P0380', 'P0401', 'P0420', 'P0442',
    'P0500', 'P0562', 'P0606', 'P0671', 'P0700', 'P0741', 'P0841',
    // Hybrid / EV P0Axx
    'P0A00', 'P0A1F', 'P0A80',
    // VAG P1xxx
    'P1128', 'P1297', 'P1335', 'P1570', 'P1602', 'P177B', 'P1895',
    // SAE P2xxx modern TDI / TSI
    'P2002', 'P2015', 'P20EE', 'P2101', 'P2177', 'P2200', 'P2263', 'P2293', 'P2452', 'P2463', 'P2563',
    // SAE P34xx Cylinder Deactivation
    'P3400', 'P3401',
    // SAE B0xxx SRS & VAG B1xxx
    'B0001', 'B0010', 'B0020', 'B104A', 'B10A9', 'B1148',
    // SAE C0xxx ABS & VAG C1xxx
    'C0031', 'C0034', 'C0051', 'C10AC', 'C101C',
    // SAE U0xxx Network & VAG U1xxx
    'U0001', 'U0100', 'U0121', 'U0140', 'U0155', 'U0401', 'U1113', 'U1121',
    // VAG 5-digit
    '00003', '00283', '00532', '00588', '01117', '01314', '01598', '02214'
  ];

  for (const code of mustExist) {
    const entry = lookupDtc(code);
    assert.equal(entry.isKnown, true, `expected ${code} to be present in clean-room DTC DB`);
    assert.ok(entry.title && entry.title.length >= 6, `invalid title for ${code}`);
    assert.ok(entry.meaning && entry.meaning.length >= 20, `short/missing meaning for ${code}`);
    assert.ok(Array.isArray(entry.causes) && entry.causes.length >= 1, `missing causes for ${code}`);
    assert.ok(Array.isArray(entry.fixes) && entry.fixes.length >= 1, `missing fixes for ${code}`);
  }
});

test('ISO 14229-1 FTB catalog and VAG symptom table cover comprehensive standard failure subtypes', () => {
  assert.ok(Object.keys(UDS_FTB_CODES).length >= 80, `expected >= 80 FTB entries, got ${Object.keys(UDS_FTB_CODES).length}`);
  assert.ok(Object.keys(VAG_SYMPTOM_CODES).length >= 40, `expected >= 40 VAG symptom entries, got ${Object.keys(VAG_SYMPTOM_CODES).length}`);
  // Spot check standard ISO 14229-1 Annex D FTB entries
  assert.match(UDS_FTB_CODES[0x13].label, /open/i);
  assert.match(UDS_FTB_CODES[0x4B].label, /over.*temp/i);
  assert.match(UDS_FTB_CODES[0x55].label, /not configured/i);
  assert.match(UDS_FTB_CODES[0x77].label, /position not reachable/i);
  assert.match(UDS_FTB_CODES[0x88].label, /bus off/i);
  assert.match(UDS_FTB_CODES[0x98].label, /over.*temp/i);
});

test('decodeDtcStatusByte decodes all 8 ISO 14229-1 DTC status bits accurately', () => {
  const milActive = decodeDtcStatusByte(0xAF); // bits 7,5,3,2,1,0
  assert.equal(milActive.warningIndicatorRequested, true);
  assert.equal(milActive.confirmedDTC, true);
  assert.equal(milActive.pendingDTC, true);
  assert.equal(milActive.testFailed, true);
  assert.equal(milActive.testFailedSinceLastClear, true);
  assert.equal(milActive.testNotCompletedSinceLastClear, false);
  assert.ok(milActive.flags.some(f => /mil|warning/i.test(f.label)));

  const pendingOnly = decodeDtcStatusByte(0x04);
  assert.equal(pendingOnly.pendingDTC, true);
  assert.equal(pendingOnly.confirmedDTC, false);
  assert.equal(pendingOnly.warningIndicatorRequested, false);
});

test('searchDtcDatabase finds codes by keyword, family filter, and 16384-offset KWP number', async () => {
  await ensureDtcDatabaseLoaded();
  const underboost = searchDtcDatabase('underboost', { family: 'P' });
  assert.ok(underboost.results.some(r => r.code === 'P0299'), 'expected P0299 in underboost search');

  const kwpLookup = searchDtcDatabase('16683');
  assert.ok(kwpLookup.results.some(r => r.code === 'P0299'), 'expected KWP 16683 to resolve P0299');

  const networkOnly = searchDtcDatabase('U01', { family: 'U' });
  assert.ok(networkOnly.results.length >= 10, `expected >= 10 U01xx network codes, got ${networkOnly.results.length}`);
  assert.ok(networkOnly.results.every(r => r.code.startsWith('U')), 'family filter U should return only U-codes');
});
