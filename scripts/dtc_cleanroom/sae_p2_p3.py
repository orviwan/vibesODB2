"""
Clean-room SAE J2012 / ISO 15031-6 Powertrain P2xxx & P34xx definitions.
Covers modern VAG TDI/TSI diagnostics: swirl flaps, SCR/AdBlue, EGTs, electronic throttle,
injector banks, NOx sensors, turbo actuators, DPF differential pressure & regen, coolant
pumps, and cylinder deactivation (ACT). All prose is authored originally for vibesODB2.
"""

from __future__ import annotations

from typing import Dict

from .helpers import Entry, add_cylinder_series, add_sensor_family, make_entry


def build_sae_p2_p3_codes() -> Dict[str, Entry]:
    db: Dict[str, Entry] = {}

    # ── P2000–P2099: NOx Trap, DPF Efficiency, Swirl Flaps, EGTs, AdBlue/SCR, Post-Cat Trim ──
    for code, bank, name in [
        ("P2000", "Bank 1", "NOx Absorber / Trap Efficiency Below Threshold"),
        ("P2001", "Bank 2", "NOx Absorber / Trap Efficiency Below Threshold"),
        ("P2002", "Bank 1", "Diesel Particulate Filter (DPF) Efficiency Below Threshold"),
        ("P2003", "Bank 2", "Diesel Particulate Filter (DPF) Efficiency Below Threshold"),
    ]:
        db[code] = make_entry(
            f"{name} ({bank})", "DPF & Exhaust Aftertreatment",
            f"Monitored aftertreatment conversion or particulate trapping efficiency on {bank} fell below emissions limits.",
            ["Cracked DPF ceramic monolith allowing soot through, or saturated filter/EGR cooler", "Biased DPF differential pressure sensor (G450) or leaking rubber pressure hoses", "Degraded NOx catalyst or downstream NOx sensor drift"],
            ["Check DPF differential pressure at idle and 2,500 RPM, plus inspect tailpipe for black soot", "Inspect differential pressure hoses for splits/blockages and verify sensor zero-offset KOEO"],
            severity="warning",
        )

    # Intake Manifold Runner / Swirl Flaps (P2004–P2023)
    add_sensor_family(db, [("P2004", "stuck_open"), ("P2006", "stuck_closed")],
                      "Intake Manifold Runner / Swirl Flap (Bank 1)", "Induction & Swirl Flaps",
                      extra_perf_cause="Carbon-clogged swirl flaps or worn actuator linkage")
    add_sensor_family(db, [("P2005", "stuck_open"), ("P2007", "stuck_closed")],
                      "Intake Manifold Runner / Swirl Flap (Bank 2)", "Induction & Swirl Flaps")
    add_sensor_family(db, [("P2008", "open"), ("P2009", "low"), ("P2010", "high")],
                      "Intake Manifold Runner Control Circuit (Bank 1)", "Induction & Swirl Flaps")
    add_sensor_family(db, [("P2011", "open"), ("P2012", "low"), ("P2013", "high")],
                      "Intake Manifold Runner Control Circuit (Bank 2)", "Induction & Swirl Flaps")
    add_sensor_family(db, [("P2014", "circuit"), ("P2015", "perf"), ("P2016", "low"), ("P2017", "high"), ("P2018", "intermittent")],
                      "Intake Manifold Runner Position Sensor (Bank 1)", "Induction & Swirl Flaps", "flap position voltage",
                      "Worn plastic end-stop allowing swirl-flap motor over-travel or carbon buildup on flaps",
                      "Inspect swirl-flap lever end-stop and verify smooth actuator sweep across 0–100%")
    add_sensor_family(db, [("P2019", "circuit"), ("P2020", "perf"), ("P2021", "low"), ("P2022", "high"), ("P2023", "intermittent")],
                      "Intake Manifold Runner Position Sensor (Bank 2)", "Induction & Swirl Flaps", "flap position voltage")

    # Exhaust Gas Temperature Sensors (P2031–P2036, P2080–P2087)
    add_sensor_family(db, [("P2031", "circuit"), ("P2032", "low"), ("P2033", "high")],
                      "Exhaust Gas Temperature Sensor 2 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P2034", "circuit"), ("P2035", "low"), ("P2036", "high")],
                      "Exhaust Gas Temperature Sensor 2 (Bank 2)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P2080", "perf"), ("P2081", "intermittent")],
                      "Exhaust Gas Temperature Sensor 1 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading",
                      "Drifted EGT probe disagreeing with other exhaust temperature sensors at cold soak")
    add_sensor_family(db, [("P2082", "perf"), ("P2083", "intermittent")],
                      "Exhaust Gas Temperature Sensor 1 (Bank 2)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P2084", "perf"), ("P2085", "intermittent")],
                      "Exhaust Gas Temperature Sensor 2 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P2086", "perf"), ("P2087", "intermittent")],
                      "Exhaust Gas Temperature Sensor 2 (Bank 2)", "DPF & Exhaust Aftertreatment", "EGT reading")

    # Reductant / AdBlue SCR Aftertreatment (P203A–P20EE)
    add_sensor_family(db, [("P203A", "circuit"), ("P203B", "perf"), ("P203C", "low"), ("P203D", "high"), ("P203E", "intermittent")],
                      "Reductant (AdBlue) Tank Level Sensor", "SCR / AdBlue Emissions", "level signal",
                      "Crystallised urea deposits on level sensor or ultrasonic sensor fault")
    db["P203F"] = make_entry("Reductant (AdBlue) Level Too Low", "SCR / AdBlue Emissions",
                             "AdBlue / DEF tank level fell below the minimum reserve threshold.",
                             ["Empty or nearly empty AdBlue reservoir", "Stuck tank level sensor after refilling"],
                             ["Top up with ISO 22241 certified AdBlue fluid and allow several ignition cycles for level reset"], severity="warning")
    add_sensor_family(db, [("P2042", "circuit"), ("P2043", "perf"), ("P2044", "low"), ("P2045", "high")],
                      "Reductant (AdBlue) Tank Temperature Sensor", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P2047", "open"), ("P2048", "low"), ("P2049", "high")],
                      "Reductant (AdBlue) Injector Valve (Bank 1 Unit 1)", "SCR / AdBlue Emissions",
                      extra_perf_cause="Crystallised urea blocking injector nozzle or open coil")
    add_sensor_family(db, [("P204A", "circuit"), ("P204B", "perf"), ("P204C", "low"), ("P204D", "high")],
                      "Reductant (AdBlue) Pressure Sensor", "SCR / AdBlue Emissions")
    db["P204F"] = make_entry("Reductant (AdBlue) System Performance (Bank 1)", "SCR / AdBlue Emissions",
                             "Overall SCR dosing/NOx reduction performance fell outside limits.",
                             ["Crystallised AdBlue injector tip, degraded urea quality, or weak dosing pump", "Drifted NOx sensor reporting poor conversion"],
                             ["Inspect AdBlue injector tip for white crust buildup, verify dosing pressure (~5 bar), and check NOx sensor live readings"], severity="warning")
    add_sensor_family(db, [("P205A", "circuit"), ("P205B", "perf"), ("P205C", "low"), ("P205D", "high")],
                      "Reductant (AdBlue) Tank Temperature Sensor", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P206A", "circuit"), ("P206B", "perf")],
                      "Reductant (AdBlue) Quality Sensor", "SCR / AdBlue Emissions")
    db["P207F"] = make_entry("Reductant (AdBlue) Quality Performance", "SCR / AdBlue Emissions",
                             "SCR NOx conversion check or concentration sensor indicated diluted, aged, or contaminated AdBlue fluid.",
                             ["Old, heat-degraded, or water-diluted AdBlue in tank", "Crystallised dosing injector or drifted downstream NOx sensor"],
                             ["Test AdBlue concentration with a refractometer (target 32.5% urea) and inspect the dosing injector nozzle"], severity="warning")
    add_sensor_family(db, [("P208A", "open"), ("P208B", "perf"), ("P208C", "low"), ("P208D", "high")],
                      "Reductant (AdBlue) Pump A Control", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P20B9", "open"), ("P20BA", "perf"), ("P20BB", "low"), ("P20BC", "high")],
                      "Reductant (AdBlue) Heater A (Pressure Line)", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P20BD", "open"), ("P20BE", "perf"), ("P20BF", "low"), ("P20C0", "high")],
                      "Reductant (AdBlue) Heater B (Tank Heater)", "SCR / AdBlue Emissions")
    db["P20E8"] = make_entry("Reductant (AdBlue) Pressure Too Low", "SCR / AdBlue Emissions",
                             "AdBlue dosing pump could not build or hold target line pressure.",
                             ["External white-crust leak at dosing line union, failing pump diaphragm, or frozen/empty tank"],
                             ["Inspect the AdBlue delivery line and injector coupling for white crystal leak traces; test pump pressure buildup"], severity="warning")
    db["P20E9"] = make_entry("Reductant (AdBlue) Pressure Too High", "SCR / AdBlue Emissions",
                             "AdBlue delivery line pressure exceeded calibrated limits.",
                             ["Blocked dosing injector or frozen/crystallised delivery line", "Biased pressure sensor"],
                             ["Inspect dosing injector nozzle for blockage and check line heater operation in cold weather"])
    db["P20EE"] = make_entry("SCR NOx Catalyst Efficiency Below Threshold (Bank 1)", "SCR / AdBlue Emissions",
                             "NOx reduction across the SCR catalyst stayed below emissions target during dosing.",
                             ["Crystallised AdBlue injector tip restricting spray pattern", "Biased upstream/downstream NOx sensor", "Degraded AdBlue fluid or aged SCR catalyst brick"],
                             ["Remove and clean white urea crystals around the dosing injector seat", "Compare upstream vs downstream NOx sensor ppm readings and test urea concentration (32.5%)"], severity="warning")

    # Post-catalyst Fuel Trim (P2096–P2099)
    for code, bank, state in [
        ("P2096", "Bank 1", "Too Lean"), ("P2097", "Bank 1", "Too Rich"),
        ("P2098", "Bank 2", "Too Lean"), ("P2099", "Bank 2", "Too Rich"),
    ]:
        db[code] = make_entry(
            f"Post Catalyst Fuel Trim System {state} ({bank})", "Fuel Trim & Mixture Control",
            f"Fine mixture trim monitored by the downstream oxygen sensor on {bank} reached its {state.lower()} limit.",
            ["Small exhaust leak near the catalytic converter flange or flex joint", "Drifted primary or secondary oxygen sensor", "Upstream fuel trim imbalance"],
            ["Check exhaust joints for pinholes/soot tracks and compare front vs rear O2 voltage traces"],
        )

    # ── P2100–P2199: Electronic Throttle, Pedal D/E/F, Injector Supply Groups, Idle/Off-Idle Fuel Trim ──
    add_sensor_family(db, [("P2100", "open"), ("P2101", "perf"), ("P2102", "low"), ("P2103", "high")],
                      "Throttle Actuator A Control Motor", "Throttle & Pedal Control", "motor drive current",
                      "Carbon buildup sticking throttle plate, stripped plastic gear teeth, or corroded throttle plug",
                      "Clean throttle body bore, check plug pins for fretting corrosion, and verify smooth blade movement",
                      severity_default="danger")
    for code, title, desc in [
        ("P2104", "Throttle Actuator Control System — Forced Idle", "ECU entered safety limp mode forcing idle-only engine speed due to a critical throttle/pedal fault."),
        ("P2105", "Throttle Actuator Control System — Forced Engine Shutdown", "ECU commanded engine shutdown after detecting an unrecoverable throttle safety error."),
        ("P2106", "Throttle Actuator Control System — Forced Limited Power", "ECU capped throttle opening and torque output in protective limp mode."),
        ("P2110", "Throttle Actuator Control System — Forced Limited RPM", "ECU restricted maximum engine RPM due to a throttle safety monitor fault."),
        ("P2111", "Throttle Actuator Control System — Stuck Open", "Throttle plate did not close as quickly or completely as commanded."),
        ("P2112", "Throttle Actuator Control System — Stuck Closed", "Throttle plate failed to open to the commanded position."),
        ("P2118", "Throttle Actuator Control Motor Current Range / Performance", "Throttle body DC motor drew abnormal current compared with commanded movement."),
        ("P2119", "Throttle Actuator Control Throttle Body Range / Performance", "Throttle blade return-spring or end-stop check failed during ignition cycle."),
    ]:
        db[code] = make_entry(
            title, "Throttle & Pedal Control", desc,
            ["Sticking carbon-fouled throttle plate or stripped internal gears", "Companion pedal/throttle sensor fault triggering limp mode", "Poor terminal contact in 6-pin throttle body connector"],
            ["Read all companion throttle/pedal DTCs first, inspect the 6-pin connector pins, and inspect the throttle bore for sticking"],
            severity="danger",
        )

    add_sensor_family(db, [("P2120", "circuit"), ("P2121", "perf"), ("P2122", "low"), ("P2123", "high"), ("P2124", "intermittent")],
                      "Throttle / Pedal Position Sensor D", "Throttle & Pedal Control")
    add_sensor_family(db, [("P2125", "circuit"), ("P2126", "perf"), ("P2127", "low"), ("P2128", "high"), ("P2129", "intermittent")],
                      "Throttle / Pedal Position Sensor E", "Throttle & Pedal Control")
    for code, pair in [("P2135", "Sensor A / B"), ("P2138", "Sensor D / E")]:
        db[code] = make_entry(
            f"Throttle / Pedal Position {pair} Voltage Correlation", "Throttle & Pedal Control",
            f"Redundant dual-track voltage signals ({pair}) disagreed beyond the safety plausibility window.",
            ["Worn track inside accelerator pedal assembly or throttle body", "Moisture/corrosion in pedal or throttle connector skewing one track"],
            ["Compare both pedal/throttle sensor tracks in live telemetry across full stroke (they should track cleanly in exact ratio)"],
            severity="danger",
        )

    for grp, (c_open, c_lo, c_hi) in [
        ("A", ("P2146", "P2147", "P2148")),
        ("B", ("P2149", "P2150", "P2151")),
        ("C", ("P2152", "P2153", "P2154")),
        ("D", ("P2155", "P2156", "P2157")),
    ]:
        add_sensor_family(db, [(c_open, "open"), (c_lo, "low"), (c_hi, "high")],
                          f"Fuel Injector Group {grp} Supply Voltage", "Fuel Delivery & Injectors",
                          severity_default="danger")

    trim_p21 = [
        ("P2177", "System Too Lean Off Idle (Bank 1)", "Fuel trim hit its lean limit under load/cruise on Bank 1 while idle trim remained closer to normal.", "Under-reading MAF sensor, weak fuel pump at high flow, or split charge/intake hose opening under load"),
        ("P2178", "System Too Rich Off Idle (Bank 1)", "Fuel trim hit its rich limit under load/cruise on Bank 1.", "Boost leak after MAF sensor, leaking HPFP seal into crankcase, or over-reading MAF"),
        ("P2179", "System Too Lean Off Idle (Bank 2)", "Fuel trim hit its lean limit under load/cruise on Bank 2.", "Intake air leak on Bank 2, weak fuel delivery, or MAF bias"),
        ("P2180", "System Too Rich Off Idle (Bank 2)", "Fuel trim hit its rich limit under load/cruise on Bank 2.", "Boost leak, leaking injector, or biased O2 sensor on Bank 2"),
        ("P2181", "Cooling System Performance", "Engine coolant warm-up or steady-state temperature failed thermal model checks.", "Stuck-open main or inline thermostat, or erratic coolant temperature sensor"),
        ("P2187", "System Too Lean at Idle (Bank 1)", "Fuel trim hit its lean limit specifically at idle on Bank 1.", "Unmetered vacuum leak at idle (torn PCV diaphragm, split breather hose, leaking rear main seal, or loose oil filler cap)"),
        ("P2188", "System Too Rich at Idle (Bank 1)", "Fuel trim hit its rich limit specifically at idle on Bank 1.", "Leaking EVAP purge valve (N80), leaking high-pressure fuel pump piston seal diluting engine oil, or dripping injector"),
        ("P2189", "System Too Lean at Idle (Bank 2)", "Fuel trim hit its lean limit specifically at idle on Bank 2.", "Vacuum leak affecting Bank 2 intake manifold or breather lines"),
        ("P2190", "System Too Rich at Idle (Bank 2)", "Fuel trim hit its rich limit specifically at idle on Bank 2.", "Leaking EVAP purge valve or rich injector on Bank 2"),
        ("P2195", "O2 Sensor Signal Biased / Stuck Lean (Bank 1 Sensor 1)", "Primary O2 sensor on Bank 1 remained pinned lean despite ECU fuel enrichment.", "Exhaust/vacuum leak, failed wideband O2 sensor, or fuel starvation"),
        ("P2196", "O2 Sensor Signal Biased / Stuck Rich (Bank 1 Sensor 1)", "Primary O2 sensor on Bank 1 remained pinned rich despite ECU fuel reduction.", "Failed wideband O2 sensor, leaking injector/purge valve, or fuel-diluted crankcase oil"),
        ("P2197", "O2 Sensor Signal Biased / Stuck Lean (Bank 2 Sensor 1)", "Primary O2 sensor on Bank 2 stayed pinned lean.", "Air/exhaust leak or failed primary O2 sensor on Bank 2"),
        ("P2198", "O2 Sensor Signal Biased / Stuck Rich (Bank 2 Sensor 1)", "Primary O2 sensor on Bank 2 stayed pinned rich.", "Failed O2 sensor or over-fuelling on Bank 2"),
    ]
    for code, title, meaning, cause in trim_p21:
        db[code] = make_entry(
            title, "Fuel Trim & Mixture Control" if code != "P2181" else "Cooling & Thermal Management",
            meaning, [cause, "Biased oxygen or airflow sensor"],
            ["Inspect live fuel trims at idle vs 2,500 RPM, check PCV/vacuum hoses, and test EVAP purge sealing"],
        )

    # ── P2200–P2299: NOx Sensors, Baro, Wideband O2, Turbo Bypass/Boost, HPFP Regulator ──
    add_sensor_family(db, [("P2200", "circuit"), ("P2201", "perf"), ("P2202", "low"), ("P2203", "high"), ("P2204", "intermittent")],
                      "NOx Sensor (Bank 1 Sensor 1)", "SCR / AdBlue Emissions", "NOx ppm / CAN signal",
                      "Poisoned or moisture-cracked NOx probe element or corroded NOx control box connector")
    add_sensor_family(db, [("P2205", "open"), ("P2206", "low"), ("P2207", "high"), ("P2208", "perf")],
                      "NOx Sensor Heater Control (Bank 1 Sensor 1)", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P2209", "perf"), ("P220A", "circuit"), ("P220E", "perf")],
                      "NOx Sensor Heater / Supply (Bank 1)", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P2214", "circuit"), ("P2215", "perf"), ("P2216", "low"), ("P2217", "high")],
                      "NOx Sensor (Bank 2 Sensor 1)", "SCR / AdBlue Emissions")
    add_sensor_family(db, [("P2226", "circuit"), ("P2227", "perf"), ("P2228", "low"), ("P2229", "high"), ("P2230", "intermittent")],
                      "Barometric Pressure Sensor A", "Air Intake & Metering", "atmospheric pressure")
    add_sensor_family(db, [("P2231", "circuit"), ("P2237", "open"), ("P2238", "low"), ("P2239", "high"),
                           ("P2243", "open"), ("P2251", "open")],
                      "Wideband O2 Sensor Pumping / Reference Circuit (Bank 1 Sensor 1)", "Oxygen Sensors & Closed-Loop Fuel")
    add_sensor_family(db, [("P2240", "open"), ("P2241", "low"), ("P2242", "high"), ("P2247", "open"), ("P2254", "open")],
                      "Wideband O2 Sensor Pumping / Reference Circuit (Bank 2 Sensor 1)", "Oxygen Sensors & Closed-Loop Fuel")
    db["P2261"] = make_entry("Turbocharger / Supercharger Bypass Valve — Mechanical", "Turbocharger & Boost",
                             "Boost pressure decay or compressor surge indicated the diverter/bypass valve did not seal or open mechanically.",
                             ["Torn rubber diverter valve diaphragm (common on early 2.0 TSI/TFSI)", "Sticking piston-type diverter valve"],
                             ["Remove the turbo diverter valve and inspect diaphragm/piston seal for tears or binding"])
    db["P2262"] = make_entry("Turbocharger Boost Pressure Not Detected — Mechanical", "Turbocharger & Boost",
                             "Manifold pressure failed to rise above atmospheric pressure during boost demand.",
                             ["Detached or split charge-air pipe", "Disconnected/seized wastegate rod or failed turbocharger"],
                             ["Inspect charge pipes, intercooler hoses, and wastegate/VNT linkage immediately"], severity="danger")
    db["P2263"] = make_entry("Turbocharger / Supercharger Boost System Performance", "Turbocharger & Boost",
                             "Measured boost response lagged or deviated from ECU target across load transitions.",
                             ["Boost leak, leaking vacuum actuator capsule, or sluggish VNT vanes/wastegate"],
                             ["Pressure-test intake charge pipes and test turbo actuator travel and vacuum retention"], severity="warning")
    db["P2264"] = make_entry("Water in Fuel Sensor Circuit", "Fuel Delivery & Metering",
                             "Fuel filter water separator sensor detected moisture or a circuit fault.",
                             ["Water accumulated in diesel fuel filter bowl", "Corroded water-in-fuel sensor plug"],
                             ["Drain or replace the diesel fuel filter and inspect the sensor wiring"], severity="warning")
    db["P2270"] = make_entry("O2 Sensor Signal Biased / Stuck Lean (Bank 1 Sensor 2)", "Oxygen Sensors & Closed-Loop Fuel",
                             "Post-catalyst O2 sensor on Bank 1 stayed pinned at lean voltage.",
                             ["Exhaust leak near post-cat O2 sensor, failed rear O2 sensor, or wiring fault"],
                             ["Inspect exhaust joints for leaks and monitor Bank 1 Sensor 2 voltage during snap throttle"])
    db["P2271"] = make_entry("O2 Sensor Signal Biased / Stuck Rich (Bank 1 Sensor 2)", "Oxygen Sensors & Closed-Loop Fuel",
                             "Post-catalyst O2 sensor on Bank 1 stayed pinned at rich voltage.",
                             ["Failed rear O2 sensor, fuel-rich mixture, or shorted signal wire"],
                             ["Check Bank 1 Sensor 2 voltage on deceleration fuel cut-off (should drop lean)"])
    db["P2272"] = make_entry("O2 Sensor Signal Biased / Stuck Lean (Bank 2 Sensor 2)", "Oxygen Sensors & Closed-Loop Fuel",
                             "Post-catalyst O2 sensor on Bank 2 remained lean.", ["Exhaust leak or failing Bank 2 Sensor 2"], ["Inspect exhaust gaskets and rear O2 response"])
    db["P2273"] = make_entry("O2 Sensor Signal Biased / Stuck Rich (Bank 2 Sensor 2)", "Oxygen Sensors & Closed-Loop Fuel",
                             "Post-catalyst O2 sensor on Bank 2 remained rich.", ["Failing Bank 2 Sensor 2 or over-fuelling"], ["Test deceleration fuel-cut O2 voltage drop"])
    db["P2279"] = make_entry("Intake Air System Leak", "Air Intake & Metering",
                             "Engine load and airflow calculations detected unmetered air entering downstream of the MAF/throttle.",
                             ["Torn PCV valve diaphragm or split crankcase breather hose", "Split intercooler/intake hose, loose clamp, or leaking intake manifold gasket", "Loose oil filler cap or dipstick seal"],
                             ["Inspect PCV assembly, breather hoses, and intercooler couplers; smoke-test intake tract to pinpoint leaks"], severity="warning")
    add_sensor_family(db, [("P2293", "perf"), ("P2294", "open"), ("P2295", "low"), ("P2296", "high")],
                      "Fuel Pressure Regulator 2 (HPFP N276)", "High-Pressure Fuel System", "rail pressure control",
                      "Worn HPFP cam follower tappet (common on EA113 FSI/TFSI), failing N276 solenoid, or weak low-pressure lift pump",
                      "Inspect HPFP cam follower for wear-through and compare specified vs actual high-pressure rail readings",
                      severity_default="danger")
    db["P229F"] = make_entry("NOx Sensor Circuit Range / Performance (Bank 1 Sensor 2)", "SCR / AdBlue Emissions",
                             "Downstream NOx sensor reading disagreed with expected post-SCR exhaust gas composition.",
                             ["Aged or moisture-damaged downstream NOx sensor", "Exhaust leak between SCR brick and rear NOx sensor"],
                             ["Check exhaust seals and monitor downstream NOx sensor ppm values during steady cruise and overrun"])

    # ── P2300–P2335: Standardized SAE J2012 Ignition Coil A–L Primary Low / High ──
    for idx in range(12):
        letter = chr(ord("A") + idx)
        cyl = idx + 1
        base = 2300 + idx * 3
        db[f"P{base:04d}"] = make_entry(
            f"Ignition Coil {letter} (Cylinder {cyl}) Primary Control Circuit Low", "Ignition & Misfire",
            f"The ECU detected a short to ground or abnormally low voltage on Ignition Coil {letter} (Cylinder {cyl}) primary trigger.",
            [f"Chafed coil trigger wire shorted to engine ground on Cylinder {cyl}", f"Internally shorted coil pack driver on Cylinder {cyl}"],
            [f"Disconnect Cylinder {cyl} coil and check trigger wire for short to ground; swap coil to verify"],
            severity="danger",
        )
        db[f"P{base + 1:04d}"] = make_entry(
            f"Ignition Coil {letter} (Cylinder {cyl}) Primary Control Circuit High", "Ignition & Misfire",
            f"The ECU detected a short to battery positive or excessive voltage on Ignition Coil {letter} (Cylinder {cyl}) primary trigger.",
            [f"Coil trigger wire shorted to +12V supply", f"Open coil ground or failed coil pack electronics on Cylinder {cyl}"],
            [f"Check Cylinder {cyl} coil ground pin resistance and inspect top-engine harness insulation"],
            severity="danger",
        )
        db[f"P{base + 2:04d}"] = make_entry(
            f"Ignition Coil {letter} (Cylinder {cyl}) Secondary Circuit", "Ignition & Misfire",
            f"Secondary high-voltage spark discharge monitoring detected an open or arc fault on Cylinder {cyl}.",
            [f"Cracked spark plug insulator, wide electrode gap, or carbon-tracked rubber coil boot on Cylinder {cyl}", f"Failing ignition coil secondary winding"],
            [f"Remove and inspect Cylinder {cyl} spark plug and rubber coil boot for carbon tracking"],
            severity="danger",
        )

    # ── P2400–P2499: EVAP LDP, EGR Cooler, EGT Bank 1/2, DPF Differential Pressure & Regen ──
    add_sensor_family(db, [("P2400", "open"), ("P2401", "low"), ("P2402", "high"), ("P2403", "open"), ("P2404", "perf")],
                      "EVAP Leak Detection Pump (LDP)", "EVAP Fuel Vapour System")
    db["P2413"] = make_entry("Exhaust Gas Recirculation System Performance", "EGR & Emissions",
                             "EGR valve movement or flow modulation failed rationality checks.",
                             ["Carbon buildup on EGR valve shaft or EGR cooler restriction"],
                             ["Inspect EGR valve travel, cooler flow, and electrical plug"])
    add_sensor_family(db, [("P2425", "open"), ("P2426", "low"), ("P2427", "high")],
                      "EGR Cooling Valve Control", "EGR & Emissions")
    add_sensor_family(db, [("P242A", "circuit"), ("P242B", "perf"), ("P242C", "low"), ("P242D", "high")],
                      "Exhaust Gas Temperature Sensor 3 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading")
    db["P242F"] = make_entry("Diesel Particulate Filter Restriction — Ash Accumulation", "DPF & Exhaust Aftertreatment",
                             "Calculated oil-ash volume or permanent DPF backpressure exceeded service capacity.",
                             ["High-mileage oil-ash fill inside DPF monolith (cannot be burned off by regeneration)", "Excessive engine oil consumption accelerating ash buildup"],
                             ["Check DPF oil-ash mass in telemetry; arrange professional off-vehicle DPF ash cleaning or replacement"], severity="danger")
    add_sensor_family(db, [("P2452", "circuit"), ("P2453", "perf"), ("P2454", "low"), ("P2455", "high"), ("P2456", "intermittent")],
                      "DPF Differential Pressure Sensor A (G450)", "DPF & Exhaust Aftertreatment", "differential pressure",
                      "Split/melted silicone pressure hoses, clogged metal sampling pipe, or failed G450 sensor",
                      "Check G450 differential pressure with ignition ON and engine OFF (should read ~0 hPa) and inspect both pressure hoses")
    db["P2457"] = make_entry("EGR Cooling System Performance", "EGR & Emissions",
                             "Exhaust gas leaving the EGR cooler remained hotter than calibrated limits.",
                             ["Clogged EGR cooler coolant/gas passages or stuck EGR cooler bypass flap"],
                             ["Inspect EGR cooler bypass vacuum actuator and coolant circulation"])
    db["P2458"] = make_entry("Diesel Particulate Filter Regeneration Duration", "DPF & Exhaust Aftertreatment",
                             "Active DPF regeneration ran longer than allowed without reducing soot load sufficiently.",
                             ["Repeatedly interrupted short-trip regenerations", "Thermostat running cold (<75°C), failing EGT sensor, or soot-overloaded DPF"],
                             ["Verify coolant reaches 88–90°C, check EGT and G450 readings, and inspect soot load before attempting regeneration"], severity="warning")
    db["P2459"] = make_entry("Diesel Particulate Filter Regeneration Frequency", "DPF & Exhaust Aftertreatment",
                             "Active DPF regenerations are occurring more frequently than normal.",
                             ["Excessive engine soot production (boost leak, faulty injector, sticking EGR)", "Biased DPF differential pressure sensor triggering premature regenerations"],
                             ["Check boost hoses, EGR operation, and G450 differential pressure sensor offset"], severity="warning")
    db["P2463"] = make_entry("Diesel Particulate Filter — Soot Accumulation", "DPF & Exhaust Aftertreatment",
                             "Calculated or measured soot load exceeded the threshold for normal passive/active driving regeneration.",
                             ["Prolonged short-journey driving interrupting active regenerations", "Underlying fault inhibiting regen (glow plug, thermostat, boost leak, or EGT/G450 sensor fault)"],
                             ["Fix any companion engine/sensor faults first and check calculated vs measured soot mass; if over the safety threshold (~40–45g), professional cleaning is required"], severity="danger")
    add_sensor_family(db, [("P246E", "circuit"), ("P246F", "perf"), ("P2470", "low"), ("P2471", "high")],
                      "Exhaust Gas Temperature Sensor 4 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading")

    # ── P2500–P2699: Charging, Low-Pressure Fuel, Turbo Vane Position, Aux Coolant Pumps ──
    add_sensor_family(db, [("P2500", "low"), ("P2501", "high"), ("P2502", "perf"), ("P2503", "low"), ("P2504", "high")],
                      "Charging System / Generator Lamp", "Battery & Charging System")
    db["P2505"] = make_entry("ECM / PCM Power Input Signal", "ECU Internal, Reference & Power",
                             "ECU detected an unexpected voltage drop or interruption on its switched power input.",
                             ["Failing main ECU relay, corroded battery fusebox terminal, or weak battery"],
                             ["Inspect main engine relay and battery-top fuse strip for heat discolouration or loose nuts"])
    add_sensor_family(db, [("P2539", "circuit"), ("P2540", "perf"), ("P2541", "low"), ("P2542", "high")],
                      "Low Pressure Fuel System Sensor (G410)", "Fuel Delivery & Metering", "low-side fuel pressure")
    add_sensor_family(db, [("P2562", "circuit"), ("P2563", "perf"), ("P2564", "low"), ("P2565", "high")],
                      "Turbocharger Boost Control Position Sensor A", "Turbocharger & Boost", "vane actuator position",
                      "Perforated vacuum actuator diaphragm, seized VNT vane ring, or misadjusted actuator rod",
                      "Vacuum-test the turbo actuator capsule (~18 inHg should hold steady) and verify smooth position sensor voltage sweep")
    add_sensor_family(db, [("P2600", "open"), ("P2601", "perf"), ("P2602", "low"), ("P2603", "high")],
                      "Coolant Pump A Control (Auxiliary Electric Water Pump)", "Cooling & Thermal Management",
                      extra_perf_cause="Seized electric auxiliary coolant pump (V51 / V188) or blown fuse")
    add_sensor_family(db, [("P261A", "open"), ("P261B", "perf"), ("P261C", "low"), ("P261D", "high")],
                      "Coolant Pump B Control (Secondary Electric Water Pump)", "Cooling & Thermal Management",
                      extra_perf_cause="Seized auxiliary/EGR/intercooler electric water pump or corroded 3-pin plug",
                      extra_perf_fix="Check fuse, inspect 3-pin water pump plug for coolant wicking, and verify pump operation")
    db["P2626"] = make_entry("O2 Sensor Pumping Current Trim Circuit / Open (Bank 1 Sensor 1)", "Oxygen Sensors & Closed-Loop Fuel",
                             "Open circuit detected on the calibration trim resistor line of the Bank 1 upstream wideband O2 sensor.",
                             ["Damaged O2 sensor connector/pigtail or failed internal calibration resistor inside sensor plug"],
                             ["Inspect the 6-pin wideband O2 connector for bent pins or oil contamination"])
    db["P2632"] = make_entry("Fuel Pump B Control Circuit / Open", "Fuel Delivery & Injectors",
                             "Open circuit on secondary/transfer fuel pump control.",
                             ["Blown fuse, failed pump module, or broken wire"],
                             ["Check fuel pump controller fuse and harness continuity"])
    db["P2681"] = make_entry("Engine Coolant Bypass Valve Control Circuit / Open", "Cooling & Thermal Management",
                             "Open circuit detected on the electronic rotary thermostat / coolant control module actuator.",
                             ["Corroded plug from coolant weeping into thermostat actuator housing or failed internal motor"],
                             ["Inspect the thermostat housing connector for pink coolant residue and check continuity"])

    # ── P3400–P3497: Standardized SAE J2012 Cylinder Deactivation (ACT / COD) ──
    db["P3400"] = make_entry(
        "Cylinder Deactivation System (Bank 1)", "Cylinder Deactivation (ACT)",
        "The ECU detected a general mechanical or hydraulic fault in the Bank 1 cylinder deactivation system.",
        ["Low/contaminated engine oil affecting cam-lobe sliding actuators", "Sticking cylinder deactivation solenoid pin"],
        ["Verify engine oil level/grade and scan for cylinder-specific P34xx solenoid codes"],
    )
    db["P3449"] = make_entry(
        "Cylinder Deactivation System (Bank 2)", "Cylinder Deactivation (ACT)",
        "General fault detected in the Bank 2 cylinder deactivation system.",
        ["Engine oil pressure/viscosity issue or sticking cam-shift actuator"],
        ["Check oil level/quality and inspect Bank 2 deactivation actuator wiring"],
    )
    # Cylinders 1..8 Intake Valve Deactivation Control (Open / Perf / Low / High)
    for cyl in range(1, 9):
        base = 3401 + (cyl - 1) * 8
        add_sensor_family(
            db,
            [(f"P{base:04d}", "open"), (f"P{base + 1:04d}", "perf"), (f"P{base + 2:04d}", "low"), (f"P{base + 3:04d}", "high")],
            f"Cylinder {cyl} Deactivation / Intake Valve Control",
            "Cylinder Deactivation (ACT)",
            "actuator solenoid response",
            f"Sticking cam-sleeve actuator pin or oil sludge on Cylinder {cyl}",
        )
        add_sensor_family(
            db,
            [(f"P{base + 4:04d}", "open"), (f"P{base + 5:04d}", "perf"), (f"P{base + 6:04d}", "low"), (f"P{base + 7:04d}", "high")],
            f"Cylinder {cyl} Exhaust Valve Deactivation Control",
            "Cylinder Deactivation (ACT)",
            "actuator solenoid response",
        )

    return db
