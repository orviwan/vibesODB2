// vibesODB2 Standard SAE J1979 / ISO 15031-5 Read-Only OBD-II Diagnostics
// Implements strictly standardised, read-only OBD-II services:
//   - Mode 01 PID 01 (I/M Emissions Readiness Monitors & MIL Status)
//   - Mode 01 PIDs 21, 30, 31, 4D, 4E (Distance / Warm-ups / Time since MIL or Clear)
//   - Mode 01 PIDs 00, 20, 40, 60, 80, A0 (Supported PID Capability Bitmasks)
//   - Mode 02 (Freeze Frame DTC & Engine Operating Snapshot at Fault Capture)
//   - Mode 09 PIDs 04, 06, 0A (Calibration ID, CVN, ECU Name)
//
// Zero manufacturer-specific write identifiers are used here. Callers MUST wrap live calls
// in app.withBusLock() and re-target any UDS module before subsequent UDS traffic.

import { decodeSaeJ2012, lookupDtc, ensureDtcDatabaseLoaded } from './dtc_db.js';
import { IsoTpAssembler } from './isotp.js';

export const STANDARD_PID_CATALOG = {
  '01': 'Monitor Status Since DTCs Cleared',
  '02': 'Freeze Frame DTC',
  '03': 'Fuel System Status',
  '04': 'Calculated Engine Load (%)',
  '05': 'Engine Coolant Temperature (°C)',
  '06': 'Short Term Fuel Trim — Bank 1 (%)',
  '07': 'Long Term Fuel Trim — Bank 1 (%)',
  '08': 'Short Term Fuel Trim — Bank 2 (%)',
  '09': 'Long Term Fuel Trim — Bank 2 (%)',
  '0A': 'Fuel Pressure Gauge (kPa)',
  '0B': 'Intake Manifold Absolute Pressure (kPa)',
  '0C': 'Engine Speed (RPM)',
  '0D': 'Vehicle Speed (km/h)',
  '0E': 'Timing Advance (°BTDC)',
  '0F': 'Intake Air Temperature (°C)',
  '10': 'Mass Air Flow Rate (g/s)',
  '11': 'Throttle Position (%)',
  '12': 'Commanded Secondary Air Status',
  '13': 'Oxygen Sensors Present (2 Banks)',
  '1C': 'OBD Standards Conformance',
  '1F': 'Run Time Since Engine Start (s)',
  '21': 'Distance Traveled With MIL On (km)',
  '22': 'Fuel Rail Pressure Relative to Manifold',
  '23': 'Fuel Rail Gauge Pressure (Diesel / GDI)',
  '2C': 'Commanded EGR (%)',
  '2D': 'EGR Error (%)',
  '2E': 'Commanded Evaporative Purge (%)',
  '2F': 'Fuel Tank Level Input (%)',
  '30': 'Warm-Ups Since Codes Cleared',
  '31': 'Distance Traveled Since Codes Cleared (km)',
  '33': 'Absolute Barometric Pressure (kPa)',
  '41': 'Monitor Status This Drive Cycle',
  '42': 'Control Module Voltage (V)',
  '43': 'Absolute Load Value (%)',
  '44': 'Commanded Air-Fuel Equivalence Ratio',
  '45': 'Relative Throttle Position (%)',
  '46': 'Ambient Air Temperature (°C)',
  '49': 'Accelerator Pedal Position D (%)',
  '4A': 'Accelerator Pedal Position E (%)',
  '4C': 'Commanded Throttle Actuator (%)',
  '4D': 'Time Run With MIL On (min)',
  '4E': 'Time Since Trouble Codes Cleared (min)',
  '51': 'Fuel Type',
  '5C': 'Engine Oil Temperature (°C)',
  '5E': 'Engine Fuel Rate (L/h)',
  '61': 'Driver Demand Torque (%)',
  '62': 'Actual Engine Torque (%)',
  '66': 'Mass Air Flow Sensor (A/B)',
  '67': 'Engine Coolant Temperature (Sensor 1/2)',
  '78': 'Exhaust Gas Temperature Bank 1',
  '7C': 'Diesel Particulate Filter (DPF) Temperature / Soot',
  'A6': 'Standardized Odometer (km)'
};

