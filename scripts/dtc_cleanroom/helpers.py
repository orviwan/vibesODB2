"""
Clean-room prose builders for standardized SAE J2012 / ISO 15031-6 and VAG DTC entries.

All explanatory text, inspection causes, and verification steps in this package are
written originally for vibesODB2 from electrical/mechanical first principles.
Code numbers and standardized subsystem mappings are factual protocol identifiers.
"""

from __future__ import annotations

from typing import Dict, Iterable, List, Optional, Tuple

Entry = Dict[str, object]


def make_entry(
    title: str,
    system: str,
    meaning: str,
    causes: List[str],
    fixes: List[str],
    severity: str = "warning",
    vag_code: Optional[str] = None,
) -> Entry:
    rec: Entry = {
        "title": title.strip(),
        "system": system.strip(),
        "meaning": meaning.strip(),
        "causes": [c.strip() for c in causes if c.strip()],
        "fixes": [f.strip() for f in fixes if f.strip()],
        "severity": severity,
    }
    if vag_code:
        rec["vagCode"] = vag_code
    return rec


def add_sensor_family(
    db: Dict[str, Entry],
    codes: Iterable[Tuple[str, str]],
    component: str,
    system: str,
    unit_hint: str = "voltage or frequency signal",
    extra_perf_cause: Optional[str] = None,
    extra_perf_fix: Optional[str] = None,
    severity_default: str = "warning",
) -> None:
    """
    Populates a standard SAE J2012 sensor fault group cleanly from first principles.

    Supported fault modes:
      circuit, perf, low, high, intermittent, open, correlation, stuck_open,
      stuck_closed, slow, no_activity, heater_circuit, heater_perf, heater_low,
      heater_high, overtemp, under_threshold, over_threshold, range_low, range_high
    """
    for code, mode in codes:
        if mode == "circuit":
            db[code] = make_entry(
                f"{component} Circuit Malfunction",
                system,
                f"The control module detected an electrical fault on the {component.lower()} monitoring circuit.",
                [
                    f"Unplugged, corroded, or backed-out pins at the {component.lower()} connector",
                    f"Damaged wiring harness, open conductor, or short circuit between the sensor and ECU",
                    f"Failed internal sensing element inside the {component.lower()}",
                ],
                [
                    f"Inspect the {component.lower()} plug and loom for moisture, oil ingress, or chafed insulation",
                    f"Verify sensor reference supply, ground integrity, and signal continuity back to the ECU",
                ],
                severity=severity_default,
            )
        elif mode == "perf":
            causes = [
                f"Contaminated, drifting, or aged {component.lower()} element",
                f"High-resistance connector terminal skewing the {unit_hint}",
            ]
            if extra_perf_cause:
                causes.insert(0, extra_perf_cause)
            fixes = [
                f"Compare live {component.lower()} values against ambient/reference readings and related sensors",
                f"Check connector pins and reference ground voltage for drift under load",
            ]
            if extra_perf_fix:
                fixes.insert(0, extra_perf_fix)
            db[code] = make_entry(
                f"{component} Range / Performance",
                system,
                f"The {unit_hint} from the {component.lower()} is electrically present but disagrees with expected physical operating conditions.",
                causes,
                fixes,
                severity=severity_default,
            )
        elif mode == "low":
            db[code] = make_entry(
                f"{component} Circuit Low",
                system,
                f"Signal voltage on the {component.lower()} circuit fell below the calibrated lower electrical threshold.",
                [
                    f"Signal wire shorted to chassis ground or sensor earth",
                    f"Missing 5V/12V reference feed or open pull-up supply to the {component.lower()}",
                    f"Internal short inside the {component.lower()}",
                ],
                [
                    f"Check sensor supply voltage at the unplugged {component.lower()} harness connector",
                    f"Test the signal wire for continuity to ground with the ECU and sensor disconnected",
                ],
                severity=severity_default,
            )
        elif mode == "high":
            db[code] = make_entry(
                f"{component} Circuit High",
                system,
                f"Signal voltage on the {component.lower()} circuit rose above the calibrated upper electrical threshold.",
                [
                    f"Open sensor ground wire or unplugged {component.lower()} leaving pull-up voltage high",
                    f"Signal conductor shorted to battery positive or 5V reference supply",
                    f"Open internal circuit inside the {component.lower()}",
                ],
                [
                    f"Confirm the {component.lower()} connector is seated and verify low-resistance sensor ground",
                    f"Check the signal wire for short to +5V/+12V with ignition ON and sensor unplugged",
                ],
                severity=severity_default,
            )
        elif mode == "intermittent":
            db[code] = make_entry(
                f"{component} Circuit Intermittent / Erratic",
                system,
                f"The {component.lower()} reading dropped out or spiked erratically during operation.",
                [
                    f"Loose terminal tension, vibration-induced wire break, or moisture inside the {component.lower()} plug",
                    f"Intermittent internal bond failure inside the {component.lower()} when hot",
                ],
                [
                    f"Perform a gentle harness wiggle test while watching live {component.lower()} data",
                    f"Inspect terminal pin grip and waterproof seals on the connector housing",
                ],
                severity=severity_default,
            )
        elif mode == "open":
            db[code] = make_entry(
                f"{component} Control Circuit / Open",
                system,
                f"The ECU detected an open circuit or lack of current flow through the {component.lower()} control winding.",
                [
                    f"Unplugged connector, blown supply fuse, or broken control wire to the {component.lower()}",
                    f"Burned-out internal solenoid coil or motor armature inside the {component.lower()}",
                ],
                [
                    f"Check the circuit supply fuse and verify battery voltage at the {component.lower()} feed pin",
                    f"Measure actuator coil resistance and continuity along the ECU control wire",
                ],
                severity=severity_default,
            )
        elif mode == "slow":
            db[code] = make_entry(
                f"{component} Slow Response",
                system,
                f"The {component.lower()} reacted more slowly than calibrated limits during a commanded operating transition.",
                [
                    f"Aged or soot/carbon-fouled sensing tip on the {component.lower()}",
                    f"Exhaust, intake, or vacuum leak delaying gas/pressure response at the sensor",
                ],
                [
                    f"Graph live {component.lower()} transitions during throttle snap or load change",
                    f"Check upstream seals and hoses for leaks before replacing a sluggish sensor",
                ],
                severity=severity_default,
            )
        elif mode == "no_activity":
            db[code] = make_entry(
                f"{component} No Activity Detected",
                system,
                f"The {component.lower()} signal stayed static near bias voltage after warm-up instead of responding to engine operation.",
                [
                    f"Open signal wire, dead sensor element, or failed sensor heater preventing active operation",
                    f"Severe air/fuel mixture bias pinning the sensor output flat",
                ],
                [
                    f"Check live sensor output waveform after reaching operating temperature",
                    f"Verify sensor heater supply fuse and signal wire continuity to the ECU",
                ],
                severity=severity_default,
            )
        elif mode == "heater_circuit":
            db[code] = make_entry(
                f"{component} Heater Control Circuit",
                system,
                f"The ECU detected an electrical fault on the heating element circuit for the {component.lower()}.",
                [
                    f"Open internal heating element inside the {component.lower()}",
                    f"Blown heater supply fuse or corroded connector pins exposed to road spray",
                ],
                [
                    f"Check the sensor heater fuse and measure heater coil resistance across the heater pins",
                    f"Verify 12V ignition supply and ECU ground-side PWM drive on the heater wires",
                ],
                severity=severity_default,
            )
        elif mode == "heater_perf":
            db[code] = make_entry(
                f"{component} Heater Resistance / Performance",
                system,
                f"The {component.lower()} heater took too long to reach operating temperature or drew out-of-spec resistance.",
                [
                    f"Degraded heating element with elevated internal resistance",
                    f"Voltage drop on the heater feed circuit or poor ground connection",
                ],
                [
                    f"Measure cold heater element resistance and compare with specification",
                    f"Check voltage drop across the heater supply fuse and harness under load",
                ],
                severity=severity_default,
            )
        elif mode == "heater_low":
            db[code] = make_entry(
                f"{component} Heater Control Circuit Low",
                system,
                f"The ECU measured abnormally low voltage or a ground short on the {component.lower()} heater control line.",
                [
                    f"Heater control wire shorted to ground or pinched against the exhaust/chassis",
                    f"Blown heater supply fuse removing 12V feed through the heater coil",
                ],
                [
                    f"Inspect the heater fuse and check the harness routing near hot exhaust brackets",
                    f"Test the heater control wire for short to chassis ground with sensor disconnected",
                ],
                severity=severity_default,
            )
        elif mode == "heater_high":
            db[code] = make_entry(
                f"{component} Heater Control Circuit High",
                system,
                f"The ECU detected excessive voltage or an open ground-side path on the {component.lower()} heater circuit.",
                [
                    f"Heater control line shorted to battery positive",
                    f"Open heater return wire or open internal heater element",
                ],
                [
                    f"Measure heater coil continuity across the sensor pins",
                    f"Inspect the control wire for short to +12V or open circuit back to the ECU",
                ],
                severity=severity_default,
            )
        elif mode == "stuck_open":
            db[code] = make_entry(
                f"{component} Stuck Open",
                system,
                f"Position feedback or system response indicates the {component.lower()} remained open when commanded closed.",
                [
                    f"Carbon deposits, debris, or mechanical binding holding the {component.lower()} open",
                    f"Broken return spring, seized linkage, or failed drive actuator",
                ],
                [
                    f"Inspect the {component.lower()} housing and linkage for carbon buildup or physical obstruction",
                    f"Verify mechanical travel and feedback sensor readings across full stroke",
                ],
                severity=severity_default,
            )
        elif mode == "stuck_closed":
            db[code] = make_entry(
                f"{component} Stuck Closed",
                system,
                f"Position feedback or system response indicates the {component.lower()} remained closed when commanded open.",
                [
                    f"Seized valve/flap mechanism, stripped actuator gears, or vacuum/electrical drive loss",
                    f"Heavy carbon buildup or ice/corrosion jamming the {component.lower()} shut",
                ],
                [
                    f"Check actuator supply voltage, vacuum hose integrity (if vacuum-driven), and linkage movement",
                    f"Inspect the valve or flap bore for seizure or stripped internal drive teeth",
                ],
                severity=severity_default,
            )
        elif mode == "correlation":
            db[code] = make_entry(
                f"{component} Correlation Fault",
                system,
                f"Two cross-checked signals for the {component.lower()} disagreed beyond the permitted tolerance window.",
                [
                    f"Mechanical timing shift, slipped belt/chain, or stretched timing chain",
                    f"Faulty tone wheel, sluggish actuator, or sensor signal skew on one channel",
                ],
                [
                    f"Compare both correlated live channels at idle and under steady load",
                    f"Verify mechanical alignment, timing marks, or sensor air-gap spacing",
                ],
                severity="danger",
            )
        elif mode == "over_threshold":
            db[code] = make_entry(
                f"{component} Exceeded Upper Limit",
                system,
                f"Measured output from the {component.lower()} rose above the maximum safe or calibrated threshold.",
                [
                    f"Regulator, valve, or control actuator unable to bleed down or limit output",
                    f"Biased sensor reading high due to harness fault or internal drift",
                ],
                [
                    f"Cross-check live reading against a physical gauge or secondary sensor",
                    f"Inspect the controlling actuator, return line, or regulation solenoid for sticking",
                ],
                severity="danger",
            )
        elif mode == "under_threshold":
            db[code] = make_entry(
                f"{component} Below Lower Limit",
                system,
                f"Measured output from the {component.lower()} dropped below the minimum calibrated operating threshold.",
                [
                    f"Leak, restriction, or weak supply pump/actuator preventing target output",
                    f"Sensor reading low due to connector resistance or internal drift",
                ],
                [
                    f"Inspect lines, hoses, filters, and supply stage for leaks or blockage",
                    f"Compare live specified vs actual values across idle and load",
                ],
                severity="warning",
            )
        else:
            raise ValueError(f"Unsupported mode: {mode}")


