# vibesODB2

### Free, open-source diagnostics, clean-room fault reference, and long coding for Volkswagen Group vehicles — in your browser

> [!WARNING]
> **ALPHA SOFTWARE. Verified on very few vehicles.**
> vibesODB2 can read and write configuration ("long coding") in vehicle control units. A wrong write can disable features or leave a module misconfigured. Every coding option is labelled **Verified** or **Unverified**; most are still unverified. Read the [safety section](#safety-what-the-tool-does-and-does-not-do) and export your backups before writing anything. Use at your own risk.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Live App](https://img.shields.io/badge/Live%20App-Launch%20vibesODB2-success?logo=github)](https://orviwan.github.io/vibesODB2/)
[![Technical Docs](https://img.shields.io/badge/Docs-Advanced%20Guide-blue.svg)](ADVANCED.md)

**vibesODB2** is an offline-first progressive web app (and companion Python CLI) for Volkswagen, Audi, SEAT and Škoda vehicles whose control units speak UDS (ISO 14229) over CAN. It runs in Chrome or Edge on a phone or laptop and talks to an inexpensive Bluetooth Low Energy OBD-II adapter with an ELM327-compatible command set.

* **No subscription, no credits, no account.**
* **No proprietary dongle.** Standard BLE adapters work; a [DIY ESP32 adapter](DIY_ESP32_OBD2_ADAPTER.md) is documented.
* **100% offline & private.** Nothing leaves your device — no backend, no analytics, no CDNs, and no remote schema fetching in the app.
* **1,646+ clean-room fault codes offline.** Original-prose diagnostic guidance across SAE J2012 (`P`/`C`/`B`/`U`), Hybrid HV, Cylinder Deactivation, VAG manufacturer codes, and VAG 5-digit codes, plus a raw 3-byte UDS / KWP byte decoder.

👉 **Open the app:** [https://orviwan.github.io/vibesODB2/](https://orviwan.github.io/vibesODB2/) *(try it without hardware using the built-in **Sim** button or [`?sim=1`](https://orviwan.github.io/vibesODB2/?sim=1))*

<p align="center">
  <a href="docs/images/pwa_desktop_cockpit.png">
    <img src="docs/images/pwa_desktop_cockpit.png" width="920" alt="vibesODB2 Desktop Live Dashboard with radial tachometer, peak hold, fuel economy, and multi-channel telemetry scope" />
  </a>
</p>

### Mobile & Tablet Showcase

| Live Dashboard (Dark) | Live Dashboard (Daylight) | Multi-Module Auto-Scan | Raw UDS / KWP Decoder |
| :---: | :---: | :---: | :---: |
| <a href="docs/images/pwa_mobile_cockpit.png"><img src="docs/images/pwa_mobile_cockpit.png" width="200" alt="Live Dashboard Dark Carbon theme" /></a> | <a href="docs/images/pwa_mobile_cockpit_light.png"><img src="docs/images/pwa_mobile_cockpit_light.png" width="200" alt="Live Dashboard Daylight Garage theme" /></a> | <a href="docs/images/pwa_mobile_dtcs.png"><img src="docs/images/pwa_mobile_dtcs.png" width="200" alt="Multi-Module Auto-Scan with expanded clean-room guidance drawer" /></a> | <a href="docs/images/pwa_mobile_explorer.png"><img src="docs/images/pwa_mobile_explorer.png" width="200" alt="Live Protocol and Raw 3-Byte UDS Decoder" /></a> |

| 1,646+ Code Library | Readiness & Service | Feature Coding | Byte Matrix |
| :---: | :---: | :---: | :---: |
| <a href="docs/images/pwa_mobile_catalog.png"><img src="docs/images/pwa_mobile_catalog.png" width="200" alt="Offline Clean-Room 1,646+ Fault Code Catalog" /></a> | <a href="docs/images/pwa_mobile_service.png"><img src="docs/images/pwa_mobile_service.png" width="200" alt="I/M Emissions Readiness and SAE J1979 Service" /></a> | <a href="docs/images/pwa_mobile_coding.png"><img src="docs/images/pwa_mobile_coding.png" width="200" alt="Schema-Driven Feature Coding" /></a> | <a href="docs/images/pwa_mobile_matrix.png"><img src="docs/images/pwa_mobile_matrix.png" width="200" alt="Interactive Byte Matrix with schema bit annotations" /></a> |

---

## What it does

### 1. Live dashboard and multi-channel telemetry scope
Standard OBD-II (SAE J1979 Mode 01) polling with a fast loop for speed, RPM, boost and throttle, and slower loops for short/long-term fuel trims (STFT/LTFT), ignition timing advance, barometric pressure, ambient air, oil/coolant/intake/exhaust temperatures, fuel rate and battery voltage. Includes session peak-hold markers, a HiDPI multi-channel telemetry scope with toggleable traces and CSV export, optional screen wake lock, and a **Dark Carbon / Daylight Garage** theme toggle with a thumb-friendly mobile bottom dock. Diesel particulate filter values are requested from manufacturer-specific identifiers when the standard PID is not answered.

### 2. Multi-module fault-code scan & 1,646+ clean-room code library
Scans the modules whose CAN addresses this project has verified (engine, gearbox, ABS, climate, central electrics, airbag, cluster, gateway, steering), sorting faulted modules to the top immediately. Reads part numbers and fault codes using UDS service `0x19` (plus physical-header OBD-II Modes `03` Confirmed, `07` Pending, and `0A` Permanent on engine and gearbox ECUs), and decodes all **8 ISO 14229-1 DTC status bits** (`MIL`, `Confirmed`, `Active`, `Pending`, `This Cycle`, `Since Clear`, etc.) alongside **~95 ISO 14229-1 failure-type bytes (FTB)** and **~60 VAG KWP symptom codes**.

All codes are resolved completely offline against a **clean-room 1,646-entry reference dictionary** (`pwa/data/dtcs.json`) written in original prose and rebuilt deterministically via `python3 scripts/build_dtc_db.py`:

| Code Family | Entries | Scope |
| :--- | :---: | :--- |
| **SAE Powertrain (`P0`, `P0A`, `P2`, `P34`)** | 982 | Fuel/air metering, ignition, misfire, boost, transmission, hybrid HV (with HV safety warnings), cylinder deactivation |
| **VAG Powertrain (`P1`, `P30`–`P33`)** | 110 | VAG-specific boost control, intake flaps, EGR/DPF, DSG clutch/mechatronics, immobilizer |
| **SAE & VAG Body (`B0`, `B1`, `B2`)** | 90 | SRS airbags & pretensioners (with battery-disconnect warnings), central electrics, LIN sensors, comfort modules |
| **SAE & VAG Chassis (`C0`, `C1`)** | 66 | ABS/ESP wheel-speed sensors, hydraulic pump, yaw/steering angle, EPB electrical faults |
| **SAE & VAG Network (`U0`, `U1`)** | 151 | CAN bus-off, lost module communications, gateway implausible data, LIN/MOST faults |
| **VAG 5-Digit Decimal (`00003`–`04xxx`)** | 247 | Classic VAG controller decimal codes + KWP 16384-offset cross-reference (e.g. `16683` → `P0299`) |
| **Total Bundled Offline Codes** | **1,646** | Plus verified VAG ODX 24-bit `uds_events`, ~95 ISO FTB subtypes, and ~60 VAG KWP symptoms |

The **Code Library & Decoder** sub-view lets you search all 1,646+ codes offline, filter by code family or severity, decode raw 3-byte UDS hex (e.g. `90 4A 15` → `B104A-15`), cross-reference KWP2000 16384-offset numbers, browse the FTB and VAG symptom reference tables, and save or import your own browser-local custom codes. Unlisted codes display an honest structural byte decode without fabricated causes. Fault memory can be cleared per module or across all scanned modules, and exported reports support one-click VIN redaction. A KWP2000-style fallback (`0x18`) is attempted only over ISO-TP; it is experimental and does not implement TP2.0.

### 3. Feature coding (long coding) & Byte Matrix
Reads the current coding from the selected module, decodes it against a bundled schema of byte/bit switches, and lets you search settings, filter by status (Active / Disabled / Unsupported), jump directly from any `[Byte X · Bit Y]` coordinate to its byte in the **Byte Matrix**, and toggle a feature. Every write goes through the audited path described below and is verified by reading the coding back. Each option shows whether it has been **Verified** or **Unverified** on a real vehicle, and exterior lighting options carry a road-legal warning. The Byte Matrix highlights modified bytes, marks schema-mapped bytes, and displays per-bit annotations alongside binary/decimal readouts.

### 4. Readiness & Service (strictly standardized SAE J1979 read-only diagnostics)
Provides read-only standardized OBD-II inspections without unverified manufacturer writes:
* **I/M Emissions Readiness (`01 01`)**: MIL status, emission DTC count, spark vs. compression (diesel DPF/NOx/SCR) readiness monitors, plus distance/warm-ups since last DTC clear (`01 21`, `01 30`, `01 31`, `01 4D`).
* **Freeze Frame Snapshot (`Mode 02`)**: triggering DTC and frozen engine operating parameters captured when the fault set.
* **ECU Calibration & CVN (`Mode 09`)**: Calibration ID (`09 04`), Calibration Verification Number (`09 06`), and ECU Name (`09 0A`).
* **Supported Mode 01 PIDs (`01 00`–`01 A0`)**: enumerates every live sensor PID supported by the engine ECU.
* **Standard OBD-II Odometer (`01 A6`)**: reads the standardized odometer PID where supported.

Service-interval resets, battery registration, parking-brake service mode and one-click adaptations remain **removed** because their identifiers have not been verified on a real vehicle. See [docs/REMOVED_FEATURES.md](docs/REMOVED_FEATURES.md) for what it takes to bring one back.

### 5. Backups & pre-write snapshots
A snapshot of the current coding is stored in the browser before every write and on first read. Snapshots are grouped by VIN, can be tagged with a registration plate for fleet or family use, inspected with an interactive byte/bit diff table, exported and imported as JSON, and restored only to the same VIN and module they came from. Browser storage is not permanent: export your snapshots regularly.

### 6. Built-in virtual vehicle simulator
A built-in virtual vehicle lets you explore every screen with no hardware across four profiles — **Transporter T5** (KWP2000), **Transporter T5.1** (PQ25 UDS), **Golf Mk7** (MQB UDS), and **Golf Mk7.5** (24-bit ODX faults + all-zero adaptation-only BCM write lock). Add `?sim=1` to the URL or tap the **Sim** button, and toggle ignition OFF / Key ON / Engine Running or inject test faults live from the simulator control bar. The simulator behaves like a real bus: requests on unknown or broadcast headers are not answered by a module, and ignition OFF returns `NO DATA`.

---

## Safety: what the tool does and does not do

| Multi-Vehicle Backups & Diff | 7-Point Pre-Write Safety Audit |
| :---: | :---: |
| <a href="docs/images/pwa_mobile_backups.png"><img src="docs/images/pwa_mobile_backups.png" width="230" alt="Multi-Vehicle Backups and Snapshots" /></a> | <a href="docs/images/pwa_mobile_safety_modal.png"><img src="docs/images/pwa_mobile_safety_modal.png" width="230" alt="7-Point Pre-Write Safety Audit Dialog" /></a> |

Before any coding write the app runs these checks and refuses the write if any fails, telling you why:

1. **Live baseline required.** The current coding must have been read from this vehicle in this session. The bundled demo coding can never be written.
2. **Module blacklist.** ABS/ESP (`0x03`), airbag (`0x15`) and power steering (`0x44`) are never write targets.
3. **Ignition on, engine off.** Engine speed is requested over the standard OBD broadcast; a non-zero or unreadable reply blocks the write.
4. **Length check.** The new payload must be exactly as long as the one read from the module.
   **All-zero coding is refused.** If the module's Long Coding reads back as all zeros, nothing is written and feature states are not shown. Many later modules (for example the central electrics unit on 2017-onward MQB cars) keep their settings in Adaptation channels, which this app does not read or write yet.
5. **Snapshot.** The current coding is saved locally first.
6. **Positive response and read-back.** After the adapter is re-addressed to the target module, the write must be acknowledged with `6E <DID>`, then the identifier is read back and compared. If the read-back differs, the saved baseline is written back once and the result is reported. A rejected write (negative response) changes nothing on the vehicle and is reported as failed.

What it does **not** do:

* It does not guarantee recovery. If a module stops responding after a write, the automatic restore may also fail. Keep exported backups and know how you would restore them with another tool.
* It does not verify that a coding bit does what its description says unless the feature is marked **Verified** with a vehicle listed.
* It does not perform SecurityAccess. Modules that require a seed/key login cannot be written.
* It is not a substitute for a workshop diagnostic system.

---

## Supported vehicles

The app talks UDS over ISO 15765-2 on the 500 kbit/s diagnostic CAN bus with 11-bit identifiers. In practice that means Volkswagen Group vehicles from roughly **2009 onward** on the PQ25, PQ35/PQ46 and MQB platforms. Vehicles whose modules use KWP2000 over TP2.0 (most models before about 2008, for example a pre-facelift Transporter T5 or a Golf Mk5) are **not supported for coding**.

Schemas are bundled for the central electrics module (`0x09`) and instrument cluster (`0x17`) on PQ25, PQ35 and MQB, plus a few smaller modules. A schema being bundled does not mean it has been tested on your car: check the **Verified** badge on each feature.

**Community-verified vehicles:** none recorded yet. If you confirm a feature on your car, open an issue titled `verify: <feature>` (see [CONTRIBUTING.md](CONTRIBUTING.md)).

---

## Hardware

Any BLE OBD-II adapter that exposes a serial GATT service and understands the ELM327 command set should work. Adapters using the STN family of chips (for example the Vgate vLinker MC+ or OBDLink MX+/CX) handle multi-frame messages reliably. Very cheap clones with small buffers drop frames during long reads and are not recommended for coding.

A DIY ESP32 adapter with a 3.3 V CAN transceiver is documented in [DIY_ESP32_OBD2_ADAPTER.md](DIY_ESP32_OBD2_ADAPTER.md), including the hazards to avoid.

---

## Getting started

1. Plug the adapter into the diagnostic socket.
2. Turn the ignition on with the engine off.
3. Open [https://orviwan.github.io/vibesODB2/](https://orviwan.github.io/vibesODB2/) in Chrome or Edge (Android, Windows, macOS, ChromeOS; Linux needs the experimental Web Bluetooth flag) and tap **Connect**. On iPhone and iPad use a Web Bluetooth capable browser app such as Bluefy, because Safari does not expose Web Bluetooth.
4. Read the acknowledgement shown before the first connection.
5. On the **Feature Coding** tab, tap **Read Vehicle Long Coding** before changing anything.

---

## Contributing

Bug reports, verified coordinates and clean-room fault-code additions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first: it explains the test-first workflow, the rule that all descriptive text must be original, how to extend the clean-room DTC builder, and how to report a verified feature. Automated coding agents should follow [AGENTS.md](AGENTS.md).

Developers: protocol details, clean-room DTC architecture, the PWA module map, the Python CLI, and the full test suite are in [ADVANCED.md](ADVANCED.md).

---

## Legal, safety and trademarks

**Independence.** vibesODB2 is an independent open-source project. It is not affiliated with, endorsed by, or associated with Volkswagen AG, AUDI AG, SEAT S.A., Škoda Auto, Elm Electronics, Ross-Tech, or any other vehicle manufacturer or diagnostic tool vendor.

**Trademarks.** Vehicle make and model names, "ELM327", and other product names are the property of their owners and are used here only to describe compatibility. They are not used as names for any part of this project.

**Your responsibility.** Changing a vehicle's configuration can alter how lights, locking, wipers and warning systems behave. Some options (for example exterior lighting behaviour) are regulated by UNECE Regulation 48 and national law such as the UK Road Vehicles Lighting Regulations, and a non-compliant vehicle may fail inspection or affect insurance. Clearing fault memory removes information a technician may need and resets emissions readiness. Modifying configuration may affect a manufacturer's warranty. You are responsible for checking the rules that apply to you and for any change you make. Only use this tool on vehicles you own or have permission to work on.

**No warranty.** This software is provided "as is", without warranty of any kind, under the [MIT License](LICENSE). The authors and contributors accept no liability for damage, loss, or costs arising from its use.

**Data.** The app stores snapshots, custom settings and preferences in your browser only. Nothing is sent anywhere.
