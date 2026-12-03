# vibesODB2 — Advanced Technical Documentation & Developer Guide

> **Looking for the simple everyday guide?** Start with [**README.md**](README.md) — it explains everything in plain English with zero jargon.
>
> This guide is for developers, tinkerers, and contributors who want the underlying car protocols (CAN, ISO-TP, UDS, OBD-II), architecture, clean-room fault code builder, and Python CLI reference.

---

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [PWA Module Map & Simulator Profiles](#pwa-module-map--simulator-profiles)
3. [Protocol & Diagnostics Stack](#protocol--diagnostics-stack)
4. [Clean-Room DTC Database Architecture](#clean-room-dtc-database-architecture)
5. [Safety Guardrails Pipeline](#safety-guardrails-pipeline)
6. [Real-Time Telemetry Multi-Rate Scheduler](#real-time-telemetry-multi-rate-scheduler)
7. [Community Schema Specification](#community-schema-specification)
8. [Hardware & BLE GATT Specifications](#hardware--ble-gatt-specifications)
9. [Developer Installation & Test Suite](#developer-installation--test-suite)
10. [Unified CLI Reference](#unified-cli-reference)

---

## Architecture Overview

vibesODB2 uses a modular, decoupled architecture separating hardware communication, protocol abstraction, standardized read-only OBD-II diagnostics, clean-room DTC decoding, safety guardrails, and vehicle configuration definitions:

```
+-----------------------------------------------------------------------------+
|                        Application Layer (PWA & CLI)                        |
|   - Offline-First PWA: https://orviwan.github.io/vibesODB2/ (sw.js v29)     |
|   - Unified Developer CLI: `vibesodb2` Python Package                       |
+-----------------------------------------------------------------------------+
                                       |
+-----------------------------------------------------------------------------+
|                         Safety & Bus Lock Engine                            |
|   - Live baseline required                 - Mandatory pre-write snapshot   |
|   - Engine-off interlock (PID 010C)        - Blacklist (0x03, 0x15, 0x44)   |
|   - Strict payload length & non-zero lock  - 6E + read-back verification    |
|   - Module re-targeting after 7DF          - Exclusive app.withBusLock()    |
+-----------------------------------------------------------------------------+
                   |                                      |
+--------------------------------------+  +-----------------------------------+
|      UDS & KWP Engine (ISO 14229)    |  | Standardized SAE J1979 Engine     |
|   - Session Control (0x10)           |  | - Mode 01 Telemetry + Peak Hold   |
|   - TesterPresent loop (0x3E)        |  | - Mode 01 PID 01 I/M Readiness    |
|   - Read/Write DID (0x22 / 0x2E)     |  | - Mode 02 Freeze Frame Snapshot   |
|   - Faults (0x19 / 0x14 / 0x18)      |  | - Mode 09 Calibration ID & CVN    |
|   - Clean-Room 1,646+ DTC Engine     |  | - Modes 03 / 07 / 0A Powertrain   |
+--------------------------------------+  +-----------------------------------+
                                       |
+-----------------------------------------------------------------------------+
|                       ISO-TP Layer (ISO 15765-2)                            |
|   - Multi-frame reassembly (First Frame 0x10, Consecutive Frames 0x2x)      |
|   - Indexed ELM327 length trimming & Flow Control (0x30 00 00)              |
+-----------------------------------------------------------------------------+
                                       |
+-----------------------------------------------------------------------------+
|                   Hardware Abstraction Layer (HAL / BLE)                    |
|   - AT/ST command processing (ELM327-compatible / STN2120 / vLinker)        |
|   - Nordic UART Service (NUS) GATT transport (MTU 256)                      |
|   - Honest 4-Profile Virtual Vehicle Simulator (JS & Python)                |
+-----------------------------------------------------------------------------+
                                       |
                       [ BLE ELM327-Compatible Adapter ]
                                       |
                           [ Physical OBD-II Port ]
```

---

## PWA Module Map & Simulator Profiles

The browser app in `pwa/` has zero external dependencies, zero build step, and zero analytics or CDN requests. Every asset is pre-cached offline by `pwa/sw.js` (`CACHE_NAME = 'vibesodb2-v29'`):

| File | Responsibility |
| :--- | :--- |
| `pwa/index.html` | Single `<main>` workspace, 6 tabs, mobile bottom dock / desktop sticky tab bar, 9 native `<dialog>` modals |
| `pwa/css/app.css` | CSS Cascade Layers (`reset`, `tokens`, `base`, `layout`, `components`, `utilities`), Dark Carbon + Daylight Garage (`[data-theme="light"]`) themes |
| `pwa/js/app.js` | Main UI controller, radial tachometer SVG, HiDPI toggleable telemetry scope, bus lock, coding & Byte Matrix UI |
| `pwa/js/icons.js` | Uniform-stroke inline SVG icon library (replaces UI emojis across chrome) |
| `pwa/js/ui_dialogs.js` | Native `<dialog>` helpers (`showModal()`), `closedby="any"` light-dismiss fallback, and `showAppDialog()` |
| `pwa/js/ble.js` | Web Bluetooth GATT transport (Nordic UART / serial service), timeout discard safety, AT header/filter commands |
| `pwa/js/isotp.js` | ISO 15765-2 multi-frame reassembler (strips ELM327 trailing `0xAA`/`0x55` CAN padding using exact byte length) |
| `pwa/js/uds.js` | ISO 14229-1 UDS client, verified `MODULE_ARBITRATION` table, Auto-Scan (`0x19`, physical-header `03`/`07`/`0A`, KWP `0x18`) |
| `pwa/js/obd_diagnostics.js` | Standardized SAE J1979 read-only diagnostics (I/M Readiness, Mode 02 Freeze Frame, Mode 09 Cal/CVN, Supported PIDs) |
| `pwa/js/dtc_db.js` | Offline DTC dictionary loader, SAE J2012 encoder/decoder, ~95 FTB & ~60 KWP symptom tables, 8-bit status decoder, search engine |
| `pwa/js/dtc_explorer.js` | Offline Clean-Room Code Library UI, Raw 3-Byte UDS / KWP decoder workbench, local custom code editor, FTB/symptom tables |
| `pwa/js/telemetry.js` | Multi-rate SAE J1979 Mode 01 + VAG UDS telemetry poller, fuel trims/timing/ambient/baro decoders, peak tracking, CSV recorder |
| `pwa/js/maintenance.js` | Readiness & Service tab controller (wraps every SAE J1979 read in `withBusLock`) |
| `pwa/js/safety.js` | Pre-write safety checks (module blacklist, live baseline, non-zero check, length match, broadcast RPM interlock) |
| `pwa/js/writeflow.js` | Single audited coding write path (`executeCodingWrite`) and VIN/module-locked backup restore validation |
| `pwa/js/schemas.js` | Bundled VAG platform byte/bit schemas (`PQ25_T51`, `PQ35`, `MQB`), `verified_on` metadata, and regulated-lighting checks |
| `pwa/js/storage.js` | IndexedDB + localStorage persistence for pre-write snapshots and custom feature settings |
| `pwa/js/simulator.js` | Honest in-browser ELM327 + CAN bus simulator (4 vehicle profiles, ignition OFF `NO DATA`, live fault injection) |
| `pwa/data/dtcs.json` | Deterministically built 1,646-code clean-room fault dictionary + verified ODX `uds_events` |

### Built-In Simulator Profiles & URL Parameters
Launch the virtual vehicle directly via URL query parameters (`?sim=1&profile=<id>&engine=off|running`):

| Profile ID | Simulated Vehicle | Protocol & Characteristics |
| :--- | :--- | :--- |
| `transporter_t5` | VW Transporter T5 (2007 2.5 TDI PD) | KWP2000 5-digit BCM (`01117`, `01598`) and SRS (`00588`) faults |
| `transporter_t51` | VW Transporter T5.1 (2012 2.0 TDI CR) | PQ25 UDS, 30-byte writable BCM `0x09` coding, `B104A-15` + `00532` faults |
| `golf_mqb` | VW Golf Mk7 (2017 2.0 TDI MQB) | MQB UDS, 30-byte writable BCM `0x09` coding, DSG `0x02` |
| `golf_mqb_odx` | VW Golf Mk7.5 (2019 1.6 TDI MQB Facelift) | ASAM/ODX 24-bit Engine (`15916` → `P0671`) & DQ200 DSG (`10776` → `P177B`) faults + all-zero adaptation-only BCM `0x09` (tests write lock) |

---

## Protocol & Diagnostics Stack

> **In plain English:** Modern cars contain dozens of small computers ("ECUs") wired together over a shared network called CAN. When vibesODB2 talks to your car, it asks the engine computer standard universal questions (OBD-II) for live gauges and emissions checks, and asks individual VW Group computers specific diagnostic questions (UDS) for fault codes and feature switches.

### 1. Unified Diagnostic Services (ISO 14229-1 UDS) & KWP2000
* **Diagnostic Session Control (`0x10`)**: Switches between Default Session (`0x01`) and Extended Diagnostic Session (`0x03`).
* **TesterPresent**: Background keepalive while a diagnostic operation holds the bus. The CLI sends `0x3E 0x80` (suppressed positive response) every 2000 ms; the PWA sends `0x3E 0x00` every 2500 ms and stops it when the operation releases the bus lock.
* **Read Data By Identifier (`0x22`)**:
  * `0xF190`: Vehicle Identification Number (VIN)
  * `0xF187`: ECU Spare Part Number
  * `0xF191`: ECU Hardware Number
  * `0xF189`: ECU Software Version Number
  * `0xF18C`: ECU Serial Number
  * `0xF19E`: ASAM/ODX File Identifier (e.g. `EV_ECM16TDI...`, `EV_TCMDQ200...`)
  * `0x0600`: Central Electric (BCM) Long Coding Payload (24–30 Bytes)
* **Write Data By Identifier (`0x2E`)**: Writes a modified long-coding payload. Success means a `0x6E <DID>` positive response **and** a matching read-back of the identifier; anything else is reported as a failed write.
* **SecurityAccess (`0x27`)**: Not performed. No verified seed/key algorithm is bundled, and sending a login PIN as raw key bytes is wrong and can lock the ECU. The client refuses unless a real key-derivation function is supplied.
* **Response pending (`0x7F <SID> 0x78`)**: The final message that follows it is used; a lone `0x78` is surfaced as a retryable negative response rather than a hard failure.
* **Diagnostic Auto-Scan** over modules marked `verified: true` in `MODULE_ARBITRATION` (`pwa/js/uds.js`):
  * **UDS (`0x19 0x02 0x09`)**: Queries confirmed and pending DTC records (3-byte DTC + 1-byte ISO 14229-1 status mask). Decodes all 8 ISO 14229-1 status bits (`testFailed`, `testFailedThisOperationCycle`, `pendingDTC`, `confirmedDTC`, `testNotCompletedSinceLastClear`, `testFailedSinceLastClear`, `testNotCompletedThisOperationCycle`, `warningIndicatorRequested` / MIL). Distinguishes VAG 24-bit ASAM/ODX manufacturer event numbers on `EV_*` controllers (`0xF19E`) from SAE J2012 `P`/`C`/`B`/`U` + FTB records and 5-digit VAG body/chassis decimal codes, never fabricating false SAE/FTB labels for unlisted ODX events.
  * **Physical-header OBD-II (`0x03` / `0x07` / `0x0A`)**: Queries confirmed (`03`), pending (`07`), and permanent emissions (`0A`) powertrain codes directly on physical ECU headers (`7E0` / `7E1`, never `7DF`) for engine (`0x01`) and transmission (`0x02`) modules, deduplicating against `0x19` results.
  * **KWP2000-style fallback (`0x18 0x00 0xFF 0x00`)**: Attempted over ISO-TP only when `0x19` is rejected. This is experimental: VAG's KWP2000 generation uses the TP2.0 transport, which is **not implemented**, so pre-2008 vehicles are not supported for coding. Parses 16-bit VAG 5-digit decimal codes (`DTC = (high << 8) | low`, masking intermittent bit `0x80` on the symptom byte and cross-referencing `16384`-offset powertrain codes to SAE P-codes).
* **Standardized SAE J1979 Read-Only Diagnostics (`pwa/js/obd_diagnostics.js`)**:
  * **I/M Emissions Readiness**: Mode `01` PID `01` (bit-level Spark & Compression Ignition monitor decoding) paired with since-clear counters (`01 21` distance with MIL, `01 30` warm-ups since clear, `01 31` distance since clear, `01 4D` time with MIL).
  * **Freeze Frame Snapshot**: Mode `02` triggering DTC (`02 02 00`) plus frozen RPM, speed, load, coolant temp, MAP, fuel trims, throttle, and timing advance.
  * **ECU Calibration & CVN**: Mode `09` PIDs `04` (CALID), `06` (CVN), and `0A` (ECU Name).
  * **Supported Mode 01 PIDs**: Probing bitmasks `01 00`, `01 20`, `01 40`, `01 60`, `01 80`, `01 A0`.
* **Clear Diagnostic Information (`0x14 FF FF FF` / `0x14 FF 00`)**: Resets DTCs across modules or targets specific ECUs.

### 2. ISO-TP Network Layer (ISO 15765-2)
* **Single Frame (SF)**: Transmitted for payloads $\le 7$ bytes (PCI `0x0N`).
* **First Frame (FF)**: Issued for multi-byte payloads (PCI `0x1N NN`).
* **Flow Control (FC)**: Engine generates `0x30 00 00` (Clear to send, block size 0, separation time 0 ms).
* **Consecutive Frame (CF)**: Sequence counter tracked (`0x21` through `0x2F`, wrapping to `0x20`).
* **Hardware Acceleration**: Automatic negotiation of STN/ELM chipset auto-flow control (`ATCAF1`) with software fallback reassembler and 3-digit hex length trimming for indexed ELM327 multi-frame replies.

---

## Clean-Room DTC Database Architecture

> **In plain English:** Instead of copying fault descriptions from paid tools or websites, vibesODB2 builds its own 1,646+ offline fault dictionary from original descriptions written specifically for this project. Both the web app and the Python CLI share the exact same generated JSON file.

To avoid licensing issues and copyright contamination from proprietary tool label files, `pwa/data/dtcs.json` is generated deterministically from clean-room Python modules under `scripts/dtc_cleanroom/`:

```
scripts/
├── build_dtc_db.py                   # Deterministic generator + regex key & vendor-term validator
└── dtc_cleanroom/
    ├── curated_overrides.json        # Original hand-written curated diagnostic write-ups
    ├── helpers.py                    # Clean-room entry builders (circuits, cylinders, banks, sensors)
    ├── sae_p0_core.py                # SAE J2012 P0001–P0999 + Hybrid/EV P0A00–P0AFF (with HV warnings)
    ├── sae_p2_p3.py                  # SAE J2012 P2000–P2699 + P3400–P3497 cylinder deactivation
    ├── sae_body_chassis_net.py       # SAE B0001–B00DF (SRS), C0001–C0089 (ABS/ESP), U0001–U046B (CAN/LIN)
    └── vag_specific.py               # VAG P1/P30–P33, B1/B2, C1, U1 + 247 VAG 5-digit codes
```

### Build & Validation Rules
Run `python3 scripts/build_dtc_db.py` after editing any file under `scripts/dtc_cleanroom/`. The builder:
1. Merges structured SAE J2012 & VAG clean-room entries with `curated_overrides.json` (preserving detailed original-prose guides for priority codes).
2. Validates every key against `^(?:[PCBU][0-3][0-9A-F]{3}|\d{5})$`.
3. Scans every title, meaning, cause, and check for forbidden third-party vendor/trademark strings and fails the build if any are found.
4. Emits compact, deterministic JSON to `pwa/data/dtcs.json` (shared by both the PWA and Python CLI `vibesodb2/uds/client.py`).

### Custom Local DTC JSON Import Format
Users can import private or vehicle-specific fault dictionaries into browser `localStorage` via **Import JSON** or the **Add Local Custom Fault Code Entry** form. Both compact and detailed formats are accepted:

```json
{
  "P1999": "Auxiliary Coolant Valve Circuit",
  "0x02:10776": {
    "title": "Clutch 1 Tolerance Limit Reached",
    "system": "DSG Transmission",
    "meaning": "Mechatronics detected clutch 1 wear or clearance at its adaptation limit.",
    "causes": ["Worn clutch friction plates", "Clutch fork or engagement actuator binding"],
    "fixes": ["Inspect clutch adaptation measuring values", "Verify mechatronics fluid level and pressure"],
    "severity": "danger"
  }
}
```

---

## Safety Guardrails Pipeline

Every long-coding write goes through one function: `executeCodingWrite` in `pwa/js/writeflow.js` (PWA) or `SafetyEngine.execute_safe_write` in `vibesodb2/safety/guardrails.py` (CLI). Feature code never calls the write service directly. The pipeline is:

1. **Live baseline required** (PWA): the coding must have been read from this vehicle in this session. The bundled demo coding can never be written.
2. **Critical module blacklist**: long-coding writes (`0x2E`) to `0x03` ABS/ESP, `0x15` airbag and `0x44` steering are rejected. Module addresses are normalised first, so `03`, `0X03` and `0x03` are all caught. *(DTC reading and clearing via `0x19`/`0x14` is permitted on all modules.)*
3. **Ignition and engine interlock**: the RX filter is cleared and `01 0C` is requested on the functional `7DF` header. No reply, an unparseable reply, or RPM above zero blocks the write.
4. **Strict payload length and non-zero baseline**: the modified payload must be exactly as long as the baseline, and a baseline that is entirely `0x00` is refused (`AllZeroBaselineError` in the CLI). Modules that keep their configuration in Adaptation channels (for example many 2017-onward MQB central electrics units) and never-configured replacement modules return an all-zero coding block; the PWA shows a notice instead of reporting every feature as off.
5. **Pre-write snapshot**: the baseline is stored in IndexedDB (browser) or SQLite (CLI) before anything is sent.
6. **Re-target and write**: the adapter is re-addressed to the target module (`ATSH`/`ATCRA`/flow control) because the interlock left it on `7DF`; the extended session is opened; `0x2E` is sent and must be acknowledged with `0x6E <DID>`.
7. **Read-back verification**: the identifier is read back and compared byte for byte. On mismatch the baseline is written back once and the result, including whether the restore was acknowledged, is reported.

A negative response to the write is reported as a failure and **nothing is re-written**: an NRC means the ECU did not change anything.

**Bus ownership (PWA).** Telemetry polling, the ignition poll and TesterPresent share the adapter's command queue with diagnostic operations. Every diagnostic operation runs under `app.withBusLock()`, which pauses telemetry, makes the ignition poll skip, and stops TesterPresent when the operation ends, so header and filter state cannot be changed underneath a read or write.

**Verified CAN IDs.** `MODULE_ARBITRATION` carries a `verified` flag per module. Unverified modules are excluded from the default scan and `setTargetModule` refuses them unless explicit request/response IDs are supplied. The Python `MODULE_REGISTRY` must match the verified JS entries; `tests/test_module_table.py` enforces it.

**Removed features.** Service-interval reset, battery registration, parking-brake service mode, one-click adaptations and the manufacturer-specific mileage read were removed because their identifiers were unverified and they bypassed this pipeline. See `docs/REMOVED_FEATURES.md`.

---

## Real-Time Telemetry Multi-Rate Scheduler

Because Bluetooth OBD-II operates on sequential request-response polling, vibesODB2 uses an asynchronous multi-rate scheduler with session peak-hold tracking:

| Frequency Tier | Target Rate | Monitored Parameters | Protocol & Service |
| :--- | :--- | :--- | :--- |
| **FAST LOOP** | **20–50 Hz** (20–50 ms) | Vehicle Speed (`0D`), Engine RPM (`0C`), Manifold Absolute Pressure / Boost (`0B`), Throttle / Accelerator (`11` / `49`), Calculated Load (`04`) | Standard OBD-II (Mode 01) |
| **SLOW LOOP** | **1–2 Hz** (1000–2000 ms) | Coolant Temp (`05`), STFT Bank 1 (`06`), LTFT Bank 1 (`07`), Timing Advance (`0E`), Intake Air Temp (`0F`), MAF (`10`), Fuel Rail Pressure (`23`), Barometric Pressure (`33`), Control Module Voltage (`42` / `ATRV`), Ambient Air Temp (`46`), Oil Temp (`5C`), EGT (`78`) | Standard OBD-II (Mode 01) |
| **OEM VAG UDS** | **2–5 Hz** (200–500 ms) | DPF Soot Calculated / Measured / Oil Ash (PWA fallback via physical Engine `7E0`: `DID 0x115E` / `0x115F` / `0x114E`; CLI/sim: `DID 0x1154`), Turbo EGT (`DID 0x1155`), DSG Engaged Gear (`DID 0x1156`) | VAG UDS (Service 0x22, physical `7E0` -> `7E8`) |

---

## Community Schema Specification

Vehicle feature coordinates are decoupled into modular JSON schema files (synced between `pwa/js/schemas.js` and `vibesodb2/schema/definitions/`). Every feature carries a `verified_on` list of vehicles on which the coordinate was confirmed; an empty list is shown as **Unverified** in the UI. Descriptive text must be original (see `CONTRIBUTING.md`). Features in the `Daytime Running Lights`, `Exterior Lighting`, `Warnings & Chimes`, and `Security & Alarm` categories automatically carry a road-legal warning (and mandatory occupant-restraint defeat switches such as seatbelt chimes are excluded — see `docs/REMOVED_FEATURES.md`):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "platform": "PQ25_T51",
  "chassis_codes": ["7E", "7F", "7H", "7J", "6R", "6C", "6J", "5J"],
  "module_address": "0x09",
  "tx_header": "70E",
  "rx_filter": "778",
  "coding_did": "0x0600",
  "expected_byte_length": 30,
  "features": [
    {
      "id": "acoustic_lock_chirp",
      "category": "Locking Feedback",
      "byte": 1,
      "bit": 2,
      "name": "Acoustic Lock Confirmation",
      "description": "Sounds brief alarm siren chirp when vehicle is locked.",
      "prerequisites": "OEM alarm siren installed.",
      "verified_on": []
    }
  ]
}
```

---

## Hardware & BLE GATT Specifications

* **Recommended Adapter**: Vgate vLinker MC+ or OBDLink CX/MX+ (Bluetooth 4.0 BLE / STN family chipset)
* **DIY Hardware Option**: ESP32 DevKit + SN65HVD230 3.3V CAN Transceiver (see full schematic, BOM, and firmware in [**DIY_ESP32_OBD2_ADAPTER.md**](DIY_ESP32_OBD2_ADAPTER.md))
* **Target Service**: Nordic Semiconductor UART Service (`UUID: 6E400001-B5A3-F393-E0A9-E50E24DCCA9E`)
* **TX Characteristic**: `6E400002-B5A3-F393-E0A9-E50E24DCCA9E` (Write without response / Write)
* **RX Characteristic**: `6E400003-B5A3-F393-E0A9-E50E24DCCA9E` (Notify)
* **Negotiated MTU**: 256 bytes

---

## Developer Installation & Test Suite

### 1. Local Setup
```bash
# Clone the repository
git clone https://github.com/orviwan/vibesODB2.git
cd vibesODB2

# Create virtual environment and install in editable mode
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

### 2. Running Automated Tests & Asset Generators
```bash
# Full suite: JS syntax, 59 JS unit tests, 69 pytest tests, headless-Chrome E2E (needs Google Chrome)
npm test

# Individually
npm run test:syntax                         # node --check across pwa/js/*.js and pwa/sw.js
npm run test:js                             # PWA protocol/OBD/DTC/safety/storage tests (node:test)
pytest -v                                   # CLI, simulator, guardrails, DTC decoder, JS/Python parity
python3 scripts/test_pwa_sim.py             # Headless Chrome E2E across T5, T5.1, Golf Mk7.5 ODX & mobile layout

# Rebuild clean-room DTC database from scripts/dtc_cleanroom/
python3 scripts/build_dtc_db.py

# Regenerate all mobile & desktop README screenshots via headless Chrome CDP
npm run screenshots
```

The project is test-first: write the failing test, watch it fail, then implement. See `CONTRIBUTING.md` and `AGENTS.md`.

---

## Unified CLI Reference

The `vibesodb2` CLI provides offline lookup, diagnostic, telemetry, and coding workflows:

```bash
# 1. Scan for nearby BLE OBD-II adapters
vibesodb2 scan

# 2. Dump BCM long coding (auto-detects platform from VIN or specify --platform)
vibesodb2 dump --mock
vibesodb2 dump --mock --platform MQB
vibesodb2 dump --mac "AA:BB:CC:11:22:33"

# 3. Enable a feature with pre-write safety audit, confirmation and read-back verification
vibesodb2 set --mock --feature cornering_fog_lights --enable

# 4. View or restore backup snapshots (restore uses the same audited write path)
vibesodb2 backups
vibesodb2 backups --mock --restore 1

# 5. Read, clear, and look up Diagnostic Trouble Codes (DTCs)
vibesodb2 dtc --mock
vibesodb2 dtc --mock --clear
vibesodb2 dtc --mac "AA:BB:CC:11:22:33" --module 0x15 --clear
vibesodb2 dtc-lookup P0299
vibesodb2 dtc-lookup 16683
vibesodb2 dtc-lookup "90 4A 15" --status 0xAF
vibesodb2 dtc-lookup turbo --limit 10

# 6. List, add custom settings, and export schemas to share with the community
vibesodb2 schema list
vibesodb2 schema add --platform MQB --module 0x09 --id custom_horn --byte 2 --bit 5 --name "Alarm Horn Honk" --desc "Beeps horn on lock"
vibesodb2 schema export --platform MQB --module 0x09 --out community_mqb_bcm.json

# 7. Stream Real-Time Telemetry to Terminal Live HUD
vibesodb2 live --mock
vibesodb2 live --mock --drive-mode spirited --rate 40
vibesodb2 live --mac "AA:BB:CC:11:22:33"

# 8. Launch the Progressive Web App locally or open the hosted app
vibesodb2 web --online
vibesodb2 web
```
