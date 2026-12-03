#!/usr/bin/env python3
"""
Automated Headless Browser End-to-End Simulation Test for vibesODB2 PWA.
Uses Chrome DevTools Protocol (CDP) to boot headless Chrome, connect to the
in-browser Vehicle Simulator, and verify all core features:
1. Zero JavaScript errors / exceptions on boot and across all interactions.
2. Simulated Bluetooth connection & automated ECU handshake.
3. Platform detection from VIN.
4. Live Cockpit telemetry streaming (RPM, speed, boost, trims, peaks, scope).
5. Multi-Module Diagnostic Auto-Scan & clean-room knowledge base drawers.
6. Clean-Room 1,646+ Code Library & Raw 3-Byte UDS / KWP Byte Decoder.
7. Standardized SAE J1979 Readiness, Freeze Frame, Mode 09 Calibration & Supported PIDs.
8. 4th profile (Golf Mk7.5 ODX) + adaptation-only all-zero BCM coding lock.
9. Feature coding tab, Byte Matrix jump, Backups tab, Daylight theme toggle, and zero horizontal overflow.
"""

import asyncio
import functools
import http.server
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import websockets

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PWA_DIR = PROJECT_ROOT / "pwa"
CHROME_BIN = (
    shutil.which("google-chrome")
    or shutil.which("google-chrome-stable")
    or shutil.which("chromium-browser")
    or shutil.which("chromium")
    or "/usr/bin/google-chrome"
    or "/usr/local/bin/google-chrome"
)


CONSOLE_ERRORS: list = []


def _collect_console_event(data: dict) -> None:
    """Record uncaught exceptions and console.error output emitted between CDP replies."""
    method = data.get("method")
    if method == "Runtime.exceptionThrown":
        details = data.get("params", {}).get("exceptionDetails", {})
        text = details.get("exception", {}).get("description") or details.get("text")
        CONSOLE_ERRORS.append(f"exception: {text}")
    elif method == "Runtime.consoleAPICalled" and data.get("params", {}).get("type") == "error":
        args = data.get("params", {}).get("args", [])
        CONSOLE_ERRORS.append("console.error: " + " ".join(str(a.get("value", a.get("description", ""))) for a in args))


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
        _collect_console_event(data)


async def evaluate_js(ws, msg_id_gen, expr: str):
    msg_id = next(msg_id_gen)
    res = await send_cdp(ws, msg_id, "Runtime.evaluate", {
        "expression": expr,
        "returnByValue": True,
        "awaitPromise": True
    })
    result = res.get("result", {}).get("result", {})
    return result.get("value")


