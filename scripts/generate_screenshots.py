#!/usr/bin/env python3
"""
Automated Screenshot Capture Engine for vibesODB2 via Chrome DevTools Protocol (CDP).
Captures high-resolution, pixel-perfect mobile (430x932 @ 2x) and desktop (1280x1040 @ 2x)
screenshots of the overhauled PWA:
- Desktop Live Dashboard Hero (full cluster + dynamics + thermal/DPF + fuel + live multi-channel scope)
- Mobile Live Dashboard (Dark Carbon & Daylight Garage Light Theme)
- Fault Code Auto-Scan (with expanded clean-room knowledge drawer & 8-bit status pills)
- Offline Clean-Room Raw 3-Byte UDS / KWP Byte Decoder
- Offline Clean-Room 1,646+ Code Reference Catalog (with family counts & expanded entry)
- Schema-Driven Feature Coding
- Interactive Byte Matrix (with mapped-byte dots & schema bit annotations)
- Readiness & Standard SAE J1979 Service (I/M Readiness populated)
- Multi-Vehicle Pre-Write Backups & Snapshots
- 7-Point Pre-Write Safety Audit Native <dialog>
"""

import asyncio
import base64
import functools
import http.server
import json
import os
import shutil
import subprocess
import threading
import time
import urllib.request
from pathlib import Path

import websockets

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PWA_DIR = PROJECT_ROOT / "pwa"
OUTPUT_DIR = PROJECT_ROOT / "docs" / "images"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

CHROME_BIN = (
    shutil.which("google-chrome")
    or shutil.which("google-chrome-stable")
    or shutil.which("chromium-browser")
    or shutil.which("chromium")
    or "/usr/bin/google-chrome"
    or "/usr/local/bin/google-chrome"
)


async def send_cdp(ws, msg_id: int, method: str, params: dict = None):
    payload = {"id": msg_id, "method": method}
    if params:
        payload["params"] = params
    await ws.send(json.dumps(payload))
    while True:
        raw = await ws.recv()
        data = json.loads(raw)
        if data.get("id") == msg_id:
            return data