function tokenizeHexBytes(raw) {
  if (!raw) return [];
  const clean = String(raw).replace(/>/g, ' ').toUpperCase().trim();
  if (/NO DATA|ERROR|UNABLE|STOPPED|\?/i.test(clean) && !/^[0-9A-F\s:\r\n]+$/.test(clean)) {
    return [];
  }
  return clean.split(/\s+/).filter(Boolean).flatMap((tok) => {
    if (tok.length > 2 && tok.length % 2 === 0 && /^[0-9A-F]+$/.test(tok)) {
      return tok.match(/.{2}/g);
    }
    return [tok];
  });
}

function extractPidData(raw, respModeHex, pidHex, minBytes = 1, hasFrameNum = false) {
  const tokens = tokenizeHexBytes(raw);
  const mode = respModeHex.toUpperCase();
  const pid = pidHex.toUpperCase();
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === mode && tokens[i + 1] === pid) {
      const offset = hasFrameNum ? 3 : 2; // Mode 02 echoes 42 <PID> 00 <DATA...>
      if (i + offset + minBytes <= tokens.length) {
        const out = [];
        for (let k = 0; k < minBytes; k++) {
          const val = parseInt(tokens[i + offset + k], 16);
          if (Number.isNaN(val)) return null;
          out.push(val);
        }
        return out;
      }
    }
  }
  return null;
}

/**
 * Decodes the 4-byte SAE J1979 Mode 01 PID 01 (or PID 41) readiness status payload.
 */
export function parseReadinessBytes(a, b, c, d) {
  const milOn = (a & 0x80) !== 0;
  const dtcCount = a & 0x7F;
  const isCompression = (b & 0x08) !== 0; // bit 3 of byte B: 0 = Spark (petrol), 1 = Compression (diesel)

  const evalMon = (id, name, group, supportedBit, incompleteBit) => {
    const supported = Boolean(supportedBit);
    const incomplete = Boolean(incompleteBit);
    let status = 'unsupported';
    if (supported) status = incomplete ? 'incomplete' : 'ready';
    return { id, name, group, supported, ready: supported && !incomplete, status };
  };

  const monitors = [
    // Continuous monitors (Byte B: bits 0-2 available, bits 4-6 incomplete)
    evalMon('misfire', 'Misfire Monitoring', 'Continuous', b & 0x01, b & 0x10),
    evalMon('fuel_system', 'Fuel System Monitoring', 'Continuous', b & 0x02, b & 0x20),
    evalMon('components', 'Comprehensive Components', 'Continuous', b & 0x04, b & 0x40)
  ];

  if (isCompression) {
    // Compression ignition (Diesel) non-continuous monitors (Bytes C & D)
    monitors.push(
      evalMon('nmhc_catalyst', 'NMHC Oxidation Catalyst', 'Compression (Diesel)', c & 0x01, d & 0x01),
      evalMon('nox_scr', 'NOx / SCR Aftertreatment', 'Compression (Diesel)', c & 0x02, d & 0x02),
      evalMon('boost_pressure', 'Boost Pressure System', 'Compression (Diesel)', c & 0x08, d & 0x08),
      evalMon('exhaust_gas_sensor', 'Exhaust Gas Sensor (O2 / NOx)', 'Compression (Diesel)', c & 0x20, d & 0x20),
      evalMon('pm_filter', 'PM Filter (DPF) Monitoring', 'Compression (Diesel)', c & 0x40, d & 0x40),
      evalMon('egr_vvt', 'EGR and/or VVT System', 'Compression (Diesel)', c & 0x80, d & 0x80)
    );
  } else {
    // Spark ignition (Petrol) non-continuous monitors (Bytes C & D)
    monitors.push(
      evalMon('catalyst', 'Catalyst Efficiency', 'Spark (Petrol)', c & 0x01, d & 0x01),
      evalMon('heated_catalyst', 'Heated Catalyst', 'Spark (Petrol)', c & 0x02, d & 0x02),
      evalMon('evap', 'Evaporative System (EVAP)', 'Spark (Petrol)', c & 0x04, d & 0x04),
      evalMon('secondary_air', 'Secondary Air System', 'Spark (Petrol)', c & 0x08, d & 0x08),
      evalMon('o2_sensor', 'Oxygen Sensor', 'Spark (Petrol)', c & 0x20, d & 0x20),
      evalMon('o2_heater', 'Oxygen Sensor Heater', 'Spark (Petrol)', c & 0x40, d & 0x40),
      evalMon('egr_vvt', 'EGR and/or VVT System', 'Spark (Petrol)', c & 0x80, d & 0x80)
    );
  }

  const supportedMonitors = monitors.filter(m => m.supported);
  const readyCount = supportedMonitors.filter(m => m.ready).length;
  const incompleteCount = supportedMonitors.filter(m => !m.ready).length;

  return {
    milOn,
    dtcCount,
    ignitionType: isCompression ? 'compression' : 'spark',
    ignitionLabel: isCompression ? 'Compression Ignition (Diesel)' : 'Spark Ignition (Petrol)',
    monitors,
    summary: {
      supported: supportedMonitors.length,
      ready: readyCount,
      incomplete: incompleteCount
    }
  };
}