def add_cylinder_series(
    db: Dict[str, Entry],
    start_hex_prefix: str,
    start_num: int,
    cyl_count: int,
    template_title: str,
    system: str,
    template_meaning: str,
    causes: List[str],
    fixes: List[str],
    severity: str = "warning",
    step: int = 1,
) -> None:
    """Generates clean-room entries for numbered cylinder 1..N standard SAE codes."""
    for idx in range(cyl_count):
        cyl = idx + 1
        num = start_num + idx * step
        code = f"{start_hex_prefix}{num:04d}"
        db[code] = make_entry(
            template_title.format(cyl=cyl),
            system,
            template_meaning.format(cyl=cyl),
            [c.format(cyl=cyl) for c in causes],
            [f.format(cyl=cyl) for f in fixes],
            severity=severity,
        )


def add_srs_entry(db: Dict[str, Entry], code: str, component: str, detail: str = "Deployment Control") -> None:
    """Clean-room SAE J2012 B0xxx SRS/Restraint entry with mandatory safety precaution."""
    db[code] = make_entry(
        f"{component} — {detail}",
        "SRS Airbags & Occupant Restraints",
        f"The airbag control module detected an electrical or resistance fault on the {component.lower()} ({detail.lower()}) circuit.",
        [
            f"High or low loop resistance from a loose or oxidised yellow SRS connector on the {component.lower()}",
            f"Broken wiring harness, pinched seat/column loom, or worn clockspring ribbon",
            f"Internal fault in the {component.lower()} module or inflator squib",
        ],
        [
            "SAFETY WARNING: Disconnect the 12V battery negative terminal and wait at least 15 minutes before servicing SRS wiring; never probe airbag squibs with a multimeter",
            f"Inspect the yellow locking connectors and harness routing for the {component.lower()} and read the exact UDS FTB subtype",
        ],
        severity="danger",
    )