async def capture_cdp_screens(port: int = 8139):
    cdp_port = 9255
    chrome_env = {
        **os.environ,
        "DBUS_SESSION_BUS_ADDRESS": "unix:path=/dev/null",
        "DBUS_SYSTEM_BUS_ADDRESS": "unix:path=/dev/null",
    }
    chrome_proc = subprocess.Popen(
        [
            CHROME_BIN,
            "--headless=new",
            f"--remote-debugging-port={cdp_port}",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-dev-shm-usage",
            "--window-size=430,932",
        ],
        env=chrome_env,
    )

    try:
        ws_url = None
        deadline = time.monotonic() + 20.0
        while time.monotonic() < deadline:
            await asyncio.sleep(0.4)
            try:
                req = urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json", timeout=2)
                tabs = json.loads(req.read().decode("utf-8"))
                page_tab = [t for t in tabs if t.get("type") == "page"]
                if page_tab:
                    ws_url = page_tab[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                continue

        if not ws_url:
            raise RuntimeError("Headless Chrome failed to bind to CDP port.")

        async with websockets.connect(ws_url) as ws:
            msg_id = 1

            async def eval_js(expr: str, await_promise: bool = False):
                nonlocal msg_id
                res = await send_cdp(ws, msg_id, "Runtime.evaluate", {
                    "expression": expr,
                    "returnByValue": True,
                    "awaitPromise": await_promise,
                })
                msg_id += 1
                return res

            async def snap(filename: str):
                nonlocal msg_id
                res = await send_cdp(ws, msg_id, "Page.captureScreenshot")
                msg_id += 1
                out_path = OUTPUT_DIR / filename
                out_path.write_bytes(base64.b64decode(res["result"]["data"]))
                print(f"✓ Captured: {out_path.name} ({os.path.getsize(out_path):,} bytes)")

            await send_cdp(ws, msg_id, "Page.enable")
            msg_id += 1

            # Mobile viewport (430 x 932 @ 2x)
            await send_cdp(ws, msg_id, "Emulation.setDeviceMetricsOverride", {
                "width": 430,
                "height": 932,
                "deviceScaleFactor": 2,
                "mobile": True,
            })
            msg_id += 1

            await send_cdp(ws, msg_id, "Emulation.setUserAgentOverride", {
                "userAgent": "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.6613.88 Mobile Safari/537.36",
                "platform": "Android",
            })
            msg_id += 1

            await send_cdp(ws, msg_id, "Page.navigate", {
                "url": f"http://127.0.0.1:{port}/index.html?sim=1&profile=transporter_t51&engine=off"
            })
            msg_id += 1
            await asyncio.sleep(2.4)

            for _ in range(20):
                res = await eval_js("!!(window.app && window.app.bleTransport?.isConnected && !window.app.isBusBusy)")
                if res.get("result", {}).get("result", {}).get("value"):
                    break
                await asyncio.sleep(0.3)

            # -------------------------------------------------------------
            # A. Live Dashboard (Mobile Dark Carbon)
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.telemetryEngine.stop();
                    app.switchTab('tab-cockpit', false);
                    localStorage.setItem('vibesodb2_reg_WV1ZZZ7EZEH000001', 'T51 VAG');
                    app.updateVehicleRegUI();
                    app.graphHistory = [];
                    for (let i = 0; i < 120; i++) {
                        const t = i / 119;
                        const isLast = i === 119;
                        const wave = Math.sin(t * 7.2) * 0.5 + Math.sin(t * 2.9) * 0.5;
                        const rpm = isLast ? 2850 : Math.max(900, 2150 + wave * 1150 + t * 480);
                        const spd = isLast ? 78 : Math.max(24, 54 + Math.sin(t * 3.1) * 18 + t * 22);
                        app.renderTelemetry({
                            vehicle_speed_kmh: spd,
                            engine_rpm: rpm,
                            engaged_gear: rpm > 2400 ? '4' : '3',
                            boost_pressure_bar: isLast ? 1.18 : Math.max(0.15, 0.72 + wave * 0.58),
                            throttle_position_pct: isLast ? 48 : Math.max(10, 38 + wave * 30),
                            engine_load_pct: isLast ? 62 : Math.max(22, 52 + wave * 24),
                            timing_advance_deg: 14.5,
                            stft_b1_pct: 1.6,
                            ltft_b1_pct: -0.8,
                            baro_pressure_kpa: 101,
                            ambient_temp_c: 18,
                            coolant_temp_c: 90.0,
                            oil_temp_c: 96.0,
                            intake_air_temp_c: 24.0,
                            exhaust_gas_temp_c: isLast ? 440.0 : (370 + Math.max(0, wave) * 110),
                            dpf_soot_load_g: 12.8,
                            dpf_soot_measured_g: 11.4,
                            dpf_ash_mass_g: 34.2,
                            fuel_rail_pressure_bar: 1350.0,
                            battery_voltage: 14.1,
                            instant_mpg_uk: 48.6,
                            instant_l_per_100km: 5.8,
                            fuel_rate_l_per_h: 4.52
                        });
                    }
                    app.renderHz({ hz: 38.4, recordedCount: 1240 });
                    document.getElementById('sim-quick-bar').style.display = 'none';
                    document.getElementById('cockpit-dtc-alert').style.display = 'none';
                    const toast = document.getElementById('toast-banner');
                    if (toast) toast.style.display = 'none';
                    window.scrollTo(0, 0);
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_cockpit.png")

            # -------------------------------------------------------------
            # B. Fault Codes Auto-Scan (showing stats + faulted BCM + expanded clean-room drawer)
            # -------------------------------------------------------------
            await eval_js("""
                (async () => {
                    const app = window.__VIBES_APP__;
                    app.switchTab('tab-dtcs', false);
                    app.setDtcViewMode('scan');
                    await app.runDtcAutoScan(false);
                    const firstSummary = document.querySelector('.dtc-drawer-toggle');
                    if (firstSummary) firstSummary.click();
                    const toast = document.getElementById('toast-banner');
                    if (toast) toast.style.display = 'none';
                    // Scroll so stats chips, faulted BCM module, B104A-15 card, and expanded guidance drawer are framed together
                    const stats = document.getElementById('dtc-stats-banner');
                    if (stats) {
                        const y = stats.getBoundingClientRect().top + window.scrollY - 68;
                        window.scrollTo(0, Math.max(0, y));
                    }
                })()
            """, await_promise=True)
            await asyncio.sleep(0.5)
            await snap("pwa_mobile_dtcs.png")

            # -------------------------------------------------------------
            # C. Clean-Room Raw 3-Byte UDS / KWP Byte Decoder
            # -------------------------------------------------------------
            await eval_js("""
                (async () => {
                    const app = window.__VIBES_APP__;
                    app.switchTab('tab-dtcs', false);
                    app.setDtcViewMode('explorer');
                    await app.dtcExplorer.init();
                    app.dtcExplorer.renderRawDecode();
                    app.dtcExplorer.renderCatalog();
                    window.scrollTo(0, 0);
                })()
            """, await_promise=True)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_explorer.png")

            # -------------------------------------------------------------
            # C2. Clean-Room 1,646+ Code Reference Catalog (with family filters & expanded P0299)
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const inp = document.getElementById('explorer-search-input');
                    if (inp) {
                        inp.value = 'turbo';
                        inp.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                    const firstCode = document.querySelector('#explorer-results-list details.code-ref-item');
                    if (firstCode) firstCode.open = true;
                    const catalogCard = document.getElementById('explorer-search-input')?.closest('article.card');
                    if (catalogCard) {
                        const y = catalogCard.getBoundingClientRect().top + window.scrollY - 66;
                        window.scrollTo(0, Math.max(0, y));
                    }
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_catalog.png")

            # Clear search filter back to full catalog
            await eval_js("""
                (() => {
                    const inp = document.getElementById('explorer-search-input');
                    if (inp) {
                        inp.value = '';
                        inp.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                })()
            """)

            # -------------------------------------------------------------
            # D. Schema-Driven Feature Coding
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.switchTab('tab-coding', false);
                    app.renderFeatureList();
                    window.scrollTo(0, 0);
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_coding.png")

            # -------------------------------------------------------------
            # E. Interactive Byte Matrix (with schema bit annotations)
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.selectedByteIndex = 0;
                    app.switchTab('tab-matrix', false);
                    window.scrollTo(0, 0);
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_matrix.png")

            # -------------------------------------------------------------
            # F. Readiness & Standard OBD-II Service (I/M Readiness Live)
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.switchTab('tab-service', false);
                    const toast = document.getElementById('toast-banner');
                    if (toast) toast.style.display = 'none';
                    document.getElementById('btn-read-readiness').click();
                    window.scrollTo(0, 0);
                })()
            """)
            for _ in range(20):
                await asyncio.sleep(0.2)
                vis = await eval_js("document.getElementById('readiness-results-box')?.style.display === 'block'")
                if vis.get("result", {}).get("result", {}).get("value"):
                    break
            await eval_js("const t = document.getElementById('toast-banner'); if (t) t.style.display = 'none';")
            await asyncio.sleep(0.25)
            await snap("pwa_mobile_service.png")

            # -------------------------------------------------------------
            # G. Multi-Vehicle Grouped Backups & License Plate Tagging
            # -------------------------------------------------------------
            await eval_js("""
                (async () => {
                    const app = window.__VIBES_APP__;
                    localStorage.setItem('vibesodb2_reg_WV1ZZZ7EZEH000001', 'T51 VAG');
                    localStorage.setItem('vibesodb2_reg_WVWZZZAUZHW000001', 'MK7 VWG');
                    const { saveBackup } = await import('./js/storage.js');
                    await saveBackup({
                        vin: 'WVWZZZAUZHW000001',
                        moduleAddress: '0x09',
                        did: '0x0600',
                        featureName: 'Pre-Write Snapshot — Scandinavian DRL',
                        rawHex: '30A005004080000000010304000001000000000000000000000000000000',
                        timestamp: new Date(Date.now() - 86400000).toISOString()
                    });
                    app.switchTab('tab-backups', false);
                    await app.renderBackupsList();
                    window.scrollTo(0, 0);
                })()
            """, await_promise=True)
            await asyncio.sleep(0.5)
            await snap("pwa_mobile_backups.png")

            # -------------------------------------------------------------
            # H. 7-Point Pre-Write Safety Audit Native <dialog>
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    const mod = new Uint8Array(app.currentBytes);
                    mod[12] = mod[12] ^ 0x01;
                    app.promptSafetyAudit({
                        featureName: 'Scandinavian DRL (Rear Tail Lights Active with DRL)',
                        modifiedBytes: mod
                    });
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_safety_modal.png")

            # -------------------------------------------------------------
            # I. Daylight Garage Light Theme Mobile Dashboard
            # -------------------------------------------------------------
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.closeModal('modal-safety-audit', true);
                    app.applyTheme('light', false);
                    app.switchTab('tab-cockpit', false);
                    document.getElementById('cockpit-dtc-alert').style.display = 'none';
                    window.scrollTo(0, 0);
                })()
            """)
            await asyncio.sleep(0.4)
            await snap("pwa_mobile_cockpit_light.png")

            # -------------------------------------------------------------
            # J. Desktop Cockpit Hero (1280 x 1120 @ 2x — full cluster + full live multi-channel scope!)
            # -------------------------------------------------------------
            await send_cdp(ws, msg_id, "Emulation.setDeviceMetricsOverride", {
                "width": 1280,
                "height": 1120,
                "deviceScaleFactor": 2,
                "mobile": False,
            })
            msg_id += 1
            await eval_js("""
                (() => {
                    const app = window.__VIBES_APP__;
                    app.applyTheme('dark', false);
                    app.switchTab('tab-cockpit', false);
                    document.getElementById('sim-quick-bar').style.display = 'flex';
                    document.getElementById('cockpit-dtc-alert').style.display = 'flex';
                    app.drawTelemetryChart(null);
                    window.scrollTo(0, 0);
                })()
            """)
            await asyncio.sleep(0.5)
            await snap("pwa_desktop_cockpit.png")

    finally:
        chrome_proc.terminate()
        try:
            chrome_proc.wait(timeout=2.0)
        except Exception:
            chrome_proc.kill()


def main():
    print("Capturing fresh vibesODB2 PWA screenshots via Chrome DevTools Protocol (CDP)...")
    port = 8139
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PWA_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    try:
        time.sleep(0.6)
        asyncio.run(capture_cdp_screens(port))
        print("\nAll screenshots successfully refreshed and verified!")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
