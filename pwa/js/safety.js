// vibesODB2 Client-Side Defensive Safety Pipeline & Guardrails

import { saveBackup } from './storage.js';

export const BLACKLISTED_MODULES = {
  '0x03': 'Brake / ABS / ESP Stability Control',
  '0x15': 'Airbag & Occupant Restraint Safety Systems',
  '0x44': 'Electromechanical Power Steering (EPS)'
};

export class SafetyPipeline {
  constructor(bleTransport, udsClient) {
    this.transport = bleTransport;
    this.uds = udsClient;
  }

  /**
   * Performs pre-write validation before sending any UDS 0x2E payload.
   */
  async preWriteAudit({
    vin,
    targetModule,
    did,
    baselineHex,
    modifiedHex,
    baselineCaptured = false,
    isSimulation = false,
    simulatedRpm = 0
  }) {
    const auditReport = {
      passed: false,
      checks: [],
      error: null,
      errors: []
    };
    const fail = (name, reason) => {
      auditReport.checks.push({ name, passed: false, detail: reason });
      auditReport.error = reason;
      auditReport.errors.push(reason);
      return auditReport;
    };

    // Guardrail 0: A live baseline must have been read from this vehicle. Writing the bundled
    // demo coding (or a buffer from another car) to a real ECU is never acceptable.
    if (!baselineCaptured) {
      return fail('Live Baseline Captured', 'No live coding baseline has been read from this vehicle yet. Use "Read Live Coding" first so the write is based on the real ECU state.');
    }
    auditReport.checks.push({ name: 'Live Baseline Captured', passed: true, detail: 'Write is based on coding read from this vehicle.' });

    // Guardrail 1: Critical Module Blacklist Check
    const normalizedMod = SafetyPipeline.normalizeModule(targetModule);
    if (BLACKLISTED_MODULES[normalizedMod]) {
      return fail('Module Blacklist', `Security Violation: Module ${normalizedMod} (${BLACKLISTED_MODULES[normalizedMod]}) is strictly blacklisted to protect vehicle safety.`);
    }
    auditReport.checks.push({
      name: 'Critical Module Blacklist',
      passed: true,
      detail: `Module ${targetModule} is safe for convenience coding.`
    });

    // Guardrail 2: Engine Running Interlock (PID 01 0C)
    let rpm = 0;
    let busResponsive = false;
    if (isSimulation) {
      rpm = simulatedRpm;
      busResponsive = true;
    } else {
      try {
        // Functional broadcast for OBD-II Mode 01. The RX filter set for the last module
        // would hide the engine ECU's 7E8 reply, so clear it first. The caller MUST re-target
        // the module before any further UDS traffic.
        if (this.transport.setFilter) await this.transport.setFilter(null);
        await this.transport.setHeader('7DF');
        const res = await this.transport.sendCommand('01 0C', 2000);
        const clean = (res || '').replace(/>/g, ' ').toUpperCase().trim();
        // Format: 41 0C A B (or ATS0 unspaced 410CAABB) -> RPM = ((A * 256) + B) / 4
        const parts = clean.split(/\s+/).filter(Boolean).flatMap((tok) => {
          if (tok.length > 2 && tok.length % 2 === 0 && /^[0-9A-F]+$/.test(tok)) {
            return tok.match(/.{2}/g);
          }
          return [tok];
        });
        const idx = parts.findIndex((tok, i) => tok === '41' && parts[i + 1] === '0C');
        if (idx !== -1) {
          const rawA = parts[idx + 2];
          const rawB = parts[idx + 3];
          const validHex = (s) => typeof s === 'string' && /^[0-9A-F]{2}$/.test(s);
          if (!validHex(rawA) || !validHex(rawB)) {
            return fail('Ignition & Engine State Interlock', `Engine Interlock: RPM reply was truncated ("${clean}"). Cannot confirm the engine is off; write refused.`);
          }
          const a = parseInt(rawA, 16);
          const b = parseInt(rawB, 16);
          rpm = ((a * 256) + b) / 4.0;
          busResponsive = true;
        } else {
          // Fail CLOSED: never assume RPM == 0 when a valid 41 0C AA BB reply was not parsed.
          busResponsive = false;
        }
      } catch (e) {
        busResponsive = false;
      }
    }

    if (!busResponsive) {
      return fail('Ignition & Engine State Interlock', 'Ignition State Interlock: Did not receive a valid OBD-II RPM confirmation (41 0C). Confirm ignition is ON (Position 2, engine OFF) and the vehicle bus is responsive before modifying coding.');
    }

    if (rpm > 0) {
      return fail('Ignition & Engine State Interlock', `Engine Running Interlock: Vehicle RPM is ${Math.round(rpm)} RPM. Writing configuration while engine is running is strictly prohibited! Turn engine OFF (Ignition ON only).`);
    }
    auditReport.checks.push({
      name: 'Ignition & Engine State Interlock',
      passed: true,
      detail: 'Ignition is ON and Engine is OFF (0 RPM confirmed).'
    });

    // Guardrail 3: Strict Byte Payload Validation & Sizing
    const cleanBaseHex = String(baselineHex || '').replace(/\s+/g, '');
    const cleanModHex = String(modifiedHex || '').replace(/\s+/g, '');
    const validHexPayload = (s) => s.length > 0 && s.length % 2 === 0 && /^[0-9A-Fa-f]+$/.test(s);
    if (!validHexPayload(cleanBaseHex) || !validHexPayload(cleanModHex)) {
      return fail('Payload Length Verification', 'Invalid Coding Payload: Both baseline and modified coding must be non-empty, even-length hexadecimal byte strings.');
    }
    const baseBytes = cleanBaseHex.length / 2;
    const modBytes = cleanModHex.length / 2;
    if (baseBytes !== modBytes) {
      return fail('Payload Length Verification', `Payload Length Mismatch: Original configuration is ${baseBytes} bytes, but modified payload is ${modBytes} bytes. Length must match exactly.`);
    }
    auditReport.checks.push({
      name: 'Payload Length Verification',
      passed: true,
      detail: `Strict size match (${baseBytes} bytes).`
    });

    // Guardrail 3b: Non-Zero Coding Baseline (Adaptation-Only / Unparameterized Interlock)
    // MY2017+ facelift modules (e.g. MQB BCM 5Q0937084C*/D*) return an all-zero 0x0600 block
    // because configuration moved to UDS Adaptation channels; virgin replacement ECUs also read
    // all zeros. Bit-toggling Long Coding against an all-zero baseline is never valid.
    if (/^0+$/.test(cleanBaseHex)) {
      return fail(
        'Non-Zero Coding Baseline',
        'Adaptation-Only / All-Zero Coding Interlock: Module returned an all-zero Long Coding block (0x0600 = 00...00). On facelift VAG modules (such as MY2017+ MQB BCM 0x09), settings live in UDS Adaptation channels rather than Long Coding; writes to an all-zero coding block are refused.'
      );
    }
    auditReport.checks.push({
      name: 'Non-Zero Coding Baseline',
      passed: true,
      detail: 'Module reports active non-zero Long Coding.'
    });

    // Guardrail 4: Mandatory Snapshot Table Record
    try {
      const backup = await saveBackup({
        vin,
        moduleAddress: targetModule,
        did: did || '0600',
        rawHex: baselineHex,
        notes: `Pre-write safety snapshot before writing to ${targetModule}`
      });
      auditReport.checks.push({
        name: 'Pre-Write Snapshot Table',
        passed: true,
        detail: `Immutable backup saved to local storage (ID: #${backup.id}).`
      });
    } catch (e) {
      return fail('Pre-Write Snapshot Table', `Failed to create required pre-write snapshot: ${e.message}`);
    }

    // Guardrail 5: Post-write verification. After the ECU acknowledges the write, the DID is read
    // back and compared; on mismatch one restore of the baseline is attempted (see writeflow.js).
    auditReport.checks.push({
      name: 'Post-Write Verification',
      passed: true,
      detail: 'Coding will be read back after writing; the baseline is re-written once if the read-back differs.'
    });

    auditReport.passed = true;
    return auditReport;
  }

  static normalizeModule(moduleHex) {
    let key = String(moduleHex || '').trim().toLowerCase();
    if (!key.startsWith('0x')) key = '0x' + key;
    return key;
  }

  /**
   * Re-writes the baseline coding. Used only when a post-write read-back does not match what was
   * written; it is NOT used after a negative response, because an NRC means nothing was changed.
   */
  async executeRollback(targetModule, did, originalBytes) {
    try {
      await this.uds.setTargetModule(targetModule);
      await this.uds.enterExtendedSession();
      await this.uds.writeDataById(did, originalBytes);
      return { success: true, message: 'Baseline restored: original coding re-written and acknowledged by the ECU.' };
    } catch (err) {
      return { success: false, message: `Rollback failed: ${err.message}. Please use Manual Restore from Backups.` };
    }
  }
}
