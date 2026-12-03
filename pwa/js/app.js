// vibesODB2 Progressive Web Application Controller
import {
  BUNDLED_SCHEMAS,
  LIGHTING_REGULATION_NOTICE,
  bytesToHexString,
  computeByteDiff,
  featureVerification,
  hexStringToBytes,
  isRegulatedFeature
} from './schemas.js';
import { canRestoreBackup, executeCodingWrite } from './writeflow.js';
import {
  deleteBackup,
  exportBackupsJson,
  getBackups,
  getCustomFeatures,
  importBackupsJson,
  saveBackup,
  saveCustomFeature
} from './storage.js';
import { WebBleTransport } from './ble.js';
import { MODULE_ARBITRATION, UdsClient } from './uds.js';
import { SafetyPipeline } from './safety.js';
import { TelemetryEngine } from './telemetry.js';
import { MaintenanceManager } from './maintenance.js';
import {
  clearCustomDtcs,
  decodeDtcStatusByte,
  decodeUdsDtcBytes,
  ensureDtcDatabaseLoaded,
  getDtcDatabaseStats,
  lookupDtc,
  registerCustomDtcs
} from './dtc_db.js';
import { SimulatedBleTransport, SIM_PROFILES } from './simulator.js';
import { DtcExplorerController } from './dtc_explorer.js';
import { iconSvg } from './icons.js';
import {
  closeNativeDialog,
  installDialogLightDismissFallback,
  openNativeDialog,
  showAppDialog
} from './ui_dialogs.js';

const TAB_TITLES = {
  'tab-cockpit': 'Live Dashboard',
  'tab-dtcs': 'Fault Codes & Reference',
  'tab-coding': 'Feature Coding',
  'tab-matrix': 'Byte Matrix',
  'tab-service': 'Readiness & Service',
  'tab-backups': 'Backups & Snapshots'
};

export function bytesToAscii(bytes) {
  if (!bytes || bytes.length === 0) return '';
  let str = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      str += String.fromCharCode(b);
    }
  }
  return str.trim();
}

export function decodeVin(vin) {
  if (!vin || vin.length < 17) return null;
  const clean = vin.toUpperCase().trim();

  const wmi = clean.substring(0, 3);
  let make = 'Volkswagen';
  if (wmi.startsWith('WV1') || wmi.startsWith('WV2') || wmi.startsWith('WV3')) {
    make = 'Volkswagen Commercial';
  } else if (wmi.startsWith('WAU') || wmi.startsWith('WA1')) {
    make = 'Audi';
  } else if (wmi.startsWith('VSS')) {
    make = 'SEAT';
  } else if (wmi.startsWith('TMB')) {
    make = 'Škoda';
  } else if (wmi.startsWith('WP0') || wmi.startsWith('WP1')) {
    make = 'Porsche';
  }

  const chassisCode = clean.substring(6, 8);
  let model = `${make} Vehicle`;
  let platform = 'VAG';

  const MODEL_MAP = {
    'AU': { model: 'Golf Mk7 / 7.5', platform: 'MQB' },
    '5G': { model: 'Golf Mk7 / 7.5', platform: 'MQB' },
    'BA': { model: 'Golf Variant Mk7', platform: 'MQB' },
    'BQ': { model: 'Golf Mk7.5', platform: 'MQB' },
    '1K': { model: 'Golf Mk5 / Mk6', platform: 'PQ35' },
    '5K': { model: 'Golf Mk6', platform: 'PQ35' },
    'AJ': { model: 'Golf Variant Mk6', platform: 'PQ35' },
    '7E': { model: 'Transporter T5.1 / T6', platform: 'PQ25' },
    '7F': { model: 'Transporter T5.1 / T6', platform: 'PQ25' },
    '7H': { model: 'Transporter T5', platform: 'PQ25' },
    '7J': { model: 'Transporter T5 / T6', platform: 'PQ25' },
    '7L': { model: 'Transporter T6.1', platform: 'MQB' },
    '6R': { model: 'Polo Mk5', platform: 'PQ25' },
    '6C': { model: 'Polo Mk5 Facelift', platform: 'PQ25' },
    'AW': { model: 'Polo Mk6', platform: 'MQB-A0' },
    '3C': { model: 'Passat B6 / B7', platform: 'PQ46' },
    '3G': { model: 'Passat B8', platform: 'MQB' },
    '8V': { model: 'Audi A3 / S3 Mk3', platform: 'MQB' },
    '8P': { model: 'Audi A3 Mk2', platform: 'PQ35' },
    '5F': { model: 'SEAT Leon Mk3', platform: 'MQB' },
    '1P': { model: 'SEAT Leon Mk2', platform: 'PQ35' },
    '6J': { model: 'SEAT Ibiza Mk4', platform: 'PQ25' },
    '6F': { model: 'SEAT Ibiza Mk5', platform: 'MQB-A0' },
    '5E': { model: 'Octavia Mk3', platform: 'MQB' },
    'NE': { model: 'Octavia Mk3', platform: 'MQB' },
    'NX': { model: 'Octavia Mk4', platform: 'MQB-Evo' },
    '1Z': { model: 'Octavia Mk2', platform: 'PQ35' },
    'NH': { model: 'Rapid', platform: 'PQ25' },
    'NS': { model: 'Kodiaq', platform: 'MQB' },
    'KH': { model: 'Karoq', platform: 'MQB' },
    'NW': { model: 'Scala / Kamiq', platform: 'MQB-A0' },
    'AD': { model: 'Tiguan Mk2', platform: 'MQB' },
    'BW': { model: 'Tiguan Allspace', platform: 'MQB' },
    '5N': { model: 'Tiguan Mk1', platform: 'PQ35' },
    '8Y': { model: 'A3 / S3 Mk4', platform: 'MQB-Evo' },
    'KL': { model: 'Leon Mk4', platform: 'MQB-Evo' },
    'FP': { model: 'Cupra Formentor', platform: 'MQB-Evo' },
    'GB': { model: 'A1 Sportback Mk2', platform: 'MQB-A0' }
  };

  if (MODEL_MAP[chassisCode]) {
    model = `${make} ${MODEL_MAP[chassisCode].model}`;
    platform = MODEL_MAP[chassisCode].platform;
  }

  const yearChar = clean.charAt(9);
  const YEAR_MAP = {
    '9': 2009, 'A': 2010, 'B': 2011, 'C': 2012, 'D': 2013, 'E': 2014,
    'F': 2015, 'G': 2016, 'H': 2017, 'J': 2018, 'K': 2019, 'L': 2020,
    'M': 2021, 'N': 2022, 'P': 2023, 'R': 2024, 'S': 2025, 'T': 2026
  };
  const year = YEAR_MAP[yearChar] || '';

  const plantChar = clean.charAt(10);
  const PLANT_MAP = {
    'W': 'Wolfsburg, Germany',
    'E': 'Emden, Germany',
    'H': 'Hannover, Germany',
    'P': 'Mosel / Zwickau, Germany',
    'B': 'Brussels, Belgium',
    'M': 'Puebla, Mexico',
    'A': 'Ingolstadt, Germany',
    'N': 'Neckarsulm, Germany',
    '1': 'Győr, Hungary',
    'K': 'Osnabrück, Germany',
    'R': 'Martorell, Spain',
    'X': 'Poznań, Poland',
    'Y': 'Pamplona, Spain',
    'D': 'Bratislava, Slovakia'
  };
  const plant = PLANT_MAP[plantChar] || `Plant ${plantChar}`;
  const serial = clean.substring(11, 17);

  return {
    make,
    model,
    year,
    platform,
    fullModelString: `${year ? `${year} ` : ''}${model} (${platform})`,
    plant,
    serial: `#${serial}`
  };
}

class VibesApp {
  constructor() {
    this.unit = 'kmh';
    this.selectedSchemaKey = 'mqb_bcm_0x09';
    this.currentSchema = BUNDLED_SCHEMAS[this.selectedSchemaKey] || BUNDLED_SCHEMAS['pq25_bcm_0x09'];
    this.selectedByteIndex = 0;

    try {
      this.vin = localStorage.getItem('vibesodb2_last_vehicle_id') || null;
    } catch (_) {
      this.vin = null;
    }

    // Default 30-byte preview buffer (offline preview only; never written to a real ECU)
    this.baselineHex = '30A005004080000000010304000001000000000000000000000000000000';
    this.baselineBytes = hexStringToBytes(this.baselineHex);
    this.currentBytes = new Uint8Array(this.baselineBytes);
    this.hasCapturedBaseline = false;
    this.baselineModule = null;
    this.detectedPlatform = null;
    this.detectedModel = null;
    this.featureFilter = 'all';
    this.codingSearchText = '';
    this._pendingFeatConfirm = null;
    this._toastTimeout = null;
    this.lastDtcScanResults = null;
    this.dtcFilterText = '';
    this.dtcViewMode = 'scan';

    // Ignition & Voltage Monitor
    this.ignitionState = 'unknown';
    this.batteryVoltage = null;
    this._ignitionPollTimer = null;
    this.isBusBusy = false;

    // Session peak trackers (for cockpit peak-hold bar)
    this.sessionPeaks = {
      rpm: null,
      speedKmh: null,
      boostBar: null
    };

    // Scope channel visibility
    this.scopeChannels = {
      rpm: true,
      speed: true,
      boost: true,
      throttle: true,
      coolant: true,
      egt: true
    };

    // Hardware & Diagnostic Engines
    this.bleTransport = new WebBleTransport();
    this.udsClient = new UdsClient(this.bleTransport);
    this.safetyPipeline = new SafetyPipeline(this.bleTransport, this.udsClient);

    this.telemetryEngine = new TelemetryEngine({
      bleTransport: this.bleTransport,
      onUpdate: (data) => this.renderTelemetry(data),
      onRateUpdate: (hz) => this.renderHz(hz)
    });

    this.maintenanceManager = new MaintenanceManager({
      udsClient: this.udsClient,
      bleTransport: this.bleTransport,
      showToast: (msg, sev) => this.showToast(msg, sev),
      vibrate: (pattern) => this.vibrate(pattern),
      withBusLock: (fn) => this.withBusLock(fn)
    });

    this.dtcExplorer = new DtcExplorerController({
      showToast: (msg, sev) => this.showToast(msg, sev),
      onCustomChanged: () => {
        this.updateDtcDbBadge();
        this._refreshLastScanDescriptions();
      }
    });

    this.graphHistory = [];
    this.wakeLock = null;
    this.pendingWrite = null;
    this.lastVibrateTime = 0;
    this.activeTab = 'tab-cockpit';
    this.isSimulated = false;
    this.simProfileId = 'transporter_t51';
    this.theme = 'dark';
  }