/**
 * Decodes a 4-byte SAE J1979 Supported PIDs bitmask starting at basePid (0x00, 0x20, 0x40, ...).
 */
export function parseSupportedPidsBitmask(basePid, fourBytes) {
  if (!fourBytes || fourBytes.length < 4) return [];
  const supported = [];
  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    const val = fourBytes[byteIdx];
    for (let bit = 7; bit >= 0; bit--) {
      if ((val & (1 << bit)) !== 0) {
        const pidNum = basePid + byteIdx * 8 + (8 - bit);
        supported.push(pidNum.toString(16).padStart(2, '0').toUpperCase());
      }
    }
  }
  return supported;
}

async function prepareObdBroadcast(transport) {
  if (transport.setFilter) await transport.setFilter(null);
  await transport.setHeader('7DF');
}

/**
 * Queries standard SAE J1979 Mode 01 PID 01 (I/M Readiness) plus distance/warm-up counters.
 */
export async function readEmissionsReadiness(transport) {
  await prepareObdBroadcast(transport);

  const raw01 = await transport.sendCommand('0101', 1500);
  const bytes01 = extractPidData(raw01, '41', '01', 4);
  if (!bytes01) {
    return { supported: false, error: 'Engine ECU did not answer SAE J1979 PID 0101.' };
  }

  const parsed = parseReadinessBytes(bytes01[0], bytes01[1], bytes01[2], bytes01[3]);
  const counters = {
    distanceWithMilKm: null,
    warmupsSinceClear: null,
    distanceSinceClearKm: null,
    timeWithMilMin: null
  };

  try {
    const b21 = extractPidData(await transport.sendCommand('0121', 1000), '41', '21', 2);
    if (b21) counters.distanceWithMilKm = (b21[0] << 8) | b21[1];
  } catch (_) {}
  try {
    const b30 = extractPidData(await transport.sendCommand('0130', 1000), '41', '30', 1);
    if (b30) counters.warmupsSinceClear = b30[0];
  } catch (_) {}
  try {
    const b31 = extractPidData(await transport.sendCommand('0131', 1000), '41', '31', 2);
    if (b31) counters.distanceSinceClearKm = (b31[0] << 8) | b31[1];
  } catch (_) {}
  try {
    const b4d = extractPidData(await transport.sendCommand('014D', 1000), '41', '4D', 2);
    if (b4d) counters.timeWithMilMin = (b4d[0] << 8) | b4d[1];
  } catch (_) {}

  return {
    supported: true,
    ...parsed,
    counters,
    timestamp: new Date().toISOString()
  };
}

/**
 * Reads standard SAE J1979 Mode 02 Freeze Frame snapshot captured when an emission DTC was stored.
 */
export async function readFreezeFrame(transport) {
  await ensureDtcDatabaseLoaded();
  await prepareObdBroadcast(transport);

  let dtcBytes = null;
  try {
    const rawDtc = await transport.sendCommand('020200', 1500);
    dtcBytes = extractPidData(rawDtc, '42', '02', 2, true);
  } catch (_) {}

  if (!dtcBytes || (dtcBytes[0] === 0 && dtcBytes[1] === 0)) {
    return {
      hasFreezeFrame: false,
      dtc: null,
      metrics: {},
      timestamp: new Date().toISOString()
    };
  }

  const saeCode = decodeSaeJ2012(dtcBytes[0], dtcBytes[1]);
  const dtcInfo = lookupDtc(saeCode, null, null, { protocol: 'OBD-II Mode 02', moduleAddress: '0x01' });
  const metrics = {};

  const querySnap = async (pidHex, minBytes, decoder) => {
    try {
      const raw = await transport.sendCommand(`02${pidHex}00`, 1000);
      const data = extractPidData(raw, '42', pidHex, minBytes, true);
      if (data) decoder(data);
    } catch (_) {}
  };

  await querySnap('04', 1, ([a]) => { metrics.engineLoadPct = Number(((a * 100) / 255).toFixed(1)); });
  await querySnap('05', 1, ([a]) => { metrics.coolantTempC = a - 40; });
  await querySnap('06', 1, ([a]) => { metrics.stftB1Pct = Number((((a - 128) * 100) / 128).toFixed(1)); });
  await querySnap('07', 1, ([a]) => { metrics.ltftB1Pct = Number((((a - 128) * 100) / 128).toFixed(1)); });
  await querySnap('0B', 1, ([a]) => { metrics.mapKpa = a; });
  await querySnap('0C', 2, ([a, b]) => { metrics.rpm = Math.round(((a << 8) | b) / 4); });
  await querySnap('0D', 1, ([a]) => { metrics.speedKmh = a; });
  await querySnap('0F', 1, ([a]) => { metrics.iatC = a - 40; });
  await querySnap('11', 1, ([a]) => { metrics.throttlePct = Number(((a * 100) / 255).toFixed(1)); });

  return {
    hasFreezeFrame: true,
    dtc: dtcInfo,
    metrics,
    timestamp: new Date().toISOString()
  };
}

