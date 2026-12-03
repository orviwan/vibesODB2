# vibesODB2

### Free, open-source car diagnostics and settings for VW, Audi, SEAT and Škoda — right in your web browser

> [!WARNING]
> **Early software — please read before changing car settings.**
> Reading live gauges and scanning fault codes is read-only. Changing car settings ("coding") writes to your car's control computers — a wrong setting can turn off a feature or leave a module misconfigured. Every setting is clearly marked **Verified** or **Unverified** (most are still unverified). Always read the [safety rules](#how-it-keeps-your-car-safe) and download your backups before making changes. Use at your own risk.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Live App](https://img.shields.io/badge/Live%20App-Launch%20vibesODB2-success?logo=github)](https://orviwan.github.io/vibesODB2/)
[![Technical Docs](https://img.shields.io/badge/Technical%20Docs-Advanced%20Guide-blue.svg)](ADVANCED.md)

**vibesODB2** lets you check why your dashboard warning light is on, watch live engine gauges, check emissions readiness before an inspection, and toggle hidden car settings — straight from your phone or laptop browser using an inexpensive Bluetooth plug-in adapter.

* **Completely free.** No subscriptions, no paid "credits", and no account to create.
* **No special locked dongle.** Works with standard Bluetooth OBD-II adapters (or build your own with our [DIY ESP32 guide](DIY_ESP32_OBD2_ADAPTER.md)).
* **Works offline & stays private.** Everything runs on your phone or computer. No tracking, no cloud servers, and your car's data never leaves your device.
* **Try it without a car.** Tap **Sim** in the app (or click [Launch Virtual Demo](https://orviwan.github.io/vibesODB2/?sim=1)) to test every screen using a built-in virtual Volkswagen.

👉 **Open the app:** [https://orviwan.github.io/vibesODB2/](https://orviwan.github.io/vibesODB2/)

<p align="center">
  <a href="docs/images/pwa_desktop_cockpit.png">
    <img src="docs/images/pwa_desktop_cockpit.png" width="920" alt="vibesODB2 Desktop Live Dashboard showing speed, RPM, boost, temperatures, fuel economy, and live multi-channel graph" />
  </a>
</p>

### What it looks like on your phone

| Live Dashboard (Dark) | Live Dashboard (Daylight) | Fault Code Scanner | Code Lookup & Decoder |
| :---: | :---: | :---: | :---: |
| <a href="docs/images/pwa_mobile_cockpit.png"><img src="docs/images/pwa_mobile_cockpit.png" width="200" alt="Live Dashboard Dark theme" /></a> | <a href="docs/images/pwa_mobile_cockpit_light.png"><img src="docs/images/pwa_mobile_cockpit_light.png" width="200" alt="Live Dashboard Daylight theme" /></a> | <a href="docs/images/pwa_mobile_dtcs.png"><img src="docs/images/pwa_mobile_dtcs.png" width="200" alt="Fault Code Scanner with plain-English explanation" /></a> | <a href="docs/images/pwa_mobile_explorer.png"><img src="docs/images/pwa_mobile_explorer.png" width="200" alt="Offline Fault Code Lookup and Decoder" /></a> |

| 1,646+ Code Library | Emissions & Health | Feature Switches | Raw Byte Matrix |
| :---: | :---: | :---: | :---: |
| <a href="docs/images/pwa_mobile_catalog.png"><img src="docs/images/pwa_mobile_catalog.png" width="200" alt="Offline 1,646+ Fault Code Library" /></a> | <a href="docs/images/pwa_mobile_service.png"><img src="docs/images/pwa_mobile_service.png" width="200" alt="Emissions Readiness and Car Health Check" /></a> | <a href="docs/images/pwa_mobile_coding.png"><img src="docs/images/pwa_mobile_coding.png" width="200" alt="Feature Coding Switches" /></a> | <a href="docs/images/pwa_mobile_matrix.png"><img src="docs/images/pwa_mobile_matrix.png" width="200" alt="Raw Byte Matrix for advanced users" /></a> |

---

## What you can do with it

### 1. Watch live gauges while driving
Turn your phone or tablet into an extra dashboard. See your live speed (km/h or mph), engine RPM, gear, turbo boost, coolant & oil temperatures, fuel economy (UK or US MPG), battery voltage, and diesel particulate filter (DPF) soot level. You can record a drive on the live multi-line chart, export it to a spreadsheet (CSV), keep your screen awake, and switch between **Dark** (easy on the eyes at night) and **Daylight** (easy to read in bright sun or a garage).

### 2. Find out why a warning light is on — in plain English
Tap **Full Auto-Scan** to check the computers inside your car (engine, gearbox, brakes, climate control, electrics, airbags, dashboard, and steering). Any unit with a problem floats straight to the top.

* **1,646+ fault codes built right into the app.** Every code comes with an original, plain-English explanation of what went wrong, common things that cause it, and sensible first checks — and it all works **completely offline**, even with zero mobile signal in a garage or underground car park.
* **Look up any code anytime.** Open **Code Library & Decoder** to search all 1,646+ codes by code number (like `P0299` or `01117`) or plain words (like `turbo`, `misfire`, or `airbag`), decode raw workshop fault bytes, or save your own custom codes locally.
* **No guessing.** If your car reports a rare code that isn't in the library yet, the app tells you honestly rather than making up fake causes.
* **Share or clear.** Copy a neat diagnostic report (with a one-tap **Redact VIN** box if you want to hide your chassis number before posting on a forum) and clear fault codes per module or across the whole car.

### 3. Turn car features on or off
Many VW Group cars share the same electronics, with certain comfort or convenience options switched off from the factory (such as auto-locking doors above 15 km/h, unlocking doors when you pull the key out, or cornering fog lights).

vibesODB2 reads your car's current setup and presents those options as simple **On / Off switches** with search and Active / Disabled filters. Every switch tells you whether it has been **Verified** on a real car yet, and exterior lighting switches remind you to check local road laws. For advanced users, tapping any switch's byte number jumps straight into the **Byte Matrix** to inspect individual bits.

### 4. Check emissions readiness & car health (read-only)
Before an annual inspection (like an MOT or emissions test) or when buying a used car, open the **Readiness & Service** tab to run safe, read-only checks:
* **Emissions Readiness:** See if your warning light is requested, how many self-tests have completed since codes were last cleared, and how far the car has been driven since the last reset.
* **Freeze Frame Snapshot:** See the exact engine speed, load, coolant temperature, and road speed captured at the moment a fault code triggered.
* **Engine Software Info:** Check the engine computer's software ID and verification number.
* **Engine Odometer:** Read the mileage reported by the engine computer (on cars that support this standard check) and compare it to your dashboard.

*Why aren't oil service resets, battery coding, or electronic parking brake retraction here?* Earlier test versions had those buttons, but their commands weren't yet confirmed on real cars, so they were removed for safety. See [docs/REMOVED_FEATURES.md](docs/REMOVED_FEATURES.md) for the full story.

### 5. Automatic safety backups
Every time you connect and read your car's settings — and right before you change any switch — vibesODB2 automatically saves a backup copy in your browser, grouped by car and tagged with your number plate. You can see exactly which switches differ from a backup, restore a backup back to the exact same car, and download your backups as a file to keep somewhere safe.

### 6. Built-in virtual car (no hardware needed)
Want to explore the app first? Tap **Sim** in the top bar to connect to a virtual Volkswagen (choose from a Transporter T5, Transporter T5.1, Golf Mk7, or Golf Mk7.5). You can switch the ignition on/off, start the engine, inject a test fault code, and test every screen safely on your desk.

---

## How to get started (5 simple steps)

1. **Plug in your Bluetooth adapter.** Find the 16-pin diagnostic socket (usually under the steering column or near the pedals) and plug your adapter in.
2. **Turn the ignition ON, but leave the engine OFF.** Turn your key to Position 2 (or press the Start button without pressing the brake/clutch) so the dashboard lights come on.
3. **Open [https://orviwan.github.io/vibesODB2/](https://orviwan.github.io/vibesODB2/)** in **Chrome** or **Edge** (on Android, Windows, macOS, or ChromeOS; on iPhone/iPad, use a Web Bluetooth browser app like **Bluefy** because Safari does not support Bluetooth; on Linux desktop, the app shows a quick copy-paste Chrome flag).
4. **Tap Connect** in the top bar and accept the safety notice.
5. **Explore!** Scan for fault codes, check emissions readiness, or tap **Read Vehicle Long Coding** on the Feature Coding tab before changing any switch.

---

## Plain-English Glossary

New to car diagnostics? Here's what the handful of car terms in the app mean:

| Term | Plain-English meaning |
| :--- | :--- |
| **OBD-II Port** | The standard 16-pin diagnostic plug fitted to almost every car (usually under the steering wheel). |
| **Fault Code (DTC)** | A short code (like `P0299` or `01117`) saved by a car's computer when a sensor or part acts up. |
| **Ignition ON, Engine OFF** | Key turned so the dashboard lights are lit, but the engine is **not** running. Car computers require this before changing settings. |
| **Long Coding** | A row of configuration switches stored inside a car's control unit that tells it which features are enabled. |
| **Backup Snapshot** | A saved copy of your car's original settings taken before you change anything, so you can undo changes later. |
| **Adaptation-Only Module** | Newer VW Group cars (roughly 2017+) moved many settings out of Long Coding into a different table; when detected, vibesODB2 locks writing automatically to keep your car safe. |

---

## How it keeps your car safe

| Automatic Backups & Diff | 7-Point Safety Check Before Every Change |
| :---: | :---: |
| <a href="docs/images/pwa_mobile_backups.png"><img src="docs/images/pwa_mobile_backups.png" width="230" alt="Multi-Vehicle Backups and Diff comparison" /></a> | <a href="docs/images/pwa_mobile_safety_modal.png"><img src="docs/images/pwa_mobile_safety_modal.png" width="230" alt="7-Point Pre-Write Safety Audit Dialog" /></a> |

Before changing any setting on your car, vibesODB2 automatically runs these safety checks and **stops immediately** if anything looks wrong:

1. **Must read your real car first.** You can never accidentally write demo or example settings to your vehicle.
2. **Safety-critical systems are locked.** Brakes (ABS/ESP), Airbags, and Power Steering are permanently blocked from coding changes.
3. **Engine must be off.** The app checks that engine RPM is `0` before sending any change.
4. **Exact size & adaptation-only protection.** The new settings must match your car's exact size, and newer adaptation-only modules (which read back as all zeros) are automatically locked so nothing can be overwritten.
5. **Backup saved first.** Your current settings are stored before anything is sent to the car.
6. **Verified after writing.** The car must confirm the change **and** read back identically. If it doesn't match, the app attempts to restore your backup immediately and tells you honestly what happened.

**Important limits to keep in mind:**
* Automatic restore cannot be guaranteed if a control unit stops talking — always click **Export JSON** to keep a copy of your backups outside the browser.
* Unverified switches have not yet been confirmed on a physical car by this project.
* Modules locked behind a manufacturer security login cannot be written.
* This app is a helpful enthusiast tool, not a replacement for a qualified mechanic or factory workshop system.

---

## Which cars and adapters work?

* **Cars:** Volkswagen, Audi, SEAT, and Škoda models from roughly **2009 onward** (modern CAN-bus cars, such as Golf Mk6/Mk7, Polo Mk5/Mk6, Transporter T5.1/T6, Octavia Mk2/Mk3, Leon Mk2/Mk3, Audi A3 8P/8V, Passat B6/B7/B8). Older pre-2008 models (like an early Transporter T5 or Golf Mk5) can still be scanned for basic engine info, but are **not supported for coding**.
* **Community-verified vehicles:** None recorded yet — if you confirm a switch works on your car, see [CONTRIBUTING.md](CONTRIBUTING.md) to help add it.
* **Adapters:** Any Bluetooth Low Energy (BLE) OBD-II adapter with an ELM327-compatible command set. Good, reliable adapters like the **Vgate vLinker MC+** or **OBDLink CX / MX+** are strongly recommended — ultra-cheap clones often drop messages during longer reads. Or build your own with [DIY_ESP32_OBD2_ADAPTER.md](DIY_ESP32_OBD2_ADAPTER.md).

---

## Want the technical details or want to help?

* **Technical Guide & Developer CLI:** Protocol specs (UDS, ISO-TP, SAE J1979), clean-room fault code builder, PWA module map, and Python CLI docs are in [**ADVANCED.md**](ADVANCED.md).
* **Contributing:** Want to report a confirmed switch, fix a bug, or add clean-room fault codes? See [**CONTRIBUTING.md**](CONTRIBUTING.md) (and [AGENTS.md](AGENTS.md) for AI coding agents).

---

## Legal, safety and trademarks

**Independence.** vibesODB2 is an independent open-source project. It is not affiliated with, endorsed by, or associated with Volkswagen AG, AUDI AG, SEAT S.A., Škoda Auto, Elm Electronics, Ross-Tech, or any other vehicle manufacturer or diagnostic tool vendor.

**Trademarks.** Vehicle make and model names, "ELM327", and other product names are the property of their owners and are used here only to describe compatibility. They are not used as names for any part of this project.

**Your responsibility.** Changing a vehicle's configuration can alter how lights, locking, wipers and warning systems behave. Some options (for example exterior lighting behaviour) are regulated by UNECE Regulation 48 and national law such as the UK Road Vehicles Lighting Regulations, and a non-compliant vehicle may fail inspection or affect insurance. Clearing fault memory removes information a technician may need and resets emissions readiness. Modifying configuration may affect a manufacturer's warranty. You are responsible for checking the rules that apply to you and for any change you make. Only use this tool on vehicles you own or have permission to work on.

**No warranty.** This software is provided "as is", without warranty of any kind, under the [MIT License](LICENSE). The authors and contributors accept no liability for damage, loss, or costs arising from its use.

**Data.** The app stores snapshots, custom settings and preferences in your browser only and makes no background network requests after loading. The optional **"Search … (Web ↗)"** button inside a fault code card opens DuckDuckGo in a new tab using only the fault code and module name — your VIN is never sent.