def add_hv_entry(db: Dict[str, Entry], code: str, title: str, meaning: str, causes: List[str], fixes: List[str], severity: str = "danger") -> None:
    """Clean-room SAE J2012 P0Axx Hybrid/EV entry with mandatory high-voltage precaution."""
    hv_warn = "HIGH-VOLTAGE SAFETY: Orange HV cables carry lethal DC voltage; only trained technicians using HV isolation procedures and rated PPE should service HV hardware"
    db[code] = make_entry(
        title,
        "Hybrid / High-Voltage Propulsion",
        meaning,
        causes,
        [hv_warn, *fixes],
        severity=severity,
    )


def add_lost_comm(db: Dict[str, Entry], code: str, module_name: str, bus_note: str = "CAN databus") -> None:
    """Clean-room SAE J2012 U01xx/U02xx Lost Communication entry."""
    db[code] = make_entry(
        f"Lost Communication With {module_name}",
        "CAN / LIN Network Communication",
        f"The reporting control unit stopped receiving expected periodic {bus_note} frames from the {module_name}.",
        [
            f"Blown power supply fuse, poor chassis ground, or voltage drop at the {module_name}",
            f"Open, shorted, or corroded {bus_note} wiring pair or damaged splice/door harness",
            f"Gateway installation list mismatch or internal failure inside the {module_name}",
        ],
        [
            f"Check whether the {module_name} responds directly in a Multi-Module Auto-Scan",
            f"Verify Terminal 15/30 power feeds, ground continuity, and CAN bus resistance (~60 ohms with battery disconnected)",
        ],
        severity="warning",
    )


def add_invalid_data(db: Dict[str, Entry], code: str, module_name: str) -> None:
    """Clean-room SAE J2012 U04xx Invalid Data Received entry."""
    db[code] = make_entry(
        f"Invalid Data Received From {module_name}",
        "CAN / LIN Network Communication",
        f"The reporting ECU received a CAN message from the {module_name} that was explicitly flagged invalid or failed plausibility checks.",
        [
            f"Primary sensor or actuator fault currently stored inside the {module_name}",
            f"Incorrect module coding, software mismatch, or uncalibrated sensor in the {module_name}",
            f"Voltage dip during cranking causing transient error flags on the bus",
        ],
        [
            f"Read fault memory directly in the {module_name} first—this is usually a secondary knock-on fault",
            f"Resolve primary faults in the {module_name}, verify coding/basic settings, then clear and re-scan",
        ],
        severity="info",
    )