/**
 * Probes SAE J1979 Mode 01 supported PID bitmasks (0100 -> 0120 -> ... -> 01A0).
 * Only queries the next block when bit 0 of the previous mask declares it supported.
 */
export async function readSupportedPids(transport) {
  await prepareObdBroadcast(transport);
  const allPids = new Set();
  const blocks = [0x00, 0x20, 0x40, 0x60, 0x80, 0xA0];

  for (const base of blocks) {
    const pidHex = base.toString(16).padStart(2, '0').toUpperCase();
    let mask = null;
    try {
      const raw = await transport.sendCommand(`01${pidHex}`, 1200);
      mask = extractPidData(raw, '41', pidHex, 4);
    } catch (_) {}

    if (!mask) break;
    const found = parseSupportedPidsBitmask(base, mask);
    for (const p of found) allPids.add(p);

    // Bit 0 of byte 3 indicates whether the next 0x20 PID range is supported
    if ((mask[3] & 0x01) === 0) break;
  }

  const sorted = Array.from(allPids).sort((a, b) => parseInt(a, 16) - parseInt(b, 16));
  return {
    pids: sorted,
    detailed: sorted.map(pid => ({
      pid,
      name: STANDARD_PID_CATALOG[pid] || `SAE J1979 Mode 01 PID 0x${pid}`
    })),
    timestamp: new Date().toISOString()
  };
}

function bytesToCleanAscii(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) out += String.fromCharCode(b);
  }
  return out.trim();
}

/**
 * Queries standard SAE J1979 Mode 09 vehicle calibration metadata (CALID 0904, CVN 0906, ECU Name 090A).
 */
export async function readVehicleCalibration(transport) {
  await prepareObdBroadcast(transport);
  const assembler = new IsoTpAssembler(transport);
  const result = { calid: null, cvn: null, ecuName: null, timestamp: new Date().toISOString() };

  // 09 04: Calibration ID (ASCII)
  try {
    const raw = await transport.sendCommand('0904', 1500);
    const bytes = await assembler.assembleResponse(raw);
    if (bytes.length > 3 && bytes[0] === 0x49 && bytes[1] === 0x04) {
      const ascii = bytesToCleanAscii(bytes.slice(3));
      if (ascii) result.calid = ascii;
    }
  } catch (_) {}

  // 09 06: Calibration Verification Number (4-byte hex checksums)
  try {
    const raw = await transport.sendCommand('0906', 1500);
    const bytes = await assembler.assembleResponse(raw);
    if (bytes.length >= 7 && bytes[0] === 0x49 && bytes[1] === 0x06) {
      const payload = bytes.slice(3);
      const chunks = [];
      for (let i = 0; i + 3 < payload.length; i += 4) {
        chunks.push(
          Array.from(payload.slice(i, i + 4))
            .map(b => b.toString(16).padStart(2, '0').toUpperCase())
            .join('')
        );
      }
      if (chunks.length > 0) result.cvn = chunks.join(', ');
    }
  } catch (_) {}

  // 09 0A: ECU Name (ASCII)
  try {
    const raw = await transport.sendCommand('090A', 1500);
    const bytes = await assembler.assembleResponse(raw);
    if (bytes.length > 3 && bytes[0] === 0x49 && bytes[1] === 0x0A) {
      const ascii = bytesToCleanAscii(bytes.slice(3));
      if (ascii) result.ecuName = ascii;
    }
  } catch (_) {}

  return result;
}
