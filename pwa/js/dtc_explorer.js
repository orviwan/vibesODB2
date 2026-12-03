// vibesODB2 Clean-Room DTC Reference Explorer & Raw UDS / KWP Byte Decoder
// Lets users browse, search, filter, and decode all 1,646+ clean-room fault codes,
// 95+ ISO 14229-1 FTB subtypes, 60+ VAG KWP symptoms, 8-bit status masks, and
// raw 3-byte UDS / 16384-offset KWP inputs completely offline.

import {
  UDS_FTB_CODES,
  VAG_SYMPTOM_CODES,
  decodeDtcStatusByte,
  decodeUdsDtcBytes,
  ensureDtcDatabaseLoaded,
  getDtcDatabaseStats,
  lookupDtc,
  registerCustomDtcs,
  searchDtcDatabase
} from './dtc_db.js';
import { iconSvg } from './icons.js';

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class DtcExplorerController {
  constructor({ showToast, onCustomChanged }) {
    this.showToast = showToast || (() => {});
    this.onCustomChanged = onCustomChanged || (() => {});
    this.query = '';
    this.family = 'all';
    this.severity = 'all';
    this.limit = 60;
    this._initialized = false;
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    await ensureDtcDatabaseLoaded();

    const searchInput = document.getElementById('explorer-search-input');
    const familyGroup = document.getElementById('explorer-family-pills');
    const sevSelect = document.getElementById('explorer-severity-select');
    const loadMoreBtn = document.getElementById('btn-explorer-load-more');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.query = e.target.value;
        this.limit = 60;
        this.renderCatalog();
      });
    }

    if (familyGroup) {
      familyGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-family]');
        if (!btn) return;
        this.family = btn.getAttribute('data-family') || 'all';
        this.limit = 60;
        familyGroup.querySelectorAll('button[data-family]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        this.renderCatalog();
      });
    }

    if (sevSelect) {
      sevSelect.addEventListener('change', (e) => {
        this.severity = e.target.value || 'all';
        this.limit = 60;
        this.renderCatalog();
      });
    }

    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => {
        this.limit += 80;
        this.renderCatalog();
      });
    }

    this._setupRawDecoder();
    this._setupAddCustomCodeForm();
    this._renderFtbReferenceTable();
    this.renderCatalog();
  }

  _setupRawDecoder() {
    const rawInput = document.getElementById('raw-dtc-input');
    const statusInput = document.getElementById('raw-status-input');
    const moduleSelect = document.getElementById('raw-module-select');
    const decodeBtn = document.getElementById('btn-decode-raw-dtc');

    const runDecode = () => this.renderRawDecode();
    if (decodeBtn) decodeBtn.addEventListener('click', runDecode);
    if (rawInput) {
      rawInput.addEventListener('input', runDecode);
      rawInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') runDecode(); });
    }
    if (statusInput) statusInput.addEventListener('input', runDecode);
    if (moduleSelect) moduleSelect.addEventListener('change', runDecode);

    // Quick example chips
    document.querySelectorAll('.btn-raw-example').forEach(btn => {
      btn.addEventListener('click', () => {
        if (rawInput) rawInput.value = btn.getAttribute('data-raw') || '';
        if (statusInput) statusInput.value = btn.getAttribute('data-status') || '';
        if (moduleSelect && btn.getAttribute('data-mod')) {
          moduleSelect.value = btn.getAttribute('data-mod');
        }
        runDecode();
      });
    });

    runDecode();
  }

  renderRawDecode() {
    const rawInput = document.getElementById('raw-dtc-input');
    const statusInput = document.getElementById('raw-status-input');
    const moduleSelect = document.getElementById('raw-module-select');
    const out = document.getElementById('raw-dtc-decode-output');
    if (!out) return;

    const rawVal = (rawInput?.value || '').trim();
    const statusVal = (statusInput?.value || '').trim();
    const modVal = moduleSelect?.value || '0x01';

    if (!rawVal) {
      out.innerHTML = `<p class="muted-note">Enter any SAE code (<code>P0299</code>, <code>B104A-15</code>), 5-digit VAG code (<code>01117</code>), KWP 16384-offset (<code>16683</code>), or raw 3-byte UDS hex (<code>90 4A 15</code>, <code>00 3E 2C</code>).</p>`;
      return;
    }

    const compactHex = rawVal.toUpperCase().replace(/^0X/i, '').replace(/[\s:-]/g, '');
    let decoded = null;
    let modeLabel = 'Code Lookup';

    const statusByte = statusVal ? parseInt(statusVal.replace(/^0x/i, ''), 16) : null;
    const validStatus = Number.isFinite(statusByte) && !Number.isNaN(statusByte) ? (statusByte & 0xFF) : null;

    if (/^[0-9A-F]{6}$/.test(compactHex) && !/^[PCBU]/.test(rawVal.trim().toUpperCase())) {
      const b0 = parseInt(compactHex.slice(0, 2), 16);
      const b1 = parseInt(compactHex.slice(2, 4), 16);
      const b2 = parseInt(compactHex.slice(4, 6), 16);
      const odxName = modVal === '0x02' && b0 === 0x00 ? 'EV_TCMDQ200' : (modVal === '0x01' && b0 === 0x00 ? 'EV_ECM' : null);
      decoded = decodeUdsDtcBytes(b0, b1, b2, validStatus, modVal, { odxName });
      modeLabel = `Raw 3-Byte UDS (${compactHex.slice(0, 2)} ${compactHex.slice(2, 4)} ${compactHex.slice(4, 6)})`;
    } else {
      decoded = lookupDtc(rawVal, validStatus, null, { moduleAddress: modVal });
      modeLabel = /^\d{5}$/.test(rawVal) && Number(rawVal) > 16384 ? 'KWP2000 16384-Offset Cross-Reference' : 'Standard / VAG Lookup';
    }

    const statusDec = validStatus !== null ? decodeDtcStatusByte(validStatus) : null;
    const statusPillsHtml = statusDec && statusDec.flags.length > 0
      ? `<div class="status-bit-row">${statusDec.flags.map(f => `<span class="pill pill-${f.tone}" title="Bit ${f.bit} (${f.mask})">${esc(f.short)}</span>`).join('')}</div>`
      : '';

    const sourcePill = decoded.source === 'custom'
      ? '<span class="pill pill-violet">Custom Dictionary</span>'
      : decoded.isKnown
        ? '<span class="pill pill-ok">Clean-Room Reference</span>'
        : '<span class="pill pill-neutral">Unlisted — Byte Decode</span>';

    out.innerHTML = `
      <div class="decode-result-card">
        <div class="decode-result-head">
          <div class="decode-code-group">
            <span class="mono-code">${esc(decoded.code)}</span>
            <strong>${esc(decoded.title)}</strong>
          </div>
          <div class="pill-group">
            ${sourcePill}
            <span class="pill pill-info">${esc(modeLabel)}</span>
          </div>
        </div>
        <div class="decode-meta">
          <span>System: <strong>${esc(decoded.system)}</strong></span>
          ${decoded.saeCode && decoded.saeCode !== decoded.code ? `<span>SAE: <code>${esc(decoded.saeCode)}</code></span>` : ''}
          ${decoded.vagCode ? `<span>VAG Ref: <code>${esc(decoded.vagCode)}</code></span>` : ''}
          ${decoded.rawHex ? `<span>Raw: <code>${esc(decoded.rawHex)}</code></span>` : ''}
          ${decoded.symptom ? `<span>Subtype: <strong class="text-warn">${esc(decoded.symptom)}</strong></span>` : ''}
        </div>
        ${statusPillsHtml}
        <p class="decode-meaning">${esc(decoded.meaning)}</p>
        ${decoded.symptomDetail ? `<p class="decode-subnote"><strong>Failure Subtype Detail:</strong> ${esc(decoded.symptomDetail)}</p>` : ''}
        ${decoded.causes?.length ? `<div class="decode-lists"><div><span class="mini-label">Common Inspection Points</span><ul>${decoded.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div><div><span class="mini-label">Suggested Checks</span><ul>${(decoded.fixes || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div></div>` : ''}
      </div>
    `;
  }

  _setupAddCustomCodeForm() {
    const form = document.getElementById('form-add-custom-dtc');
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = (document.getElementById('custom-dtc-code')?.value || '').trim().toUpperCase();
      const title = (document.getElementById('custom-dtc-title')?.value || '').trim();
      const system = (document.getElementById('custom-dtc-system')?.value || '').trim();
      const meaning = (document.getElementById('custom-dtc-meaning')?.value || '').trim();
      const severity = document.getElementById('custom-dtc-severity')?.value || 'warning';

      if (!code || !title) {
        this.showToast('Enter both a fault code and a title.', 'warning');
        return;
      }

      registerCustomDtcs({
        [code]: {
          title,
          system: system || undefined,
          meaning: meaning || title,
          causes: [],
          fixes: [],
          severity
        }
      }, true);

      form.reset();
      this.renderCatalog();
      this.onCustomChanged();
      this.showToast(`Saved custom fault code ${code} to local browser storage.`);
    });
  }

  _renderFtbReferenceTable() {
    const ftbBody = document.getElementById('ftb-reference-tbody');
    const symBody = document.getElementById('vag-symptom-tbody');

    if (ftbBody) {
      const entries = Object.entries(UDS_FTB_CODES)
        .map(([k, v]) => [Number(k), v])
        .sort((a, b) => a[0] - b[0]);
      ftbBody.innerHTML = entries.map(([num, info]) => `
        <tr>
          <td class="mono">0x${num.toString(16).padStart(2, '0').toUpperCase()}</td>
          <td><strong>${esc(info.label)}</strong></td>
          <td class="muted">${esc(info.description)}</td>
        </tr>
      `).join('');
    }

    if (symBody) {
      const entries = Object.entries(VAG_SYMPTOM_CODES).sort((a, b) => a[0].localeCompare(b[0]));
      symBody.innerHTML = entries.map(([code, info]) => `
        <tr>
          <td class="mono">${esc(code)}</td>
          <td><strong>${esc(info.label)}</strong></td>
          <td class="muted">${esc(info.description)}</td>
        </tr>
      `).join('');
    }
  }

  renderCatalog() {
    const listEl = document.getElementById('explorer-results-list');
    const countEl = document.getElementById('explorer-results-summary');
    const loadMoreBtn = document.getElementById('btn-explorer-load-more');
    if (!listEl) return;

    const search = searchDtcDatabase(this.query, {
      family: this.family,
      severity: this.severity,
      limit: this.limit
    });

    // Update family counts on pills
    for (const [famKey, cnt] of Object.entries(search.familyCounts)) {
      const span = document.getElementById(`fam-count-${famKey.toLowerCase()}`);
      if (span) span.textContent = cnt.toLocaleString();
    }

    const stats = getDtcDatabaseStats();
    if (countEl) {
      const kwpHint = search.resolvedSaeFromKwp
        ? ` — KWP ${this.query.trim()} cross-references ${search.resolvedSaeFromKwp}`
        : '';
      countEl.textContent = `Showing ${search.results.length.toLocaleString()} of ${search.totalMatched.toLocaleString()} matches (${stats.totalCodes.toLocaleString()} bundled${stats.customCodes ? ` + ${stats.customCodes} custom` : ''})${kwpHint}`;
    }

    if (loadMoreBtn) {
      loadMoreBtn.style.display = search.totalMatched > search.results.length ? 'inline-flex' : 'none';
      loadMoreBtn.textContent = `Show More (${(search.totalMatched - search.results.length).toLocaleString()} remaining)`;
    }

    if (search.results.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          ${iconSvg('search', 'icon-lg')}
          <p>No fault codes matched <strong>${esc(this.query || this.family)}</strong>. Try the Raw Byte Decoder above or add a custom entry.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = search.results.map(item => {
      const sevClass = item.severity === 'danger' ? 'pill-danger' : (item.severity === 'info' ? 'pill-info' : 'pill-warn');
      const sevLabel = item.severity === 'danger' ? 'Critical' : (item.severity === 'info' ? 'Advisory' : 'Warning');
      return `
        <details class="code-ref-item">
          <summary class="code-ref-summary">
            <span class="code-ref-code mono">${esc(item.code)}</span>
            <span class="code-ref-title">${esc(item.title)}</span>
            <span class="code-ref-badges">
              <span class="pill pill-neutral">${esc(item.system)}</span>
              <span class="pill ${sevClass}">${sevLabel}</span>
              ${item.source === 'custom' ? '<span class="pill pill-violet">Custom</span>' : ''}
            </span>
          </summary>
          <div class="code-ref-body">
            <p class="code-ref-meaning">${esc(item.meaning)}</p>
            ${item.vagCode ? `<p class="code-ref-alias">VAG 5-digit cross-reference: <code>${esc(item.vagCode)}</code></p>` : ''}
            <div class="decode-lists">
              ${item.causes?.length ? `<div><span class="mini-label">Typical Causes</span><ul>${item.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
              ${item.fixes?.length ? `<div><span class="mini-label">Inspection Checks</span><ul>${item.fixes.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
            </div>
          </div>
        </details>
      `;
    }).join('');
  }
}
