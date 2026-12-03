// vibesODB2 Readiness, Freeze Frame & Standard OBD-II Service Controller
//
// Offers strictly standardised, read-only SAE J1979 diagnostic inspections:
//   - I/M Emissions Readiness Monitors (Mode 01 PID 01 + since-clear counters 21/30/31/4D)
//   - Freeze Frame Engine Snapshot (Mode 02)
//   - Calibration ID / CVN / ECU Name (Mode 09 PIDs 04, 06, 0A)
//   - Supported Mode 01 PIDs Capability Scan (01 00 .. 01 A0)
//   - Standardized OBD-II Odometer (Mode 01 PID A6)
//
// Unverified manufacturer write routines (service resets, battery registration, EPB service
// mode, one-click adaptations) remain excluded until verified; see docs/REMOVED_FEATURES.md.

import {
  readEmissionsReadiness,
  readFreezeFrame,
  readSupportedPids,
  readVehicleCalibration
} from './obd_diagnostics.js';
import { showAppDialog } from './ui_dialogs.js';

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class MaintenanceManager {
  constructor({ udsClient, bleTransport, showToast, vibrate, withBusLock }) {
    this.udsClient = udsClient;
    this.bleTransport = bleTransport;
    this.showToast = showToast || console.log;
    this.vibrate = vibrate || (() => {});
    this.withBusLock = withBusLock || ((fn) => fn());
    this.mileageUnit = 'km';
    this.lastOdometerKm = null;
  }

  init() {
    this.setupOdometerListeners();
    this.setupReadinessListeners();
    this.setupFreezeFrameListeners();
    this.setupCalibrationListeners();
    this.setupSupportedPidsListeners();
  }

  _requireConnection(actionName) {
    if (!this.bleTransport || !this.bleTransport.isConnected) {
      this.showToast(`Connect a BLE adapter or launch Simulator to ${actionName}.`, 'warning');
      return false;
    }
    return true;
  }

  setupReadinessListeners() {
    const btn = document.getElementById('btn-read-readiness');
    const out = document.getElementById('readiness-results-box');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      if (!this._requireConnection('read I/M readiness monitors')) return;
      btn.disabled = true;
      const orig = btn.innerHTML;
      btn.textContent = 'Reading Readiness...';
      try {
        const res = await this.withBusLock(() => readEmissionsReadiness(this.bleTransport));
        if (!out) return;
        out.style.display = 'block';
        if (!res.supported) {
          out.innerHTML = `<p class="muted-note">${esc(res.error || 'I/M readiness PID 0101 not supported by this ECU.')}</p>`;
          return;
        }
        const milBadge = res.milOn
          ? '<span class="pill pill-danger">MIL ON</span>'
          : '<span class="pill pill-ok">MIL OFF</span>';
        const rows = res.monitors.map(m => {
          const badge = m.status === 'ready'
            ? '<span class="pill pill-ok">Ready</span>'
            : m.status === 'incomplete'
              ? '<span class="pill pill-warn">Not Ready</span>'
              : '<span class="pill pill-neutral">N/A</span>';
          return `<tr><td>${esc(m.name)}</td><td class="muted">${esc(m.group)}</td><td>${badge}</td></tr>`;
        }).join('');

        const c = res.counters || {};
        out.innerHTML = `
          <div class="readiness-summary-row">
            <div class="pill-group">
              ${milBadge}
              <span class="pill pill-info">${esc(res.ignitionLabel)}</span>
              <span class="pill pill-neutral">${res.dtcCount} Emission DTC${res.dtcCount === 1 ? '' : 's'}</span>
              <span class="pill ${res.summary.incomplete === 0 ? 'pill-ok' : 'pill-warn'}">${res.summary.ready}/${res.summary.supported} Monitors Ready</span>
            </div>
          </div>
          <div class="mini-kpi-grid">
            <div class="mini-kpi"><span>Since Clear</span><strong>${c.distanceSinceClearKm != null ? `${c.distanceSinceClearKm.toLocaleString()} km` : '--'}</strong></div>
            <div class="mini-kpi"><span>Warm-Ups</span><strong>${c.warmupsSinceClear != null ? c.warmupsSinceClear : '--'}</strong></div>
            <div class="mini-kpi"><span>Dist w/ MIL</span><strong>${c.distanceWithMilKm != null ? `${c.distanceWithMilKm.toLocaleString()} km` : '--'}</strong></div>
            <div class="mini-kpi"><span>Time w/ MIL</span><strong>${c.timeWithMilMin != null ? `${c.timeWithMilMin} min` : '--'}</strong></div>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead><tr><th scope="col">Monitor</th><th scope="col">Type</th><th scope="col">Status</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `;
        this.vibrate([25]);
        this.showToast(`I/M Readiness loaded: ${res.summary.ready}/${res.summary.supported} monitors ready.`);
      } catch (err) {
        await showAppDialog({ title: 'Readiness Query Failed', message: String(err.message || err) });
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
  }

  setupFreezeFrameListeners() {
    const btn = document.getElementById('btn-read-freeze-frame');
    const out = document.getElementById('freeze-frame-results-box');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      if (!this._requireConnection('read Mode 02 freeze frame')) return;
      btn.disabled = true;
      const orig = btn.innerHTML;
      btn.textContent = 'Reading Snapshot...';
      try {
        const ff = await this.withBusLock(() => readFreezeFrame(this.bleTransport));
        if (!out) return;
        out.style.display = 'block';
        if (!ff.hasFreezeFrame || !ff.dtc) {
          out.innerHTML = `<p class="muted-note">No Mode 02 Freeze Frame is stored in the engine ECU (no emission fault snapshot present).</p>`;
          this.showToast('No freeze frame stored in Engine ECU.');
          return;
        }
        const m = ff.metrics || {};
        const pairs = [
          ['Engine Speed', m.rpm != null ? `${m.rpm} RPM` : '--'],
          ['Vehicle Speed', m.speedKmh != null ? `${m.speedKmh} km/h` : '--'],
          ['Coolant Temp', m.coolantTempC != null ? `${m.coolantTempC} °C` : '--'],
          ['Engine Load', m.engineLoadPct != null ? `${m.engineLoadPct} %` : '--'],
          ['Intake MAP', m.mapKpa != null ? `${m.mapKpa} kPa` : '--'],
          ['Intake Air Temp', m.iatC != null ? `${m.iatC} °C` : '--'],
          ['Throttle', m.throttlePct != null ? `${m.throttlePct} %` : '--'],
          ['STFT / LTFT B1', (m.stftB1Pct != null || m.ltftB1Pct != null) ? `${m.stftB1Pct ?? '--'}% / ${m.ltftB1Pct ?? '--'}%` : '--']
        ];
        out.innerHTML = `
          <div class="ff-dtc-banner">
            <span class="mono-code">${esc(ff.dtc.code)}</span>
            <div>
              <strong>${esc(ff.dtc.title)}</strong>
              <p class="muted-note">${esc(ff.dtc.meaning)}</p>
            </div>
          </div>
          <div class="mini-kpi-grid">
            ${pairs.map(([k, v]) => `<div class="mini-kpi"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}
          </div>
        `;
        this.vibrate([25]);
        this.showToast(`Freeze Frame captured for ${ff.dtc.code}.`);
      } catch (err) {
        await showAppDialog({ title: 'Freeze Frame Query Failed', message: String(err.message || err) });
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
  }

  setupCalibrationListeners() {
    const btn = document.getElementById('btn-read-calibration');
    const out = document.getElementById('calibration-results-box');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      if (!this._requireConnection('read Mode 09 calibration IDs')) return;
      btn.disabled = true;
      const orig = btn.innerHTML;
      btn.textContent = 'Querying Mode 09...';
      try {
        const cal = await this.withBusLock(() => readVehicleCalibration(this.bleTransport));
        if (!out) return;
        out.style.display = 'block';
        out.innerHTML = `
          <div class="kv-list">
            <div class="kv-row"><span>Calibration ID (09 04)</span><strong class="mono">${esc(cal.calid || 'Not supported')}</strong></div>
            <div class="kv-row"><span>CVN Checksum (09 06)</span><strong class="mono">${esc(cal.cvn || 'Not supported')}</strong></div>
            <div class="kv-row"><span>ECU Name (09 0A)</span><strong class="mono">${esc(cal.ecuName || 'Not supported')}</strong></div>
          </div>
        `;
        this.showToast('Mode 09 calibration metadata retrieved.');
      } catch (err) {
        await showAppDialog({ title: 'Mode 09 Query Failed', message: String(err.message || err) });
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
  }

  setupSupportedPidsListeners() {
    const btn = document.getElementById('btn-read-supported-pids');
    const out = document.getElementById('supported-pids-box');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      if (!this._requireConnection('probe supported Mode 01 PIDs')) return;
      btn.disabled = true;
      const orig = btn.innerHTML;
      btn.textContent = 'Probing PID Masks...';
      try {
        const res = await this.withBusLock(() => readSupportedPids(this.bleTransport));
        if (!out) return;
        out.style.display = 'block';
        if (!res.detailed.length) {
          out.innerHTML = '<p class="muted-note">No Mode 01 supported PID bitmasks answered by ECU.</p>';
          return;
        }
        out.innerHTML = `
          <div class="pid-summary-line">Detected <strong>${res.detailed.length}</strong> supported SAE J1979 Mode 01 PIDs:</div>
          <div class="pid-chip-grid">
            ${res.detailed.map(p => `<div class="pid-chip"><span class="mono">01 ${esc(p.pid)}</span><span>${esc(p.name)}</span></div>`).join('')}
          </div>
        `;
        this.showToast(`Detected ${res.detailed.length} supported Mode 01 PIDs.`);
      } catch (err) {
        await showAppDialog({ title: 'PID Probe Failed', message: String(err.message || err) });
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
  }

  setupOdometerListeners() {
    const btnCheck = document.getElementById('btn-check-obd-odometer');
    const resultBox = document.getElementById('odometer-results-box');
    const ecuEl = document.getElementById('val-obd-odometer');
    const dashEl = document.getElementById('val-dash-odometer');
    const diffEl = document.getElementById('val-diff-odometer');
    const noteEl = document.getElementById('val-odometer-note');
    const btnToggleUnit = document.getElementById('btn-toggle-odometer-unit');
    const dashInput = document.getElementById('input-dash-odometer');

    try {
      this.mileageUnit = localStorage.getItem('vibesodb2_mileage_unit') || 'km';
    } catch (e) {}

    const render = () => {
      const isMiles = this.mileageUnit === 'miles';
      const unit = isMiles ? 'mi' : 'km';
      if (btnToggleUnit) btnToggleUnit.textContent = isMiles ? 'Units: Miles' : 'Units: KM';
      if (dashInput) dashInput.placeholder = isMiles ? 'e.g. 53000' : 'e.g. 85400';
      if (this.lastOdometerKm === null) return;

      const ecuDisplay = isMiles ? Math.round(this.lastOdometerKm * 0.621371) : this.lastOdometerKm;
      if (ecuEl) ecuEl.textContent = `${ecuDisplay.toLocaleString()} ${unit}`;

      const dashVal = parseInt(String(dashInput?.value || '0').replace(/[,\s]/g, ''), 10);
      if (dashVal > 0) {
        const diff = ecuDisplay - dashVal;
        if (dashEl) dashEl.textContent = `${dashVal.toLocaleString()} ${unit}`;
        if (diffEl) diffEl.textContent = `${diff > 0 ? '+' : ''}${diff.toLocaleString()} ${unit}`;
        if (noteEl) {
          noteEl.textContent = 'The OBD odometer value is reported by the engine control unit and can legitimately differ from the dashboard (unit rounding, replaced modules, cluster replacement). A large difference is a reason to check the vehicle history, not proof of anything by itself.';
        }
      } else {
        if (dashEl) dashEl.textContent = 'Enter the dashboard value above to compare';
        if (diffEl) diffEl.textContent = '--';
        if (noteEl) noteEl.textContent = '';
      }
    };

    btnToggleUnit?.addEventListener('click', () => {
      this.mileageUnit = this.mileageUnit === 'miles' ? 'km' : 'miles';
      try { localStorage.setItem('vibesodb2_mileage_unit', this.mileageUnit); } catch (e) {}
      render();
    });
    dashInput?.addEventListener('input', render);
    render();

    btnCheck?.addEventListener('click', async () => {
      if (!this._requireConnection('read OBD odometer')) return;
      btnCheck.disabled = true;
      const orig = btnCheck.innerHTML;
      btnCheck.textContent = 'Querying PID A6...';
      try {
        const km = await this.withBusLock(() => this.udsClient.readObdOdometerKm());
        this.lastOdometerKm = km;
        if (resultBox) resultBox.style.display = 'block';
        if (km !== null && km > 0) {
          render();
          this.showToast('OBD odometer read successfully.');
        } else {
          if (ecuEl) ecuEl.textContent = 'Not supported by this engine control unit';
          if (noteEl) noteEl.textContent = 'PID A6 is optional in SAE J1979; many pre-2018 VAG engine ECUs do not implement it.';
        }
      } catch (err) {
        await showAppDialog({ title: 'OBD Odometer Read Failed', message: String(err.message || err) });
      } finally {
        btnCheck.disabled = false;
        btnCheck.innerHTML = orig;
      }
    });
  }
}