  async init() {
    installDialogLightDismissFallback();
    this.initPwaServiceWorker();
    this.setupThemeToggle();
    await this.loadCustomFeatures();
    this.setupNativeDialogHandlers();
    this.setupTabs();
    this.setupBluetooth();
    this.setupSimulator();
    this.setupWakeLock();
    this.setupGauges();
    this.setupTelemetryGraphControls();
    this.setupFeatureConfirmationModal();
    this.setupFeatureCoding();
    this.setupByteMatrix();
    this.setupSafetyModal();
    this.setupBackupsTab();
    this.setupDtcsTab();
    this.maintenanceManager.init();
    this.setupUnitToggle();
    this.setupFuelEconomy();
    this.setupEditRegModal();
    this.setupIgnitionHandlers();

    this.renderTelemetry(this.telemetryEngine.getInitialMetrics());
    this.updateConnectionStatus(false);
    this.updateVehicleRegUI();
    await this.renderBackupsList();

    // Auto-detect URL parameter for simulator mode (?sim=1 or ?simulator=1)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('sim') || urlParams.has('simulator') || urlParams.has('mock')) {
      const profile = urlParams.get('profile') || 'transporter_t51';
      const engine = urlParams.get('engine') !== 'off';
      setTimeout(() => {
        this.startSimulation(profile, engine);
      }, 250);
    }
  }

  // --- Dark Carbon / Daylight Garage Theme Toggle ---
  setupThemeToggle() {
    let saved = 'dark';
    try {
      const stored = localStorage.getItem('vibesodb2_theme');
      if (stored === 'light' || stored === 'dark') saved = stored;
    } catch (_) {}
    this.applyTheme(saved, false);

    const btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const next = this.theme === 'dark' ? 'light' : 'dark';
        this.applyTheme(next, true);
      });
    }
  }

  applyTheme(theme, persist = true) {
    this.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = this.theme;
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(this.theme === 'light'));
      btn.title = this.theme === 'light' ? 'Switch to Dark Carbon Theme' : 'Switch to Daylight Garage Theme';
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', this.theme === 'light' ? '#eef1f6' : '#080a0f');
    }
    if (persist) {
      try { localStorage.setItem('vibesodb2_theme', this.theme); } catch (_) {}
    }
    // Redraw gauge ticks for theme contrast and restore active RPM sweep
    this.setupGauges();
    this._updateTachArc(this._lastRpm ?? this.telemetryEngine?.latestMetrics?.engine_rpm ?? 0);
  }

  async loadCustomFeatures() {
    try {
      const customList = await getCustomFeatures();
      if (Array.isArray(customList)) {
        customList.forEach(cf => {
          const key = cf.schemaKey || 'mqb_bcm_0x09';
          const targetSchema = BUNDLED_SCHEMAS[key];
          if (targetSchema && targetSchema.features) {
            const exists = targetSchema.features.some(
              f => f.id === cf.id || (f.byte === cf.byte && f.bit === cf.bit && f.name === cf.name)
            );
            if (!exists) targetSchema.features.push(cf);
          }
        });
      }
    } catch (e) {
      console.warn('Error loading custom features from storage:', e);
    }
  }

  // --- Ignition-Gated Write Permission ---
  get isAdaptationOnlyBaseline() {
    return !!(
      this.hasCapturedBaseline &&
      this.baselineBytes &&
      this.baselineBytes.length > 0 &&
      this.baselineBytes.every(b => b === 0)
    );
  }

  get isWritable() {
    const connected = !!(this.bleTransport && this.bleTransport.isConnected);
    const targetMod = (this.currentSchema?.module_address || '0x09').toLowerCase();
    const baselineMatchesMod = !!(this.baselineModule && this.baselineModule.toLowerCase() === targetMod);
    return connected && this.ignitionState === 'on' && this.hasCapturedBaseline && baselineMatchesMod && !this.isAdaptationOnlyBaseline;
  }

  get isWriteBlockedReason() {
    if (!this.bleTransport || !this.bleTransport.isConnected) {
      return 'Connect your OBD-II adapter via Bluetooth first.';
    }
    if (this.ignitionState === 'off') {
      return 'Vehicle ignition is OFF. Turn the key to Position 2 (Ignition ON, engine not running) before making any changes.';
    }
    if (this.ignitionState === 'running') {
      return 'Engine is running. Switch the engine OFF (ignition ON only) before writing ECU coding.';
    }
    if (this.ignitionState === 'unknown') {
      return 'Ignition state is unknown. Wait for the adapter to detect the vehicle bus, or press Recheck Ignition.';
    }
    const targetMod = (this.currentSchema?.module_address || '0x09').toLowerCase();
    if (!this.hasCapturedBaseline || !this.baselineModule || this.baselineModule.toLowerCase() !== targetMod) {
      return `No live coding has been read from module ${this.currentSchema?.module_address || '0x09'} yet. Tap Read Vehicle Long Coding first so changes are based on this module's real ECU state.`;
    }
    if (this.isAdaptationOnlyBaseline) {
      return 'This module returned an all-zero Long Coding block (0x0600 = 00...00). On facelift VAG modules (such as MY2017+ MQB BCM 0x09), settings live in UDS Adaptation channels rather than Long Coding — writes to 0x0600 are locked.';
    }
    return 'Cannot write: vehicle bus is not responding.';
  }

  // --- Exclusive FIFO Bus Lock ---
  async withBusLock(fn) {
    const prev = this._busLock || Promise.resolve();
    let release;
    const next = new Promise((resolve) => { release = resolve; });
    const chain = prev.catch(() => {}).then(() => next);
    this._busLock = chain;

    await prev.catch(() => {});
    this.isBusBusy = true;
    if (this.telemetryEngine && this.telemetryEngine.isRunning) {
      await this.telemetryEngine.pause();
    }
    try {
      return await fn();
    } finally {
      this.udsClient.stopTesterPresent();
      this.isBusBusy = false;
      if (this._busLock === chain) {
        this._busLock = null;
        if (this.telemetryEngine && this.telemetryEngine.isRunning) {
          this.telemetryEngine.resume();
        }
      }
      release();
    }
  }

  startTelemetry() {
    const locked = this.isBusBusy || !!this._busLock;
    this.telemetryEngine.start({ paused: locked });
  }

  // --- First-Use Safety Acknowledgement (<dialog>) ---
  ensureAcknowledged() {
    try {
      if (localStorage.getItem('vibesodb2_ack_v1') === 'yes') return Promise.resolve(true);
    } catch (_) {}
    const modal = document.getElementById('modal-acknowledge');
    const checkbox = document.getElementById('ack-checkbox');
    const accept = document.getElementById('btn-ack-accept');
    const cancel = document.getElementById('btn-ack-cancel');
    if (!modal || !checkbox || !accept || !cancel) return Promise.resolve(true);

    return new Promise((resolve) => {
      let settled = false;
      const finish = (accepted) => {
        if (settled) return;
        settled = true;
        checkbox.onchange = null;
        accept.onclick = null;
        cancel.onclick = null;
        modal.removeEventListener('cancel', onCancelEv);
        closeNativeDialog(modal, accepted ? 'accept' : 'cancel');
        resolve(accepted);
      };
      const onCancelEv = (e) => {
        e.preventDefault();
        finish(false);
      };
      modal.addEventListener('cancel', onCancelEv);
      checkbox.checked = false;
      accept.disabled = true;
      checkbox.onchange = () => { accept.disabled = !checkbox.checked; };
      accept.onclick = () => {
        try { localStorage.setItem('vibesodb2_ack_v1', 'yes'); } catch (_) {}
        finish(true);
      };
      cancel.onclick = () => finish(false);
      openNativeDialog(modal);
    });
  }

  // --- Service Worker ---
  initPwaServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
          .then(reg => {
            reg.update().catch(() => {});
          })
          .catch(err => console.warn('vibesODB2 SW registration error:', err));
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing && (!this.bleTransport || !this.bleTransport.isConnected)) {
          refreshing = true;
          window.location.reload();
        }
      });
    }
  }

  // --- Native <dialog> Lifecycle ---
  setupNativeDialogHandlers() {
    document.querySelectorAll('dialog.app-dialog').forEach((dlg) => {
      dlg.addEventListener('close', () => {
        dlg.classList.remove('active');
        if (dlg.id === 'modal-feature-confirm' && this._pendingFeatConfirm?.onCancel) {
          const cb = this._pendingFeatConfirm.onCancel;
          this._pendingFeatConfirm = null;
          cb();
        }
        if (dlg.id === 'modal-safety-audit' && this.pendingWrite?.onCancel) {
          const cb = this.pendingWrite.onCancel;
          this.pendingWrite = null;
          cb();
        }
      });
    });

    // BLE Help dialog copy buttons
    const bindCopy = (btnId, inputId, label) => {
      document.getElementById(btnId)?.addEventListener('click', async () => {
        const val = document.getElementById(inputId)?.value || '';
        if (!val) return;
        try {
          await navigator.clipboard.writeText(val);
          this.showToast(`${label} copied to clipboard.`);
        } catch (_) {
          this.showToast('Copy unavailable in this browser context.', 'warning');
        }
      });
    };
    bindCopy('btn-copy-chrome-flag', 'chrome-flag-input', 'Chrome flag URL');
    bindCopy('btn-copy-chrome-cli', 'chrome-cli-input', 'Terminal command');
  }

  openModal(modalId, updateHistory = true) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    openNativeDialog(modal);

    if (updateHistory) {
      const currentHash = window.location.hash.replace('#', '');
      if (currentHash !== modalId) {
        history.pushState({ modal: modalId, tab: this.activeTab }, '', '#' + modalId);
      }
    }
  }

  closeModal(modalId, isFromPopstate = false) {
    const modal = document.getElementById(modalId);
    if (modal) {
      closeNativeDialog(modal);
    }

    if (modalId === 'modal-feature-confirm' && this._pendingFeatConfirm?.onCancel) {
      const cb = this._pendingFeatConfirm.onCancel;
      this._pendingFeatConfirm = null;
      cb();
    }
    if (modalId === 'modal-safety-audit' && this.pendingWrite?.onCancel) {
      const cb = this.pendingWrite.onCancel;
      this.pendingWrite = null;
      cb();
    }

    if (!isFromPopstate) {
      const currentHash = window.location.hash.replace('#', '');
      if (currentHash === modalId) {
        if (window.history.length > 1) {
          window.history.back();
        } else {
          history.replaceState({ tab: this.activeTab }, '', '#' + (this.activeTab || 'tab-cockpit'));
        }
      }
    }
  }

  closeAllModals(isFromPopstate = false) {
    document.querySelectorAll('dialog.app-dialog[open]').forEach(dlg => {
      if (dlg.id === 'modal-vehicle-loading') return;
      this.closeModal(dlg.id, isFromPopstate);
    });
  }

  // --- Tabs Navigation & URL History ---
  switchTab(targetTab, updateHistory = true) {
    if (!targetTab) targetTab = 'tab-cockpit';
    const targetContent = document.getElementById(targetTab);
    const targetBtn = document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);

    if (!targetContent || !targetBtn) {
      targetTab = 'tab-cockpit';
    }

    this.activeTab = targetTab;

    document.querySelectorAll('.tab-btn').forEach(b => {
      const isAct = b.getAttribute('data-tab') === targetTab;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-selected', String(isAct));
    });
    document.querySelectorAll('.tab-content').forEach(c => {
      c.classList.toggle('active', c.id === targetTab);
    });

    const sectionTitle = TAB_TITLES[targetTab] || 'Diagnostics';
    document.title = `${sectionTitle} — vibesODB2`;

    this.closeAllModals(true);

    if (targetTab === 'tab-backups') {
      this.renderBackupsList();
    } else if (targetTab === 'tab-coding') {
      this.renderFeatureList();
    } else if (targetTab === 'tab-matrix') {
      this.renderByteGrid();
      this.renderBitSwitches();
    } else if (targetTab === 'tab-dtcs') {
      this.dtcExplorer.init();
    }

    if (updateHistory) {
      const currentHash = window.location.hash.replace('#', '');
      if (currentHash !== targetTab) {
        history.pushState({ tab: targetTab }, '', '#' + targetTab);
      }
    }
  }

  setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');
        this.switchTab(targetTab, true);
      });
    });

    document.getElementById('btn-cockpit-view-dtcs')?.addEventListener('click', () => {
      this.switchTab('tab-dtcs', true);
      this.setDtcViewMode('scan');
    });

    window.addEventListener('popstate', () => {
      const activeModals = document.querySelectorAll('dialog.app-dialog[open]');
      if (activeModals.length > 0) {
        this.closeAllModals(true);
      }

      const hash = window.location.hash.replace('#', '');
      if (hash.startsWith('modal-')) {
        this.openModal(hash, false);
      } else if (hash && document.getElementById(hash) && document.querySelector(`.tab-btn[data-tab="${hash}"]`)) {
        this.switchTab(hash, false);
      } else {
        this.switchTab('tab-cockpit', false);
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (this.bleTransport && this.bleTransport.isConnected && !this.isSimulated) {
        e.preventDefault();
        e.returnValue = 'Bluetooth OBD-II adapter is currently connected. Leaving this page will disconnect vehicle communication.';
        return e.returnValue;
      }
    });

    const initialHash = window.location.hash.replace('#', '');
    if (initialHash.startsWith('modal-')) {
      this.switchTab('tab-cockpit', false);
      this.openModal(initialHash, false);
    } else if (initialHash && document.getElementById(initialHash) && document.querySelector(`.tab-btn[data-tab="${initialHash}"]`)) {
      this.switchTab(initialHash, false);
    } else {
      history.replaceState({ tab: 'tab-cockpit' }, '', '#tab-cockpit');
      this.switchTab('tab-cockpit', false);
    }
  }

  // --- Speed Unit Toggle ---
  setupUnitToggle() {
    const unitToggle = document.getElementById('gauge-unit-toggle');
    if (unitToggle) {
      unitToggle.addEventListener('click', () => {
        this.unit = this.unit === 'kmh' ? 'mph' : 'kmh';
        unitToggle.textContent = this.unit === 'kmh' ? 'KM/H' : 'MPH';
        this._renderPeakHold();
        if (this.telemetryEngine?.latestMetrics) {
          this.renderTelemetry(this.telemetryEngine.latestMetrics);
        }
        this.vibrate([15]);
      });
    }
  }

  showToast(message, severity = 'info', duration = 4500) {
    const toast = document.getElementById('toast-banner');
    if (!toast) return;
    toast.textContent = message;
    toast.style.display = 'block';
    if (severity === 'warning') {
      toast.style.background = 'var(--warn)';
      toast.style.color = '#0b0f19';
      toast.style.borderColor = 'var(--warn-bright)';
    } else if (severity === 'error') {
      toast.style.background = 'var(--danger)';
      toast.style.color = '#fff';
      toast.style.borderColor = 'var(--danger-bright)';
    } else {
      toast.style.background = '';
      toast.style.color = '';
      toast.style.borderColor = '';
    }
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      toast.style.display = 'none';
    }, duration);
  }

  _setConnectBtnLabel(text) {
    const bleBtn = document.getElementById('btn-ble-connect');
    if (!bleBtn) return;
    const span = bleBtn.querySelector('.btn-connect-label');
    if (span) span.textContent = text;
    else bleBtn.textContent = text;
  }

  // --- Web Bluetooth Connection ---
  setupBluetooth() {
    const bleBtn = document.getElementById('btn-ble-connect');
    document.getElementById('btn-close-ble-help')?.addEventListener('click', () => this.closeBleHelpModal());

    this.updateNoticeBanner();

    if (bleBtn) {
      bleBtn.addEventListener('click', async () => {
        if (this.isSimulated) {
          await this.stopSimulation();
          return;
        }

        if (!WebBleTransport.isSupported()) {
          this.openBleHelpModal();
          return;
        }

        if (this.bleTransport.isConnected) {
          await this.bleTransport.disconnect();
          this.telemetryEngine.stop();
          this.updateConnectionStatus(false);
        } else {
          await this.handleBleConnect();
        }
      });
    }
  }

  updateNoticeBanner() {
    const noticeEl = document.getElementById('cockpit-ble-notice');
    if (!noticeEl) return;
    const support = WebBleTransport.getSupportInfo();

    if (!support.supported && support.isLinux) {
      noticeEl.className = 'notice-banner notice-warn';
      noticeEl.innerHTML = `
        ${iconSvg('terminal', 'icon notice-icon')}
        <div class="notice-body">
          <h2>Web Bluetooth Disabled by Default on Linux</h2>
          <p>Chrome on Linux requires enabling experimental platform features for BLE adapters, or you can explore everything offline using the built-in virtual vehicle simulator.</p>
        </div>
        <div class="btn-row">
          <button id="btn-show-linux-help" type="button" class="btn btn-sm btn-secondary">Setup Guide</button>
          <button id="btn-cockpit-launch-sim" type="button" class="btn btn-sm btn-primary">Launch Simulator</button>
        </div>
      `;
      document.getElementById('btn-show-linux-help')?.addEventListener('click', () => this.openBleHelpModal());
      document.getElementById('btn-cockpit-launch-sim')?.addEventListener('click', () => this.openSimulatorDialog());
      return;
    }

    noticeEl.className = 'notice-banner notice-info';
    noticeEl.innerHTML = `
      ${iconSvg('info', 'icon notice-icon')}
      <div class="notice-body">
        <h2>Offline Mode</h2>
        <p>Tap <strong>Connect</strong> for a BLE OBD-II adapter, or launch the built-in <strong>Sim</strong> to test diagnostics, long coding, and live telemetry without hardware.</p>
      </div>
      <button id="btn-cockpit-launch-sim" type="button" class="btn btn-sm btn-secondary">Launch Simulator</button>
    `;
    document.getElementById('btn-cockpit-launch-sim')?.addEventListener('click', () => this.openSimulatorDialog());
  }

  // --- Virtual Vehicle Simulator ---
  openSimulatorDialog() {
    const modal = document.getElementById('modal-simulator');
    if (!modal) return;
    const activeControls = document.getElementById('sim-active-controls');
    const disconnectBtn = document.getElementById('btn-disconnect-sim');
    const startBtn = document.getElementById('btn-start-sim');
    const profileSel = document.getElementById('sim-profile-select');
    if (profileSel) profileSel.value = this.simProfileId;

    if (this.isSimulated && this.bleTransport && this.bleTransport.isConnected) {
      if (activeControls) activeControls.style.display = 'block';
      if (disconnectBtn) disconnectBtn.style.display = 'inline-flex';
      if (startBtn) startBtn.textContent = 'Switch Profile / Reconnect';
      const nameEl = document.getElementById('sim-active-profile-name');
      if (nameEl) nameEl.textContent = SIM_PROFILES[this.simProfileId]?.name || this.simProfileId;
    } else {
      if (activeControls) activeControls.style.display = 'none';
      if (disconnectBtn) disconnectBtn.style.display = 'none';
      if (startBtn) startBtn.textContent = 'Connect Virtual Vehicle';
    }
    this.openModal('modal-simulator');
  }

  setupSimulator() {
    const openBtn = document.getElementById('btn-open-sim-modal');
    const closeBtn = document.getElementById('btn-close-sim');
    const form = document.getElementById('form-simulator');
    const disconnectBtn = document.getElementById('btn-disconnect-sim');
    const toggleEngineBtn = document.getElementById('btn-sim-toggle-engine');

    openBtn?.addEventListener('click', () => this.openSimulatorDialog());
    closeBtn?.addEventListener('click', () => this.closeModal('modal-simulator'));

    disconnectBtn?.addEventListener('click', async () => {
      await this.stopSimulation();
      this.closeModal('modal-simulator');
    });

    toggleEngineBtn?.addEventListener('click', () => {
      if (this.isSimulated && this.bleTransport && typeof this.bleTransport.setEngineRunning === 'function') {
        const nextState = !this.bleTransport.engineRunning;
        this.bleTransport.setEngineRunning(nextState);
        this.checkIgnitionState(true);
        this._syncSimQuickBar();
        this.showToast(`Simulated engine: ${nextState ? 'RUNNING (Live Telemetry)' : 'OFF (Ignition ON / Coding Ready)'}`);
      }
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const profileSelect = document.getElementById('sim-profile-select');
      const engineSelect = document.getElementById('sim-engine-state');
      const profileId = profileSelect ? profileSelect.value : 'transporter_t51';
      const engineRunning = engineSelect ? engineSelect.value === 'running' : false;

      this.closeModal('modal-simulator');
      await this.startSimulation(profileId, engineRunning);
    });

    // Persistent Simulator Quick Control Strip
    document.getElementById('btn-sim-state-off')?.addEventListener('click', () => {
      if (!this.isSimulated || !this.bleTransport) return;
      this.bleTransport.setIgnitionOn(false);
      this.checkIgnitionState(true);
      this._syncSimQuickBar();
      this.showToast('Simulator: Ignition OFF (Terminal 15 inactive).', 'warning');
    });

    document.getElementById('btn-sim-state-on')?.addEventListener('click', () => {
      if (!this.isSimulated || !this.bleTransport) return;
      this.bleTransport.setIgnitionOn(true);
      this.bleTransport.setEngineRunning(false);
      this.checkIgnitionState(true);
      this._syncSimQuickBar();
      this.showToast('Simulator: Key ON, Engine OFF (Coding Ready).');
    });

    document.getElementById('btn-sim-state-run')?.addEventListener('click', () => {
      if (!this.isSimulated || !this.bleTransport) return;
      this.bleTransport.setIgnitionOn(true);
      this.bleTransport.setEngineRunning(true);
      this.checkIgnitionState(true);
      this._syncSimQuickBar();
      this.showToast('Simulator: Engine Running (Live Telemetry Active).');
    });

    document.getElementById('btn-sim-inject-fault')?.addEventListener('click', () => {
      if (!this.isSimulated || !this.bleTransport || typeof this.bleTransport.injectDtc !== 'function') return;
      const added = this.bleTransport.injectDtc('0x01', 'P0299');
      if (added) {
        this.showToast('Injected P0299 (Turbocharger Underboost) into Engine 0x01. Run Auto-Scan to inspect.');
      } else {
        this.showToast('P0299 is already stored in simulated Engine 0x01 memory.');
      }
    });

    document.getElementById('btn-sim-quick-stop')?.addEventListener('click', async () => {
      await this.stopSimulation();
    });
  }

  _syncSimQuickBar() {
    const bar = document.getElementById('sim-quick-bar');
    if (!bar) return;
    const active = !!(this.isSimulated && this.bleTransport && this.bleTransport.isConnected);
    bar.style.display = active ? 'flex' : 'none';
    if (!active) return;

    const prof = SIM_PROFILES[this.simProfileId] || {};
    const profEl = document.getElementById('sim-strip-profile');
    const vinEl = document.getElementById('sim-strip-vin');
    if (profEl) profEl.textContent = prof.name || this.simProfileId;
    if (vinEl) vinEl.textContent = prof.vin || this.vin || '--';

    const isIgnOff = this.bleTransport.ignitionOn === false;
    const isRunning = !isIgnOff && !!this.bleTransport.engineRunning;
    document.getElementById('btn-sim-state-off')?.classList.toggle('active', isIgnOff);
    document.getElementById('btn-sim-state-on')?.classList.toggle('active', !isIgnOff && !isRunning);
    document.getElementById('btn-sim-state-run')?.classList.toggle('active', isRunning);
  }

  async startSimulation(profileId = 'transporter_t51', engineRunning = false) {
    if (this.bleTransport && this.bleTransport.isConnected) {
      await this.bleTransport.disconnect();
      this.telemetryEngine.stop();
    }

    this.isSimulated = true;
    this.simProfileId = profileId;
    this.bleTransport = new SimulatedBleTransport(profileId);
    this.bleTransport.setEngineRunning(engineRunning);

    this.udsClient.transport = this.bleTransport;
    this.safetyPipeline.transport = this.bleTransport;
    this.telemetryEngine.transport = this.bleTransport;
    this.maintenanceManager.bleTransport = this.bleTransport;

    this.showToast(`Virtual Simulator active: ${SIM_PROFILES[profileId]?.name || profileId}`);
    await this.handleBleConnect();
    this._syncSimQuickBar();
  }

  async stopSimulation() {
    if (this.bleTransport) {
      await this.bleTransport.disconnect();
    }
    this.telemetryEngine.stop();
    this.isSimulated = false;
    this.bleTransport = new WebBleTransport();
    this.udsClient.transport = this.bleTransport;
    this.safetyPipeline.transport = this.bleTransport;
    this.telemetryEngine.transport = this.bleTransport;
    this.maintenanceManager.bleTransport = this.bleTransport;
    this.hasCapturedBaseline = false;
    this.baselineModule = null;
    this._syncSimQuickBar();
    this.updateConnectionStatus(false);
    this.showToast('Simulator disconnected. Standard Bluetooth mode active.');
  }

  showVehicleLoading(step, title, text) {
    const modal = document.getElementById('modal-vehicle-loading');
    const titleEl = document.getElementById('loading-vehicle-title');
    const stepEl = document.getElementById('loading-vehicle-step');
    if (modal) openNativeDialog(modal);
    if (titleEl && title) titleEl.textContent = title;
    if (stepEl && text) stepEl.textContent = text;

    const steps = ['ble', 'vin', 'specs', 'coding', 'done'];
    const stepIdx = steps.indexOf(step);

    ['ble', 'vin', 'specs', 'coding'].forEach((s, idx) => {
      const el = document.getElementById('step-' + s);
      const dot = document.getElementById('icon-step-' + s);
      if (!el || !dot) return;

      dot.className = 'step-dot';
      if (idx < stepIdx || step === 'done') {
        dot.classList.add('done');
        el.style.color = 'var(--ok-bright)';
      } else if (idx === stepIdx) {
        dot.classList.add('active');
        el.style.color = 'var(--text-main)';
      } else {
        el.style.color = 'var(--text-muted)';
      }
    });
  }

  hideVehicleLoading() {
    const modal = document.getElementById('modal-vehicle-loading');
    if (modal) closeNativeDialog(modal);
  }

  // --- Vehicle Registration & Plate ---
  getVehicleReg(vin = null) {
    const targetVin = vin || this.vin;
    try {
      if (targetVin && targetVin !== 'Unassigned Vehicles' && targetVin !== 'UNKNOWN') {
        const stored = localStorage.getItem('vibesodb2_reg_' + targetVin);
        if (stored) return stored;
      }
      return localStorage.getItem('vibesodb2_last_reg') || '';
    } catch (_) {
      return '';
    }
  }

  setVehicleReg(vin, reg) {
    const cleanReg = (reg || '').toUpperCase().trim();
    try {
      if (vin && vin !== 'Unassigned Vehicles' && vin !== 'UNKNOWN') {
        if (cleanReg) localStorage.setItem('vibesodb2_reg_' + vin, cleanReg);
        else localStorage.removeItem('vibesodb2_reg_' + vin);
      }
      if (cleanReg) localStorage.setItem('vibesodb2_last_reg', cleanReg);
    } catch (_) {}
    this.updateVehicleRegUI();
  }

  updateVehicleRegUI() {
    const reg = this.getVehicleReg(this.vin);
    const regBadge = document.getElementById('display-vehicle-reg');
    if (regBadge) {
      regBadge.textContent = reg || 'NO PLATE';
      regBadge.style.opacity = reg ? '1' : '0.65';
    }
    const infoVin = document.getElementById('info-vehicle-vin');
    if (infoVin && this.vin) {
      infoVin.textContent = this.vin.startsWith('REG_') ? 'Manually Assigned' : this.vin;
    }
  }

  openEditRegModal(vin = null) {
    const modal = document.getElementById('modal-edit-reg');
    const inputReg = document.getElementById('input-vehicle-reg');
    const inputVin = document.getElementById('input-vehicle-vin');
    const vinStatus = document.getElementById('modal-reg-vin-status');
    const descEl = document.getElementById('modal-reg-desc');
    if (!modal) return;

    let targetVin = vin || this.vin;
    if (targetVin === 'Unassigned Vehicles' || targetVin === 'UNKNOWN') targetVin = '';
    this._targetRegVin = targetVin;

    if (inputVin) {
      inputVin.value = targetVin || '';
      if (vinStatus) {
        vinStatus.textContent = targetVin && targetVin.length === 17 ? '· Auto-detected' : '· Optional';
      }
    }
    if (inputReg) {
      inputReg.value = this.getVehicleReg(targetVin);
    }
    if (descEl) {
      descEl.textContent = targetVin
        ? `Assign a registration tag to VIN ${targetVin} to organize local coding snapshots.`
        : 'Assign a registration tag to identify this vehicle and organize local snapshots.';
    }

    this.openModal('modal-edit-reg');
    if (inputReg) setTimeout(() => inputReg.focus(), 60);
  }

  setupEditRegModal() {
    const form = document.getElementById('form-edit-reg');
    document.getElementById('btn-edit-vehicle-reg')?.addEventListener('click', () => this.openEditRegModal(this.vin));
    document.getElementById('btn-cancel-edit-reg')?.addEventListener('click', () => this.closeModal('modal-edit-reg'));

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const regVal = (document.getElementById('input-vehicle-reg')?.value || '').trim().toUpperCase();
      const vinVal = (document.getElementById('input-vehicle-vin')?.value || '').trim().toUpperCase();

      let effectiveVin = vinVal || this._targetRegVin || this.vin;
      if (!effectiveVin || effectiveVin === 'Unassigned Vehicles' || effectiveVin === 'UNKNOWN') {
        effectiveVin = regVal ? 'REG_' + regVal.replace(/[^A-Z0-9]/g, '') : 'MANUAL_VEHICLE';
      }

      this.vin = effectiveVin;
      this._targetRegVin = effectiveVin;
      try { localStorage.setItem('vibesodb2_last_vehicle_id', effectiveVin); } catch (_) {}

      if (regVal) {
        this.setVehicleReg(effectiveVin, regVal);
        if (effectiveVin.length === 17) {
          const decoded = decodeVin(effectiveVin);
          if (decoded) {
            this.detectedPlatform = decoded.platform;
            this.detectedModel = decoded.model;
            let targetSchemaKey = null;
            if (decoded.platform === 'PQ25') targetSchemaKey = 'pq25_bcm_0x09';
            else if (decoded.platform === 'PQ35' || decoded.platform === 'PQ46') targetSchemaKey = 'pq35_bcm_0x09';
            else if (decoded.platform.startsWith('MQB')) targetSchemaKey = 'mqb_bcm_0x09';

            if (targetSchemaKey && BUNDLED_SCHEMAS[targetSchemaKey]) {
              const prevMod = this.currentSchema?.module_address;
              this.selectedSchemaKey = targetSchemaKey;
              this.currentSchema = BUNDLED_SCHEMAS[this.selectedSchemaKey];
              if (this.currentSchema.module_address !== prevMod) {
                this.hasCapturedBaseline = false;
                this.baselineModule = null;
              }
              const sel = document.getElementById('schema-select');
              if (sel) sel.value = this.selectedSchemaKey;
            }
            this.checkPlatformCompatibility();
          }
        }
        this.showToast(`Vehicle registration saved: ${regVal}`);
      } else {
        this.setVehicleReg(effectiveVin, '');
        this.showToast('Registration cleared.');
      }

      this.updateVehicleRegUI();
      this.renderBackupsList();
      this.closeModal('modal-edit-reg');
    });
  }

  setupFuelEconomy() {
    this.fuelEconomyUnit = 'mpg_uk';
    try {
      this.fuelEconomyUnit = localStorage.getItem('vibesodb2_fuel_unit') || 'mpg_uk';
    } catch (_) {}

    const toggleBtn = document.getElementById('btn-toggle-fuel-unit');
    if (toggleBtn) {
      toggleBtn.textContent = this.fuelEconomyUnit === 'mpg_uk' ? 'UK MPG' : 'US MPG';
      toggleBtn.addEventListener('click', () => {
        this.fuelEconomyUnit = this.fuelEconomyUnit === 'mpg_uk' ? 'mpg_us' : 'mpg_uk';
        try { localStorage.setItem('vibesodb2_fuel_unit', this.fuelEconomyUnit); } catch (_) {}
        toggleBtn.textContent = this.fuelEconomyUnit === 'mpg_uk' ? 'UK MPG' : 'US MPG';
        if (this.telemetryEngine?.latestMetrics) {
          this.renderTelemetry(this.telemetryEngine.latestMetrics);
        }
      });
    }
  }

  // --- BLE Connect & Post-Connect Handshake ---
  async handleBleConnect() {
    if (!this.isSimulated) {
      const ok = await this.ensureAcknowledged();
      if (!ok) return;
    }
    this._setConnectBtnLabel('Connecting...');
    this.showVehicleLoading('ble', 'Connecting to Vehicle...', 'Establishing BLE GATT link and initializing ELM327 bus...');

    try {
      const result = await this.bleTransport.connect();
      if (result) {
        if (typeof this.bleTransport.onDisconnect === 'function') {
          const activeTransport = this.bleTransport;
          activeTransport.onDisconnect(() => {
            if (this.bleTransport !== activeTransport) return;
            this.telemetryEngine.stop();
            this.hasCapturedBaseline = false;
            this.baselineModule = null;
            this.updateConnectionStatus(false);
            this.showToast('OBD-II adapter disconnected.', 'warning');
          });
        }
        this.updateConnectionStatus(true);
        this.vibrate([50, 50, 50]);

        await this.checkIgnitionState();
        if (this.ignitionState === 'off') {
          this.showVehicleLoading(
            'ble',
            'Vehicle Ignition Is OFF',
            'Adapter connected, but vehicle ECUs are asleep. Turn key to Position 2 (dash lights ON, engine OFF) to communicate.'
          );
          await new Promise(r => setTimeout(r, 900));
        }

        await this.handlePostConnectSetup();
        this.startIgnitionPolling();
        this.startTelemetry();
      } else {
        this.updateConnectionStatus(false);
      }
    } catch (err) {
      console.error('BLE connection error:', err);
      if (err.name !== 'NotFoundError') {
        await showAppDialog({
          title: 'Bluetooth Connection Failed',
          message: err.message || String(err),
          confirmText: 'Close'
        });
      }
      this.updateConnectionStatus(false);
    } finally {
      this.hideVehicleLoading();
      this._syncSimQuickBar();
    }
  }

  async handlePostConnectSetup() {
    this.showVehicleLoading('vin', 'Detecting Vehicle Platform...', 'Reading VIN via Mode 09 PID 02, UDS 0xF190, and KWP2000...');

    try {
      let vin = null;
      try {
        await this.bleTransport.setHeader('7DF');
        if (this.bleTransport.setFlowControl) {
          await this.bleTransport.setFlowControl(null);
        }
        const vinResp = await this.bleTransport.sendCommand('0902', 2500);
        vin = this._extractVinFromResponse(vinResp);
      } catch (ve) {
        console.warn('Mode 09 VIN query error:', ve);
      }

      if (!vin) {
        const checkModules = ['0x19', this.currentSchema.module_address || '0x09', '0x01'];
        for (const mod of checkModules) {
          try {
            await this.udsClient.setModuleAddress(mod);
            await this.udsClient.enterExtendedSession();
            const vinBytes = await this.udsClient.readDataById('F190');
            vin = this._extractVinFromBytes(vinBytes);
            if (vin) break;
          } catch (ue) {
            console.warn(`UDS VIN query error on ${mod}:`, ue);
          }
        }
      }

      if (!vin) {
        const kwpModules = ['0x17', '0x19', '0x01'];
        for (const mod of kwpModules) {
          try {
            await this.udsClient.setModuleAddress(mod);
            const kwpRes90 = await this.udsClient.sendUdsRequest(new Uint8Array([0x1A, 0x90]), 1500).catch(() => null);
            if (kwpRes90) {
              vin = this._extractVinFromBytes(kwpRes90);
              if (vin) break;
            }
            const kwpRes9B = await this.udsClient.sendUdsRequest(new Uint8Array([0x1A, 0x9B]), 1500).catch(() => null);
            if (kwpRes9B) {
              vin = this._extractVinFromBytes(kwpRes9B);
              if (vin) break;
            }
          } catch (_) {}
        }
      }

      if (vin) {
        this.vin = vin;
        const decoded = decodeVin(vin);
        if (decoded) {
          this.detectedPlatform = decoded.platform;
          this.detectedModel = decoded.model;

          let targetSchemaKey = null;
          if (decoded.platform === 'PQ25') targetSchemaKey = 'pq25_bcm_0x09';
          else if (decoded.platform === 'PQ35' || decoded.platform === 'PQ46') targetSchemaKey = 'pq35_bcm_0x09';
          else if (decoded.platform.startsWith('MQB')) targetSchemaKey = 'mqb_bcm_0x09';

          if (targetSchemaKey && BUNDLED_SCHEMAS[targetSchemaKey]) {
            this.selectedSchemaKey = targetSchemaKey;
            this.currentSchema = BUNDLED_SCHEMAS[this.selectedSchemaKey];
            const sel = document.getElementById('schema-select');
            if (sel) sel.value = this.selectedSchemaKey;
          }
        }
        this.checkPlatformCompatibility();
        this.updateVehicleRegUI();
      }

      // 2. Interrogate ECU Specs
      this.showVehicleLoading('specs', 'Interrogating ECU Specs...', 'Reading spare part numbers, hardware revisions, and software versions...');
      let ecuPartNo = '--';
      let ecuHwNo = '--';
      let ecuSwVer = '--';
      let ecuSerial = '--';

      const fetchSpecsFromModule = async (moduleHex) => {
        try {
          await this.udsClient.setModuleAddress(moduleHex);
          await this.udsClient.enterExtendedSession();

          if (ecuPartNo === '--') {
            try {
              const pStr = bytesToAscii(await this.udsClient.readDataById('F187'));
              if (pStr && pStr.length >= 3) ecuPartNo = pStr;
            } catch (_) {}
          }
          if (ecuHwNo === '--') {
            try {
              const hStr = bytesToAscii(await this.udsClient.readDataById('F191'));
              if (hStr && hStr.length >= 3) ecuHwNo = hStr;
            } catch (_) {}
          }
          if (ecuSwVer === '--') {
            try {
              const sStr = bytesToAscii(await this.udsClient.readDataById('F189'));
              if (sStr && sStr.length >= 2) ecuSwVer = sStr;
            } catch (_) {}
          }
          if (ecuSerial === '--') {
            try {
              const snBytes = await this.udsClient.readDataById('F18C');
              const snStr = bytesToAscii(snBytes);
              if (snStr && snStr.length >= 4) ecuSerial = snStr;
              else if (snBytes && snBytes.length >= 4) ecuSerial = bytesToHexString(snBytes);
            } catch (_) {}
          }
        } catch (err) {
          console.warn(`ECU spec query error on ${moduleHex}:`, err);
        }
      };

      await fetchSpecsFromModule(this.currentSchema.module_address || '0x09');
      if (ecuPartNo === '--' || ecuHwNo === '--' || ecuSwVer === '--') await fetchSpecsFromModule('0x19');
      if (ecuPartNo === '--' || ecuHwNo === '--' || ecuSwVer === '--') await fetchSpecsFromModule('0x01');

      this.updateVehicleSpecsDisplay({ vin: this.vin, ecuPartNo, ecuHwNo, ecuSwVer, ecuSerial });

      // 3. Read live Long Coding from target module
      const targetMod = this.currentSchema.module_address || '0x09';
      this.showVehicleLoading('coding', 'Reading Vehicle Long Coding...', `Retrieving live EEPROM coding from module ${targetMod}...`);
      try {
        await this.readLiveCodingFromVehicle(true);
      } catch (ce) {
        console.warn('Post-connect live coding read fallback:', ce);
      }

      this.showVehicleLoading('done', 'Vehicle Connected & Ready', 'Platform detected and live coding synchronized.');
      await new Promise(r => setTimeout(r, 350));

      // 4. Prompt registration only for real hardware vehicles (avoid popping modal over automated sim startup)
      if (!this.isSimulated && !this.getVehicleReg(this.vin)) {
        setTimeout(() => this.openEditRegModal(this.vin), 400);
      }

      // 5. Background quick DTC check on selected module under bus lock
      try {
        const activeMod = this.currentSchema.module_address || '0x09';
        const dtcs = await this.withBusLock(() => this.udsClient.readModuleDTCs(activeMod));
        this.updateCockpitDtcAlert(dtcs);
        if (!this.lastDtcScanResults) {
          this.lastDtcScanResults = {
            modules: [{
              address: activeMod,
              name: MODULE_ARBITRATION[activeMod]?.name || `Module ${activeMod}`,
              partNumber: ecuPartNo !== '--' ? ecuPartNo : 'Quick check',
              component: 'Selected module only',
              protocol: dtcs[0]?.protocol || 'UDS',
              dtcs
            }],
            totalDtcCount: dtcs.length,
            scannedCount: 1,
            timestamp: new Date().toISOString()
          };
          this.renderDtcsList(this.lastDtcScanResults);
        }
      } catch (dtcErr) {
        console.warn('Auto DTC check error:', dtcErr);
      }
    } catch (err) {
      console.warn('Post-connect setup fallback:', err);
    } finally {
      this.hideVehicleLoading();
    }
  }

  _updateNavDtcBadge(count) {
    const badge = document.getElementById('nav-dtc-badge');
    if (!badge) return;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  updateCockpitDtcAlert(dtcs) {
    const alertCard = document.getElementById('cockpit-dtc-alert');
    const titleEl = document.getElementById('cockpit-dtc-title');
    const descEl = document.getElementById('cockpit-dtc-desc');
    const count = Array.isArray(dtcs) ? dtcs.length : 0;
    this._updateNavDtcBadge(count);

    if (!alertCard) return;
    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);
    if (isConnected && count > 0) {
      alertCard.style.display = 'flex';
      if (titleEl) {
        titleEl.textContent = `${count} Diagnostic Trouble Code${count > 1 ? 's' : ''} Detected`;
      }
      if (descEl) {
        const preview = dtcs.slice(0, 6).map(d => d.code).join(', ') + (count > 6 ? ` + ${count - 6} more` : '');
        descEl.textContent = `Stored in vehicle memory: ${preview}.`;
      }
    } else {
      alertCard.style.display = 'none';
    }
  }

  updateVehicleSpecsDisplay(specs) {
    const decoded = decodeVin(specs.vin);

    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    set('info-vehicle-vin', specs.vin || '--');
    set('info-ecu-part', specs.ecuPartNo || '--');
    set('info-ecu-hw', specs.ecuHwNo || '--');
    set('info-ecu-sw', specs.ecuSwVer || '--');
    set('info-ecu-serial', specs.ecuSerial || '--');

    if (decoded) {
      set('info-vehicle-model', decoded.fullModelString || decoded.model || '--');
      set('info-vehicle-serial', decoded.serial || '--');
      set('info-vehicle-plant', decoded.plant || '--');
    } else {
      set('info-vehicle-model', this.currentSchema?.platform ? `VAG (${this.currentSchema.platform})` : 'Connected VAG Vehicle');
      set('info-vehicle-serial', '--');
      set('info-vehicle-plant', '--');
    }

    const elBadge = document.getElementById('vehicle-detected-badge');
    if (elBadge) {
      elBadge.textContent = this.isSimulated ? 'Virtual UDS Bus' : 'Live UDS';
      elBadge.className = `pill ${this.isSimulated ? 'pill-info' : 'pill-ok'}`;
    }
  }

  clearVehicleSpecsDisplay() {
    [
      'info-vehicle-model', 'info-vehicle-vin', 'info-vehicle-serial', 'info-vehicle-plant',
      'info-ecu-part', 'info-ecu-hw', 'info-ecu-sw', 'info-ecu-serial'
    ].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '--';
    });
    const elBadge = document.getElementById('vehicle-detected-badge');
    if (elBadge) {
      elBadge.textContent = 'Offline';
      elBadge.className = 'pill pill-neutral';
    }
  }

  _extractVinFromBytes(rawBytes) {
    if (!rawBytes || rawBytes.length === 0) return null;
    let bytes = rawBytes;
    if (bytes.length >= 20 && bytes[0] === 0x62 && bytes[1] === 0xF1 && bytes[2] === 0x90) {
      bytes = bytes.subarray(3);
    } else if (bytes.length >= 18 && bytes[0] === 0x5A) {
      bytes = bytes.subarray(1);
    }
    const str = bytesToAscii(bytes);
    const match = str.match(/[A-HJ-NPR-Z0-9]{17}/i);
    return match ? match[0].toUpperCase() : null;
  }

  _extractVinFromResponse(resp) {
    if (!resp) return null;
    const clean = resp.replace(/>/g, ' ').toUpperCase();

    const udsMatch = clean.match(/62\s*F1\s*90\s*([0-9A-F\s]{34,})/i);
    if (udsMatch) {
      const hexBytes = udsMatch[1].replace(/[^0-9A-F]/gi, '');
      let ascii = '';
      for (let i = 0; i + 1 < hexBytes.length && ascii.length < 17; i += 2) {
        const code = parseInt(hexBytes.substr(i, 2), 16);
        if (code >= 32 && code <= 126) ascii += String.fromCharCode(code);
      }
      const vinMatch = ascii.match(/[A-HJ-NPR-Z0-9]{17}/i);
      if (vinMatch) return vinMatch[0].toUpperCase();
    }

    const lines = clean.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
    let mode09Payload = '';
    let foundMode09 = false;
    for (const line of lines) {
      const noPrefix = line.replace(/^[0-9A-F]+:\s*/i, '').trim();
      const tokens = noPrefix.split(/\s+/).filter(t => /^[0-9A-F]{2}$/i.test(t));
      if (tokens.length === 0) continue;
      if (tokens[0] === '49' && tokens[1] === '02' && tokens.length >= 3) {
        foundMode09 = true;
        for (let k = 3; k < tokens.length; k++) mode09Payload += tokens[k];
      } else if (foundMode09) {
        for (const tok of tokens) mode09Payload += tok;
      }
    }
    if (mode09Payload.length >= 34) {
      let ascii = '';
      for (let i = 0; i + 1 < mode09Payload.length; i += 2) {
        const code = parseInt(mode09Payload.substr(i, 2), 16);
        if (code >= 32 && code <= 126) ascii += String.fromCharCode(code);
      }
      const match = ascii.match(/[A-HJ-NPR-Z0-9]{17}/i);
      if (match) return match[0].toUpperCase();
    }

    const allTokens = clean.split(/\s+/).filter(t => /^[0-9A-F]{2}$/i.test(t));
    let streamPayload = '';
    let i = 0;
    while (i < allTokens.length) {
      if (allTokens[i] === '49' && allTokens[i + 1] === '02' && i + 2 < allTokens.length) {
        i += 3;
        while (i < allTokens.length && !(allTokens[i] === '49' && allTokens[i + 1] === '02')) {
          streamPayload += allTokens[i];
          i++;
        }
      } else {
        i++;
      }
    }
    if (streamPayload.length >= 34) {
      let ascii = '';
      for (let j = 0; j + 1 < streamPayload.length; j += 2) {
        const code = parseInt(streamPayload.substr(j, 2), 16);
        if (code >= 32 && code <= 126) ascii += String.fromCharCode(code);
      }
      const match = ascii.match(/[A-HJ-NPR-Z0-9]{17}/i);
      if (match) return match[0].toUpperCase();
    }

    let generalAscii = '';
    for (const tok of allTokens) {
      const code = parseInt(tok, 16);
      generalAscii += (code >= 32 && code <= 126) ? String.fromCharCode(code) : ' ';
    }
    const generalMatch = generalAscii.match(/[A-HJ-NPR-Z0-9]{17}/i);
    return generalMatch ? generalMatch[0].toUpperCase() : null;
  }

  // --- Feature Confirmation Modal ---
  setupFeatureConfirmationModal() {
    document.getElementById('btn-feat-confirm-cancel')?.addEventListener('click', () => {
      this.closeModal('modal-feature-confirm');
    });

    document.getElementById('btn-feat-confirm-proceed')?.addEventListener('click', () => {
      const pending = this._pendingFeatConfirm;
      this._pendingFeatConfirm = null;
      this.closeModal('modal-feature-confirm');
      if (pending?.onProceed) pending.onProceed();
    });
  }

  confirmFeatureToggle({ feature, targetState, origState, onProceed, onCancel }) {
    const modal = document.getElementById('modal-feature-confirm');
    if (!modal) {
      onProceed();
      return;
    }

    this._pendingFeatConfirm = { onProceed, onCancel };

    document.getElementById('confirm-feat-name').textContent = feature.name;
    document.getElementById('confirm-feat-orig').textContent = origState ? 'Enabled (ON)' : 'Disabled (OFF)';
    document.getElementById('confirm-feat-new').textContent = targetState ? 'Enabled (ON)' : 'Disabled (OFF)';
    document.getElementById('confirm-feat-loc').textContent =
      `Byte ${feature.byte}, Bit ${feature.bit} (Module ${this.currentSchema.module_address || '0x09'})`;

    const verifyText = document.getElementById('confirm-feat-verify-text');
    if (verifyText) {
      const v = featureVerification(feature);
      verifyText.textContent = v.verified
        ? `Verified: ${v.label}.`
        : 'Unverified coordinate: not yet confirmed on a physical vehicle by this project. Keep an exported backup before writing.';
    }

    const regBox = document.getElementById('confirm-feat-regulatory-box');
    const regText = document.getElementById('confirm-feat-regulatory-text');
    if (regBox && regText) {
      if (isRegulatedFeature(feature)) {
        regBox.style.display = 'block';
        regText.textContent = LIGHTING_REGULATION_NOTICE;
      } else {
        regBox.style.display = 'none';
      }
    }

    const prereqBox = document.getElementById('confirm-feat-prereq-box');
    const prereqText = document.getElementById('confirm-feat-prereq-text');
    if (prereqBox && prereqText) {
      if (feature.prerequisites) {
        prereqBox.style.display = 'block';
        prereqText.textContent = `${feature.prerequisites} Enabling without factory hardware may store fault codes or have no effect.`;
      } else {
        prereqBox.style.display = 'none';
      }
    }

    this.openModal('modal-feature-confirm');
  }

  checkPlatformCompatibility() {
    const banner = document.getElementById('coding-platform-mismatch-banner');
    const textEl = document.getElementById('coding-platform-mismatch-text');
    const autoSwitchBtn = document.getElementById('btn-auto-switch-schema');
    if (!banner || !textEl) return;

    if (!this.detectedPlatform) {
      banner.style.display = 'none';
      return;
    }

    let recommendedSchemaKey = null;
    if (this.detectedPlatform === 'PQ25') recommendedSchemaKey = 'pq25_bcm_0x09';
    else if (this.detectedPlatform === 'PQ35' || this.detectedPlatform === 'PQ46') recommendedSchemaKey = 'pq35_bcm_0x09';
    else if (this.detectedPlatform.startsWith('MQB')) recommendedSchemaKey = 'mqb_bcm_0x09';

    const currentPlatform = this.currentSchema.platform || 'Unknown';
    const normPlat = this.detectedPlatform.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isMismatch = recommendedSchemaKey && this.selectedSchemaKey !== recommendedSchemaKey && !this.selectedSchemaKey.startsWith(normPlat);

    if (isMismatch) {
      const recSchema = BUNDLED_SCHEMAS[recommendedSchemaKey];
      banner.style.display = 'flex';
      textEl.textContent = `Connected vehicle is ${this.detectedModel || 'VAG'} (${this.detectedPlatform}), while active schema is ${currentPlatform}. Bit positions will not match.`;
      if (autoSwitchBtn) {
        autoSwitchBtn.textContent = `Switch to ${recSchema ? recSchema.platform : this.detectedPlatform}`;
        autoSwitchBtn.onclick = () => {
          const prevMod = this.currentSchema?.module_address;
          const prevKey = this.selectedSchemaKey;
          this.selectedSchemaKey = recommendedSchemaKey;
          this.currentSchema = BUNDLED_SCHEMAS[this.selectedSchemaKey];
          if (this.currentSchema.module_address !== prevMod || this.selectedSchemaKey !== prevKey) {
            this.hasCapturedBaseline = false;
            this.baselineModule = null;
          }
          const sel = document.getElementById('schema-select');
          if (sel) sel.value = this.selectedSchemaKey;
          this.checkPlatformCompatibility();
          this.renderFeatureList();
          this.renderByteGrid();
          this.renderBitSwitches();
          this.showToast(`Switched schema to ${this.currentSchema.platform}. Read live coding before writing.`);
        };
      }
    } else {
      banner.style.display = 'none';
    }
  }

  openBleHelpModal() {
    this.openModal('modal-ble-help');
  }

  closeBleHelpModal() {
    this.closeModal('modal-ble-help');
  }

  // --- Ignition Monitoring ---
  setupIgnitionHandlers() {
    ['btn-recheck-ignition', 'btn-recheck-ignition-coding', 'btn-recheck-ignition-dtcs'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', async () => {
        const orig = btn.textContent;
        btn.textContent = 'Checking...';
        btn.disabled = true;
        try {
          await this.checkIgnitionState();
        } finally {
          btn.textContent = orig;
          btn.disabled = false;
        }
      });
    });
  }

  startIgnitionPolling() {
    this.stopIgnitionPolling();
    this._ignitionPollTimer = setInterval(async () => {
      if (this.bleTransport && this.bleTransport.isConnected && !this.isBusBusy && !this._busLock) {
        await this.checkIgnitionState(true);
      }
    }, 3500);
  }

  stopIgnitionPolling() {
    if (this._ignitionPollTimer) {
      clearInterval(this._ignitionPollTimer);
      this._ignitionPollTimer = null;
    }
  }

  async checkIgnitionState(suppressUi = false) {
    if (this.isSimulated || !this.bleTransport || !this.bleTransport.isConnected) {
      return await this._checkIgnitionUnlocked(suppressUi);
    }
    return await this.withBusLock(() => this._checkIgnitionUnlocked(suppressUi));
  }

  async _checkIgnitionUnlocked() {
    if (!this.bleTransport || !this.bleTransport.isConnected) {
      this.ignitionState = 'disconnected';
      this.batteryVoltage = null;
      this.updateIgnitionUI();
      return 'disconnected';
    }

    if (this.isSimulated) {
      const sim = this.bleTransport;
      this.batteryVoltage = sim.batteryVoltage || 12.4;
      if (sim.ignitionOn === false) {
        this.ignitionState = 'off';
      } else {
        this.ignitionState = sim.engineRunning ? 'running' : 'on';
      }
      this.updateIgnitionUI();
      return this.ignitionState;
    }

    const wasOff = this.ignitionState === 'off';

    try {
      try {
        const vResp = await this.bleTransport.sendCommand('ATRV', 1200);
        const vMatch = (vResp || '').match(/(\d+\.?\d*)\s*V/i);
        if (vMatch) this.batteryVoltage = parseFloat(vMatch[1]);
      } catch (_) {}

      if (this.bleTransport.setFilter) await this.bleTransport.setFilter('7E8');
      await this.bleTransport.setHeader('7DF');
      const rpmResp = await this.bleTransport.sendCommand('01 0C', 2000);
      const clean = (rpmResp || '').toUpperCase();

      if (clean.includes('41 0C') || clean.includes('410C')) {
        const tokens = clean.replace(/41\s*0C/g, '410C').split(/\s+/);
        let rpm = 0;
        for (let i = 0; i < tokens.length; i++) {
          if (tokens[i].startsWith('410C') && tokens[i].length >= 8) {
            rpm = parseInt(tokens[i].substring(4, 8), 16) / 4;
            break;
          } else if (tokens[i] === '410C' && i + 2 < tokens.length) {
            rpm = ((parseInt(tokens[i + 1], 16) * 256) + parseInt(tokens[i + 2], 16)) / 4;
            break;
          }
        }
        this.ignitionState = rpm > 300 ? 'running' : 'on';

        if (wasOff && this.ignitionState === 'on') {
          this.showToast('Ignition ON detected: ECUs are active.');
          if (!this.hasCapturedBaseline) {
            this.readLiveCodingFromVehicle(true).catch(() => {});
          }
        }
      } else {
        this.ignitionState = 'off';
      }
    } catch (_) {
      this.ignitionState = 'off';
    }

    this.updateIgnitionUI();
    return this.ignitionState;
  }

  updateIgnitionUI() {
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const bannerIgnitionOff = document.getElementById('banner-ignition-off');
    const codingIgnitionNotice = document.getElementById('coding-ignition-notice');
    const dtcsIgnitionNotice = document.getElementById('dtcs-ignition-notice');
    const applyHexBtn = document.getElementById('btn-apply-hex');
    const clearDtcsBtn = document.getElementById('btn-clear-dtcs');

    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);
    if (!isConnected) {
      if (bannerIgnitionOff) bannerIgnitionOff.style.display = 'none';
      if (codingIgnitionNotice) codingIgnitionNotice.style.display = 'none';
      if (dtcsIgnitionNotice) dtcsIgnitionNotice.style.display = 'none';
      return;
    }

    const vStr = this.batteryVoltage ? `${this.batteryVoltage.toFixed(1)}V · ` : '';
    const simTag = this.isSimulated ? 'Sim · ' : '';

    if (this.ignitionState === 'off') {
      if (statusDot) statusDot.className = 'dot dot-ignition-off';
      if (statusText) statusText.textContent = `${simTag}${vStr}Ign OFF`;
      if (bannerIgnitionOff) bannerIgnitionOff.style.display = 'flex';
      if (codingIgnitionNotice) codingIgnitionNotice.style.display = 'flex';
      if (dtcsIgnitionNotice) dtcsIgnitionNotice.style.display = 'flex';
      if (applyHexBtn) applyHexBtn.disabled = true;
      if (clearDtcsBtn) clearDtcsBtn.disabled = true;
    } else if (this.ignitionState === 'running') {
      if (statusDot) statusDot.className = this.isSimulated ? 'dot sim' : 'dot connected';
      if (statusText) statusText.textContent = `${simTag}${vStr}Running`;
      if (bannerIgnitionOff) bannerIgnitionOff.style.display = 'none';
      if (codingIgnitionNotice) codingIgnitionNotice.style.display = 'none';
      if (dtcsIgnitionNotice) dtcsIgnitionNotice.style.display = 'none';
      if (applyHexBtn) applyHexBtn.disabled = true;
      if (clearDtcsBtn) clearDtcsBtn.disabled = false;
    } else {
      if (statusDot) statusDot.className = this.isSimulated ? 'dot sim' : 'dot connected';
      if (statusText) statusText.textContent = `${simTag}${vStr}Ign ON`;
      if (bannerIgnitionOff) bannerIgnitionOff.style.display = 'none';
      if (codingIgnitionNotice) codingIgnitionNotice.style.display = 'none';
      if (dtcsIgnitionNotice) dtcsIgnitionNotice.style.display = 'none';
      if (applyHexBtn) applyHexBtn.disabled = !this.isWritable;
      if (clearDtcsBtn) clearDtcsBtn.disabled = false;
    }

    this.renderFeatureList();
    this.renderBitSwitches();
  }

  updateConnectionStatus(connected) {
    const bleBtn = document.getElementById('btn-ble-connect');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');

    const notices = [
      'cockpit-ble-notice',
      'coding-ble-notice',
      'matrix-ble-notice',
      'service-ble-notice',
      'dtcs-ble-notice'
    ];
    notices.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = connected ? 'none' : 'flex';
    });

    const scanBtn = document.getElementById('btn-scan-dtcs');
    const quickScanBtn = document.getElementById('btn-quick-scan-dtcs');
    const clearBtn = document.getElementById('btn-clear-dtcs');
    const exportBtn = document.getElementById('btn-export-dtcs');
    const applyHexBtn = document.getElementById('btn-apply-hex');
    const resetHexBtn = document.getElementById('btn-reset-hex');
    const rawHexInput = document.getElementById('raw-hex-input');

    if (connected) {
      bleBtn?.classList.add('connected');
      this._setConnectBtnLabel(this.isSimulated ? 'Stop Sim' : 'Disconnect');
      if (statusDot) statusDot.className = this.isSimulated ? 'dot sim' : 'dot connected';
      if (statusText) {
        if (this.isSimulated) {
          const prof = SIM_PROFILES[this.simProfileId] || {};
          statusText.textContent = `Sim · ${prof.platform || 'VAG'}`;
        } else {
          statusText.textContent = this.bleTransport.device?.name || 'Connected';
        }
      }
      if (scanBtn) scanBtn.disabled = false;
      if (quickScanBtn) quickScanBtn.disabled = false;
      if (clearBtn) clearBtn.disabled = false;
      if (exportBtn) exportBtn.disabled = false;
      if (applyHexBtn) applyHexBtn.disabled = !this.isWritable;
      if (resetHexBtn) resetHexBtn.disabled = false;
      if (rawHexInput) rawHexInput.readOnly = false;
    } else {
      bleBtn?.classList.remove('connected');
      this._setConnectBtnLabel('Connect');
      if (statusDot) statusDot.className = 'dot';
      if (statusText) statusText.textContent = 'Offline';
      this.updateNoticeBanner();

      if (scanBtn) scanBtn.disabled = false;
      if (quickScanBtn) quickScanBtn.disabled = false;
      if (clearBtn) clearBtn.disabled = false;
      if (exportBtn) exportBtn.disabled = false;
      if (applyHexBtn) applyHexBtn.disabled = true;
      if (resetHexBtn) resetHexBtn.disabled = true;
      if (rawHexInput) rawHexInput.readOnly = true;

      this.renderTelemetry({});
      this.clearVehicleSpecsDisplay();
      this.stopIgnitionPolling();
      this.hasCapturedBaseline = false;
      this.baselineModule = null;
      this.ignitionState = 'disconnected';
      this.batteryVoltage = null;
      this.updateIgnitionUI();
    }

    this._syncSimQuickBar();
    this.renderFeatureList();
    this.renderBitSwitches();
    this.renderBackupsList();
  }

  // --- Screen Wake Lock ---
  setupWakeLock() {
    const wakeBtn = document.getElementById('btn-wake-lock');
    if (!wakeBtn) return;

    wakeBtn.addEventListener('click', async () => {
      if (!('wakeLock' in navigator)) {
        this.showToast('Screen Wake Lock is not supported in this browser.', 'warning');
        return;
      }

      if (this.wakeLock !== null) {
        await this.wakeLock.release();
        this.wakeLock = null;
        wakeBtn.classList.remove('active');
        wakeBtn.setAttribute('aria-pressed', 'false');
        this.showToast('Screen wake lock released.');
      } else {
        try {
          this.wakeLock = await navigator.wakeLock.request('screen');
          wakeBtn.classList.add('active');
          wakeBtn.setAttribute('aria-pressed', 'true');
          this.showToast('Screen wake lock enabled.');
          this.wakeLock.addEventListener('release', () => {
            this.wakeLock = null;
            wakeBtn.classList.remove('active');
            wakeBtn.setAttribute('aria-pressed', 'false');
          });
        } catch (err) {
          console.warn('Wake Lock request failed:', err);
        }
      }
    });
  }

  vibrate(pattern) {
    if ('vibrate' in navigator) {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  // --- Precision Automotive SVG Tachometer (viewBox 0 0 260 220) ---
  setupGauges() {
    const svg = document.getElementById('tachometer-svg');
    if (!svg) return;
    svg.innerHTML = '';

    const cx = 130;
    const cy = 124;
    const r = 96;
    const isLight = this.theme === 'light';
    const trackStroke = isLight ? '#d8e0ec' : '#182030';
    const tickMajor = isLight ? '#64748b' : '#52627a';
    const tickMinor = isLight ? '#94a3b8' : '#2a3548';
    const labelColor = isLight ? '#475569' : '#8b9ab2';

    const ns = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}) => {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      return node;
    };

    const defs = el('defs');
    defs.innerHTML = `
      <linearGradient id="rpm-gradient" gradientUnits="userSpaceOnUse" x1="34" y1="192" x2="226" y2="192">
        <stop offset="0%" stop-color="#0284c7" />
        <stop offset="52%" stop-color="#38bdf8" />
        <stop offset="80%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#ef4444" />
      </linearGradient>
    `;
    svg.appendChild(defs);

    // Subtle outer hairline bezel
    svg.appendChild(el('path', {
      d: this.describeArc(cx, cy, r + 10, 135, 405),
      fill: 'none',
      stroke: trackStroke,
      'stroke-width': 1.5,
      opacity: 0.75
    }));

    // Main track arc (135° to 405° = 270°)
    svg.appendChild(el('path', {
      d: this.describeArc(cx, cy, r, 135, 405),
      fill: 'none',
      stroke: trackStroke,
      'stroke-width': 13,
      'stroke-linecap': 'round'
    }));

    // Redline warning zone (5000–6000 RPM: 360° to 405°)
    svg.appendChild(el('path', {
      d: this.describeArc(cx, cy, r, 360, 405),
      fill: 'none',
      stroke: 'rgba(239, 68, 68, 0.28)',
      'stroke-width': 13,
      'stroke-linecap': 'round'
    }));

    // Active RPM arc
    svg.appendChild(el('path', {
      id: 'rpm-arc-path',
      d: this.describeArc(cx, cy, r, 135, 135.2),
      fill: 'none',
      stroke: 'url(#rpm-gradient)',
      'stroke-width': 13,
      'stroke-linecap': 'round'
    }));

    // Minor and Major ticks + RPM x1000 labels
    for (let rpm = 0; rpm <= 6000; rpm += 250) {
      const isMajor = rpm % 1000 === 0;
      const angle = 135 + (rpm / 6000) * 270;
      const rad = (angle * Math.PI) / 180;
      const innerR = isMajor ? r - 20 : r - 15;
      const outerR = r - 10;

      svg.appendChild(el('line', {
        x1: (cx + outerR * Math.cos(rad)).toFixed(2),
        y1: (cy + outerR * Math.sin(rad)).toFixed(2),
        x2: (cx + innerR * Math.cos(rad)).toFixed(2),
        y2: (cy + innerR * Math.sin(rad)).toFixed(2),
        stroke: rpm >= 5000 ? '#ef4444' : (isMajor ? tickMajor : tickMinor),
        'stroke-width': isMajor ? 2 : 1.1
      }));

      if (isMajor) {
        const lblR = r - 31;
        const txt = el('text', {
          x: (cx + lblR * Math.cos(rad)).toFixed(1),
          y: (cy + lblR * Math.sin(rad) + 3.5).toFixed(1),
          'text-anchor': 'middle',
          fill: rpm >= 5000 ? '#ef4444' : labelColor,
          'font-size': '10.5',
          'font-weight': '700',
          'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
        });
        txt.textContent = String(rpm / 1000);
        svg.appendChild(txt);
      }
    }

    // Wire peak reset button once
    const resetPeaksBtn = document.getElementById('btn-reset-peaks');
    if (resetPeaksBtn && !resetPeaksBtn.dataset.bound) {
      resetPeaksBtn.dataset.bound = '1';
      resetPeaksBtn.addEventListener('click', () => {
        this.sessionPeaks = { rpm: null, speedKmh: null, boostBar: null };
        this.telemetryEngine.resetPeaks?.();
        this._renderPeakHold();
        this.showToast('Session peak markers reset.');
      });
    }
  }

  _updateTachArc(rpm) {
    const arcPath = document.getElementById('rpm-arc-path');
    if (!arcPath) return;
    const clamped = Math.max(0, Math.min(6000, Number(rpm) || 0));
    const startAngle = 135;
    const currentAngle = startAngle + (clamped / 6000) * 270;
    arcPath.setAttribute('d', this.describeArc(130, 124, 96, startAngle, Math.max(startAngle + 0.2, currentAngle)));
  }

  _renderPeakHold() {
    const pRpm = document.getElementById('peak-rpm-val');
    const pSpd = document.getElementById('peak-speed-val');
    const pBoost = document.getElementById('peak-boost-val');

    if (pRpm) {
      pRpm.textContent = this.sessionPeaks.rpm != null ? `${Math.round(this.sessionPeaks.rpm)}` : '--';
    }
    if (pSpd) {
      if (this.sessionPeaks.speedKmh != null) {
        const val = this.unit === 'mph'
          ? Math.round(this.sessionPeaks.speedKmh * 0.621371)
          : Math.round(this.sessionPeaks.speedKmh);
        pSpd.textContent = `${val} ${this.unit === 'mph' ? 'mph' : 'km/h'}`;
      } else {
        pSpd.textContent = '--';
      }
    }
    if (pBoost) {
      pBoost.textContent = this.sessionPeaks.boostBar != null ? `${this.sessionPeaks.boostBar.toFixed(2)} b` : '--';
    }
  }

  polarToCartesian(centerX, centerY, radius, angleInDegrees) {
    const rad = (angleInDegrees * Math.PI) / 180.0;
    return {
      x: centerX + radius * Math.cos(rad),
      y: centerY + radius * Math.sin(rad)
    };
  }

  describeArc(x, y, radius, startAngle, endAngle) {
    const start = this.polarToCartesian(x, y, radius, startAngle);
    const end = this.polarToCartesian(x, y, radius, endAngle);
    const largeArcFlag = (endAngle - startAngle) > 180 ? '1' : '0';
    return [
      'M', start.x.toFixed(2), start.y.toFixed(2),
      'A', radius, radius, 0, largeArcFlag, 1, end.x.toFixed(2), end.y.toFixed(2)
    ].join(' ');
  }

  renderTelemetry(data = {}) {
    // Track peaks even when called directly with synthetic snapshots
    if (data.engine_rpm != null && (this.sessionPeaks.rpm == null || data.engine_rpm > this.sessionPeaks.rpm)) {
      this.sessionPeaks.rpm = data.engine_rpm;
    }
    if (data.vehicle_speed_kmh != null && (this.sessionPeaks.speedKmh == null || data.vehicle_speed_kmh > this.sessionPeaks.speedKmh)) {
      this.sessionPeaks.speedKmh = data.vehicle_speed_kmh;
    }
    if (data.boost_pressure_bar != null && (this.sessionPeaks.boostBar == null || data.boost_pressure_bar > this.sessionPeaks.boostBar)) {
      this.sessionPeaks.boostBar = data.boost_pressure_bar;
    }
    this._renderPeakHold();

    // 1. Speed
    const speedEl = document.getElementById('gauge-speed-val');
    if (speedEl) {
      if (data.vehicle_speed_kmh != null) {
        const speedVal = this.unit === 'mph'
          ? Math.round(data.vehicle_speed_kmh * 0.621371)
          : Math.round(data.vehicle_speed_kmh);
        speedEl.textContent = String(speedVal);
      } else {
        speedEl.textContent = '0';
      }
    }

    // 2. RPM & Arc
    const rpmEl = document.getElementById('gauge-rpm-val');
    const rpm = data.engine_rpm != null ? Math.max(0, Math.min(6000, data.engine_rpm)) : 0;
    this._lastRpm = rpm;
    if (rpmEl) {
      rpmEl.textContent = `${Math.round(rpm)} RPM`;
      if (rpm >= 5000) {
        rpmEl.style.color = 'var(--danger-bright)';
        if (Date.now() - this.lastVibrateTime > 1500) {
          this.vibrate([80, 40, 80]);
          this.lastVibrateTime = Date.now();
        }
      } else {
        rpmEl.style.color = '';
      }
    }
    this._updateTachArc(rpm);

    // 3. Gear Badge
    const gearEl = document.getElementById('gauge-gear-val');
    if (gearEl) gearEl.textContent = data.engaged_gear || data.gear || '--';

    // 4. Boost Pressure
    const boostValEl = document.getElementById('metric-boost-val');
    const boostBarEl = document.getElementById('progress-boost');
    if (boostValEl) {
      boostValEl.textContent = data.boost_pressure_bar != null ? `${data.boost_pressure_bar.toFixed(2)} bar` : '-- bar';
    }
    if (boostBarEl) {
      const pct = data.boost_pressure_bar != null ? Math.min(100, Math.max(0, (data.boost_pressure_bar / 2.0) * 100)) : 0;
      boostBarEl.style.width = `${pct}%`;
    }

    // 5. Throttle
    const throttleEl = document.getElementById('metric-throttle-val');
    const throttleBar = document.getElementById('progress-throttle');
    if (throttleEl) {
      throttleEl.textContent = data.throttle_position_pct != null ? `${Math.round(data.throttle_position_pct)} %` : '-- %';
    }
    if (throttleBar) {
      const pct = data.throttle_position_pct != null ? Math.min(100, Math.max(0, data.throttle_position_pct)) : 0;
      throttleBar.style.width = `${pct}%`;
    }

    // 6. Dynamics & Fuel Trims
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setText('metric-load-val', data.engine_load_pct != null ? `${Math.round(data.engine_load_pct)} %` : '-- %');
    setText('metric-timing-val', data.timing_advance_deg != null ? `${data.timing_advance_deg.toFixed(1)} °` : '-- °');
    setText('metric-stft-val', data.stft_b1_pct != null ? `${data.stft_b1_pct >= 0 ? '+' : ''}${data.stft_b1_pct.toFixed(1)} %` : '-- %');
    setText('metric-ltft-val', data.ltft_b1_pct != null ? `${data.ltft_b1_pct >= 0 ? '+' : ''}${data.ltft_b1_pct.toFixed(1)} %` : '-- %');
    setText('metric-voltage-val', data.battery_voltage != null ? `${data.battery_voltage.toFixed(1)} V` : '-- V');
    const baroVal = data.baro_pressure_kpa ?? data.barometric_kpa;
    setText('metric-baro-val', baroVal != null ? `${Math.round(baroVal)} kPa` : '-- kPa');

    // 7. Thermal & DPF
    const coolantValEl = document.getElementById('metric-coolant-val');
    const coolantBarEl = document.getElementById('progress-coolant');
    if (coolantValEl) {
      coolantValEl.textContent = data.coolant_temp_c != null ? `${Math.round(data.coolant_temp_c)} °C` : '-- °C';
    }
    if (coolantBarEl) {
      const pct = data.coolant_temp_c != null ? Math.min(100, Math.max(0, ((data.coolant_temp_c - 40) / 80) * 100)) : 0;
      coolantBarEl.style.width = `${pct}%`;
    }
    setText('metric-oil-val', data.oil_temp_c != null ? `${Math.round(data.oil_temp_c)} °C` : '-- °C');
    setText('metric-iat-val', data.intake_air_temp_c != null ? `${Math.round(data.intake_air_temp_c)} °C` : '-- °C');
    const egtVal = data.exhaust_gas_temp_c !== undefined ? data.exhaust_gas_temp_c : data.egt_c;
    setText('metric-egt-val', egtVal != null ? `${Math.round(egtVal)} °C` : '-- °C');
    setText('metric-ambient-val', data.ambient_temp_c != null ? `${Math.round(data.ambient_temp_c)} °C` : '-- °C');

    const sootValEl = document.getElementById('metric-soot-val');
    const sootBarEl = document.getElementById('progress-soot');
    if (sootValEl) {
      sootValEl.textContent = data.dpf_soot_load_g != null ? `${data.dpf_soot_load_g.toFixed(1)} g` : '-- g';
    }
    if (sootBarEl) {
      const pct = data.dpf_soot_load_g != null ? Math.min(100, Math.max(0, (data.dpf_soot_load_g / 45.0) * 100)) : 0;
      sootBarEl.style.width = `${pct}%`;
    }
    setText('metric-soot-meas-val', data.dpf_soot_measured_g != null ? `${data.dpf_soot_measured_g.toFixed(1)} g` : '-- g');
    setText('metric-ash-val', data.dpf_ash_mass_g != null ? `${data.dpf_ash_mass_g.toFixed(1)} g` : '-- g');
    setText('metric-rail-val', data.fuel_rail_pressure_bar != null ? `${Math.round(data.fuel_rail_pressure_bar)} bar` : '-- bar');

    // 8. Fuel Economy & Flow
    const isUK = this.fuelEconomyUnit !== 'mpg_us';
    const instantMpg = isUK ? data.instant_mpg_uk : data.instant_mpg_us;
    const mpgUnit = isUK ? 'MPG' : 'MPG US';

    setText('val-cockpit-mpg', instantMpg != null && instantMpg > 0 ? `${instantMpg.toFixed(1)} ${mpgUnit}` : `-- ${mpgUnit}`);
    setText('val-cockpit-l100', data.instant_l_per_100km != null && data.instant_l_per_100km > 0 ? `${data.instant_l_per_100km.toFixed(1)} L/100km` : '-- L/100km');
    setText('val-cockpit-fuel-rate', data.fuel_rate_l_per_h != null && data.fuel_rate_l_per_h > 0 ? `${data.fuel_rate_l_per_h.toFixed(2)} L/h` : '-- L/h');

    const subEl = document.getElementById('val-cockpit-fuel-sub');
    const statusEl = document.getElementById('lbl-fuel-status');
    const stateBadge = document.getElementById('fuel-state-badge');
    const spd = data.vehicle_speed_kmh;
    if (spd != null && spd > 3) {
      if (subEl) subEl.textContent = `Moving (${Math.round(spd)} km/h)`;
      if (statusEl) statusEl.textContent = 'Cruising';
      if (stateBadge) { stateBadge.textContent = 'Cruising'; stateBadge.className = 'pill pill-info'; }
    } else if (data.engine_rpm != null && data.engine_rpm > 400) {
      if (subEl) subEl.textContent = 'Stationary Idle';
      if (statusEl) statusEl.textContent = 'Idle Flow';
      if (stateBadge) { stateBadge.textContent = 'Idling'; stateBadge.className = 'pill pill-warn'; }
    } else {
      if (subEl) subEl.textContent = 'Engine Flow';
      if (statusEl) statusEl.textContent = 'Awaiting Telemetry';
      if (stateBadge) { stateBadge.textContent = 'Standby'; stateBadge.className = 'pill pill-neutral'; }
    }

    // 9. Scope waveform
    this.drawTelemetryChart(data);
  }

  renderHz(rateData) {
    const hzEl = document.getElementById('telemetry-hz');
    if (hzEl) {
      const hzVal = (rateData && typeof rateData === 'object') ? rateData.hz : rateData;
      hzEl.textContent = `${Number(hzVal || 0).toFixed(1)} Hz`;
    }
    const sampleEl = document.getElementById('telemetry-sample-count');
    if (sampleEl && rateData && typeof rateData === 'object' && rateData.recordedCount !== undefined) {
      sampleEl.textContent = `${rateData.recordedCount.toLocaleString()} samples`;
    }
  }

  // --- HiDPI Multi-Channel Telemetry Scope ---
  setupTelemetryGraphControls() {
    const btnRecord = document.getElementById('btn-record-telemetry');
    const btnClear = document.getElementById('btn-clear-telemetry');
    const btnExport = document.getElementById('btn-export-telemetry-csv');
    const badge = document.getElementById('telemetry-record-badge');
    const countEl = document.getElementById('telemetry-sample-count');
    const channelGroup = document.getElementById('scope-channel-toggles');

    if (channelGroup) {
      channelGroup.addEventListener('click', (e) => {
        const chip = e.target.closest('button[data-channel]');
        if (!chip) return;
        const ch = chip.getAttribute('data-channel');
        if (!ch || !(ch in this.scopeChannels)) return;
        this.scopeChannels[ch] = !this.scopeChannels[ch];
        chip.classList.toggle('active', this.scopeChannels[ch]);
        chip.setAttribute('aria-pressed', String(this.scopeChannels[ch]));
        this.drawTelemetryChart(null);
      });
    }

    btnRecord?.addEventListener('click', () => {
      if (this.telemetryEngine.isRecording) {
        this.telemetryEngine.stopRecording();
        btnRecord.textContent = 'Record';
        btnRecord.className = 'btn btn-sm btn-primary';
        if (badge) { badge.textContent = 'Paused'; badge.className = 'pill pill-warn'; }
        this.showToast('Telemetry recording paused.');
      } else {
        this.telemetryEngine.startRecording();
        btnRecord.textContent = 'Pause';
        btnRecord.className = 'btn btn-sm btn-danger';
        if (badge) { badge.textContent = 'REC'; badge.className = 'pill pill-danger'; }
        this.showToast('Recording live telemetry session.');
      }
    });

    btnClear?.addEventListener('click', () => {
      this.telemetryEngine.clearRecording();
      this.graphHistory = [];
      this.drawTelemetryChart(null);
      if (countEl) countEl.textContent = '0 samples';
      if (badge && !this.telemetryEngine.isRecording) {
        badge.textContent = 'Idle';
        badge.className = 'pill pill-neutral';
      }
      this.showToast('Telemetry buffer cleared.');
    });

    btnExport?.addEventListener('click', async () => {
      const csv = this.telemetryEngine.exportCsv();
      if (!csv) {
        await showAppDialog({
          title: 'No Recorded Samples',
          message: 'Tap Record first to capture live samples before exporting to CSV.',
          confirmText: 'OK'
        });
        return;
      }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeDate = new Date().toISOString().replace(/[:.]/g, '-');
      a.href = url;
      a.download = `vibesodb2_telemetry_${this.vin || 'session'}_${safeDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Telemetry CSV downloaded.');
    });
  }

  drawTelemetryChart(latestData) {
    const canvas = document.getElementById('telemetry-chart-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (latestData && (latestData.engine_rpm != null || latestData.vehicle_speed_kmh != null)) {
      this.graphHistory.push({
        rpm: latestData.engine_rpm || 0,
        speed: latestData.vehicle_speed_kmh || 0,
        boost: latestData.boost_pressure_bar || 0,
        throttle: latestData.throttle_position_pct || 0,
        coolant: latestData.coolant_temp_c || 0,
        egt: latestData.exhaust_gas_temp_c || latestData.egt_c || 0
      });
      if (this.graphHistory.length > 120) this.graphHistory.shift();
    }

    // HiDPI sizing
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 900;
    const cssH = canvas.clientHeight || 220;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Oscilloscope backdrop
    ctx.fillStyle = '#06080d';
    ctx.fillRect(0, 0, cssW, cssH);

    // Subtle graticule grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (cssH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cssW, y);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const x = (cssW / 8) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssH);
      ctx.stroke();
    }

    // Axis scale markers
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('100%', 6, 13);
    ctx.fillText('50%', 6, cssH / 2 - 4);
    ctx.fillText('0%', 6, cssH - 6);

    if (this.graphHistory.length < 2) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Awaiting live telemetry samples...', cssW / 2, cssH / 2 + 4);
      ctx.restore();
      return;
    }

    const dx = cssW / (Math.max(120, this.graphHistory.length) - 1);
    const padY = 12;
    const plotH = cssH - padY * 2;

    const drawSeries = (key, color, getVal, maxScale, fillArea = false) => {
      if (!this.scopeChannels[key]) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let lastX = 0;
      for (let i = 0; i < this.graphHistory.length; i++) {
        const val = getVal(this.graphHistory[i]);
        const norm = Math.min(1, Math.max(0, val / maxScale));
        const px = i * dx;
        const py = cssH - padY - norm * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
        lastX = px;
      }
      ctx.stroke();

      if (fillArea) {
        ctx.lineTo(lastX, cssH - padY);
        ctx.lineTo(0, cssH - padY);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, padY, 0, cssH - padY);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }
    };

    drawSeries('rpm', '#38bdf8', pt => pt.rpm, 6000, true);
    drawSeries('speed', '#10b981', pt => pt.speed, 200);
    drawSeries('boost', '#f59e0b', pt => pt.boost, 2.0);
    drawSeries('throttle', '#ec4899', pt => pt.throttle, 100);
    drawSeries('coolant', '#ef4444', pt => pt.coolant, 130);
    drawSeries('egt', '#a78bfa', pt => pt.egt, 900);

    ctx.restore();
  }

  // --- Read Live Long Coding ---
  async readLiveCodingFromVehicle(isAutoBaseline = false) {
    return await this.withBusLock(() => this._readLiveCodingUnlocked(isAutoBaseline));
  }

  async _readLiveCodingUnlocked(isAutoBaseline = false) {
    if (!this.bleTransport || !this.bleTransport.isConnected) {
      if (!isAutoBaseline) {
        await showAppDialog({
          title: 'Adapter Not Connected',
          message: 'Connect a Bluetooth OBD-II adapter or start the Vehicle Simulator first.',
          confirmText: 'OK'
        });
      }
      return false;
    }

    const targetMod = this.currentSchema.module_address || '0x09';
    if (!isAutoBaseline) {
      this.showToast(`Reading live Long Coding from module ${targetMod}...`);
    }

    try {
      await this.udsClient.setModuleAddress(targetMod);
      await this.udsClient.enterExtendedSession();

      const primaryDid = (this.currentSchema.coding_did || '0600').replace(/^0x/i, '');
      let liveCoding = null;
      try {
        const resBytes = await this.udsClient.readDataById(primaryDid);
        if (resBytes && resBytes.length >= 1) {
          liveCoding = resBytes;
        }
      } catch (de) {
        console.warn(`DID 0x${primaryDid} read error:`, de);
      }

      if (liveCoding && liveCoding.length >= 1) {
        this.baselineBytes = new Uint8Array(liveCoding);
        this.currentBytes = new Uint8Array(liveCoding);
        this.baselineHex = bytesToHexString(this.baselineBytes);

        const backup = await saveBackup({
          vin: this.vin || 'UNKNOWN',
          moduleAddress: targetMod,
          did: this.currentSchema.coding_did || '0x0600',
          featureName: isAutoBaseline
            ? 'Initial Connect Baseline Snapshot (Auto-Protected)'
            : `Live Vehicle Coding Read (${targetMod})`,
          rawHex: this.baselineHex,
          timestamp: new Date().toISOString()
        });

        this.hasCapturedBaseline = true;
        this.baselineModule = targetMod;
        this.renderBackupsList();
        this.renderByteGrid();
        this.renderBitSwitches();
        this.renderFeatureList();

        if (this.isAdaptationOnlyBaseline) {
          this.showToast(
            `Module ${targetMod} returned ${liveCoding.length} bytes of zeros (adaptation-only). Coding writes are locked.`,
            'warning',
            7000
          );
          return true;
        }

        const msg = isAutoBaseline
          ? `Baseline Snapshot #${backup.id} captured (${liveCoding.length}B).`
          : `Vehicle Long Coding read (${liveCoding.length}B) and snapshot saved.`;
        this.showToast(msg);
        return true;
      } else {
        if (!isAutoBaseline) {
          await showAppDialog({
            title: 'Long Coding Read Failed',
            message: 'Could not read Long Coding from the selected module. Confirm ignition is ON with engine OFF.',
            confirmText: 'OK'
          });
        }
        return false;
      }
    } catch (err) {
      console.error('Failed to read live coding:', err);
      if (!isAutoBaseline) {
        await showAppDialog({
          title: 'Long Coding Read Error',
          message: err.message || String(err),
          confirmText: 'OK'
        });
      }
      return false;
    }
  }

  // --- Feature Coding Tab ---
  setupFeatureCoding() {
    const readLiveCodingBtn = document.getElementById('btn-read-live-coding');
    readLiveCodingBtn?.addEventListener('click', async () => {
      readLiveCodingBtn.disabled = true;
      const orig = readLiveCodingBtn.textContent;
      readLiveCodingBtn.textContent = 'Reading ECU...';
      try {
        await this.readLiveCodingFromVehicle(false);
      } finally {
        readLiveCodingBtn.disabled = false;
        readLiveCodingBtn.textContent = orig;
      }
    });

    const schemaSelect = document.getElementById('schema-select');
    if (schemaSelect) {
      schemaSelect.innerHTML = '';
      Object.keys(BUNDLED_SCHEMAS).forEach(key => {
        const sch = BUNDLED_SCHEMAS[key];
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `[${sch.platform}] Address ${sch.module_address} · ${sch.features?.length || 0} settings`;
        if (key === this.selectedSchemaKey) opt.selected = true;
        schemaSelect.appendChild(opt);
      });

      schemaSelect.addEventListener('change', (e) => {
        const prevMod = this.currentSchema?.module_address;
        this.selectedSchemaKey = e.target.value;
        this.currentSchema = BUNDLED_SCHEMAS[this.selectedSchemaKey];
        if (this.currentSchema.module_address !== prevMod) {
          // Never allow a baseline captured from one module (e.g. BCM 0x09) to be written to another (e.g. Cluster 0x17).
          this.hasCapturedBaseline = false;
          this.baselineModule = null;
        }
        const reqLen = this.currentSchema.expected_byte_length || 30;
        if (!this.hasCapturedBaseline && this.currentBytes.length !== reqLen) {
          const newBuf = new Uint8Array(reqLen);
          newBuf.set(this.currentBytes.subarray(0, Math.min(this.currentBytes.length, reqLen)));
          this.currentBytes = newBuf;
        }
        this.checkPlatformCompatibility();
        this.renderFeatureList();
        this.renderByteGrid();
        this.renderBitSwitches();
      });
    }

    // Live feature search input
    document.getElementById('coding-search-input')?.addEventListener('input', (e) => {
      this.codingSearchText = e.target.value.toLowerCase().trim();
      this.renderFeatureList();
    });

    // Add Custom Setting Modal
    document.getElementById('btn-open-add-custom')?.addEventListener('click', () => {
      this.openModal('modal-add-custom-feature');
      setTimeout(() => document.getElementById('custom-feat-name')?.focus(), 60);
    });
    document.getElementById('btn-cancel-custom-feat')?.addEventListener('click', () => {
      this.closeModal('modal-add-custom-feature');
    });

    document.getElementById('form-add-custom-feature')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const name = (document.getElementById('custom-feat-name')?.value || '').trim();
      const byte = parseInt(document.getElementById('custom-feat-byte')?.value, 10);
      const bit = parseInt(document.getElementById('custom-feat-bit')?.value, 10);
      const category = (document.getElementById('custom-feat-category')?.value || '').trim() || 'Custom Settings';
      const description = (document.getElementById('custom-feat-desc')?.value || '').trim();

      if (!name || Number.isNaN(byte) || Number.isNaN(bit) || byte < 0 || byte > 29 || bit < 0 || bit > 7) {
        this.showToast('Enter a valid name, byte index (0–29), and bit index (0–7).', 'warning');
        return;
      }

      const newFeat = {
        id: `custom_${Date.now()}`,
        name,
        byte,
        bit,
        category,
        description,
        schemaKey: this.selectedSchemaKey,
        platform: this.currentSchema?.platform || 'VAG',
        module_address: this.currentSchema?.module_address || '0x09',
        isCustom: true
      };

      await saveCustomFeature(newFeat);
      if (this.currentSchema?.features) this.currentSchema.features.push(newFeat);

      this.renderFeatureList();
      this.renderByteGrid();
      this.renderBitSwitches();
      this.showToast(`Custom setting "${name}" (Byte ${byte}, Bit ${bit}) saved.`);
      this.closeModal('modal-add-custom-feature');
      form.reset();
    });

    // Filter pills
    document.querySelectorAll('.btn-filter-feat').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-filter-feat').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.featureFilter = btn.getAttribute('data-filter') || 'all';
        this.renderFeatureList();
      });
    });

    // Export schema
    document.getElementById('btn-export-community-schema')?.addEventListener('click', () => {
      const schemaData = JSON.stringify(this.currentSchema, null, 2);
      const blob = new Blob([schemaData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safePlatform = (this.currentSchema.platform || 'vag').toLowerCase();
      a.href = url;
      a.download = `vibesodb2_${safePlatform}_${this.selectedSchemaKey}_schema.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast(`Exported ${this.currentSchema.platform || 'VAG'} schema (${this.currentSchema.features?.length || 0} settings).`);
    });

    this.renderFeatureList();
  }

  renderFeatureList() {
    const container = document.getElementById('feature-list-container');
    if (!container) return;
    container.innerHTML = '';

    const allFeatures = this.currentSchema.features || [];
    let activeCount = 0;
    let inactiveCount = 0;
    let unsupportedCount = 0;

    allFeatures.forEach(feat => {
      if (feat.byte >= this.currentBytes.length) unsupportedCount++;
      else if ((this.currentBytes[feat.byte] & (1 << feat.bit)) !== 0) activeCount++;
      else inactiveCount++;
    });

    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    set('count-feat-all', allFeatures.length);
    set('count-feat-active', activeCount);
    set('count-feat-inactive', inactiveCount);
    set('count-feat-unsupported', unsupportedCount);
    set('val-coding-bytes-len', this.currentBytes.length);

    const btnUnsupported = document.getElementById('btn-filter-unsupported');
    if (btnUnsupported) btnUnsupported.style.display = unsupportedCount > 0 ? 'inline-flex' : 'none';

    if (this.isAdaptationOnlyBaseline) {
      set('count-feat-active', '?');
      set('count-feat-inactive', '?');
      const modAddr = this.currentSchema.module_address || '0x09';
      container.innerHTML = `
        <div id="coding-adaptation-only-notice" class="callout callout-warn">
          <strong>This module does not use Long Coding for these settings</strong>
          <p style="margin-top:0.35rem;">Module <strong>${this._escHtml(modAddr)}</strong> returned <strong>${this.currentBytes.length} bytes of zeros</strong>. On many MY2017+ MQB vehicles, comfort and lighting options live in UDS Adaptation channels rather than Long Coding (DID 0x0600), so these bit positions do not apply.</p>
          <p style="margin-top:0.35rem;">vibesODB2 does not write unverified Adaptation channels yet, so writing to this module is locked. You can inspect the raw bytes on the Byte Matrix tab.</p>
        </div>
      `;
      return;
    }

    let displayFeatures = allFeatures;
    if (this.featureFilter === 'active') {
      displayFeatures = allFeatures.filter(f => f.byte < this.currentBytes.length && (this.currentBytes[f.byte] & (1 << f.bit)) !== 0);
    } else if (this.featureFilter === 'inactive') {
      displayFeatures = allFeatures.filter(f => f.byte < this.currentBytes.length && (this.currentBytes[f.byte] & (1 << f.bit)) === 0);
    } else if (this.featureFilter === 'unsupported') {
      displayFeatures = allFeatures.filter(f => f.byte >= this.currentBytes.length);
    }

    if (this.codingSearchText) {
      const q = this.codingSearchText;
      displayFeatures = displayFeatures.filter(f =>
        (f.name || '').toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q) ||
        (f.category || '').toLowerCase().includes(q) ||
        `byte ${f.byte}`.includes(q)
      );
    }

    if (displayFeatures.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          ${iconSvg('sliders', 'icon-lg')}
          <h3>No matching settings</h3>
          <p>Try clearing the search query or switching the active status filter.</p>
        </div>
      `;
      return;
    }

    const grouped = {};
    displayFeatures.forEach(feat => {
      const cat = feat.category || 'General Vehicle Coding';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(feat);
    });

    const isWritable = this.isWritable;
    const writeBlockedReason = isWritable ? '' : this.isWriteBlockedReason;

    Object.keys(grouped).forEach(category => {
      const catHeader = document.createElement('div');
      catHeader.className = 'feature-category-header';
      catHeader.innerHTML = `
        <span>${this._escHtml(category)}</span>
        <span class="pill pill-neutral">${grouped[category].length}</span>
      `;
      container.appendChild(catHeader);

      grouped[category].forEach(feat => {
        const isOutOfBounds = feat.byte >= this.currentBytes.length;
        const isEnabled = !isOutOfBounds && ((this.currentBytes[feat.byte] & (1 << feat.bit)) !== 0);
        const wasOriginalEnabled = !isOutOfBounds && ((this.baselineBytes[feat.byte] & (1 << feat.bit)) !== 0);
        const isModified = !isOutOfBounds && (isEnabled !== wasOriginalEnabled);

        const item = document.createElement('div');
        item.className = [
          'feature-item',
          isOutOfBounds ? 'feature-item-unsupported' : (isModified ? 'feature-item-modified' : (isEnabled ? 'is-active' : ''))
        ].filter(Boolean).join(' ');

        let stateBadgeHtml = '';
        if (isOutOfBounds) {
          stateBadgeHtml = `<span class="pill pill-danger" title="ECU buffer is ${this.currentBytes.length} bytes">Unsupported (${feat.byte} &ge; ${this.currentBytes.length}B)</span>`;
        } else if (isModified) {
          stateBadgeHtml = `<span class="pill pill-warn">Modified (${wasOriginalEnabled ? 'ON' : 'OFF'} &rarr; ${isEnabled ? 'ON' : 'OFF'})</span>`;
        } else if (isEnabled) {
          stateBadgeHtml = '<span class="pill pill-ok">Active</span>';
        } else {
          stateBadgeHtml = '<span class="pill pill-neutral">Disabled</span>';
        }

        const verification = featureVerification(feat);
        const verifyHtml = `<span class="pill ${verification.verified ? 'pill-ok' : 'pill-neutral'}" title="${this._escHtml(verification.label)}">${verification.verified ? 'Verified' : 'Unverified'}</span>`;

        const extraBadges = [];
        if (feat.prerequisites) {
          extraBadges.push(`<span class="pill pill-warn">Requires: ${this._escHtml(feat.prerequisites)}</span>`);
        }
        if (isRegulatedFeature(feat)) {
          extraBadges.push(`<span class="pill pill-danger" title="${this._escHtml(LIGHTING_REGULATION_NOTICE)}">Road-Legal Check</span>`);
        }

        const info = document.createElement('div');
        info.className = 'feature-info';
        info.innerHTML = `
          <div class="pill-group">
            <h3>${this._escHtml(feat.name)}</h3>
            ${stateBadgeHtml}
            ${verifyHtml}
          </div>
          <p>${this._escHtml(feat.description || '')}</p>
          <div class="pill-group" style="margin-top:0.35rem;">
            <button type="button" class="coord-link" data-jump-byte="${feat.byte}" title="Inspect Byte ${feat.byte} in Byte Matrix">Byte ${feat.byte} · Bit ${feat.bit}</button>
            ${extraBadges.join('')}
            ${isModified ? `<button type="button" class="btn btn-xs btn-ghost btn-revert-feature">Revert (${wasOriginalEnabled ? 'ON' : 'OFF'})</button>` : ''}
          </div>
        `;

        // Jump to Byte Matrix
        info.querySelector('.coord-link')?.addEventListener('click', () => {
          if (feat.byte < this.currentBytes.length) {
            this.selectedByteIndex = feat.byte;
            this.switchTab('tab-matrix', true);
          }
        });

        // Revert written change via audited ECU write path (never silently desync local buffer from live ECU)
        if (isModified) {
          const revertBtn = info.querySelector('.btn-revert-feature');
          if (revertBtn) {
            if (!isWritable) {
              revertBtn.disabled = true;
              revertBtn.title = writeBlockedReason;
            } else {
              revertBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const modBytes = new Uint8Array(this.currentBytes);
                if (wasOriginalEnabled) modBytes[feat.byte] |= (1 << feat.bit);
                else modBytes[feat.byte] &= ~(1 << feat.bit);
                this.promptSafetyAudit({
                  featureName: `Revert ${feat.name} to initial baseline`,
                  modifiedBytes: modBytes,
                  onSuccess: () => {
                    this.currentBytes = modBytes;
                    this.renderFeatureList();
                    this.renderByteGrid();
                    this.renderBitSwitches();
                    this.vibrate([30]);
                  },
                  onCancel: () => {}
                });
              });
            }
          }
        }

        const toggleLabel = document.createElement('label');
        toggleLabel.className = `toggle-switch ${(!isWritable || isOutOfBounds) ? 'disabled' : ''}`;

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = isEnabled;
        checkbox.setAttribute('aria-label', feat.name);
        if (!isWritable || isOutOfBounds) {
          checkbox.disabled = true;
          checkbox.title = isOutOfBounds
            ? `Byte ${feat.byte} exceeds ECU buffer (${this.currentBytes.length}B).`
            : writeBlockedReason;
        }

        const slider = document.createElement('span');
        slider.className = 'slider';

        if (!isOutOfBounds) {
          checkbox.addEventListener('change', () => {
            if (!this.isWritable) {
              checkbox.checked = !checkbox.checked;
              this.showToast(this.isWriteBlockedReason, 'warning');
              return;
            }
            const targetState = checkbox.checked;
            const origState = wasOriginalEnabled;

            this.confirmFeatureToggle({
              feature: feat,
              targetState,
              origState,
              onProceed: () => {
                const modifiedBytes = new Uint8Array(this.currentBytes);
                if (targetState) modifiedBytes[feat.byte] |= (1 << feat.bit);
                else modifiedBytes[feat.byte] &= ~(1 << feat.bit);

                this.promptSafetyAudit({
                  featureName: feat.name,
                  modifiedBytes,
                  onSuccess: () => {
                    this.currentBytes = modifiedBytes;
                    this.renderFeatureList();
                    this.renderByteGrid();
                    this.renderBitSwitches();
                    this.vibrate([40, 20, 40]);
                  },
                  onCancel: () => {
                    checkbox.checked = !targetState;
                  }
                });
              },
              onCancel: () => {
                checkbox.checked = !targetState;
              }
            });
          });
        }

        toggleLabel.appendChild(checkbox);
        toggleLabel.appendChild(slider);

        item.appendChild(info);
        item.appendChild(toggleLabel);
        container.appendChild(item);
      });
    });
  }

  // --- Byte Matrix Tab ---
  setupByteMatrix() {
    const rawInput = document.getElementById('raw-hex-input');
    const applyBtn = document.getElementById('btn-apply-hex');
    const resetBtn = document.getElementById('btn-reset-hex');
    const matrixReadBtn = document.getElementById('btn-matrix-read-coding');

    matrixReadBtn?.addEventListener('click', async () => {
      matrixReadBtn.disabled = true;
      const orig = matrixReadBtn.textContent;
      matrixReadBtn.textContent = 'Reading...';
      try {
        await this.readLiveCodingFromVehicle(false);
      } finally {
        matrixReadBtn.disabled = false;
        matrixReadBtn.textContent = orig;
      }
    });

    if (rawInput) rawInput.value = bytesToHexString(this.currentBytes);

    applyBtn?.addEventListener('click', async () => {
      if (!this.isWritable) {
        this.showToast(this.isWriteBlockedReason, 'warning');
        return;
      }
      try {
        const modBytes = hexStringToBytes(rawInput.value);
        if (modBytes.length !== this.currentBytes.length) {
          await showAppDialog({
            title: 'Payload Length Mismatch',
            message: `Expected ${this.currentBytes.length} bytes, but got ${modBytes.length} bytes.`,
            confirmText: 'OK'
          });
          return;
        }
        this.promptSafetyAudit({
          featureName: 'Manual Byte Matrix Edit',
          modifiedBytes: modBytes,
          onSuccess: () => {
            this.currentBytes = modBytes;
            this.renderFeatureList();
            this.renderByteGrid();
            this.renderBitSwitches();
            this.vibrate([50]);
          },
          onCancel: () => {
            rawInput.value = bytesToHexString(this.currentBytes);
          }
        });
      } catch (err) {
        await showAppDialog({
          title: 'Invalid Hex Payload',
          message: err.message || String(err),
          confirmText: 'OK'
        });
      }
    });

    resetBtn?.addEventListener('click', async () => {
      if (rawInput) rawInput.value = bytesToHexString(this.currentBytes);
      this.renderFeatureList();
      this.renderByteGrid();
      this.renderBitSwitches();
      this.showToast('Raw hex input reset to current ECU buffer.');
      this.vibrate([25]);
    });

    this.renderByteGrid();
    this.renderBitSwitches();
  }

  renderByteGrid() {
    const grid = document.getElementById('byte-grid-container');
    const rawInput = document.getElementById('raw-hex-input');
    if (rawInput) rawInput.value = bytesToHexString(this.currentBytes);
    if (!grid) return;

    const mappedBytes = new Set((this.currentSchema.features || []).map(f => f.byte));

    grid.innerHTML = '';
    for (let i = 0; i < this.currentBytes.length; i++) {
      const isSelected = i === this.selectedByteIndex;
      const isModified = i < this.baselineBytes.length && this.currentBytes[i] !== this.baselineBytes[i];
      const isMapped = mappedBytes.has(i);

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = [
        'byte-cell',
        isSelected ? 'selected' : '',
        isModified ? 'modified' : '',
        isMapped ? 'mapped' : ''
      ].filter(Boolean).join(' ');
      cell.innerHTML = `
        <div class="byte-idx">${i}</div>
        <div class="byte-val">${this.currentBytes[i].toString(16).padStart(2, '0').toUpperCase()}</div>
      `;
      cell.addEventListener('click', () => {
        this.selectedByteIndex = i;
        this.renderByteGrid();
        this.renderBitSwitches();
        this.vibrate([15]);
      });
      grid.appendChild(cell);
    }
  }

  renderBitSwitches() {
    const bitContainer = document.getElementById('bit-switches-container');
    const byteIndexLabel = document.getElementById('selected-byte-index');
    const binLabel = document.getElementById('selected-byte-binary');
    const annContainer = document.getElementById('byte-schema-annotations');

    if (this.selectedByteIndex >= this.currentBytes.length) {
      this.selectedByteIndex = 0;
    }
    const currentVal = this.currentBytes[this.selectedByteIndex] || 0;
    const hexStr = currentVal.toString(16).padStart(2, '0').toUpperCase();

    if (byteIndexLabel) byteIndexLabel.textContent = `Byte ${this.selectedByteIndex} (0x${hexStr})`;
    if (binLabel) binLabel.textContent = `0b${currentVal.toString(2).padStart(8, '0')} · Dec ${currentVal}`;

    if (bitContainer) {
      bitContainer.innerHTML = '';
      const isWritable = this.isWritable;
      const writeBlockedReason = isWritable ? '' : this.isWriteBlockedReason;

      for (let bit = 7; bit >= 0; bit--) {
        const isBitSet = (currentVal & (1 << bit)) !== 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bit-btn ${isBitSet ? 'active' : ''}`;
        if (!isWritable) {
          btn.disabled = true;
          btn.title = writeBlockedReason;
        }
        btn.innerHTML = `<div>Bit ${bit}</div><div style="font-size:1.05rem; margin-top:2px;">${isBitSet ? '1' : '0'}</div>`;

        btn.addEventListener('click', () => {
          if (!this.isWritable) {
            this.showToast(this.isWriteBlockedReason, 'warning');
            return;
          }
          const modBytes = new Uint8Array(this.currentBytes);
          if (isBitSet) modBytes[this.selectedByteIndex] &= ~(1 << bit);
          else modBytes[this.selectedByteIndex] |= (1 << bit);

          this.promptSafetyAudit({
            featureName: `Toggle Byte ${this.selectedByteIndex} Bit ${bit}`,
            modifiedBytes: modBytes,
            onSuccess: () => {
              this.currentBytes = modBytes;
              this.renderFeatureList();
              this.renderByteGrid();
              this.renderBitSwitches();
              this.vibrate([30]);
            },
            onCancel: () => {}
          });
        });

        bitContainer.appendChild(btn);
      }
    }

    // Schema bit annotations for selected byte
    if (annContainer) {
      const byteFeatures = (this.currentSchema.features || [])
        .filter(f => f.byte === this.selectedByteIndex)
        .sort((a, b) => b.bit - a.bit);

      if (byteFeatures.length === 0) {
        annContainer.innerHTML = `<p class="muted-note">No documented schema switches mapped to Byte ${this.selectedByteIndex} on ${this._escHtml(this.currentSchema.platform || 'VAG')}.</p>`;
      } else {
        annContainer.innerHTML = byteFeatures.map(f => {
          const on = (currentVal & (1 << f.bit)) !== 0;
          return `
            <div class="byte-ann-row">
              <span><strong class="mono text-accent">Bit ${f.bit}</strong> · ${this._escHtml(f.name)}</span>
              <span class="pill ${on ? 'pill-ok' : 'pill-neutral'}">${on ? '1 · ON' : '0 · OFF'}</span>
            </div>
          `;
        }).join('');
      }
    }
  }

  // --- Pre-Write Safety Audit Modal (Single Write Path via writeflow.js) ---
  setupSafetyModal() {
    const confirmBtn = document.getElementById('btn-modal-confirm');
    document.getElementById('btn-modal-cancel')?.addEventListener('click', () => {
      this.closeModal('modal-safety-audit');
    });

    confirmBtn?.addEventListener('click', async () => {
      if (!this.pendingWrite) return;
      const activePending = this.pendingWrite;
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Writing to ECU...';

      try {
        if (!this.bleTransport.isConnected) {
          await showAppDialog({
            title: 'Adapter Not Connected',
            message: 'Connect your OBD-II adapter before writing coding to an ECU.',
            confirmText: 'OK'
          });
          return;
        }

        const result = await this.withBusLock(() => executeCodingWrite({
          udsClient: this.udsClient,
          safetyPipeline: this.safetyPipeline,
          vin: this.vin,
          targetModule: this.currentSchema.module_address,
          did: this.currentSchema.coding_did,
          baselineBytes: this.currentBytes,
          modifiedBytes: activePending.modifiedBytes,
          baselineCaptured: this.hasCapturedBaseline,
          isSimulation: this.isSimulated,
          simulatedRpm: this.isSimulated && this.bleTransport.engineRunning ? 800 : 0
        }));

        if (!result.success) {
          if (result.rollback?.attempted) {
            this.hasCapturedBaseline = false;
            this.renderFeatureList();
          }
          await showAppDialog({
            title: 'Write Refused / Not Applied',
            message: result.error || 'The ECU did not confirm the write.',
            confirmText: 'Close',
            danger: true
          });
          return;
        }

        // Clear pendingWrite before closing dialog so onCancel does not fire
        this.pendingWrite = null;
        if (activePending.onSuccess) activePending.onSuccess();
        this.closeModal('modal-safety-audit');
        this.renderBackupsList();
        this.showToast('Coding written and verified by ECU read-back. Pre-write snapshot saved.');
      } catch (err) {
        console.error('ECU write error:', err);
        await showAppDialog({
          title: 'UDS Write Error',
          message: err.message || String(err),
          confirmText: 'Close',
          danger: true
        });
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Confirm & Write to ECU';
      }
    });
  }

  async promptSafetyAudit({ featureName, modifiedBytes, onSuccess, onCancel }) {
    this.pendingWrite = { featureName, modifiedBytes, onSuccess, onCancel };
    const modal = document.getElementById('modal-safety-audit');
    if (!modal) return;

    const diffs = computeByteDiff(this.currentBytes, modifiedBytes);
    const diffContainer = document.getElementById('modal-diff-summary');
    if (diffContainer) {
      if (diffs.length === 0) {
        diffContainer.innerHTML = '<p class="muted-note">No byte alterations detected.</p>';
      } else {
        diffContainer.innerHTML = diffs.map(d => {
          const bitNotes = d.bitFlips.map(f => `Bit ${f.bit}: ${f.oldVal ? '1' : '0'} &rarr; ${f.newVal ? '1' : '0'}`).join(', ');
          return `<div class="mono text-xs" style="margin-top:0.3rem;"><strong class="text-accent">Byte ${d.byteIndex}:</strong> 0x${d.oldHex} &rarr; <strong class="text-ok">0x${d.newHex}</strong> <span class="muted">(${bitNotes})</span></div>`;
        }).join('');
      }
    }

    const telemetryRpm = this.telemetryEngine.latestMetrics.engine_rpm || 0;
    const engineActive = telemetryRpm > 0 || this.ignitionState === 'running' || (this.isSimulated && !!this.bleTransport?.engineRunning);
    const rpmCheckIcon = document.getElementById('check-rpm-icon');
    const rpmCheckDesc = document.getElementById('check-rpm-desc');
    if (engineActive) {
      const shownRpm = telemetryRpm > 0 ? `${Math.round(telemetryRpm)} RPM` : 'active';
      if (rpmCheckIcon) { rpmCheckIcon.textContent = 'WARN'; rpmCheckIcon.className = 'check-badge check-warn'; }
      if (rpmCheckDesc) rpmCheckDesc.textContent = `Engine running (${shownRpm}). Switch engine OFF (Ignition ON only) before writing.`;
    } else {
      if (rpmCheckIcon) { rpmCheckIcon.textContent = 'OK'; rpmCheckIcon.className = 'check-badge check-ok'; }
      if (rpmCheckDesc) rpmCheckDesc.textContent = 'Engine Speed = 0 RPM (Ignition ON, Engine OFF). Interlock will re-verify live on write.';
    }

    this.openModal('modal-safety-audit');
  }

  // --- Backups Tab ---
  setupBackupsTab() {
    document.getElementById('btn-export-backups')?.addEventListener('click', async () => {
      const json = await exportBackupsJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vibesodb2_backups_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Backups exported as JSON.');
    });

    const importBtn = document.getElementById('btn-import-backups');
    const importInput = document.getElementById('input-import-backups');
    if (importBtn && importInput) {
      importBtn.addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const imported = await importBackupsJson(text);
          this.showToast(`Imported ${imported.length} coding snapshot${imported.length === 1 ? '' : 's'}.`);
          this.renderBackupsList();
        } catch (err) {
          this.showToast(`Backup import failed: ${err.message || err}`, 'error');
        } finally {
          importInput.value = '';
        }
      });
    }
  }

  async renderBackupsList() {
    const container = document.getElementById('backups-list-container');
    if (!container) return;
    const backups = await getBackups();

    if (backups.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          ${iconSvg('archive', 'icon-lg')}
          <h3>No Coding Snapshots Stored</h3>
          <p>A baseline snapshot is captured automatically when reading live coding and before every write. Connect your adapter or launch Simulator to create one.</p>
        </div>
      `;
      return;
    }

    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);
    const groups = {};
    // getBackups() already returns snapshots sorted newest-first; preserve newest-first order.
    backups.forEach(b => {
      const vin = b.vin || (this.vin && this.vin !== 'UNKNOWN' ? this.vin : 'Unassigned Vehicles');
      if (!groups[vin]) groups[vin] = [];
      groups[vin].push(b);
    });

    container.innerHTML = '';

    Object.entries(groups).forEach(([vinKey, items]) => {
      const reg = this.getVehicleReg(vinKey);
      const isUnassigned = vinKey === 'Unassigned Vehicles';

      const groupCard = document.createElement('div');
      groupCard.className = 'vin-group-card';

      const headerEl = document.createElement('div');
      headerEl.className = 'vin-group-header';
      headerEl.innerHTML = `
        <div class="pill-group">
          <span class="plate-badge">${this._escHtml(reg || (isUnassigned ? 'NO VIN' : 'NO PLATE'))}</span>
          <div>
            <strong class="mono">${this._escHtml(vinKey)}</strong>
            <div class="muted text-xs">${items.length} snapshot${items.length > 1 ? 's' : ''} · Latest ${new Date(items[0].timestamp).toLocaleString()}</div>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-xs btn-secondary btn-edit-group-reg" data-vin="${isUnassigned ? '' : this._escHtml(vinKey)}">${reg ? 'Edit Plate' : 'Set Plate'}</button>
          <span class="group-toggle-icon muted mono">▾</span>
        </div>
      `;

      const bodyEl = document.createElement('div');
      bodyEl.className = 'vin-group-body';

      items.forEach(b => {
        const item = document.createElement('div');
        item.className = 'backup-card';

        const dateStr = new Date(b.timestamp).toLocaleString();
        const rawHex = b.raw_hex_data || b.baselineHex || '';
        const modAddr = b.module_address || b.targetModule || '0x09';
        const backupBytes = rawHex ? hexStringToBytes(rawHex) : new Uint8Array(0);
        const diffs = backupBytes.length > 0 ? computeByteDiff(this.currentBytes, backupBytes) : [];

        const diffBadgeHtml = diffs.length === 0
          ? '<span class="pill pill-ok">Matches Active Buffer</span>'
          : `<span class="pill pill-warn">${diffs.length} Byte${diffs.length > 1 ? 's' : ''} Differ</span>`;

        const diffRowsHtml = diffs.length > 0
          ? `<div class="table-scroll"><table class="diff-table">
              <thead><tr><th>Byte</th><th>Active</th><th>Snapshot</th><th>Bit Flips</th></tr></thead>
              <tbody>
                ${diffs.map(d => {
                  const bitNotes = d.bitFlips.map(f => `Bit ${f.bit}: ${f.oldVal ? '1' : '0'} &rarr; ${f.newVal ? '1' : '0'}`).join(', ');
                  return `<tr>
                    <td class="mono text-accent">Byte ${d.byteIndex}</td>
                    <td class="mono muted">0x${d.oldHex}</td>
                    <td class="mono text-ok">0x${d.newHex}</td>
                    <td class="text-warn">${bitNotes}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`
          : '<p class="muted-note">No byte differences between this snapshot and your active buffer.</p>';

        item.innerHTML = `
          <div class="backup-header">
            <div>
              <div class="pill-group" style="margin-bottom:0.2rem;">
                <strong>${this._escHtml(b.featureName || 'ECU Coding Snapshot')}</strong>
                ${diffBadgeHtml}
              </div>
              <div class="muted text-xs mono">Module ${this._escHtml(modAddr)} · DID ${this._escHtml(b.did || '0x0600')} · ${this._escHtml(dateStr)}</div>
            </div>
            <div class="backup-actions">
              <button type="button" class="btn btn-xs btn-secondary" id="btn-diff-${b.id}">Diff</button>
              <button type="button" class="btn btn-xs btn-secondary" id="btn-download-${b.id}">Download</button>
              <button type="button" class="btn btn-xs btn-primary" id="btn-restore-${b.id}" ${!isConnected ? 'disabled title="Connect adapter to restore"' : ''}>Restore</button>
              <button type="button" class="btn btn-xs btn-danger" id="btn-delete-${b.id}" aria-label="Delete snapshot">Delete</button>
            </div>
          </div>
          <div class="well-box mono text-xs muted" style="word-break:break-all;">${this._escHtml(rawHex || '(empty payload)')}</div>
          <div class="backup-diff-container" id="diff-panel-${b.id}">
            <div class="kv-row" style="margin-bottom:0.4rem;">
              <strong class="text-xs">Active Buffer vs Snapshot #${b.id}</strong>
            </div>
            ${diffRowsHtml}
          </div>
        `;

        bodyEl.appendChild(item);

        item.querySelector(`#btn-diff-${b.id}`)?.addEventListener('click', (e) => {
          const panel = item.querySelector(`#diff-panel-${b.id}`);
          panel?.classList.toggle('active');
          e.currentTarget.classList.toggle('active');
        });

        item.querySelector(`#btn-download-${b.id}`)?.addEventListener('click', () => {
          const blob = new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const safeDate = (b.timestamp || new Date().toISOString()).replace(/[:.]/g, '-');
          a.href = url;
          a.download = `vibesodb2_snapshot_${b.vin || 'vehicle'}_${safeDate}.json`;
          a.click();
          URL.revokeObjectURL(url);
        });

        item.querySelector(`#btn-restore-${b.id}`)?.addEventListener('click', async () => {
          const check = canRestoreBackup(b, this.vin, this.currentSchema.module_address);
          if (!check.ok) {
            await showAppDialog({ title: 'Restore Blocked', message: check.reason, confirmText: 'OK', danger: true });
            return;
          }
          if (!this.isWritable) {
            await showAppDialog({ title: 'Write Locked', message: this.isWriteBlockedReason, confirmText: 'OK' });
            return;
          }
          const modBytes = hexStringToBytes(rawHex);
          this.promptSafetyAudit({
            featureName: `Restore Snapshot from ${dateStr}`,
            modifiedBytes: modBytes,
            onSuccess: () => {
              this.currentBytes = modBytes;
              this.renderFeatureList();
              this.renderByteGrid();
              this.renderBitSwitches();
              this.renderBackupsList();
              this.vibrate([40, 20, 40]);
            },
            onCancel: () => {}
          });
        });

        item.querySelector(`#btn-delete-${b.id}`)?.addEventListener('click', async () => {
          const ok = await showAppDialog({
            title: 'Delete Snapshot?',
            message: `Permanently remove snapshot #${b.id} (${b.featureName || dateStr}) from local browser storage?`,
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;
          await deleteBackup(b.id);
          this.showToast(`Snapshot #${b.id} deleted.`);
          this.renderBackupsList();
        });
      });

      headerEl.addEventListener('click', (e) => {
        if (e.target.closest('.btn-edit-group-reg')) return;
        bodyEl.classList.toggle('collapsed');
        const icon = headerEl.querySelector('.group-toggle-icon');
        if (icon) icon.textContent = bodyEl.classList.contains('collapsed') ? '▸' : '▾';
      });

      headerEl.querySelector('.btn-edit-group-reg')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openEditRegModal(vinKey);
      });

      groupCard.appendChild(headerEl);
      groupCard.appendChild(bodyEl);
      container.appendChild(groupCard);
    });
  }

  _escHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- Fault Codes Tab: Auto-Scan + Clean-Room Explorer ---
  setDtcViewMode(mode) {
    this.dtcViewMode = mode === 'explorer' ? 'explorer' : 'scan';
    const scanView = document.getElementById('dtc-view-scan');
    const expView = document.getElementById('dtc-view-explorer');
    const btnScan = document.getElementById('btn-dtc-mode-scan');
    const btnExp = document.getElementById('btn-dtc-mode-explorer');

    if (scanView) scanView.style.display = this.dtcViewMode === 'scan' ? 'block' : 'none';
    if (expView) expView.style.display = this.dtcViewMode === 'explorer' ? 'block' : 'none';
    if (btnScan) {
      btnScan.classList.toggle('active', this.dtcViewMode === 'scan');
      btnScan.setAttribute('aria-selected', String(this.dtcViewMode === 'scan'));
    }
    if (btnExp) {
      btnExp.classList.toggle('active', this.dtcViewMode === 'explorer');
      btnExp.setAttribute('aria-selected', String(this.dtcViewMode === 'explorer'));
    }

    if (this.dtcViewMode === 'explorer') {
      this.dtcExplorer.init().then(() => this.dtcExplorer.renderCatalog());
    }
  }

  updateDtcDbBadge() {
    const badge = document.getElementById('dtc-db-count-badge');
    const totalPill = document.getElementById('explorer-total-pill');
    const clearBtn = document.getElementById('btn-clear-custom-dtcs');
    const stats = getDtcDatabaseStats();
    if (badge) {
      const customNote = stats.customCodes > 0 ? ` + ${stats.customCodes} Custom` : '';
      badge.textContent = `${stats.totalCodes.toLocaleString()} Reference Codes${customNote} (Offline)`;
    }
    if (totalPill) {
      totalPill.textContent = (stats.totalCodes + stats.customCodes).toLocaleString();
    }
    if (clearBtn) {
      clearBtn.style.display = stats.customCodes > 0 ? 'inline-flex' : 'none';
    }
  }

  _refreshLastScanDescriptions() {
    if (!this.lastDtcScanResults || !Array.isArray(this.lastDtcScanResults.modules)) return;
    for (const mod of this.lastDtcScanResults.modules) {
      if (!Array.isArray(mod.dtcs)) continue;
      mod.dtcs = mod.dtcs.map(d => {
        const refreshed = typeof d.uds24Dec === 'number'
          ? decodeUdsDtcBytes(
              (d.uds24Dec >> 16) & 0xFF,
              (d.uds24Dec >> 8) & 0xFF,
              d.uds24Dec & 0xFF,
              null,
              mod.address,
              { odxName: d.odxName || mod.odxName || null }
            )
          : lookupDtc(d.code, null, null, { moduleAddress: mod.address });
        return {
          ...d,
          code: refreshed.code || d.code,
          title: refreshed.title,
          system: refreshed.system,
          meaning: refreshed.meaning,
          causes: refreshed.causes,
          fixes: refreshed.fixes,
          severity: refreshed.severity || d.severity,
          isKnown: refreshed.isKnown,
          source: refreshed.source
        };
      });
    }
    this.renderDtcsList(this.lastDtcScanResults);
  }

  setupDtcsTab() {
    document.getElementById('btn-dtc-mode-scan')?.addEventListener('click', () => this.setDtcViewMode('scan'));
    document.getElementById('btn-dtc-mode-explorer')?.addEventListener('click', () => this.setDtcViewMode('explorer'));

    ensureDtcDatabaseLoaded().then(() => {
      this.updateDtcDbBadge();
      this.dtcExplorer.init();
    });

    document.getElementById('btn-scan-dtcs')?.addEventListener('click', () => this.runDtcAutoScan(false));
    document.getElementById('btn-quick-scan-dtcs')?.addEventListener('click', () => this.runDtcAutoScan(true));
    document.getElementById('btn-clear-dtcs')?.addEventListener('click', () => this.clearAllDtcFaults());
    document.getElementById('btn-export-dtcs')?.addEventListener('click', () => this.exportDtcScanReport());

    document.getElementById('dtc-search-input')?.addEventListener('input', (e) => {
      this.dtcFilterText = e.target.value.toLowerCase().trim();
      this.renderDtcsList(this.lastDtcScanResults);
    });

    const importBtn = document.getElementById('btn-import-dtc-json');
    const fileInput = document.getElementById('input-dtc-json-file');
    if (importBtn && fileInput) {
      importBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const count = registerCustomDtcs(parsed, true);
          this.updateDtcDbBadge();
          this._refreshLastScanDescriptions();
          this.dtcExplorer.renderCatalog();
          this.showToast(`Loaded ${count} custom fault code entries locally.`);
        } catch (_) {
          this.showToast('Invalid JSON. Expected { "CODE": "Title" } or { "CODE": { "title": ... } }.', 'error');
        } finally {
          fileInput.value = '';
        }
      });
    }

    document.getElementById('btn-clear-custom-dtcs')?.addEventListener('click', () => {
      clearCustomDtcs(true);
      this.updateDtcDbBadge();
      this._refreshLastScanDescriptions();
      this.dtcExplorer.renderCatalog();
      this.showToast('Cleared locally imported custom fault codes.');
    });

    this.renderDtcsList(this.lastDtcScanResults);
  }

  async runDtcAutoScan(isQuick = false) {
    this.setDtcViewMode('scan');
    const scanBtn = document.getElementById('btn-scan-dtcs');
    const quickScanBtn = document.getElementById('btn-quick-scan-dtcs');
    const progressBox = document.getElementById('dtc-scan-progress');
    const progressBar = document.getElementById('dtc-scan-progressbar');
    const statusText = document.getElementById('dtc-scan-status-text');
    const percentText = document.getElementById('dtc-scan-percent');

    if (scanBtn) scanBtn.disabled = true;
    if (quickScanBtn) quickScanBtn.disabled = true;
    if (progressBox) progressBox.style.display = 'block';

    await ensureDtcDatabaseLoaded();
    this.updateDtcDbBadge();

    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);

    try {
      let results = null;
      if (isConnected) {
        const targetModules = isQuick ? ['0x01', '0x09', '0x15'] : null;
        results = await this.withBusLock(() => this.udsClient.autoScanVehicle((p) => {
          const pct = Math.round((p.index / p.total) * 100);
          if (progressBar) progressBar.style.width = `${pct}%`;
          if (percentText) percentText.textContent = `${pct}%`;
          if (statusText) statusText.textContent = `Scanning ${p.moduleName} (${p.moduleHex})...`;
        }, targetModules));
      } else {
        const demoModules = isQuick ? ['0x01', '0x09', '0x15'] : ['0x01', '0x03', '0x08', '0x09', '0x15', '0x17', '0x19'];
        const modNames = {
          '0x01': 'Engine (ECM)',
          '0x03': 'ABS Brakes',
          '0x08': 'Climate Control (HVAC)',
          '0x09': 'Cent. Elect. (BCM)',
          '0x15': 'Airbags (SRS)',
          '0x17': 'Instrument Cluster',
          '0x19': 'CAN Gateway'
        };

        for (let i = 0; i < demoModules.length; i++) {
          const mod = demoModules[i];
          const pct = Math.round(((i + 1) / demoModules.length) * 100);
          if (progressBar) progressBar.style.width = `${pct}%`;
          if (percentText) percentText.textContent = `${pct}%`;
          if (statusText) statusText.textContent = `[Demo] Scanning ${modNames[mod] || mod}...`;
          await new Promise(r => setTimeout(r, 90));
        }

        const dtc01117 = lookupDtc('01117', 0x28, '008', { protocol: 'KWP2000' });
        const dtc01598 = lookupDtc('01598', 0x29, '002', { protocol: 'KWP2000' });
        const dtc00588 = lookupDtc('00588', 0x33, '033', { protocol: 'KWP2000' });

        results = {
          modules: [
            {
              address: '0x09',
              name: 'Cent. Elect. (Bordnetz)',
              partNumber: '7H0 937 049 T',
              component: 'BORDNETZ SGVER 1.0 2001',
              coding: '0000100',
              protocol: 'KWP2000 / TP2.0',
              dtcs: [
                { ...dtc01117, rawHex: '0x045D', symptom: '008 - Implausible Signal', isStatic: false, statusMask: '0x08' },
                { ...dtc01598, rawHex: '0x063E', symptom: '002 - Lower Limit Exceeded', isStatic: true, statusMask: '0x02' }
              ]
            },
            {
              address: '0x15',
              name: 'Airbags (SRS)',
              partNumber: '1C0 909 605 A',
              component: '3B AIRBAG VW51 0009',
              coding: '13122',
              protocol: 'KWP2000 / TP2.0',
              dtcs: [
                { ...dtc00588, rawHex: '0x024C', symptom: '033 - Resistance Too Low', isStatic: true, statusMask: '0x21' }
              ]
            },
            {
              address: '0x01',
              name: 'Engine (ECM)',
              partNumber: '03L 906 022 JE',
              component: 'R4 2.0L TDI G000AG 7967',
              coding: '0111001A020400080000',
              protocol: 'UDS (ISO 14229)',
              dtcs: []
            },
            {
              address: '0x03',
              name: 'ABS Brakes',
              partNumber: '7H0 907 379 S',
              component: 'ABS/ESP FRONT5.3 0004',
              coding: '0000068',
              protocol: 'KWP2000 / TP2.0',
              dtcs: []
            },
            {
              address: '0x17',
              name: 'Instrument Cluster',
              partNumber: '7H0 920 951 T',
              component: 'KOMBIINSTRUMENT VDO V01',
              coding: '00101',
              protocol: 'KWP2000 / TP2.0',
              dtcs: []
            },
            {
              address: '0x19',
              name: 'CAN Gateway',
              partNumber: '6N0 909 901',
              component: 'GATEWAY-K-CAN 1S20',
              coding: '00006',
              protocol: 'KWP2000 / TP2.0',
              dtcs: []
            }
          ],
          totalDtcCount: 3,
          scannedCount: demoModules.length,
          timestamp: new Date().toISOString()
        };
      }

      this.lastDtcScanResults = results;
      this.renderDtcsList(results);

      const allDtcs = [];
      results.modules.forEach(m => {
        if (m.dtcs && m.dtcs.length > 0) allDtcs.push(...m.dtcs);
      });
      this.updateCockpitDtcAlert(allDtcs);
      this.vibrate([40]);

      if (!isConnected) {
        this.showToast('Offline Demo Mode: Simulated multi-module VAG scan loaded.');
      }
    } catch (err) {
      await showAppDialog({
        title: 'Diagnostic Auto-Scan Failed',
        message: err.message || String(err),
        confirmText: 'Close',
        danger: true
      });
    } finally {
      if (progressBox) progressBox.style.display = 'none';
      if (scanBtn) scanBtn.disabled = false;
      if (quickScanBtn) quickScanBtn.disabled = false;
    }
  }

  renderDtcsList(scanResult) {
    const container = document.getElementById('dtc-list-container');
    if (!container) return;

    const statScanned = document.getElementById('dtc-stat-scanned');
    const statFaults = document.getElementById('dtc-stat-faults');
    const statHealthy = document.getElementById('dtc-stat-healthy');

    if (!scanResult || (!scanResult.modules && (!Array.isArray(scanResult) || scanResult.length === 0))) {
      container.innerHTML = `
        <div class="card empty-state">
          ${iconSvg('scan', 'icon-lg')}
          <h3>No Diagnostic Scan Active</h3>
          <p>Tap <strong>Full Auto-Scan</strong> to interrogate installed vehicle modules via UDS (0x19), OBD-II (Modes 03 / 07 / 0A), and KWP2000, or switch to <strong>Code Library &amp; Decoder</strong> to browse all 1,646+ offline reference codes.</p>
        </div>
      `;
      if (statScanned) statScanned.textContent = '0';
      if (statFaults) statFaults.textContent = '0';
      if (statHealthy) statHealthy.textContent = '0';
      this._updateNavDtcBadge(0);
      return;
    }

    const modules = Array.isArray(scanResult)
      ? [{
          address: '0x09',
          name: 'Target Control Module',
          partNumber: 'Installed Module',
          component: 'Electronic Control Unit',
          protocol: 'UDS',
          dtcs: scanResult
        }]
      : (scanResult.modules || []);

    const totalFaults = modules.reduce((sum, m) => sum + (m.dtcs ? m.dtcs.length : 0), 0);
    const healthyModules = modules.filter(m => !m.dtcs || m.dtcs.length === 0).length;

    if (statScanned) statScanned.textContent = String(modules.length);
    if (statFaults) statFaults.textContent = String(totalFaults);
    if (statHealthy) statHealthy.textContent = String(healthyModules);
    this._updateNavDtcBadge(totalFaults);

    const query = this.dtcFilterText || '';
    let visibleModules = modules;
    if (query) {
      visibleModules = modules.filter(mod => {
        const modMatch = (mod.name || '').toLowerCase().includes(query) ||
          (mod.address || '').toLowerCase().includes(query) ||
          (mod.partNumber || '').toLowerCase().includes(query);
        const dtcMatch = mod.dtcs && mod.dtcs.some(d =>
          (d.code || '').toLowerCase().includes(query) ||
          (d.title || '').toLowerCase().includes(query) ||
          (d.meaning || '').toLowerCase().includes(query) ||
          (d.symptom || '').toLowerCase().includes(query) ||
          (d.system || '').toLowerCase().includes(query)
        );
        return modMatch || dtcMatch;
      });
    }

    if (visibleModules.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          ${iconSvg('search', 'icon-lg')}
          <h3>No Matches Found</h3>
          <p>No fault codes or modules matched "${this._escHtml(query)}".</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';

    // Always list modules with stored fault codes first so mechanics see active faults immediately
    const sortedModules = [...visibleModules].sort((a, b) => {
      const fa = a.dtcs ? a.dtcs.length : 0;
      const fb = b.dtcs ? b.dtcs.length : 0;
      if ((fb > 0) !== (fa > 0)) return fb > 0 ? 1 : -1;
      return fb - fa;
    });

    sortedModules.forEach(mod => {
      const modCard = document.createElement('article');
      modCard.className = 'card module-card';
      const hasFaults = mod.dtcs && mod.dtcs.length > 0;

      const headerHtml = `
        <div class="module-card-head">
          <div>
            <div class="module-title-row">
              <span class="module-status-dot ${hasFaults ? 'fault' : 'ok'}"></span>
              <h3 class="module-title">Address ${this._escHtml(mod.address)}: ${this._escHtml(mod.name)}</h3>
            </div>
            <div class="module-meta">
              <span>Part: <strong>${this._escHtml(mod.partNumber || 'N/A')}</strong></span>
              <span>Component: <strong>${this._escHtml(mod.component || 'VAG ECU')}</strong></span>
              ${mod.odxName ? `<span>ODX: <code>${this._escHtml(mod.odxName)}</code></span>` : ''}
              ${mod.coding ? `<span>Coding: <code>${this._escHtml(mod.coding)}</code></span>` : ''}
              <span>Protocol: <strong>${this._escHtml(mod.protocol || 'ISO 15765')}</strong></span>
            </div>
          </div>
          <div class="btn-row">
            <span class="pill ${hasFaults ? 'pill-danger' : 'pill-ok'}">
              ${hasFaults ? `${mod.dtcs.length} Fault${mod.dtcs.length > 1 ? 's' : ''}` : 'No Faults / OK'}
            </span>
            ${hasFaults ? `<button type="button" class="btn btn-xs btn-secondary btn-clear-mod" data-mod="${this._escHtml(mod.address)}">Clear Module</button>` : ''}
          </div>
        </div>
      `;

      let bodyHtml = '';
      if (!hasFaults) {
        bodyHtml = '<p class="muted-note">All monitored sub-systems and sensors in this module report nominal status.</p>';
      } else {
        const cards = mod.dtcs.map(dtc => {
          const isKnown = dtc.isKnown !== false;
          const sevClass = dtc.severity === 'warning' ? 'sev-warning' : (dtc.severity === 'info' ? 'sev-info' : '');
          const provBadge = dtc.source === 'custom'
            ? '<span class="pill pill-violet">Custom Dictionary</span>'
            : isKnown
              ? '<span class="pill pill-ok">Clean-Room Reference</span>'
              : '<span class="pill pill-neutral">Unlisted — Byte Decode</span>';

          // Decode ISO 14229-1 status byte flags when present
          let statusPillsHtml = '';
          const statusObj = dtc.statusDecoded || (dtc.statusByte != null ? decodeDtcStatusByte(dtc.statusByte) : null);
          if (statusObj && Array.isArray(statusObj.flags) && statusObj.flags.length > 0) {
            statusPillsHtml = `<div class="status-bit-row">${statusObj.flags.map(f =>
              `<span class="pill pill-${f.tone}" title="ISO 14229 Bit ${f.bit} (${f.mask})">${this._escHtml(f.short)}</span>`
            ).join('')}</div>`;
          } else {
            const extraFlags = [];
            if (dtc.isPermanent) extraFlags.push('<span class="pill pill-danger">Mode 0A Permanent</span>');
            if (dtc.isPending) extraFlags.push('<span class="pill pill-warn">Mode 07 Pending</span>');
            if (extraFlags.length > 0) statusPillsHtml = `<div class="status-bit-row">${extraFlags.join('')}</div>`;
          }

          const saeNote = dtc.saeCode && dtc.saeCode !== dtc.code ? ` · SAE: <code>${this._escHtml(dtc.saeCode)}</code>` : '';
          const vagNote = dtc.vagCode && dtc.vagCode !== dtc.code && !dtc.code.includes(dtc.vagCode) ? ` · VAG: <code>${this._escHtml(dtc.vagCode)}</code>` : '';
          const rawNote = dtc.rawHex ? ` · Raw: <code>${this._escHtml(dtc.rawHex)}</code>` : '';

          const searchCodeTerm = dtc.saeCode || dtc.baseCode || dtc.code;
          const searchContext = mod.partNumber && mod.partNumber !== 'Available' ? mod.partNumber : (mod.odxName || mod.name);
          const searchQuery = encodeURIComponent(`VAG ${searchCodeTerm} ${searchContext}`.trim());

          const copySummary = [
            `Module ${mod.address} (${mod.name}) — Part ${mod.partNumber || 'N/A'}${mod.odxName ? ` | ODX ${mod.odxName}` : ''}`,
            `Code: ${dtc.code}${dtc.saeCode && dtc.saeCode !== dtc.code ? ` / ${dtc.saeCode}` : ''}${dtc.rawHex ? ` [${dtc.rawHex}]` : ''}`,
            `Title: ${dtc.title || 'Unlisted Fault Code'}`,
            dtc.symptom ? `Failure Subtype: ${dtc.symptom}` : null,
            dtc.statusMask ? `Status: ${dtc.statusMask} (${dtc.isStatic ? 'Static / Active' : 'Intermittent'})` : null
          ].filter(Boolean).join('\n');

          return `
            <div class="dtc-fault-card ${sevClass}">
              <div class="dtc-fault-top">
                <div>
                  <div class="pill-group">
                    <span class="mono-code">${this._escHtml(dtc.code)}</span>
                    <span class="dtc-fault-title">${this._escHtml(dtc.title || 'Diagnostic Trouble Code')}</span>
                  </div>
                  <div class="dtc-meta-line">
                    System: <strong>${this._escHtml(dtc.system || 'General')}</strong>${saeNote}${vagNote}${rawNote}
                    ${dtc.statusMask ? ` · Mask: <code>${this._escHtml(dtc.statusMask)}</code>` : ''}
                  </div>
                </div>
                <div class="pill-group">
                  ${provBadge}
                  ${dtc.symptom ? `<span class="pill pill-warn">${this._escHtml(dtc.symptom)}</span>` : ''}
                  <span class="pill ${dtc.isStatic ? 'pill-danger' : 'pill-neutral'}">${dtc.isStatic ? 'Active / Static' : 'Intermittent'}</span>
                </div>
              </div>
              ${statusPillsHtml}

              <details class="dtc-drawer">
                <summary class="dtc-drawer-toggle">
                  <span>${isKnown ? 'Diagnostic meaning & suggested checks' : 'Decoded protocol bytes & lookup tools'}</span>
                  <span class="muted text-xs">Details</span>
                </summary>
                <div class="dtc-drawer-body">
                  <div>
                    <span class="mini-label">${isKnown ? 'What This Means' : 'Protocol Byte Decode'}</span>
                    <p>${this._escHtml(dtc.meaning || 'Controller recorded a diagnostic trouble code.')}</p>
                  </div>

                  ${dtc.symptomDetail ? `
                    <div>
                      <span class="mini-label">Failure Subtype (${this._escHtml(dtc.symptom || 'FTB')})</span>
                      <p>${this._escHtml(dtc.symptomDetail)}</p>
                    </div>
                  ` : ''}

                  ${(dtc.causes?.length || dtc.fixes?.length) ? `
                    <div class="decode-lists">
                      ${dtc.causes?.length ? `<div><span class="mini-label">Common Root Causes</span><ul>${dtc.causes.map(c => `<li>${this._escHtml(c)}</li>`).join('')}</ul></div>` : ''}
                      ${dtc.fixes?.length ? `<div><span class="mini-label">Suggested Inspection Checks</span><ul>${dtc.fixes.map(f => `<li>${this._escHtml(f)}</li>`).join('')}</ul></div>` : ''}
                    </div>
                  ` : ''}

                  <div class="btn-row">
                    <button type="button" class="btn btn-xs btn-secondary btn-copy-dtc" data-summary="${this._escHtml(copySummary)}">Copy Fault Details</button>
                    <a href="https://duckduckgo.com/?q=${searchQuery}" target="_blank" rel="noopener noreferrer" class="btn btn-xs btn-secondary" title="Opens DuckDuckGo in a new tab with this fault code only (no VIN sent)">Search ${this._escHtml(searchCodeTerm)} (Web ↗)</a>
                  </div>

                  <p class="muted text-xs">General reference guidance only — not a vehicle-specific repair order. Disconnect battery negative before servicing SRS airbag or high-voltage circuits.</p>
                </div>
              </details>
            </div>
          `;
        }).join('');
        bodyHtml = `<div class="dtc-faults-wrapper">${cards}</div>`;
      }

      modCard.innerHTML = headerHtml + bodyHtml;
      container.appendChild(modCard);
    });

    container.querySelectorAll('.btn-copy-dtc').forEach(btn => {
      btn.addEventListener('click', async () => {
        const summary = btn.getAttribute('data-summary') || '';
        try {
          await navigator.clipboard.writeText(summary);
          this.showToast('Fault details copied to clipboard.');
        } catch (_) {
          this.showToast('Clipboard unavailable in this browser context.', 'warning');
        }
      });
    });

    container.querySelectorAll('.btn-clear-mod').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const modAddr = btn.getAttribute('data-mod');
        if (!modAddr) return;
        const ok = await showAppDialog({
          title: `Clear Faults in ${modAddr}?`,
          message: `Clear diagnostic trouble codes stored in Address ${modAddr}?`,
          confirmText: 'Clear Module',
          cancelText: 'Cancel',
          danger: true
        });
        if (ok) await this.clearSingleModuleDTCs(modAddr);
      });
    });
  }

  async clearSingleModuleDTCs(moduleHex) {
    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);
    try {
      if (isConnected) {
        const cleared = await this.withBusLock(() => this.udsClient.clearModuleDTCs(moduleHex));
        if (!cleared) {
          await showAppDialog({
            title: `Clear Not Confirmed (${moduleHex})`,
            message: `Address ${moduleHex} did not confirm clearing fault memory (rejected or no response). Confirm ignition is ON with engine OFF and re-scan.`,
            confirmText: 'OK',
            danger: true
          });
          return;
        }
      }
      if (this.lastDtcScanResults?.modules) {
        const mod = this.lastDtcScanResults.modules.find(m => m.address.toLowerCase() === moduleHex.toLowerCase());
        if (mod) mod.dtcs = [];
        this.lastDtcScanResults.totalDtcCount = this.lastDtcScanResults.modules.reduce((s, m) => s + (m.dtcs ? m.dtcs.length : 0), 0);
        this.renderDtcsList(this.lastDtcScanResults);
        const remaining = [];
        this.lastDtcScanResults.modules.forEach(m => { if (m.dtcs?.length) remaining.push(...m.dtcs); });
        this.updateCockpitDtcAlert(remaining);
      }
      this.showToast(
        isConnected
          ? `Fault codes cleared and confirmed by Address ${moduleHex}.`
          : `Cleared offline demo preview for Address ${moduleHex} (not connected to a vehicle).`
      );
      this.vibrate([30, 30]);
    } catch (err) {
      await showAppDialog({
        title: `Clear Failed (${moduleHex})`,
        message: err.message || String(err),
        confirmText: 'OK',
        danger: true
      });
    }
  }

  async clearAllDtcFaults() {
    const ok = await showAppDialog({
      title: 'Clear All Fault Codes?',
      message: 'Clear all Diagnostic Trouble Codes across every scanned control module? This removes active fault memory and resets emissions readiness monitors.',
      confirmText: 'Clear All DTCs',
      cancelText: 'Cancel',
      danger: true
    });
    if (!ok) return;

    const isConnected = !!(this.bleTransport && this.bleTransport.isConnected);
    const clearBtn = document.getElementById('btn-clear-dtcs');
    if (clearBtn) { clearBtn.disabled = true; clearBtn.textContent = 'Clearing...'; }

    try {
      const failedModules = [];
      if (isConnected && this.lastDtcScanResults?.modules) {
        for (const mod of this.lastDtcScanResults.modules) {
          if (mod.dtcs && mod.dtcs.length > 0) {
            const confirmed = await this.withBusLock(() => this.udsClient.clearModuleDTCs(mod.address));
            if (confirmed) {
              mod.dtcs = [];
            } else {
              failedModules.push(`${mod.address} (${mod.name})`);
            }
          }
        }
      } else if (this.lastDtcScanResults?.modules) {
        this.lastDtcScanResults.modules.forEach(m => { m.dtcs = []; });
      }

      if (this.lastDtcScanResults?.modules) {
        const remaining = [];
        this.lastDtcScanResults.modules.forEach(m => { if (m.dtcs?.length) remaining.push(...m.dtcs); });
        this.lastDtcScanResults.totalDtcCount = remaining.length;
        this.renderDtcsList(this.lastDtcScanResults);
        this.updateCockpitDtcAlert(remaining);
      }

      if (failedModules.length > 0) {
        await showAppDialog({
          title: 'Some Modules Did Not Confirm Clear',
          message: `The following control unit(s) did not confirm clearing fault codes:\n\n• ${failedModules.join('\n• ')}\n\nTheir fault codes remain listed. Confirm ignition is ON (engine OFF) and re-scan.`,
          confirmText: 'OK',
          danger: true
        });
      } else {
        this.showToast(
          isConnected
            ? 'All scanned modules confirmed fault code clear.'
            : 'Cleared offline demo preview (not connected to a vehicle).'
        );
        this.vibrate([50, 50]);
      }
    } catch (err) {
      await showAppDialog({
        title: 'Clear DTCs Failed',
        message: err.message || String(err),
        confirmText: 'Close',
        danger: true
      });
    } finally {
      if (clearBtn) { clearBtn.disabled = false; clearBtn.textContent = 'Clear All'; }
    }
  }

  async exportDtcScanReport() {
    if (!this.lastDtcScanResults || !this.lastDtcScanResults.modules) {
      await showAppDialog({
        title: 'No Scan Report Yet',
        message: 'Run a diagnostic Auto-Scan first before exporting a report.',
        confirmText: 'OK'
      });
      return;
    }

    const res = this.lastDtcScanResults;
    const dateStr = new Date(res.timestamp || Date.now()).toLocaleString();
    const redactVin = !!document.getElementById('chk-redact-vin-export')?.checked;
    const vinStr = redactVin ? '[REDACTED]' : (this.vin || 'VIN Not Read');

    let report = `====================================================\n`;
    report += `vibesODB2 Vehicle Diagnostic Auto-Scan Report\n`;
    report += `Generated: ${dateStr}\n`;
    report += `Vehicle VIN: ${vinStr}\n`;
    report += `Status: ${res.totalDtcCount || 0} Faults Detected across ${res.modules.length} Modules\n`;
    report += `====================================================\n\n`;

    res.modules.forEach(mod => {
      const faultCount = mod.dtcs ? mod.dtcs.length : 0;
      report += `[ Address ${mod.address}: ${mod.name} ] (${faultCount} Fault${faultCount === 1 ? '' : 's'})\n`;
      report += `Part No: ${mod.partNumber || 'N/A'} | Component: ${mod.component || 'VAG ECU'}\n`;
      if (mod.odxName) report += `ASAM/ODX: ${mod.odxName}\n`;
      if (mod.coding) report += `Coding: ${mod.coding}\n`;
      report += `Protocol: ${mod.protocol || 'ISO 15765'}\n`;

      if (faultCount === 0) {
        report += `Status: OK — No Faults Stored\n\n`;
      } else {
        mod.dtcs.forEach(dtc => {
          const vagSuffix = dtc.vagCode && dtc.vagCode !== dtc.code && !dtc.code.includes(dtc.vagCode) ? ` (VAG ${dtc.vagCode})` : '';
          report += `  - Code: ${dtc.code}${vagSuffix} — ${dtc.title}\n`;
          if (dtc.rawHex) report += `    Raw: ${dtc.rawHex}\n`;
          if (dtc.symptom) report += `    Subtype: ${dtc.symptom}\n`;
          report += `    Status: ${dtc.isStatic ? 'Static / Active' : 'Intermittent'}${dtc.statusMask ? ` (${dtc.statusMask})` : ''}\n`;
          if (dtc.meaning) report += `    Meaning: ${dtc.meaning}\n`;
          if (dtc.causes?.length) {
            report += `    Common Causes:\n`;
            dtc.causes.forEach(c => { report += `      * ${c}\n`; });
          }
          if (dtc.fixes?.length) {
            report += `    Suggested Checks:\n`;
            dtc.fixes.forEach(f => { report += `      * ${f}\n`; });
          }
          report += `\n`;
        });
      }
    });

    report += `====================================================\n`;
    report += `Generated by vibesODB2 · https://orviwan.github.io/vibesODB2/\n`;

    try {
      await navigator.clipboard.writeText(report);
      this.showToast(`Diagnostic report copied to clipboard${redactVin ? ' (VIN redacted)' : ''}.`);
    } catch (_) {
      const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vibesodb2_scan_${Date.now()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Diagnostic report downloaded.');
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const app = new VibesApp();
    app.init();
    window.__VIBES_APP__ = app;
    window.app = app;
  });
}
