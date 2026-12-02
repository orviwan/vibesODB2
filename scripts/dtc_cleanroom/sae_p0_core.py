"""
Clean-room SAE J2012 / ISO 15031-6 Powertrain P0xxx & Hybrid P0Axx definitions.
All prose is authored originally for vibesODB2.
"""

from __future__ import annotations

from typing import Dict

from .helpers import (
    Entry,
    add_cylinder_series,
    add_hv_entry,
    add_sensor_family,
    make_entry,
)


def build_sae_p0_codes() -> Dict[str, Entry]:
    db: Dict[str, Entry] = {}

    # ── P0001–P0099: Fuel/Air Metering, Cam Timing/VVT, O2 Heaters, Boost, Oil Control ──
    add_sensor_family(db, [("P0001", "open"), ("P0002", "perf"), ("P0003", "low"), ("P0004", "high")],
                      "Fuel Volume Regulator Control", "Fuel Pressure & Metering", "PWM current/pressure control",
                      "Sticking high-pressure fuel metering valve or restricted fuel filter",
                      "Check fuel filter condition and compare specified vs actual fuel rail pressure")
    add_sensor_family(db, [("P0005", "open"), ("P0006", "low"), ("P0007", "high")],
                      "Fuel Shutoff Valve A", "Fuel Delivery")
    for code, bank in [("P0008", "Bank 1"), ("P0009", "Bank 2")]:
        db[code] = make_entry(
            f"Engine Position System Performance ({bank})", "Engine Timing & VVT",
            f"Overall crankshaft-to-camshaft alignment on {bank} drifted outside mechanical tolerance across both shafts.",
            ["Stretched timing chain or worn chain tensioner/guides", "Incorrectly indexed timing belt or chain after service"],
            ["Inspect timing marks and measure phase-position adaptation blocks in live data", "Check timing chain tensioner extension before further operation"],
            severity="danger",
        )

    # Camshaft / VVT actuators & timing Bank 1 & Bank 2 (P0010–P0029)
    vvt_groups = [
        ("P0010", "P0011", "P0012", "Intake (A) Camshaft Position Actuator", "Bank 1"),
        ("P0013", "P0014", "P0015", "Exhaust (B) Camshaft Position Actuator", "Bank 1"),
        ("P0020", "P0021", "P0022", "Intake (A) Camshaft Position Actuator", "Bank 2"),
        ("P0023", "P0024", "P0025", "Exhaust (B) Camshaft Position Actuator", "Bank 2"),
    ]
    for c_open, c_adv, c_ret, name, bank in vvt_groups:
        db[c_open] = make_entry(
            f"{name} Circuit / Open ({bank})", "Engine Timing & VVT",
            f"The ECU detected an open or electrical fault driving the {name.lower()} oil control solenoid on {bank}.",
            ["Unplugged connector or damaged harness to VVT control solenoid", "Open internal solenoid coil or blown engine actuator fuse"],
            ["Check solenoid coil resistance (typically 6–14 ohms) and verify 12V supply with ignition ON"],
            severity="warning",
        )
        db[c_adv] = make_entry(
            f"{name} Timing Over-Advanced or System Performance ({bank})", "Engine Timing & VVT",
            f"Measured camshaft angle on {bank} stayed more advanced than the ECU target or failed to retard when commanded.",
            ["Sludge-clogged oil screen or sticking VVT oil control spool valve", "Low or degraded engine oil pressure", "Worn camshaft phaser locking pin or stretched timing chain"],
            ["Verify engine oil level, viscosity, and oil pressure", "Inspect and clean the VVT oil control solenoid and mesh screen", "Compare specified vs actual cam phase angle in live telemetry"],
            severity="danger",
        )
        db[c_ret] = make_entry(
            f"{name} Timing Over-Retarded ({bank})", "Engine Timing & VVT",
            f"Measured camshaft angle on {bank} lagged behind target advance or remained stuck in the retarded position.",
            ["Insufficient oil pressure reaching the camshaft phaser", "Stuck VVT oil control valve or blocked oil gallery", "Stretched timing chain or slipped timing gear"],
            ["Check oil level/pressure and inspect the VVT solenoid for sticking or debris", "Verify mechanical cam timing alignment if accompanied by correlation faults"],
            severity="danger",
        )

    for code, desc in [
        ("P0016", "Crankshaft Position – Camshaft Position Correlation (Bank 1 Sensor A)"),
        ("P0017", "Crankshaft Position – Camshaft Position Correlation (Bank 1 Sensor B)"),
        ("P0018", "Crankshaft Position – Camshaft Position Correlation (Bank 2 Sensor A)"),
        ("P0019", "Crankshaft Position – Camshaft Position Correlation (Bank 2 Sensor B)"),
    ]:
        db[code] = make_entry(
            desc, "Engine Timing & VVT",
            f"Phase relationship between crankshaft and camshaft signals disagreed beyond safe limits ({desc.split('(')[1].rstrip(')')}).",
            ["Elongated timing chain, collapsed tensioner, or jumped timing belt teeth", "Seized camshaft phaser or dislodged sensor target wheel", "Faulty camshaft or crankshaft Hall/inductive sensor"],
            ["Stop heavy driving and verify mechanical timing marks immediately", "Inspect timing chain tensioner travel and VVT solenoid operation"],
            severity="danger",
        )

    add_sensor_family(db, [("P0026", "perf"), ("P0027", "perf")], "Intake/Exhaust Valve Control Solenoid (Bank 1)", "Engine Timing & VVT")
    add_sensor_family(db, [("P0028", "perf"), ("P0029", "perf")], "Intake/Exhaust Valve Control Solenoid (Bank 2)", "Engine Timing & VVT")

    # HO2S Heater Control & Resistance (P0030–P0064)
    o2_heaters = [
        ("Bank 1 Sensor 1", "P0030", "P0031", "P0032", "P0053"),
        ("Bank 1 Sensor 2", "P0036", "P0037", "P0038", "P0054"),
        ("Bank 1 Sensor 3", "P0042", "P0043", "P0044", "P0055"),
        ("Bank 2 Sensor 1", "P0050", "P0051", "P0052", "P0059"),
        ("Bank 2 Sensor 2", "P0056", "P0057", "P0058", "P0060"),
        ("Bank 2 Sensor 3", "P0062", "P0063", "P0064", None),
    ]
    for loc, c_cir, c_lo, c_hi, c_res in o2_heaters:
        pairs = [(c_cir, "heater_circuit"), (c_lo, "heater_low"), (c_hi, "heater_high")]
        if c_res:
            pairs.append((c_res, "heater_perf"))
        add_sensor_family(db, pairs, f"HO2S Oxygen Sensor ({loc})", "Oxygen Sensors & Closed-Loop Fuel")

    # Turbocharger / Supercharger Boost & Bypass Control Solenoids (P0033–P0049)
    add_sensor_family(db, [("P0033", "open"), ("P0034", "low"), ("P0035", "high")],
                      "Turbocharger Bypass / Diverter Valve", "Turbocharger & Boost",
                      extra_perf_cause="Torn diverter diaphragm or stuck solenoid")
    add_sensor_family(db, [("P0039", "perf")], "Turbocharger Bypass / Diverter Valve", "Turbocharger & Boost",
                      extra_perf_cause="Leaking diverter valve diaphragm or sticking solenoid plunger",
                      extra_perf_fix="Remove and inspect diverter valve diaphragm/piston seal for tears")
    db["P0040"] = make_entry(
        "Oxygen Sensor Signals Swapped (Bank 1 Sensor 1 / Bank 2 Sensor 1)", "Oxygen Sensors & Closed-Loop Fuel",
        "Fuel-trim response showed the upstream oxygen sensor harnesses are crossed between Bank 1 and Bank 2.",
        ["Sensor connectors accidentally swapped during exhaust or engine service"],
        ["Trace and swap the Bank 1 and Bank 2 upstream oxygen sensor plugs back to their matching sides"],
    )
    db["P0041"] = make_entry(
        "Oxygen Sensor Signals Swapped (Bank 1 Sensor 2 / Bank 2 Sensor 2)", "Oxygen Sensors & Closed-Loop Fuel",
        "Downstream catalyst-monitor oxygen sensor plugs appear reversed between Bank 1 and Bank 2.",
        ["Downstream O2 connectors crossed after exhaust removal"],
        ["Verify wire colours and routing to Bank 1 and Bank 2 post-catalyst sensors"],
    )
    add_sensor_family(db, [("P0045", "open"), ("P0046", "perf"), ("P0047", "low"), ("P0048", "high")],
                      "Turbocharger Boost Control Solenoid A", "Turbocharger & Boost",
                      extra_perf_cause="Sticking VNT vane ring, vacuum leak, or sluggish boost solenoid",
                      extra_perf_fix="Check vacuum lines, N75/electronic actuator movement, and solenoid coil resistance")
    db["P0049"] = make_entry(
        "Turbocharger / Supercharger Turbine Overspeed", "Turbocharger & Boost",
        "Calculated or measured turbocharger shaft speed exceeded safe design limits.",
        ["Charge-air hose blown off allowing turbo to freewheel without backpressure", "Stuck wastegate or VNT vanes commanding excessive exhaust drive", "High-altitude boost over-demand"],
        ["Inspect all intercooler hoses and clamps for leaks or blow-offs", "Check wastegate/VNT actuator travel and boost control solenoid"],
        severity="danger",
    )

    # Baro/MAP/MAF/IAT/Fuel Pressure/Oil Control (P0065–P0099)
    add_sensor_family(db, [("P0065", "perf"), ("P0066", "low"), ("P0067", "high")],
                      "Air-Assisted Injector Control", "Fuel Delivery & Injectors")
    for code, desc in [
        ("P0068", "MAP / MAF – Throttle Position Correlation"),
        ("P0069", "Manifold Absolute Pressure – Barometric Pressure Correlation"),
    ]:
        db[code] = make_entry(
            desc, "Air Intake & Metering",
            f"Airflow or manifold pressure readings disagreed with cross-checked barometric or throttle-angle values ({desc}).",
            ["Vacuum/boost leak downstream of throttle or MAF", "Carbon-fouled throttle body or biased MAP/MAF sensor", "Blocked MAP sensor port with oil residue"],
            ["Compare MAP vs Barometric pressure with ignition ON and engine OFF (both should read ~98–102 kPa at sea level)", "Inspect intake ducting, PCV hoses, and throttle body bore"],
        )
    add_sensor_family(db, [("P0070", "circuit"), ("P0071", "perf"), ("P0072", "low"), ("P0073", "high"), ("P0074", "intermittent")],
                      "Ambient Air Temperature Sensor", "Thermal & Climate Sensors", "temperature signal",
                      "Sensor detached from front bumper bracket and reading radiator heat soak")
    add_sensor_family(db, [("P0075", "open"), ("P0076", "low"), ("P0077", "high")],
                      "Intake Valve Control Solenoid (Bank 1)", "Engine Timing & VVT")
    add_sensor_family(db, [("P0078", "open"), ("P0079", "low"), ("P0080", "high")],
                      "Exhaust Valve Control Solenoid (Bank 1)", "Engine Timing & VVT")
    add_sensor_family(db, [("P0081", "open"), ("P0082", "low"), ("P0083", "high")],
                      "Intake Valve Control Solenoid (Bank 2)", "Engine Timing & VVT")
    add_sensor_family(db, [("P0084", "open"), ("P0085", "low"), ("P0086", "high")],
                      "Exhaust Valve Control Solenoid (Bank 2)", "Engine Timing & VVT")

    db["P0087"] = make_entry(
        "Fuel Rail / System Pressure — Too Low", "High-Pressure Fuel System",
        "Measured fuel rail pressure remained significantly below the ECU's requested pressure.",
        ["Clogged fuel filter or weak in-tank lift pump", "Worn high-pressure fuel pump (HPFP) or cam follower tappet", "Leaking fuel pressure regulator (N276) or high-return-flow injector"],
        ["Measure low-pressure supply feed (~4–5 bar on common-rail/FSI) and inspect fuel filter for debris or metal glitter", "Compare specified vs actual rail pressure under load and perform injector leak-off test if diesel"],
        severity="danger",
    )
    db["P0088"] = make_entry(
        "Fuel Rail / System Pressure — Too High", "High-Pressure Fuel System",
        "Measured fuel rail pressure rose above the ECU's regulated ceiling.",
        ["Sticking fuel pressure regulator valve (N276) or restricted fuel return line", "Biased high-pressure rail sensor (G247) reading falsely high"],
        ["Check live rail pressure with ignition ON and engine OFF (should match residual/ambient pressure)", "Inspect fuel return line for kinks and test the pressure regulating valve"],
        severity="danger",
    )
    db["P0089"] = make_entry(
        "Fuel Pressure Regulator 1 Performance", "High-Pressure Fuel System",
        "Fuel rail pressure deviated from target or fluctuated excessively during closed-loop regulation.",
        ["Sluggish fuel pressure regulator solenoid or worn HPFP cam follower", "Restricted fuel filter or aerated low-pressure supply"],
        ["Log specified vs actual fuel rail pressure and regulator duty cycle", "Inspect fuel filter and low-pressure lift pump delivery"],
    )
    add_sensor_family(db, [("P0090", "open"), ("P0091", "low"), ("P0092", "high")],
                      "Fuel Pressure Regulator 1 Control", "High-Pressure Fuel System")
    db["P0093"] = make_entry(
        "Fuel System Leak Detected — Large Leak", "High-Pressure Fuel System",
        "Rail pressure dropped far faster than normal fuel demand could explain, indicating a large high-pressure leak.",
        ["External high-pressure fuel line, union nut, or injector seal leak", "Stuck-open injector or failed pressure relief valve dumping rail pressure to return"],
        ["SAFETY: Inspect the engine bay immediately for external fuel spray or strong odour before restarting", "Perform injector return leak-off measurement and check the rail pressure relief valve"],
        severity="danger",
    )
    db["P0094"] = make_entry(
        "Fuel System Leak Detected — Small Leak", "High-Pressure Fuel System",
        "ECU pressure decay monitoring detected a smaller-than-normal fuel rail pressure loss.",
        ["Weeping injector return valve or worn rail pressure limiter", "Minor fuel filter/supply air ingress"],
        ["Inspect high-pressure unions for dampness and test injector back-leakage rates"],
    )
    add_sensor_family(db, [("P0095", "circuit"), ("P0096", "perf"), ("P0097", "low"), ("P0098", "high"), ("P0099", "intermittent")],
                      "Intake Air Temperature Sensor 2", "Air Intake & Metering", "temperature reading",
                      "Oil film coating charge-air sensor downstream of intercooler")

    # ── P0100–P0199: MAF, MAP, IAT, ECT, TPS, O2 Sensors, Fuel Trim, Oil/Fuel Temp ──
    add_sensor_family(db, [("P0100", "circuit"), ("P0101", "perf"), ("P0102", "low"), ("P0103", "high"), ("P0104", "intermittent")],
                      "Mass Air Flow (MAF) Sensor A", "Air Intake & Metering", "airflow reading",
                      "Split intake hose, oil-fouled sensing film, or sticking EGR altering fresh air draw",
                      "Inspect intake ducting for cracks, clean MAF element with dedicated MAF cleaner, and compare specified vs actual g/s")
    add_sensor_family(db, [("P0105", "circuit"), ("P0106", "perf"), ("P0107", "low"), ("P0108", "high"), ("P0109", "intermittent")],
                      "Manifold Absolute Pressure (MAP) / Barometric Sensor", "Air Intake & Metering", "pressure reading",
                      "Vacuum/boost leak, oil-clogged MAP port, or incorrect baro correlation",
                      "Verify MAP reads ~100 kPa KOEO and smoke-test intake tract for leaks")
    add_sensor_family(db, [("P0110", "circuit"), ("P0111", "perf"), ("P0112", "low"), ("P0113", "high"), ("P0114", "intermittent")],
                      "Intake Air Temperature (IAT) Sensor 1", "Air Intake & Metering", "temperature signal",
                      "Heat-soaked intake duct or drifted NTC thermistor")
    add_sensor_family(db, [("P0115", "circuit"), ("P0116", "perf"), ("P0117", "low"), ("P0118", "high"), ("P0119", "intermittent")],
                      "Engine Coolant Temperature (ECT) Sensor 1", "Cooling & Thermal Management", "coolant temperature",
                      "Stuck-open thermostat preventing warm-up or air pocket in cooling circuit",
                      "Compare cold-soak ECT against ambient temperature and check thermostat warm-up curve")
    add_sensor_family(db, [("P0120", "circuit"), ("P0121", "perf"), ("P0122", "low"), ("P0123", "high"), ("P0124", "intermittent")],
                      "Throttle / Pedal Position Sensor A", "Throttle & Pedal Control", "position voltage",
                      "Carbon buildup sticking throttle plate or worn potentiometer track",
                      "Watch dual throttle tracks smoothly sweep from 0% to 100% with ignition ON")
    db["P0125"] = make_entry(
        "Insufficient Coolant Temperature for Closed-Loop Fuel Control", "Cooling & Thermal Management",
        "Engine coolant failed to reach closed-loop warm-up temperature within the expected run time.",
        ["Thermostat stuck open allowing constant radiator flow", "Low coolant level or drifted ECT sensor reading cold"],
        ["Monitor live coolant temperature from cold start; verify upper radiator hose stays cool until ~85–90°C"],
    )
    db["P0126"] = make_entry(
        "Insufficient Coolant Temperature for Stable Operation", "Cooling & Thermal Management",
        "Coolant temperature stayed below normal operating range or dropped during highway cruising.",
        ["Leaking or stuck-open main thermostat or DSG auxiliary inline thermostat", "Biased coolant temperature sensor"],
        ["Check live coolant temp while cruising (should hold steady near 88–92°C); replace stuck thermostat if temp drops at speed"],
    )
    db["P0127"] = make_entry(
        "Intake Air Temperature Too High", "Air Intake & Metering",
        "Measured intake air temperature exceeded safe threshold for turbo/engine operation.",
        ["Blocked or heat-soaked intercooler or failed charge-air cooler pump (water-to-air)", "Shorted IAT thermistor reading falsely hot"],
        ["Check intercooler airflow/auxiliary coolant pump and verify IAT sensor against ambient air"],
    )
    db["P0128"] = make_entry(
        "Coolant Thermostat (Coolant Temperature Below Thermostat Regulating Temperature)", "Cooling & Thermal Management",
        "Engine failed to reach calibrated operating temperature within the modelled warm-up window.",
        ["Thermostat stuck partially open (common on main or gearbox oil-cooler inline thermostat)", "Low coolant level or biased ECT sensor"],
        ["Log coolant warm-up temperature over 10 minutes of driving; inspect main and auxiliary thermostats"],
    )
    db["P0129"] = make_entry(
        "Barometric Pressure Too Low", "Air Intake & Metering",
        "Barometric pressure reading fell below plausible atmospheric limits.",
        ["Faulty internal ECU barometric sensor or biased MAP sensor used for baro estimation"],
        ["Verify live barometric pressure (~95–103 kPa near sea level) with ignition ON"],
    )

    # Oxygen Sensors Bank 1 & Bank 2 (P0130–P0167)
    o2_sensors = [
        ("Bank 1 Sensor 1", "P0130", "P0131", "P0132", "P0133", "P0134", "P0135"),
        ("Bank 1 Sensor 2", "P0136", "P0137", "P0138", "P0139", "P0140", "P0141"),
        ("Bank 1 Sensor 3", "P0142", "P0143", "P0144", "P0145", "P0146", "P0147"),
        ("Bank 2 Sensor 1", "P0150", "P0151", "P0152", "P0153", "P0154", "P0155"),
        ("Bank 2 Sensor 2", "P0156", "P0157", "P0158", "P0159", "P0160", "P0161"),
        ("Bank 2 Sensor 3", "P0162", "P0163", "P0164", "P0165", "P0166", "P0167"),
    ]
    for loc, c_cir, c_lo, c_hi, c_slow, c_noact, c_htr in o2_sensors:
        add_sensor_family(db, [
            (c_cir, "circuit"), (c_lo, "low"), (c_hi, "high"),
            (c_slow, "slow"), (c_noact, "no_activity"), (c_htr, "heater_circuit"),
        ], f"O2 Sensor ({loc})", "Oxygen Sensors & Closed-Loop Fuel")

    # Fuel Trim & Fuel/Oil Sensors (P0170–P0199)
    for code, bank, mode in [
        ("P0170", "Bank 1", "trim"), ("P0171", "Bank 1", "lean"), ("P0172", "Bank 1", "rich"),
        ("P0173", "Bank 2", "trim"), ("P0174", "Bank 2", "lean"), ("P0175", "Bank 2", "rich"),
    ]:
        if mode == "lean":
            db[code] = make_entry(
                f"System Too Lean ({bank})", "Fuel Trim & Mixture Control",
                f"The ECU reached its upper positive fuel-trim correction limit on {bank} trying to compensate for excess air or insufficient fuel.",
                ["Unmetered vacuum or intake air leak (torn PCV diaphragm, split breather hose, intake manifold gasket)", "Exhaust leak upstream of the primary oxygen sensor", "Dirty MAF sensor under-reporting airflow or low fuel pressure"],
                ["Check Short-Term and Long-Term Fuel Trims at idle vs 2,500 RPM (high trim at idle only strongly indicates a vacuum/PCV leak)", "Smoke-test the intake tract, PCV valve, and brake booster hose; verify fuel rail pressure"],
                severity="warning",
            )
        elif mode == "rich":
            db[code] = make_entry(
                f"System Too Rich ({bank})", "Fuel Trim & Mixture Control",
                f"The ECU reached its negative fuel-trim correction limit on {bank} because exhaust gases indicated excess fuel.",
                ["Leaking EVAP purge valve (N80) drawing fuel vapour continuously", "Leaking fuel injector or high-pressure fuel pump leaking petrol into crankcase oil", "Boost leak after MAF sensor or biased coolant/O2 sensor"],
                ["Check fuel trims while pinching/testing the EVAP purge valve and inspect dipstick oil for fuel smell", "Pressure-test boost pipes and verify coolant temp & primary lambda readings"],
                severity="warning",
            )
        else:
            db[code] = make_entry(
                f"Fuel Trim Malfunction ({bank})", "Fuel Trim & Mixture Control",
                f"Adaptive fuel-trim regulation on {bank} hit its calibration boundary.",
                ["Intake/exhaust leak, contaminated MAF, or fuel delivery pressure drift"],
                ["Read live STFT and LTFT values on the dashboard and inspect intake/PCV hoses and fuel pressure"],
            )

    add_sensor_family(db, [("P0176", "circuit"), ("P0177", "perf"), ("P0178", "low"), ("P0179", "high")],
                      "Fuel Composition / Ethanol Sensor", "Fuel Delivery & Metering")
    add_sensor_family(db, [("P0180", "circuit"), ("P0181", "perf"), ("P0182", "low"), ("P0183", "high"), ("P0184", "intermittent")],
                      "Fuel Temperature Sensor A", "Fuel Delivery & Metering", "fuel temperature")
    add_sensor_family(db, [("P0185", "circuit"), ("P0186", "perf"), ("P0187", "low"), ("P0188", "high"), ("P0189", "intermittent")],
                      "Fuel Temperature Sensor B", "Fuel Delivery & Metering", "fuel temperature")
    add_sensor_family(db, [("P0190", "circuit"), ("P0191", "perf"), ("P0192", "low"), ("P0193", "high"), ("P0194", "intermittent")],
                      "Fuel Rail Pressure Sensor A", "High-Pressure Fuel System", "rail pressure voltage",
                      "Restricted fuel filter, weak lift pump, or biased rail pressure sensor")
    add_sensor_family(db, [("P0195", "circuit"), ("P0196", "perf"), ("P0197", "low"), ("P0198", "high"), ("P0199", "intermittent")],
                      "Engine Oil Temperature Sensor", "Lubrication & Thermal Sensors", "oil temperature",
                      "Wiring damage near oil sump level/temp sensor (G266)")

    # ── P0200–P0299: Injectors, Fuel Pump, Pedal B/C, Boost/Wastegate, Cyl Balance ──
    db["P0200"] = make_entry(
        "Injector Circuit / Open (General)", "Fuel Delivery & Injectors",
        "The ECU detected a general electrical fault across the fuel injector driver stage.",
        ["Blown injector supply fuse or relay", "Harness short/open on shared injector power loom", "Internal ECU injector driver stage fault"],
        ["Check engine management fuses/relays and inspect the injector sub-harness for chaffing"],
        severity="danger",
    )
    add_cylinder_series(
        db, "P", 201, 12,
        "Cylinder {cyl} Injector Circuit / Open", "Fuel Delivery & Injectors",
        "The ECU detected an open or disrupted electrical circuit on the Cylinder {cyl} fuel injector.",
        ["Unplugged or heat-brittle connector on Cylinder {cyl} injector", "Broken wire in injector loom or under cam-cover (PD diesel)", "Open solenoid or failed piezo stack inside Cylinder {cyl} injector"],
        ["Inspect the Cylinder {cyl} injector plug and harness continuity to the ECU", "Measure injector resistance/insulation (caution: high-voltage piezo/GDI injectors must only be tested with ignition OFF)"],
        severity="danger",
    )
    add_sensor_family(db, [("P0213", "open"), ("P0214", "open")], "Cold Start Injector", "Fuel Delivery & Injectors")
    db["P0215"] = make_entry("Engine Shutoff Solenoid Malfunction", "Fuel Delivery & Injectors",
                             "Electrical fault detected on the fuel shutoff solenoid circuit.",
                             ["Open coil, blown fuse, or broken wire to fuel shutoff valve"],
                             ["Verify 12V supply with ignition ON and check solenoid coil continuity"], severity="danger")
    db["P0216"] = make_entry("Injector / Injection Timing Control Circuit", "Fuel Delivery & Injectors",
                             "Actual fuel injection start timing diverged from the ECU target map.",
                             ["Faulty injection timing solenoid, low transfer pump pressure, or slipped pump belt"],
                             ["Check fuel supply pressure, air bubbles in clear fuel line, and timing solenoid resistance"], severity="danger")
    db["P0217"] = make_entry("Engine Coolant Over Temperature Condition", "Cooling & Thermal Management",
                             "Engine coolant temperature exceeded the maximum safe operating threshold.",
                             ["Low coolant level, external leak, or failed water pump/impeller", "Stuck-closed thermostat or inoperative radiator cooling fans", "Failed head gasket introducing combustion gas into coolant"],
                             ["STOP DRIVING to prevent engine damage; once cool, inspect coolant level, hoses, and radiator fans", "Check water pump circulation and verify coolant sensor plausibility"], severity="danger")
    db["P0218"] = make_entry("Transmission Fluid Over Temperature Condition", "Transmission & Gearbox",
                             "Gearbox / DSG clutch oil temperature exceeded safe thermal limits.",
                             ["Heavy towing, slipping clutch packs, or low/degraded transmission fluid", "Blocked transmission oil cooler or faulty temp sensor"],
                             ["Allow transmission to cool, inspect transmission oil cooler flow, and verify fluid level/condition"], severity="danger")
    db["P0219"] = make_entry("Engine Overspeed Condition", "Engine Protection",
                             "Engine speed exceeded the factory maximum rev limit (typically via a mechanical downshift).",
                             ["Missed downshift on a manual gearbox forcing RPM above redline"],
                             ["Inspect engine mechanical health (valvetrain noise, compression) if severe overspeed occurred"], severity="warning")
    add_sensor_family(db, [("P0220", "circuit"), ("P0221", "perf"), ("P0222", "low"), ("P0223", "high"), ("P0224", "intermittent")],
                      "Throttle / Pedal Position Sensor B", "Throttle & Pedal Control")
    add_sensor_family(db, [("P0225", "circuit"), ("P0226", "perf"), ("P0227", "low"), ("P0228", "high"), ("P0229", "intermittent")],
                      "Throttle / Pedal Position Sensor C", "Throttle & Pedal Control")
    add_sensor_family(db, [("P0230", "open"), ("P0231", "low"), ("P0232", "high"), ("P0233", "intermittent")],
                      "Fuel Pump Primary / Secondary Circuit", "Fuel Delivery & Injectors")
    db["P0234"] = make_entry(
        "Turbocharger / Supercharger Overboost Condition", "Turbocharger & Boost",
        "Measured intake manifold pressure rose well above the ECU's target boost ceiling, typically triggering limp mode.",
        ["Carbon-seized VNT turbocharger vanes unable to open at high load", "Sticking N75 boost control solenoid or jammed wastegate actuator", "Biased MAP/boost pressure sensor reading falsely high"],
        ["Verify VNT actuator rod moves smoothly through full travel without binding", "Test N75 solenoid switching and vacuum lines; compare MAP vs Baro at ignition ON"],
        severity="danger", vag_code="00564",
    )
    add_sensor_family(db, [("P0235", "circuit"), ("P0236", "perf"), ("P0237", "low"), ("P0238", "high")],
                      "Turbocharger Boost Sensor A", "Turbocharger & Boost", "boost pressure",
                      "Boost hose leak, oil-fouled sensor port, or MAP/Baro mismatch")
    add_sensor_family(db, [("P0239", "circuit"), ("P0240", "perf"), ("P0241", "low"), ("P0242", "high")],
                      "Turbocharger Boost Sensor B", "Turbocharger & Boost", "boost pressure")
    add_sensor_family(db, [("P0243", "open"), ("P0244", "perf"), ("P0245", "low"), ("P0246", "high")],
                      "Turbocharger Wastegate Solenoid A", "Turbocharger & Boost")
    add_sensor_family(db, [("P0247", "open"), ("P0248", "perf"), ("P0249", "low"), ("P0250", "high")],
                      "Turbocharger Wastegate Solenoid B", "Turbocharger & Boost")
    add_sensor_family(db, [("P0251", "circuit"), ("P0252", "perf"), ("P0253", "low"), ("P0254", "high"), ("P0255", "intermittent")],
                      "Injection Pump Fuel Metering Control A", "High-Pressure Fuel System")
    add_sensor_family(db, [("P0256", "circuit"), ("P0257", "perf"), ("P0258", "low"), ("P0259", "high"), ("P0260", "intermittent")],
                      "Injection Pump Fuel Metering Control B", "High-Pressure Fuel System")

    # Cylinder 1–12 Injector Circuit Low / High / Contribution (P0261–P0296)
    for cyl in range(1, 13):
        base = 261 + (cyl - 1) * 3
        db[f"P{base:04d}"] = make_entry(
            f"Cylinder {cyl} Injector Circuit Low", "Fuel Delivery & Injectors",
            f"The ECU detected a short to ground or low voltage on the Cylinder {cyl} fuel injector control circuit.",
            [f"Chafed wire shorted to ground on Cylinder {cyl} injector loom", f"Internally shorted injector coil on Cylinder {cyl}"],
            [f"Disconnect Cylinder {cyl} injector and test wiring for short to ground; measure coil resistance"],
            severity="danger",
        )
        db[f"P{base + 1:04d}"] = make_entry(
            f"Cylinder {cyl} Injector Circuit High", "Fuel Delivery & Injectors",
            f"The ECU detected excessive voltage or a short to positive on the Cylinder {cyl} injector circuit.",
            [f"Control line shorted to battery positive or adjacent injector feed", f"Internal injector driver fault"],
            [f"Inspect Cylinder {cyl} injector harness insulation for melted or pinched wires"],
            severity="danger",
        )
        db[f"P{base + 2:04d}"] = make_entry(
            f"Cylinder {cyl} Contribution / Balance Fault", "Fuel Delivery & Injectors",
            f"Crankshaft acceleration tracking showed Cylinder {cyl} produced less torque contribution than the other cylinders.",
            [f"Partially clogged or worn Cylinder {cyl} fuel injector", f"Low mechanical compression on Cylinder {cyl} (valves, rings, gasket)", f"Weak spark or glow-plug combustion issue on Cylinder {cyl}"],
            [f"Check Cylinder {cyl} injector deviation/balance values in live data", f"Perform compression or relative-compression check and inspect Cylinder {cyl} injector/ignition"],
            severity="warning",
        )

    db["P0297"] = make_entry("Vehicle Overspeed Condition", "Engine Protection",
                             "Vehicle speed exceeded the calibrated electronic speed governor threshold.",
                             ["Sustained downhill coasting above governor limit or corrupted wheel-speed signal"],
                             ["Verify ABS wheel speed sensor plausibility and clear if caused by momentary wheelspin"], severity="info")
    db["P0298"] = make_entry("Engine Oil Over Temperature", "Lubrication & Thermal Sensors",
                             "Engine oil temperature exceeded the maximum calibrated safety limit.",
                             ["Low engine oil level, clogged oil cooler, or sustained heavy load with cooling fault", "Biased oil temperature sensor"],
                             ["Check oil level/condition and cooling system performance immediately"], severity="danger")

    # ── P0300–P0399: Misfires, Knock, Crank/Cam Sensors, Ignition Coils, Glow Plugs ──
    db["P0300"] = make_entry(
        "Random / Multiple Cylinder Misfire Detected", "Ignition & Misfire",
        "Crankshaft rotational acceleration monitoring detected combustion misfires across more than one cylinder.",
        ["Worn spark plugs or aged ignition coils (petrol)", "Intake vacuum/PCV air leak causing lean combustion", "Low fuel pressure, contaminated fuel, or carbon-fouled intake valves"],
        ["Check individual cylinder misfire counters and fuel trims in live data", "Inspect PCV membrane, intake hoses, spark plugs, and fuel rail pressure"],
        severity="danger", vag_code="16684",
    )
    add_cylinder_series(
        db, "P", 301, 12,
        "Cylinder {cyl} Misfire Detected", "Ignition & Misfire",
        "Crankshaft speed variations showed combustion misfires concentrated on Cylinder {cyl}.",
        ["Failing ignition coil pack or worn/fouled spark plug on Cylinder {cyl}", "Clogged or leaking Cylinder {cyl} fuel injector", "Low cylinder compression, carbon buildup on intake valves, or local intake gasket leak"],
        ["Swap the Cylinder {cyl} ignition coil to an adjacent cylinder and see if the misfire follows the coil", "Inspect Cylinder {cyl} spark plug tip, injector pulse, and perform a compression test if ignition checks out"],
        severity="danger",
    )
    db["P0313"] = make_entry("Misfire Detected With Low Fuel", "Ignition & Misfire",
                             "Combustion misfires occurred while fuel tank level was critically low.",
                             ["Fuel starvation from empty tank or failing in-tank lift pump pickup"],
                             ["Refuel, clear codes, and check fuel delivery pressure if misfires persist"], severity="warning")
    db["P0315"] = make_entry("Crankshaft Position System Variation Not Learned", "Ignition & Misfire",
                             "The ECU has not completed its crankshaft tone-wheel tolerance learning routine.",
                             ["Recent ECU replacement, timing/flywheel work, or battery/memory reset"],
                             ["Perform the crankshaft variation learn / adaptation procedure after verifying crank sensor spacing"], severity="info")
    db["P0316"] = make_entry("Engine Misfire Detected on Startup (First 1000 Revolutions)", "Ignition & Misfire",
                             "Misfires occurred immediately after engine cranking during the first 1,000 crankshaft revolutions.",
                             ["Weak cold-start spark, leaky injector bleeding down overnight, or coolant weeping into a cylinder", "Low cold-start fuel pressure or glow-plug weakness (diesel)"],
                             ["Inspect spark plugs/glow plugs after cold soak and test fuel rail pressure hold after shutoff"], severity="warning")

    add_sensor_family(db, [("P0320", "circuit"), ("P0321", "perf"), ("P0322", "no_activity"), ("P0323", "intermittent")],
                      "Ignition / Engine Speed Input Sensor", "Ignition & Misfire", "RPM pulse signal",
                      "Metal filings on sensor tip, damaged flywheel reluctor teeth, or failing crank sensor")
    db["P0324"] = make_entry("Knock Control System Error", "Ignition & Misfire",
                             "Internal ECU knock-evaluation processor detected abnormal background noise or self-test failure.",
                             ["Severe mechanical engine rattle mimicking detonation", "Loose knock sensor bolt or internal ECU knock filter error"],
                             ["Verify knock sensor mounting torque (critical—typically 20 Nm) and check for mechanical timing/bearing noise"], severity="warning")
    add_sensor_family(db, [("P0325", "circuit"), ("P0326", "perf"), ("P0327", "low"), ("P0328", "high"), ("P0329", "intermittent")],
                      "Knock Sensor 1 (Bank 1)", "Ignition & Misfire", "piezo acoustic voltage",
                      "Improper sensor torque, cracked piezo housing, or loose exhaust heatshield rattling")
    add_sensor_family(db, [("P0330", "circuit"), ("P0331", "perf"), ("P0332", "low"), ("P0333", "high"), ("P0334", "intermittent")],
                      "Knock Sensor 2 (Bank 2)", "Ignition & Misfire", "piezo acoustic voltage")
    add_sensor_family(db, [("P0335", "circuit"), ("P0336", "perf"), ("P0337", "low"), ("P0338", "high"), ("P0339", "intermittent")],
                      "Crankshaft Position Sensor A", "Engine Timing & VVT", "crank pulse waveform",
                      "Damaged trigger wheel, excessive sensor air gap, or failing inductive/Hall pickup",
                      "Inspect crankshaft sensor wiring near oil filter/bellhousing and verify clean RPM reading while cranking",
                      severity_default="danger")
    add_sensor_family(db, [("P0340", "circuit"), ("P0341", "perf"), ("P0342", "low"), ("P0343", "high"), ("P0344", "intermittent")],
                      "Camshaft Position Sensor A (Bank 1)", "Engine Timing & VVT", "cam pulse waveform",
                      "Stretched timing chain/belt, oil-contaminated connector, or failing Hall sensor",
                      severity_default="danger")
    add_sensor_family(db, [("P0345", "circuit"), ("P0346", "perf"), ("P0347", "low"), ("P0348", "high"), ("P0349", "intermittent")],
                      "Camshaft Position Sensor A (Bank 2)", "Engine Timing & VVT", "cam pulse waveform", severity_default="danger")

    db["P0350"] = make_entry("Ignition Coil Primary / Secondary Circuit", "Ignition & Misfire",
                             "General electrical malfunction detected across the ignition coil primary/secondary driver circuit.",
                             ["Blown ignition coil supply fuse, failing coil relay, or shared ground fault"],
                             ["Check ignition coil power fuse and cylinder-head ground strap continuity"], severity="danger")
    for idx in range(12):
        letter = chr(ord("A") + idx)
        cyl = idx + 1
        db[f"P{351 + idx:04d}"] = make_entry(
            f"Ignition Coil {letter} (Cylinder {cyl}) Primary / Secondary Circuit", "Ignition & Misfire",
            f"The ECU detected an electrical open, short, or driver fault on Ignition Coil {letter} (Cylinder {cyl}).",
            [f"Failed pencil coil pack on Cylinder {cyl}", f"Heat-cracked coil connector or broken trigger wire in top engine loom", f"Blown ignition coil supply fuse"],
            [f"Swap Ignition Coil {letter} to another cylinder to isolate coil vs wiring harness", f"Verify 12V feed, ground, and trigger pulse at the Cylinder {cyl} coil connector"],
            severity="danger",
        )

    add_sensor_family(db, [("P0365", "circuit"), ("P0366", "perf"), ("P0367", "low"), ("P0368", "high"), ("P0369", "intermittent")],
                      "Camshaft Position Sensor B (Bank 1)", "Engine Timing & VVT")
    add_sensor_family(db, [("P0380", "circuit"), ("P0381", "circuit"), ("P0382", "circuit"), ("P0383", "low"), ("P0384", "high")],
                      "Glow Plug / Heater Control Module Circuit", "Diesel Glow & Cold Start",
                      extra_perf_cause="Failed glow plug relay/controller (J179) or shorted glow plug")
    add_sensor_family(db, [("P0385", "circuit"), ("P0386", "perf"), ("P0387", "low"), ("P0388", "high"), ("P0389", "intermittent")],
                      "Crankshaft Position Sensor B", "Engine Timing & VVT")
    add_sensor_family(db, [("P0390", "circuit"), ("P0391", "perf"), ("P0392", "low"), ("P0393", "high"), ("P0394", "intermittent")],
                      "Camshaft Position Sensor B (Bank 2)", "Engine Timing & VVT")

    # ── P0400–P0499: EGR, Secondary Air, Catalyst, EVAP, Exhaust Pressure, Cooling Fans ──
    db["P0400"] = make_entry("Exhaust Gas Recirculation (EGR) Flow Malfunction", "EGR & Emissions",
                             "Measured EGR flow did not match the ECU's target across operating ranges.",
                             ["Carbon-blocked EGR cooler or valve passages", "Sticking electric/vacuum EGR valve or faulty differential pressure sensor"],
                             ["Inspect EGR valve movement, cooler passages, and compare live MAF drop during EGR actuation"])
    db["P0401"] = make_entry("Exhaust Gas Recirculation (EGR) Flow Insufficient", "EGR & Emissions",
                             "Fresh airflow did not drop as expected when the EGR valve was commanded open.",
                             ["Soot/carbon buildup restricting the EGR valve or EGR cooler matrix", "Worn plastic gears inside electric EGR actuator or split vacuum hose"],
                             ["Inspect and clean the EGR valve/cooler tract and check live specified vs actual EGR position"], vag_code="01025")
    db["P0402"] = make_entry("Exhaust Gas Recirculation (EGR) Flow Excessive", "EGR & Emissions",
                             "Excessive exhaust gas entered the intake manifold when EGR was commanded closed or low.",
                             ["Carbon debris wedging the EGR valve poppet partially open", "Failed EGR position feedback or shorted drive stage"],
                             ["Remove and inspect the EGR valve seat for carbon jamming it open; check idle smoothness"])
    add_sensor_family(db, [("P0403", "open"), ("P0404", "perf"), ("P0405", "low"), ("P0406", "high"),
                           ("P0407", "low"), ("P0408", "high"), ("P0409", "circuit")],
                      "EGR Valve / Position Sensor", "EGR & Emissions", "valve position voltage",
                      "Carbon buildup jamming valve travel or moisture inside EGR electronics cap")

    add_sensor_family(db, [("P0410", "perf"), ("P0411", "perf"), ("P0412", "open"), ("P0413", "open"),
                           ("P0414", "low"), ("P0415", "open"), ("P0416", "open"), ("P0417", "low"),
                           ("P0418", "open"), ("P0419", "open")],
                      "Secondary Air Injection (SAI) System", "EGR & Emissions", "air injection flow",
                      "Failed SAI blower motor, cracked combi-valve vacuum hose, or carbon-clogged cylinder head air ports",
                      "Check SAI fuse/relay, listen for blower pump during cold start, and inspect vacuum hose to combi-valve")

    for code, bank in [("P0420", "Bank 1"), ("P0430", "Bank 2")]:
        db[code] = make_entry(
            f"Catalyst System Efficiency Below Threshold ({bank})", "Catalyst & Exhaust Aftertreatment",
            f"Downstream oxygen sensor waveform on {bank} mirrored the upstream sensor too closely, showing reduced oxygen storage capacity.",
            ["Aged or thermally degraded catalytic converter substrate", "Exhaust flex-pipe or manifold leak drawing outside air near the O2 sensors", "Biased downstream oxygen sensor or chronic oil/coolant consumption"],
            ["Inspect the exhaust system thoroughly for leaks before replacing the catalyst", "Compare upstream vs downstream O2 sensor traces at steady warm idle (post-cat should stay relatively flat)"],
        )
    for code, title in [
        ("P0421", "Warm Up Catalyst Efficiency Below Threshold (Bank 1)"),
        ("P0422", "Main Catalyst Efficiency Below Threshold (Bank 1)"),
        ("P0431", "Warm Up Catalyst Efficiency Below Threshold (Bank 2)"),
        ("P0432", "Main Catalyst Efficiency Below Threshold (Bank 2)"),
    ]:
        db[code] = make_entry(
            title, "Catalyst & Exhaust Aftertreatment",
            f"Monitored catalyst oxygen-storage efficiency fell below the calibrated threshold ({title}).",
            ["Thermally aged catalytic converter", "Exhaust leak upstream of rear O2 sensor or misfire-damaged catalyst core"],
            ["Verify no active misfire or fuel-trim codes exist and inspect exhaust joints for leaks"],
        )

    # EVAP System (P0440–P0464)
    evap_specific = [
        ("P0440", "EVAP Emission Control System Malfunction", "General evaporative emissions integrity or purge check failed.", "Loose fuel filler cap, cracked vapour hose, or faulty purge/vent valve"),
        ("P0441", "EVAP System Incorrect Purge Flow", "Purge flow measured when commanding the N80 purge solenoid open/closed was outside limits.", "Sticking N80 EVAP purge solenoid valve or pinched charcoal canister hose"),
        ("P0442", "EVAP System Leak Detected (Small Leak)", "Pressure/vacuum decay test detected a small vapour leak (~0.5–1.0 mm) in the fuel tank or canister lines.", "Worn fuel cap seal, hairline crack in purge hose, or weeping tank vent valve"),
        ("P0455", "EVAP System Leak Detected (Gross / Large Leak)", "The EVAP system could not build or hold vacuum/pressure during its leak test.", "Missing or loose fuel filler cap, disconnected vapour line, or stuck-open vent valve"),
        ("P0456", "EVAP System Leak Detected (Very Small Leak)", "Sensitive decay check detected a very small vapour leak (~0.5 mm).", "Aged fuel filler cap O-ring, weeping N80 valve, or small vapour-hose split"),
        ("P0457", "EVAP System Leak Detected (Fuel Cap Loose / Off)", "Rapid vapour pressure loss occurred shortly after refuelling.", "Fuel filler cap left loose or damaged sealing gasket"),
    ]
    for code, title, meaning, cause in evap_specific:
        db[code] = make_entry(
            title, "EVAP Fuel Vapour System", meaning,
            [cause, "Faulty EVAP leak-detection pump (LDP) or pressure sensor"],
            ["Inspect and reseat the fuel filler cap seal first", "Test the N80 purge valve for sealing when de-energised and smoke-test the EVAP lines if persistent"],
        )
    add_sensor_family(db, [("P0443", "open"), ("P0444", "open"), ("P0445", "low")],
                      "EVAP Purge Control Valve (N80)", "EVAP Fuel Vapour System")
    add_sensor_family(db, [("P0446", "perf"), ("P0447", "open"), ("P0448", "low"), ("P0449", "open")],
                      "EVAP Vent Control Valve", "EVAP Fuel Vapour System")
    add_sensor_family(db, [("P0450", "circuit"), ("P0451", "perf"), ("P0452", "low"), ("P0453", "high"), ("P0454", "intermittent")],
                      "EVAP System Pressure Sensor", "EVAP Fuel Vapour System")
    add_sensor_family(db, [("P0458", "low"), ("P0459", "high")], "EVAP Purge Control Valve (N80)", "EVAP Fuel Vapour System")
    add_sensor_family(db, [("P0460", "circuit"), ("P0461", "perf"), ("P0462", "low"), ("P0463", "high"), ("P0464", "intermittent")],
                      "Fuel Level Sensor A", "Fuel Delivery & Metering", "sender resistance",
                      "Worn in-tank float resistor card or stuck float arm")
    add_sensor_family(db, [("P0470", "circuit"), ("P0471", "perf"), ("P0472", "low"), ("P0473", "high"), ("P0474", "intermittent")],
                      "Exhaust Pressure Sensor A", "DPF & Exhaust Aftertreatment", "exhaust backpressure",
                      "Soot-plugged pressure sampling tube or moisture frozen in sensor line")
    add_sensor_family(db, [("P0475", "open"), ("P0476", "perf"), ("P0477", "low"), ("P0478", "high")],
                      "Exhaust Pressure Control Valve", "DPF & Exhaust Aftertreatment")
    add_sensor_family(db, [("P0480", "open"), ("P0481", "open"), ("P0482", "open")],
                      "Radiator Cooling Fan Control Circuit", "Cooling & Thermal Management",
                      extra_perf_cause="Failed radiator fan PWM controller, seized fan motor, or blown strip fuse on battery fusebox")
    db["P0483"] = make_entry("Cooling Fan Rationality Check Malfunction", "Cooling & Thermal Management",
                             "Measured cooling fan speed feedback disagreed with the ECU PWM command.",
                             ["Seized cooling fan motor, corroded fan controller plug, or blown high-current fuse"],
                             ["Check main battery strip fuses and verify cooling fan turns freely by hand (ignition OFF)"])
    add_sensor_family(db, [("P0486", "circuit"), ("P0487", "open"), ("P0488", "perf"), ("P0489", "low"), ("P0490", "high")],
                      "EGR Throttle / Position Control", "EGR & Emissions")
    add_sensor_family(db, [("P0491", "perf"), ("P0492", "perf")], "Secondary Air Injection System (Bank 1 / Bank 2)", "EGR & Emissions")
    db["P0496"] = make_entry("EVAP System High Purge Flow (Non-Purge Condition)", "EVAP Fuel Vapour System",
                             "Intake manifold vacuum pulled fuel vapour through the EVAP system while the purge valve was commanded shut.",
                             ["EVAP purge valve (N80) stuck physically open"],
                             ["Remove the N80 purge solenoid and verify it blocks airflow completely when unpowered"])

    # ── P0500–P0599: VSS, Idle, Oil Pressure, Brake Switch, System Voltage, Cruise, Thermostat ──
    add_sensor_family(db, [("P0500", "circuit"), ("P0501", "perf"), ("P0502", "low"), ("P0503", "intermittent")],
                      "Vehicle Speed Sensor (VSS) A", "Speed, Idle & Auxiliary Inputs", "speed pulse/CAN signal",
                      "Faulty ABS wheel speed sensor feeding vehicle speed over CAN")
    db["P0504"] = make_entry("Brake Switch A / B Correlation", "Speed, Idle & Auxiliary Inputs",
                             "The redundant brake pedal switches disagreed with each other.",
                             ["Worn or misadjusted brake light switch (F/F47) above brake pedal", "Blown brake lamp fuse affecting switch reference"],
                             ["Verify brake lights illuminate cleanly and inspect/replace the dual-circuit brake pedal switch"])
    db["P0505"] = make_entry("Idle Air Control System Malfunction", "Throttle & Pedal Control",
                             "Engine idle speed regulation could not maintain the programmed idle target.",
                             ["Carbon buildup around throttle body butterfly", "Unmetered intake/PCV vacuum leak"],
                             ["Inspect intake/PCV hoses for leaks and clean throttle body bore"])
    db["P0506"] = make_entry("Idle Air Control System — RPM Lower Than Expected", "Throttle & Pedal Control",
                             "Idle speed dropped persistently below the ECU target RPM.",
                             ["Heavy carbon deposit restricting throttle plate bypass at idle", "Excessive accessory drag (seizing A/C compressor or alternator)"],
                             ["Inspect and clean the throttle body and check accessory belt load"])
    db["P0507"] = make_entry("Idle Air Control System — RPM Higher Than Expected", "Throttle & Pedal Control",
                             "Idle speed stayed persistently above the ECU target RPM.",
                             ["Vacuum leak downstream of throttle plate (torn PCV valve, split intake hose, brake booster leak)", "Throttle body out of adaptation"],
                             ["Check for vacuum/PCV air leaks (hissing sound or high positive fuel trim at idle) and verify throttle body alignment"])
    add_sensor_family(db, [("P0513", "perf")], "Incorrect Immobilizer Key", "Immobilizer & Access Control",
                      extra_perf_cause="Unmatched transponder key, weak key coil ring, or immobilizer sync error")
    add_sensor_family(db, [("P0520", "circuit"), ("P0521", "perf"), ("P0522", "low"), ("P0523", "high")],
                      "Engine Oil Pressure Sensor / Switch A", "Lubrication & Thermal Sensors", "oil pressure signal",
                      "Low mechanical oil pressure, clogged pickup screen, or leaking oil pressure switch",
                      severity_default="danger")
    db["P0524"] = make_entry("Engine Oil Pressure Too Low", "Lubrication & Thermal Sensors",
                             "Engine oil pressure fell below the minimum safe lubrication threshold.",
                             ["Critically low oil level, failing oil pump/hex drive, or blocked oil pickup strainer", "Failed oil pressure switch or wiring short"],
                             ["STOP ENGINE IMMEDIATELY to prevent bearing damage; check oil level and verify actual pressure with a mechanical gauge"],
                             severity="danger")
    add_sensor_family(db, [("P0530", "circuit"), ("P0531", "perf"), ("P0532", "low"), ("P0533", "high")],
                      "A/C Refrigerant Pressure Sensor A", "Climate Control (HVAC)", "refrigerant pressure",
                      "Empty/low A/C refrigerant charge or corroded pressure sensor connector")
    add_sensor_family(db, [("P0544", "circuit"), ("P0545", "low"), ("P0546", "high")],
                      "Exhaust Gas Temperature Sensor 1 (Bank 1)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P0547", "circuit"), ("P0548", "low"), ("P0549", "high")],
                      "Exhaust Gas Temperature Sensor 1 (Bank 2)", "DPF & Exhaust Aftertreatment", "EGT reading")
    add_sensor_family(db, [("P0550", "circuit"), ("P0551", "perf"), ("P0552", "low"), ("P0553", "high")],
                      "Power Steering Pressure Sensor / Switch", "Steering & Chassis")
    add_sensor_family(db, [("P0555", "circuit"), ("P0556", "perf"), ("P0557", "low"), ("P0558", "high")],
                      "Brake Booster Pressure Sensor", "Brakes & Vacuum")
    db["P0560"] = make_entry("System Voltage Malfunction", "Battery & Charging System",
                             "ECU supply voltage fell outside its normal regulated operating window.",
                             ["Weak 12V battery, poor earth strap, or unstable alternator output"],
                             ["Measure resting battery voltage (>12.4V) and running voltage (13.8–14.5V)"])
    db["P0562"] = make_entry("System Voltage Low", "Battery & Charging System",
                             "Control module power feed dropped below minimum operating voltage while running.",
                             ["Discharged/failing 12V battery, undercharging alternator, or corroded main earth/fusebox terminal"],
                             ["Test battery state of health and alternator charging voltage under electrical load"])
    db["P0563"] = make_entry("System Voltage High", "Battery & Charging System",
                             "Control module power feed exceeded the upper voltage ceiling (~15.5–16V).",
                             ["Failed alternator voltage regulator or over-voltage jump-start event"],
                             ["Measure running voltage at battery posts immediately; repair alternator regulator if >14.8V"], severity="danger")
    add_sensor_family(db, [("P0564", "circuit"), ("P0565", "circuit"), ("P0568", "circuit"), ("P0571", "circuit"), ("P0572", "low"), ("P0573", "high")],
                      "Cruise Control / Brake Switch A", "Speed, Idle & Auxiliary Inputs")
    add_sensor_family(db, [("P0597", "open"), ("P0598", "low"), ("P0599", "high")],
                      "Thermostat Heater Control Circuit", "Cooling & Thermal Management",
                      extra_perf_cause="Open internal heating element inside map-controlled thermostat housing")

    # ── P0600–P0699: ECU Internal, 5V Ref, Alternator, Glow Plugs, Relays, Fans ──
    for code, title, desc, sev in [
        ("P0600", "Serial Communication Link", "Internal or external serial communication bus failed self-check.", "warning"),
        ("P0601", "Internal Control Module Memory Check Sum Error", "ECU flash memory checksum verification failed.", "danger"),
        ("P0602", "Control Module Programming Error", "ECU calibration or software dataset is missing or invalid.", "danger"),
        ("P0603", "Internal Control Module Keep Alive Memory (KAM) Error", "ECU continuous battery-backed memory lost integrity.", "warning"),
        ("P0604", "Internal Control Module Random Access Memory (RAM) Error", "ECU RAM read/write verification failed.", "danger"),
        ("P0605", "Internal Control Module Read Only Memory (ROM) Error", "ECU program ROM verification failed.", "danger"),
        ("P0606", "ECM / PCM Processor Fault", "Main engine microcontroller failed internal watchdog or execution check.", "danger"),
        ("P0607", "Control Module Performance", "ECU internal monitoring core detected an execution or voltage anomaly.", "danger"),
        ("P0610", "Control Module Vehicle Options Error", "ECU long-coding or variant coding does not match installed vehicle hardware.", "warning"),
        ("P0615", "Starter Relay Circuit", "Electrical fault detected on the starter solenoid control relay circuit.", "warning"),
        ("P0620", "Generator / Alternator Control Circuit", "Alternator field/LIN control signal fault detected by the ECU.", "warning"),
        ("P0625", "Generator Field / F Terminal Circuit Low", "Alternator field monitor circuit voltage stayed abnormally low.", "warning"),
        ("P0626", "Generator Field / F Terminal Circuit High", "Alternator field monitor circuit voltage stayed abnormally high.", "warning"),
        ("P0627", "Fuel Pump A Control Circuit / Open", "Open circuit detected between the ECU and fuel pump control module/relay.", "danger"),
        ("P0628", "Fuel Pump A Control Circuit Low", "Short to ground or low voltage on the fuel pump control line.", "danger"),
        ("P0629", "Fuel Pump A Control Circuit High", "Short to battery positive on the fuel pump control line.", "danger"),
        ("P0638", "Throttle Actuator Control Range / Performance (Bank 1)", "Electronic throttle plate position deviated from commanded angle.", "danger"),
        ("P0641", "Sensor Reference Voltage A Circuit / Open", "Shared 5V sensor reference rail A collapsed or opened—multiple sensors may fail together.", "danger"),
        ("P0642", "Sensor Reference Voltage A Circuit Low", "Shared 5V sensor reference rail A is pulled low (often one shorted sensor dragging down the rail).", "danger"),
        ("P0643", "Sensor Reference Voltage A Circuit High", "Shared 5V sensor reference rail A exceeded upper voltage limits.", "danger"),
        ("P0651", "Sensor Reference Voltage B Circuit / Open", "Shared 5V sensor reference rail B opened or dropped out.", "danger"),
        ("P0652", "Sensor Reference Voltage B Circuit Low", "Shared 5V sensor reference rail B is shorted low by a harness fault or failing sensor.", "danger"),
        ("P0653", "Sensor Reference Voltage B Circuit High", "Shared 5V sensor reference rail B rose above 5V specification.", "danger"),
        ("P0657", "Actuator Supply Voltage A Circuit / Open", "Main actuator power supply rail (engine management relay feed) lost voltage.", "danger"),
        ("P0685", "ECM / PCM Power Relay Control Circuit / Open", "Main ECU power relay (Terminal 30 / J271) control coil circuit is open.", "danger"),
        ("P0686", "ECM / PCM Power Relay Control Circuit Low", "Main ECU power relay control line is shorted to ground.", "danger"),
        ("P0687", "ECM / PCM Power Relay Control Circuit High", "Main ECU power relay control line is shorted to battery positive.", "danger"),
        ("P0688", "ECM / PCM Power Relay Sense Circuit / Open", "ECU did not receive switched battery power from the main engine relay.", "danger"),
        ("P0691", "Fan 1 Control Circuit Low", "Primary cooling fan control circuit is shorted to ground or fuse blown.", "warning"),
        ("P0692", "Fan 1 Control Circuit High", "Primary cooling fan control circuit is open or shorted to +12V.", "warning"),
        ("P0693", "Fan 2 Control Circuit Low", "Secondary cooling fan control circuit is shorted to ground.", "warning"),
        ("P0694", "Fan 2 Control Circuit High", "Secondary cooling fan control circuit is open or shorted to +12V.", "warning"),
        ("P0697", "Sensor Reference Voltage C Circuit / Open", "Shared 5V sensor reference rail C lost regulated supply.", "danger"),
        ("P0698", "Sensor Reference Voltage C Circuit Low", "Shared 5V sensor reference rail C is pulled toward ground.", "danger"),
        ("P0699", "Sensor Reference Voltage C Circuit High", "Shared 5V sensor reference rail C exceeded upper threshold.", "danger"),
    ]:
        db[code] = make_entry(
            title, "ECU Internal, Reference & Power", desc,
            ["Corroded main power/ground connection, blown engine bay fuse, or water ingress at ECU plug",
             "For 5V reference faults: one shorted sensor on the shared rail pulling all paired sensors down",
             "Internal ECU hardware or relay failure"],
            ["Check ECU power supply fuses, main relay, and chassis ground straps before condemning a module",
             "For 5V reference faults, unplug sensors on that rail one at a time while watching 5V return to normal"],
            severity=sev,
        )

    db["P0670"] = make_entry("Glow Plug Module Control Circuit", "Diesel Glow & Cold Start",
                             "Electrical fault on the command or feedback wire between the ECU and glow plug controller (J179).",
                             ["Failed glow plug control module (J179) or blown high-current glow fuse", "Broken or corroded wire between ECU and glow relay"],
                             ["Inspect main glow plug strip fuse and test power/ground/command signals at the glow controller"])
    add_cylinder_series(
        db, "P", 671, 12,
        "Cylinder {cyl} Glow Plug Circuit", "Diesel Glow & Cold Start",
        "The glow plug controller detected an open or shorted heating element on Cylinder {cyl}.",
        ["Burned-out glow plug heating element on Cylinder {cyl}", "Loose push-on cap or brittle wire on the Cylinder {cyl} glow plug bridge harness"],
        ["Measure Cylinder {cyl} glow plug resistance to engine ground (healthy plugs typically read < 1.5 ohms; open circuit confirms a failed plug)", "Inspect the glow plug cap and bridge loom for corrosion"],
        severity="warning",
    )
    db["P0683"] = make_entry("Glow Plug Control Module to PCM Communication Circuit", "Diesel Glow & Cold Start",
                             "Diagnostic communication line between the glow plug controller and engine ECU failed.",
                             ["Corroded pin at glow module plug, blown supply fuse, or failed glow controller"],
                             ["Verify glow controller power/ground feeds and continuity on the LIN/diagnostic wire to the ECU"])
    db["P0684"] = make_entry("Glow Plug Control Module to PCM Communication Range / Performance", "Diesel Glow & Cold Start",
                             "Implausible status feedback received from the glow plug control module.",
                             ["Failing glow control module (J179) or intermittent supply voltage"],
                             ["Check battery voltage, glow module ground, and inspect individual glow plug resistances"])

    # ── P0700–P0999: Transmission, DSG, Mechatronics, Clutches, Shift Solenoids ──
    tx_specific = [
        ("P0700", "Transmission Control System (MIL Request)", "The Transmission Control Module (TCM) logged a fault and requested the Engine ECU to illuminate the warning lamp.", ["Primary fault stored inside Address 0x02 Transmission Control Module"], ["Scan Address 0x02 (Transmission) directly—P0700 is a notification pointer, not the root fault"], "warning"),
        ("P0701", "Transmission Control System Range / Performance", "TCM reported a general functional plausibility error.", ["Internal transmission sensor, clutch slip, or hydraulic regulation fault"], ["Read all detailed fault codes inside Address 0x02 TCM"], "warning"),
        ("P0702", "Transmission Control System Electrical", "TCM detected an electrical power, ground, or actuator supply fault.", ["Low battery voltage, blown TCM fuse, or mechatronic harness/connector corrosion"], ["Check TCM power/ground feeds and inspect the round mechatronic connector for fluid wicking"], "danger"),
        ("P0703", "Brake Switch B Circuit", "Transmission controller lost brake-pedal switch input used for shift interlock and torque converter release.", ["Faulty brake pedal switch or open signal wire"], ["Verify brake pedal switch state in live data and test brake lights"], "warning"),
        ("P0704", "Clutch Switch Input Circuit Malfunction", "ECU did not see the expected state transition from the clutch pedal position switch.", ["Failed clutch pedal switch (F36) or misadjusted pedal bracket"], ["Check clutch switch signal change when pressing/releasing the clutch pedal"], "warning"),
        ("P0729", "Gear 6 Incorrect Ratio", "Measured input-to-output shaft speed ratio in 6th gear disagreed with the mechanical gear ratio.", ["Clutch slip, low transmission fluid/hydraulic pressure, or speed sensor error"], ["Check transmission fluid level/condition and compare live input vs output shaft speeds"], "danger"),
        ("P0730", "Incorrect Gear Ratio", "Overall transmission shaft speed ratio did not match the commanded gear.", ["Low hydraulic pressure, worn clutch packs, or slipping torque converter/DSG clutch"], ["Verify fluid level/temperature and check for accompanying solenoid or speed-sensor codes"], "danger"),
        ("P0740", "Torque Converter Clutch (TCC) Circuit / Open", "Electrical open detected in the torque converter lockup solenoid circuit.", ["Open TCC solenoid coil or broken mechatronic internal harness"], ["Measure TCC solenoid resistance through the gearbox connector"], "warning"),
        ("P0741", "Torque Converter Clutch Circuit Performance or Stuck Off", "Torque converter failed to lock up cleanly when commanded, causing excess slip.", ["Worn torque converter lockup clutch lining or glazed friction material", "Sticking TCC regulator valve in valve body or degraded ATF"], ["Monitor live TCC slip RPM at steady highway cruise and inspect ATF condition"], "warning"),
        ("P0742", "Torque Converter Clutch Circuit Stuck On", "Torque converter lockup stayed engaged when commanded off (may stall engine coming to a stop).", ["Jammed TCC control solenoid or debris in valve body"], ["Inspect transmission fluid for metallic debris and test TCC solenoid operation"], "danger"),
        ("P0743", "Torque Converter Clutch Circuit Electrical", "General electrical short or open on the TCC solenoid circuit.", ["Harness short/open or failed TCC solenoid winding"], ["Check wiring and measure TCC solenoid resistance"], "warning"),
        ("P0805", "Clutch Position Sensor Circuit", "Electrical fault detected on the clutch travel/position sensor.", ["Failed clutch master-cylinder Hall sensor or damaged wiring"], ["Check live clutch position percentage and connector pins"], "warning"),
        ("P0810", "Clutch Position Control Error", "Automated clutch actuator could not achieve the target clutch engagement position.", ["Worn clutch pack, hydraulic leak, or failed clutch actuator/mechatronic unit"], ["Inspect hydraulic fluid level (if applicable) and perform clutch kiss-point check"], "danger"),
        ("P0840", "Transmission Fluid Pressure Sensor / Switch A Circuit", "Electrical fault on hydraulic pressure sensor A inside the transmission.", ["Failed mechatronic pressure transducer or contaminated connector"], ["Inspect mechatronic plug and check live hydraulic line pressure"], "danger"),
        ("P0841", "Transmission Fluid Pressure Sensor / Switch A Range / Performance", "Measured gearbox hydraulic pressure disagreed with commanded pump/regulator pressure.", ["Weak hydraulic accumulator/pump, internal seal leak, or biased pressure sensor"], ["Log live hydraulic pressure buildup during key-on and gear selection"], "danger"),
        ("P0842", "Transmission Fluid Pressure Sensor / Switch A Circuit Low", "Hydraulic pressure sensor A signal fell below lower threshold.", ["Sensor shorted low, broken wire, or loss of hydraulic pressure"], ["Verify sensor supply voltage and check hydraulic fluid level"], "danger"),
        ("P0843", "Transmission Fluid Pressure Sensor / Switch A Circuit High", "Hydraulic pressure sensor A signal rose above upper threshold.", ["Open sensor ground, short to +5V, or failed pressure transducer"], ["Inspect sensor circuit and mechatronic connector"], "danger"),
        ("P0868", "Transmission Fluid Pressure Low", "Measured gearbox hydraulic line pressure dropped below minimum safe clamping pressure.", ["Low ATF/DSG hydraulic fluid, clogged filter, cracked accumulator housing, or worn oil pump"], ["Check fluid level and external leaks immediately; avoid driving with slipping clutches"], "danger"),
        ("P0942", "Hydraulic Pressure Unit", "Mechatronic hydraulic pump unit could not maintain target accumulator pressure.", ["Cracked accumulator flange/housing (common on dry-clutch 7-speed DSG), worn pump motor, or low fluid"], ["Check hydraulic pump run time and pressure decay rate in live data"], "danger"),
        ("P0944", "Hydraulic Pressure Unit Loss of Pressure", "Rapid hydraulic pressure drop detected in the automated gearbox pressure circuit.", ["Internal seal failure, cracked accumulator seat, or empty hydraulic reservoir"], ["Stop driving and inspect the mechatronic hydraulic unit for external fluid loss or cracked accumulator base"], "danger"),
    ]
    for code, title, meaning, causes, fixes, sev in tx_specific:
        db[code] = make_entry(title, "Transmission & Gearbox", meaning, causes, fixes, severity=sev)

    add_sensor_family(db, [("P0705", "circuit"), ("P0706", "perf"), ("P0707", "low"), ("P0708", "high"), ("P0709", "intermittent")],
                      "Transmission Range Sensor A (PRNDL Input)", "Transmission & Gearbox")
    add_sensor_family(db, [("P0710", "circuit"), ("P0711", "perf"), ("P0712", "low"), ("P0713", "high"), ("P0714", "intermittent")],
                      "Transmission Fluid Temperature Sensor A", "Transmission & Gearbox", "fluid temperature")
    add_sensor_family(db, [("P0715", "circuit"), ("P0716", "perf"), ("P0717", "no_activity"), ("P0718", "intermittent")],
                      "Input / Turbine Speed Sensor A", "Transmission & Gearbox", "shaft speed signal")
    add_sensor_family(db, [("P0720", "circuit"), ("P0721", "perf"), ("P0722", "no_activity"), ("P0723", "intermittent")],
                      "Output Speed Sensor", "Transmission & Gearbox", "output speed signal")
    for gear in range(1, 6):
        db[f"P073{gear}"] = make_entry(
            f"Gear {gear} Incorrect Ratio", "Transmission & Gearbox",
            f"Measured shaft speed ratio in Gear {gear} did not match the mechanical ratio.",
            [f"Worn clutch or brake band for Gear {gear}", "Low transmission fluid level or sticking shift/pressure solenoid", "Erratic input or output speed sensor"],
            ["Inspect transmission fluid level and condition", "Compare input vs output shaft speed readings and scan for solenoid faults"],
            severity="danger",
        )
    db["P0736"] = make_entry("Reverse Incorrect Ratio", "Transmission & Gearbox",
                             "Measured shaft speed ratio in Reverse disagreed with expected ratio.",
                             ["Low hydraulic pressure, worn reverse clutch pack, or shift solenoid issue"],
                             ["Check fluid level/condition and scan TCM for solenoid or pressure faults"], severity="danger")

    solenoid_groups = [
        ("Pressure Control Solenoid A", [("P0745", "open"), ("P0746", "perf"), ("P0747", "stuck_open"), ("P0748", "circuit"), ("P0749", "intermittent")]),
        ("Shift Solenoid A", [("P0750", "open"), ("P0751", "perf"), ("P0752", "stuck_open"), ("P0753", "circuit"), ("P0754", "intermittent")]),
        ("Shift Solenoid B", [("P0755", "open"), ("P0756", "perf"), ("P0757", "stuck_open"), ("P0758", "circuit"), ("P0759", "intermittent")]),
        ("Shift Solenoid C", [("P0760", "open"), ("P0761", "perf"), ("P0762", "stuck_open"), ("P0763", "circuit"), ("P0764", "intermittent")]),
        ("Shift Solenoid D", [("P0765", "open"), ("P0766", "perf"), ("P0767", "stuck_open"), ("P0768", "circuit"), ("P0769", "intermittent")]),
        ("Shift Solenoid E", [("P0770", "open"), ("P0771", "perf"), ("P0772", "stuck_open"), ("P0773", "circuit"), ("P0774", "intermittent")]),
        ("Pressure Control Solenoid B", [("P0775", "open"), ("P0776", "perf"), ("P0777", "stuck_open"), ("P0778", "circuit"), ("P0779", "intermittent")]),
        ("Pressure Control Solenoid C", [("P0795", "open"), ("P0796", "perf"), ("P0797", "stuck_open"), ("P0798", "circuit"), ("P0799", "intermittent")]),
    ]
    for name, items in solenoid_groups:
        add_sensor_family(db, items, name, "Transmission & Gearbox", "solenoid current/hydraulic response")

    # ── P0A00–P0AFF: Standardized SAE J2012 Hybrid / High-Voltage Propulsion ──
    hv_codes = [
        ("P0A00", "Motor Electronics Coolant Temperature Sensor Circuit", "Electrical fault on the inverter/drive-motor cooling loop temperature sensor.", ["Open or shorted inverter coolant thermistor", "Corroded sensor plug in HV cooling circuit"], ["Inspect inverter coolant reservoir level and low-voltage thermistor wiring"]),
        ("P0A01", "Motor Electronics Coolant Temperature Sensor Range / Performance", "Inverter coolant temperature reading disagreed with expected thermal behaviour.", ["Air pocket in inverter cooling circuit, failing electric water pump, or drifted sensor"], ["Check inverter coolant reservoir level and verify electric coolant pump circulation"]),
        ("P0A08", "DC/DC Converter Status Circuit", "The high-voltage to 12V DC/DC converter reported a status fault or lost feedback.", ["Overheated DC/DC converter, blown HV fuse, or communication/enable wire fault"], ["Check 12V charging voltage (~13.5–14.5V in READY mode) and inspect cooling loop"]),
        ("P0A09", "DC/DC Converter Status Circuit Low", "DC/DC converter status line stayed low, indicating converter shutdown or wiring short.", ["DC/DC converter internal fault or short to ground on status line"], ["Measure 12V auxiliary battery voltage in READY state; avoid depleting 12V battery"]),
        ("P0A0D", "High Voltage System Interlock Circuit High", "The High-Voltage Interlock Loop (HVIL) detected an open connector or service plug.", ["HV service disconnect plug not fully seated", "Unlatched orange HV connector at inverter, charger, or A/C compressor", "Open low-voltage HVIL continuity loop"], ["Verify the HV service plug and connector locking tabs are seated (HV-qualified technician only)"]),
        ("P0A0F", "Engine Failed to Start (Hybrid Powertrain)", "The hybrid controller commanded internal combustion engine start-up but detected no combustion.", ["Empty fuel tank, 12V/ignition fault, or engine mechanical/fuel fault"], ["Scan Address 0x01 Engine ECU for companion fuel, ignition, or sensor faults"]),
        ("P0A1A", "Generator Control Module", "Communication or internal self-test error inside the hybrid motor/generator inverter.", ["Internal inverter fault, 12V supply dip, or CAN bus disruption"], ["Check 12V supply to inverter and scan hybrid drive module for companion faults"]),
        ("P0A1F", "Battery Energy Control Module (BECM)", "High-voltage traction battery management controller reported an internal or monitoring fault.", ["Cell-monitoring board fault, contactors stuck, or BECM power/ground fault"], ["Inspect hybrid battery module faults and cell voltage spread before clearing"]),
        ("P0A78", "Drive Motor A Inverter Performance", "Power electronics inverter for Drive Motor A detected abnormal switching current or thermal limit.", ["Overheated inverter (cooling pump failure), IGBT power stage fault, or motor phase short"], ["Verify inverter coolant pump operation and inspect for motor phase/isolation faults"]),
        ("P0A7A", "Generator Inverter Performance", "Power electronics stage for the generator/motor detected an overcurrent or switching fault.", ["Failed inverter coolant pump or internal IGBT fault"], ["Check inverter cooling flow and scan HV power electronics for sub-codes"]),
        ("P0A7F", "Hybrid / EV Battery Pack Deterioration", "Traction battery internal resistance and usable capacity fell below diagnostic threshold.", ["Aged traction battery cell modules or severe cell-group imbalance"], ["Read individual cell-group voltages and state-of-health (SOH) metrics"]),
        ("P0A80", "Replace Hybrid / EV Battery Pack", "Voltage delta between traction battery cell blocks exceeded the maximum permissible balance limit.", ["One or more degraded battery cell modules sagging sharply under load", "Corroded busbar or failing cell-voltage sensing harness"], ["Compare minimum vs maximum cell voltages under load; arrange HV battery specialist testing"]),
        ("P0A8D", "14 Volt Power Module System Voltage Low", "Low-voltage 12V bus dropped below operating limit while hybrid READY was active.", ["Weak 12V auxiliary battery or failing HV-to-12V DC/DC converter"], ["Test 12V battery health and confirm DC/DC converter maintains ~14V in READY mode"]),
        ("P0A93", "Inverter Cooling System Performance", "Inverter power electronics temperature rose abnormally due to insufficient cooling.", ["Failed electric inverter coolant pump, low coolant, or airlock in radiator"], ["Check inverter coolant tank level and listen/check for coolant turbulence when READY"]),
        ("P0A94", "DC/DC Converter Performance", "HV-to-12V DC/DC converter could not regulate output current or voltage under load.", ["Internal DC/DC power stage failure or thermal derating from cooling fault"], ["Check inverter/converter coolant loop and test 12V charging voltage under load"]),
        ("P0AA6", "Hybrid / EV Battery Voltage System Isolation Fault", "Resistance between the high-voltage DC bus and vehicle chassis fell below the safe isolation threshold.", ["Moisture or coolant leak into an HV battery pack, orange cable, HV heater (PTC), or A/C compressor", "Damaged insulation on an HV cable"], ["Do not bypass isolation interlocks; HV-trained technician must perform megaohmmeter isolation testing per branch"]),
        ("P0AC0", "Hybrid / EV Battery Pack Current Sensor A Circuit", "Electrical fault on the traction battery Hall-effect current sensor.", ["Open/shorted current sensor harness or failed Hall sensor inside battery junction box"], ["Inspect low-voltage battery junction box wiring and current sensor zero-offset"]),
        ("P0AFA", "Hybrid / EV Battery System Voltage Low", "High-voltage traction battery pack voltage dropped below minimum operational threshold.", ["Deeply discharged traction battery pack or failing cell module"], ["Check traction battery state of charge and inspect charging system faults"]),
    ]
    for code, title, meaning, causes, fixes in hv_codes:
        add_hv_entry(db, code, title, meaning, causes, fixes)

    return db