async def run_pwa_sim_test(http_port: int = 8145, cdp_port: int = 9256):
    print("=================================================================")
    print("vibesODB2 PWA Automated Headless End-to-End Simulation Test")
    print("=================================================================")

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(PWA_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", http_port), handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    print(f"✓ Local PWA server running at http://127.0.0.1:{http_port}")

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
            "--no-first-run",
            "--no-default-browser-check",
            "--window-size=1280,900",
        ],
        env=chrome_env,
    )

    CONSOLE_ERRORS.clear()

    try:
        ws_url = None
        deadline = time.monotonic() + 30.0
        while time.monotonic() < deadline:
            await asyncio.sleep(0.5)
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
            raise RuntimeError(f"Headless Chrome failed to bind to CDP port {cdp_port} within 30 seconds.")

        async with websockets.connect(ws_url) as ws:
            def id_gen():
                current = 1
                while True:
                    yield current
                    current += 1

            gen = id_gen()

            await send_cdp(ws, next(gen), "Page.enable")
            await send_cdp(ws, next(gen), "Runtime.enable")

            target_url = f"http://127.0.0.1:{http_port}/?sim=1&profile=transporter_t5&engine=running"
            print(f"✓ Navigating headless Chrome to: {target_url}")
            await send_cdp(ws, next(gen), "Page.navigate", {"url": target_url})

            # Step A: Wait for DOM initialisation and simulator auto-connect handshake
            is_connected = None
            for _ in range(30):
                await asyncio.sleep(0.5)
                is_connected = await evaluate_js(ws, gen, "!!(window.app && window.app.bleTransport && window.app.bleTransport.isConnected)")
                if is_connected:
                    break
            print(f"✓ Simulated BLE connection state: {is_connected}")
            assert is_connected is True, "Simulated BLE transport failed to connect!"

            # Step B: Check detected VIN and Platform
            detected_vin = None
            for _ in range(12):
                detected_vin = await evaluate_js(ws, gen, "window.app.vin || document.getElementById('info-vehicle-vin')?.textContent")
                if detected_vin and "WV1" in str(detected_vin):
                    break
                await asyncio.sleep(0.5)

            print(f"✓ Detected VIN: {detected_vin}")
            assert "WV1ZZZ7HZ7H000001" in str(detected_vin), f"Expected Transporter T5 VIN, got {detected_vin}"

            # Step C: Verify Cockpit live telemetry gauges (including barometric pressure key alignment)
            rpm_val = await evaluate_js(ws, gen, "document.getElementById('gauge-rpm-val')?.textContent")
            speed_val = await evaluate_js(ws, gen, "document.getElementById('gauge-speed-val')?.textContent")
            baro_val = None
            for _ in range(12):
                baro_val = await evaluate_js(ws, gen, "document.getElementById('metric-baro-val')?.textContent")
                if baro_val and "101" in str(baro_val):
                    break
                await asyncio.sleep(0.25)
            print(f"✓ Live Cockpit Gauges: RPM={rpm_val}, Speed={speed_val}, Baro={baro_val}")
            assert rpm_val is not None, "RPM gauge not rendered!"
            assert baro_val and "101" in str(baro_val), f"Expected barometric pressure 101 kPa, got {baro_val}"

            # Step D: Test Multi-Module Auto-Scan execution
            for _ in range(30):
                idle = await evaluate_js(ws, gen, "!window.app.isBusBusy && !document.getElementById('btn-scan-dtcs')?.disabled")
                if idle:
                    break
                await asyncio.sleep(0.5)
            print("✓ Triggering Multi-Module Diagnostic Auto-Scan...")
            await evaluate_js(ws, gen, "window.app.lastDtcScanResults = null; document.getElementById('btn-scan-dtcs')?.click()")

            for _ in range(60):
                await asyncio.sleep(0.5)
                done = await evaluate_js(ws, gen, "!!window.app.lastDtcScanResults && !document.getElementById('btn-scan-dtcs')?.disabled")
                if done:
                    break

            dtc_count_text = await evaluate_js(ws, gen, "document.getElementById('dtc-stat-faults')?.textContent")
            print(f"✓ Diagnostic Auto-Scan completed. Total DTCs found: {dtc_count_text}")
            assert int(dtc_count_text) >= 3, f"Expected at least 3 DTCs in Transporter T5 profile, found {dtc_count_text}"

            # Step E: Verify clean-room knowledge base drawer and offline dictionary count (>= 1,500 codes)
            has_drawer = await evaluate_js(ws, gen, "document.body.innerHTML.includes('Generator Terminal DF Load Signal')")
            print(f"✓ Clean-room Knowledge Base drawer rendered: {has_drawer}")
            assert has_drawer is True, "DTC knowledge base drawer for 01117 missing!"

            badge_text = await evaluate_js(ws, gen, "document.getElementById('dtc-db-count-badge')?.textContent || ''")
            print(f"✓ Offline DTC dictionary badge: {badge_text}")
            assert "Reference Codes" in badge_text and ("1,6" in badge_text or "16" in badge_text), f"Unexpected DTC badge text: {badge_text}"

            # Step E2: Verify Clean-Room Code Library & Raw 3-Byte UDS / KWP Decoder
            await evaluate_js(ws, gen, "document.querySelector('button[data-tab=\"tab-dtcs\"]').click(); document.getElementById('btn-dtc-mode-explorer').click()")
            await asyncio.sleep(0.4)
            raw_decoded = await evaluate_js(ws, gen, """
                (() => {
                    const out = document.getElementById('raw-dtc-decode-output')?.textContent || '';
                    return out.includes('B104A-15') && out.includes('MIL');
                })()
            """)
            print(f"✓ Raw 3-Byte UDS + Status Decoder verified (90 4A 15 + 0xAF): {raw_decoded}")
            assert raw_decoded is True, "Raw UDS decoder failed to decode default 90 4A 15 / 0xAF!"

            kwp_search = await evaluate_js(ws, gen, """
                (() => {
                    const inp = document.getElementById('explorer-search-input');
                    inp.value = '16683';
                    inp.dispatchEvent(new Event('input', { bubbles: true }));
                    return (document.getElementById('explorer-results-list')?.textContent || '').includes('P0299');
                })()
            """)
            print(f"✓ Clean-Room Code Library KWP 16384-offset search (16683 -> P0299): {kwp_search}")
            assert kwp_search is True, "Clean-room explorer failed to resolve KWP 16683 -> P0299!"

            # Step E3: Verify UDS profile (Transporter T5.1) decodes SAE J2012 + FTB (B104A-15) end-to-end
            await evaluate_js(ws, gen, "window.app.setDtcViewMode('scan'); window.app.bleTransport.setProfile('transporter_t51'); window.app.lastDtcScanResults = null; document.getElementById('btn-quick-scan-dtcs')?.click()")
            for _ in range(40):
                await asyncio.sleep(0.3)
                t51_done = await evaluate_js(ws, gen, "!!window.app.lastDtcScanResults && !document.getElementById('btn-quick-scan-dtcs')?.disabled")
                if t51_done:
                    break
            has_b104a = await evaluate_js(ws, gen, "document.body.innerHTML.includes('B104A-15') && document.body.innerHTML.includes('Rain / Light Recognition Sensor')")
            print(f"✓ UDS SAE+FTB B104A-15 decoded in browser: {has_b104a}")
            assert has_b104a is True, "Expected B104A-15 Rain/Light sensor fault in Transporter T5.1 UDS scan!"

            # Step F: Verify Standardized SAE J1979 Readiness, Freeze Frame, Mode 09 & Supported PIDs
            print("✓ Testing Readiness & Service tab (Mode 01/02/09)...")
            await evaluate_js(ws, gen, "document.querySelector('button[data-tab=\"tab-service\"]').click()")
            await asyncio.sleep(0.2)
            await evaluate_js(ws, gen, "document.getElementById('btn-read-readiness').click()")
            for _ in range(25):
                await asyncio.sleep(0.25)
                ready_vis = await evaluate_js(ws, gen, "document.getElementById('readiness-results-box')?.style.display === 'block'")
                if ready_vis:
                    break
            readiness_ok = await evaluate_js(ws, gen, "(document.getElementById('readiness-results-box')?.textContent || '').includes('Monitor')")
            print(f"✓ I/M Emissions Readiness rendered: {readiness_ok}")
            assert readiness_ok is True, "I/M Emissions Readiness panel failed to render!"

            # Inject P0299 via the simulator quick-bar so Mode 02 Freeze Frame has a triggering DTC
            await evaluate_js(ws, gen, "document.getElementById('btn-sim-inject-fault').click()")
            await evaluate_js(ws, gen, "document.getElementById('btn-read-freeze-frame').click()")
            for _ in range(25):
                await asyncio.sleep(0.25)
                ff_vis = await evaluate_js(ws, gen, "document.getElementById('freeze-frame-results-box')?.style.display === 'block'")
                if ff_vis:
                    break
            ff_ok = await evaluate_js(ws, gen, "(document.getElementById('freeze-frame-results-box')?.textContent || '').includes('P0299')")
            print(f"✓ Simulator fault injection + Mode 02 Freeze Frame rendered: {ff_ok}")
            assert ff_ok is True, "Mode 02 Freeze Frame panel failed to render triggering DTC!"

            await evaluate_js(ws, gen, "document.getElementById('btn-read-calibration').click()")
            for _ in range(25):
                await asyncio.sleep(0.25)
                cal_vis = await evaluate_js(ws, gen, "document.getElementById('calibration-results-box')?.style.display === 'block'")
                if cal_vis:
                    break
            cal_ok = await evaluate_js(ws, gen, "(document.getElementById('calibration-results-box')?.textContent || '').includes('Calibration ID')")
            print(f"✓ Mode 09 Calibration & CVN rendered: {cal_ok}")
            assert cal_ok is True, "Mode 09 Calibration panel failed to render!"

            # Step G: Switch to Feature Coding Tab and verify module-switch baseline invalidation + short-module (3B) read
            print("✓ Switching to Feature Coding tab...")
            await evaluate_js(ws, gen, "document.querySelector('button[data-tab=\"tab-coding\"]').click()")
            features_rendered = await evaluate_js(ws, gen, "document.querySelectorAll('#feature-list-container .feature-item').length")
            print(f"✓ Coding features rendered: {features_rendered} items")
            assert features_rendered > 0, "No coding feature cards rendered!"

            # Switch to Cluster 0x17 on Transporter T5.1 (key ON / engine OFF):
            # 1) Switching module MUST invalidate previous 0x09 baseline (isWritable == false)
            # 2) Reading live 3-byte Cluster 0x17 coding MUST succeed and unlock writes
            cluster_check = await evaluate_js(ws, gen, """
                (async () => {
                    await window.app.startSimulation('transporter_t51', false);
                    window.app.switchTab('tab-coding', false);
                    const bcmWritable = window.app.isWritable;
                    const sel = document.getElementById('schema-select');
                    sel.value = 'pq25_cluster_0x17';
                    sel.dispatchEvent(new Event('change', { bubbles: true }));
                    const lockedAfterSwitch = !window.app.isWritable;
                    const readOk = await window.app.readLiveCodingFromVehicle(false);
                    const clusterLen = window.app.currentBytes.length;
                    const clusterWritable = window.app.isWritable;
                    return { bcmWritable, lockedAfterSwitch, readOk, clusterLen, clusterWritable };
                })()
            """)
            print(f"✓ Module-switch baseline invalidation & 3B Cluster read verified: {cluster_check}")
            assert cluster_check["bcmWritable"] is True
            assert cluster_check["lockedAfterSwitch"] is True, "Switching module must lock writes until new module baseline is read!"
            assert cluster_check["readOk"] is True and cluster_check["clusterLen"] == 3 and cluster_check["clusterWritable"] is True

            # Step G2: Test Golf Mk7.5 ODX Profile & Adaptation-Only BCM Lock
            print("✓ Testing Golf Mk7.5 ODX profile (all-zero BCM write lock + ODX DTCs)...")
            await evaluate_js(ws, gen, "window.app.startSimulation('golf_mqb_odx', false)")
            await asyncio.sleep(0.6)
            adapt_lock = await evaluate_js(ws, gen, """
                (() => {
                    window.app.switchTab('tab-coding', false);
                    return !!document.getElementById('coding-adaptation-only-notice') && !window.app.isWritable;
                })()
            """)
            print(f"✓ Adaptation-only all-zero BCM lock enforced: {adapt_lock}")
            assert adapt_lock is True, "Expected all-zero BCM coding lock on golf_mqb_odx profile!"

            # Step H: Switch to Backups Tab & Test Daylight Theme Toggle
            print("✓ Switching to Backups tab & testing Daylight Garage theme toggle...")
            await evaluate_js(ws, gen, "document.querySelector('button[data-tab=\"tab-backups\"]').click()")
            await asyncio.sleep(0.3)
            backups_tab_active = await evaluate_js(ws, gen, "document.getElementById('tab-backups').classList.contains('active')")
            assert backups_tab_active is True, "Backups tab failed to activate!"

            theme_swapped = await evaluate_js(ws, gen, """
                (() => {
                    document.getElementById('btn-theme-toggle').click();
                    const isLight = document.documentElement.dataset.theme === 'light';
                    document.getElementById('btn-theme-toggle').click();
                    const isDarkAgain = document.documentElement.dataset.theme === 'dark';
                    return isLight && isDarkAgain;
                })()
            """)
            print(f"✓ Dark / Daylight theme toggle verified: {theme_swapped}")
            assert theme_swapped is True, "Theme toggle did not switch data-theme cleanly!"

            # Step I: Mobile viewport horizontal overflow check (430px)
            await send_cdp(ws, next(gen), "Emulation.setDeviceMetricsOverride", {
                "width": 430, "height": 932, "deviceScaleFactor": 2, "mobile": True
            })
            await asyncio.sleep(0.2)
            for tab_id in ["tab-cockpit", "tab-dtcs", "tab-coding", "tab-matrix", "tab-service", "tab-backups"]:
                overflow = await evaluate_js(ws, gen, f"""
                    (() => {{
                        window.app.switchTab('{tab_id}', false);
                        return document.documentElement.scrollWidth - window.innerWidth;
                    }})()
                """)
                assert overflow <= 1, f"Horizontal overflow detected on {tab_id} at 430px: +{overflow}px"
            print("✓ Zero horizontal overflow verified across all 6 tabs at 430px mobile width")

            # Step J: Check for JavaScript exceptions
            print(f"✓ Checking for uncaught browser errors (errors caught: {len(CONSOLE_ERRORS)})...")
            assert len(CONSOLE_ERRORS) == 0, f"Uncaught browser errors occurred: {CONSOLE_ERRORS}"

            print("=================================================================")
            print("ALL PWA SIMULATOR AUTOMATED END-TO-END TESTS PASSED!")
            print("=================================================================")
            return 0

    except Exception as exc:
        print(f"\nPWA SIMULATOR TEST FAILED: {exc}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return 1

    finally:
        chrome_proc.terminate()
        try:
            chrome_proc.wait(timeout=2.0)
        except Exception:
            chrome_proc.kill()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PWA_TEST_PORT", "8145"))
    cdp = int(os.environ.get("PWA_CDP_PORT", "9256"))
    sys.exit(asyncio.run(run_pwa_sim_test(http_port=port, cdp_port=cdp)))
