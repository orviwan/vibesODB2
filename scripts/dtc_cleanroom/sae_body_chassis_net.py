"""
Clean-room SAE J2012 / ISO 15031-6 Body (B0xxx), Chassis (C0xxx), and Network (U0xxx) definitions.
All explanatory prose is authored originally for vibesODB2.
"""

from __future__ import annotations

from typing import Dict

from .helpers import Entry, add_invalid_data, add_lost_comm, add_srs_entry, make_entry


def build_sae_b_c_u_codes() -> Dict[str, Entry]:
    db: Dict[str, Entry] = {}

    # ── B0001–B009F: Standardized SAE J2012 SRS Airbags, Pretensioners & Impact Sensors ──
    srs_items = [
        ("B0001", "Driver Frontal Airbag Stage 1", "Deployment Control"),
        ("B0002", "Driver Frontal Airbag Stage 2", "Deployment Control"),
        ("B0003", "Driver Frontal Airbag Stage 3", "Deployment Control"),
        ("B0004", "Driver Knee Bolster Airbag", "Deployment Control"),
        ("B0005", "Collapsible Steering Column", "Deployment Control"),
        ("B0010", "Passenger Frontal Airbag Stage 1", "Deployment Control"),
        ("B0011", "Passenger Frontal Airbag Stage 2", "Deployment Control"),
        ("B0012", "Passenger Frontal Airbag Stage 3", "Deployment Control"),
        ("B0013", "Passenger Knee Bolster Airbag", "Deployment Control"),
        ("B0020", "Left Side Thorax Airbag", "Deployment Control"),
        ("B0021", "Left Curtain Airbag 1", "Deployment Control"),
        ("B0022", "Left Curtain Airbag 2", "Deployment Control"),
        ("B0028", "Right Side Thorax Airbag", "Deployment Control"),
        ("B0029", "Right Curtain Airbag 1", "Deployment Control"),
        ("B002A", "Right Curtain Airbag 2", "Deployment Control"),
        ("B0050", "Driver Seatbelt Buckle Sensor", "Status Circuit"),
        ("B0051", "First Row Center Seatbelt Sensor", "Status Circuit"),
        ("B0052", "Passenger Seatbelt Buckle Sensor", "Status Circuit"),
        ("B0053", "Second Row Left Seatbelt Sensor", "Status Circuit"),
        ("B0054", "Second Row Center Seatbelt Sensor", "Status Circuit"),
        ("B0055", "Second Row Right Seatbelt Sensor", "Status Circuit"),
        ("B0070", "Driver Seatbelt Pretensioner A", "Deployment Control"),
        ("B0071", "First Row Center Seatbelt Pretensioner", "Deployment Control"),
        ("B0072", "Passenger Seatbelt Pretensioner A", "Deployment Control"),
        ("B0073", "Second Row Left Seatbelt Pretensioner", "Deployment Control"),
        ("B0074", "Second Row Center Seatbelt Pretensioner", "Deployment Control"),
        ("B0075", "Second Row Right Seatbelt Pretensioner", "Deployment Control"),
        ("B0079", "Driver Seatbelt Pretensioner B", "Deployment Control"),
        ("B007A", "Passenger Seatbelt Pretensioner B", "Deployment Control"),
        ("B007E", "Driver Seatbelt Pretensioner C", "Deployment Control"),
        ("B007F", "Passenger Seatbelt Pretensioner C", "Deployment Control"),
        ("B0080", "Driver Seatbelt Load Limiter", "Deployment Control"),
        ("B0081", "First Row Center Seatbelt Load Limiter", "Deployment Control"),
        ("B0082", "Passenger Seatbelt Load Limiter", "Deployment Control"),
        ("B0090", "Left Frontal Restraints Impact Sensor", "Sensor Circuit"),
        ("B0091", "Left Side Restraints Impact Sensor 1", "Sensor Circuit"),
        ("B0092", "Left Side Restraints Impact Sensor 2", "Sensor Circuit"),
        ("B0093", "Left Side Restraints Impact Sensor 3", "Sensor Circuit"),
        ("B0094", "Center Frontal Restraints Impact Sensor", "Sensor Circuit"),
        ("B0095", "Right Frontal Restraints Impact Sensor", "Sensor Circuit"),
        ("B0096", "Right Side Restraints Impact Sensor 1", "Sensor Circuit"),
        ("B0097", "Right Side Restraints Impact Sensor 2", "Sensor Circuit"),
        ("B0098", "Right Side Restraints Impact Sensor 3", "Sensor Circuit"),
        ("B0099", "Rollover Sensor", "Sensor Circuit"),
        ("B00A0", "Occupant Classification System", "Seat Weight / Presence Sensor"),
        ("B00B5", "Driver Seat Track Position Restraints Sensor", "Sensor Circuit"),
        ("B00C0", "Passenger Seat Occupant Classification Sensor A", "Sensor Circuit"),
        ("B00D2", "Restraint System Malfunction Indicator Lamp 1", "Indicator Circuit"),
        ("B00D5", "Restraint System Passenger Disable Indicator", "Indicator Circuit"),
        ("B00DF", "Passenger Restraints Disable Switch", "Key Switch Circuit"),
    ]
    for code, comp, det in srs_items:
        add_srs_entry(db, code, comp, det)

    # ── C0001–C008F: Standardized SAE J2012 ABS/ESP, Wheel Speed, Steering & Braking ──
    chassis_items = [
        ("C0001", "TCS Control Channel A Valve 1", "ABS / ESP Hydraulics", "Electrical fault in ABS hydraulic unit inlet/isolation solenoid channel A1."),
        ("C0002", "TCS Control Channel A Valve 2", "ABS / ESP Hydraulics", "Electrical fault in ABS hydraulic unit outlet/switchover solenoid channel A2."),
        ("C0003", "TCS Control Channel B Valve 1", "ABS / ESP Hydraulics", "Electrical fault in ABS hydraulic unit solenoid channel B1."),
        ("C0004", "TCS Control Channel B Valve 2", "ABS / ESP Hydraulics", "Electrical fault in ABS hydraulic unit solenoid channel B2."),
        ("C0010", "Left Front Inlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the front-left inlet valve."),
        ("C0011", "Left Front Outlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the front-left outlet valve."),
        ("C0014", "Right Front Inlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the front-right inlet valve."),
        ("C0015", "Right Front Outlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the front-right outlet valve."),
        ("C0018", "Left Rear Inlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the rear-left inlet valve."),
        ("C0019", "Left Rear Outlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the rear-left outlet valve."),
        ("C001C", "Right Rear Inlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the rear-right inlet valve."),
        ("C001D", "Right Rear Outlet Control Solenoid", "ABS / ESP Hydraulics", "ABS hydraulic block detected an electrical fault on the rear-right outlet valve."),
        ("C0020", "ABS Pump Motor Control", "ABS / ESP Hydraulics", "ABS return-flow pump motor failed to spin, drew abnormal current, or lost main fuse feed."),
        ("C0021", "Brake Booster Performance", "Brakes & Vacuum", "Vacuum brake booster pressure or assistance dropped below expected threshold."),
        ("C0022", "Brake Booster Solenoid", "Brakes & Vacuum", "Electrical fault on the active brake booster control solenoid."),
        ("C0023", "Stop Lamp Control", "Brakes & Lighting", "Brake light output or switch monitoring circuit reported a fault."),
        ("C0030", "Left Front Tone Wheel", "ABS Wheel Speed Sensors", "Front-left wheel bearing magnetic encoder ring produced missing or irregular pulses."),
        ("C0031", "Left Front Wheel Speed Sensor", "ABS Wheel Speed Sensors", "Missing, shorted, or open signal from the front-left wheel speed sensor (G47)."),
        ("C0032", "Left Front Wheel Speed Sensor Supply", "ABS Wheel Speed Sensors", "Supply voltage to the front-left active wheel speed sensor dropped out or shorted."),
        ("C0033", "Right Front Tone Wheel", "ABS Wheel Speed Sensors", "Front-right wheel bearing magnetic encoder ring produced missing or irregular pulses."),
        ("C0034", "Right Front Wheel Speed Sensor", "ABS Wheel Speed Sensors", "Missing, shorted, or open signal from the front-right wheel speed sensor (G45)."),
        ("C0035", "Right Front Wheel Speed Sensor Supply", "ABS Wheel Speed Sensors", "Supply voltage to the front-right active wheel speed sensor failed."),
        ("C0036", "Left Rear Tone Wheel", "ABS Wheel Speed Sensors", "Rear-left wheel bearing magnetic seal ring produced irregular speed pulses."),
        ("C0037", "Left Rear Wheel Speed Sensor", "ABS Wheel Speed Sensors", "Missing, shorted, or open signal from the rear-left wheel speed sensor (G46)."),
        ("C0038", "Left Rear Wheel Speed Sensor Supply", "ABS Wheel Speed Sensors", "Supply voltage to the rear-left active wheel speed sensor failed."),
        ("C0039", "Right Rear Tone Wheel", "ABS Wheel Speed Sensors", "Rear-right wheel bearing magnetic seal ring produced irregular speed pulses."),
        ("C003A", "Right Rear Wheel Speed Sensor", "ABS Wheel Speed Sensors", "Missing, shorted, or open signal from the rear-right wheel speed sensor (G44)."),
        ("C003B", "Right Rear Wheel Speed Sensor Supply", "ABS Wheel Speed Sensors", "Supply voltage to the rear-right active wheel speed sensor failed."),
        ("C0040", "Brake Pedal Switch A", "Brakes & Pedals", "ABS module detected a circuit or plausibility fault on Brake Pedal Switch A."),
        ("C0041", "Brake Pedal Switch B", "Brakes & Pedals", "ABS module detected a circuit or plausibility fault on Brake Pedal Switch B."),
        ("C0042", "Brake Pedal Position Sensor A", "Brakes & Pedals", "Electrical or range error on brake pedal travel sensor A."),
        ("C0044", "Brake Pressure Sensor A", "ABS / ESP Hydraulics", "Master cylinder hydraulic pressure transducer (G201) reported an out-of-range or implausible reading."),
        ("C0045", "Brake Pressure Sensor B", "ABS / ESP Hydraulics", "Secondary hydraulic brake pressure sensor fault."),
        ("C0051", "Steering Wheel Position Sensor (G85)", "Steering & Stability Control", "Steering angle sensor (G85) is uncalibrated, implausible, or lost signal."),
        ("C0052", "Steering Wheel Position Sensor — Signal A", "Steering & Stability Control", "Electrical fault on steering angle sensor channel A."),
        ("C0053", "Steering Wheel Position Sensor — Signal B", "Steering & Stability Control", "Electrical fault on steering angle sensor channel B."),
        ("C0061", "Lateral Acceleration Sensor", "ABS / ESP Stability Sensors", "Lateral G-force sensor inside ESP cluster reported an implausible or uncalibrated signal."),
        ("C0062", "Longitudinal Acceleration Sensor", "ABS / ESP Stability Sensors", "Longitudinal acceleration / hill-hold inclination sensor reported an out-of-range reading."),
        ("C0063", "Yaw Rate Sensor", "ABS / ESP Stability Sensors", "ESP yaw-rate gyroscope signal failed plausibility or zero-point checks."),
        ("C0064", "Roll Rate Sensor", "ABS / ESP Stability Sensors", "Chassis roll-rate sensor reported an internal or signal fault."),
        ("C006B", "Stability System Active Too Long", "ABS / ESP Stability Sensors", "ESP intervention remained active longer than expected (often triggered by mismatched tyre sizes or sensor bias)."),
        ("C006C", "Stability System", "ABS / ESP Stability Sensors", "General ESP/ESC stability subsystem fault or disabled due to companion sensor error."),
        ("C0072", "Brake Temperature Too High", "ABS / ESP Hydraulics", "Modelled brake rotor/caliper temperature exceeded limit from heavy braking or dragging caliper."),
        ("C0073", "Delivered Driving Torque", "ABS / ESP Stability Sensors", "Engine torque signal received over CAN for traction control was implausible."),
        ("C0074", "Requested Driving Torque", "ABS / ESP Stability Sensors", "Torque intervention request between ABS and Engine ECU was not fulfilled."),
        ("C0077", "Low Tire Pressure", "Tire Pressure Monitoring (TPMS)", "Indirect ABS rolling-radius monitoring or direct TPMS detected a low tyre pressure condition."),
        ("C0082", "Brake System Malfunction Indicator", "ABS / ESP Hydraulics", "Brake warning lamp circuit or cluster indicator status mismatch."),
        ("C0083", "Tire Pressure Monitor Malfunction Indicator", "Tire Pressure Monitoring (TPMS)", "TPMS warning lamp or system status fault."),
        ("C0089", "TCS Disable Switch", "ABS / ESP Stability Sensors", "Traction control off button stuck closed or open circuit."),
    ]
    for code, title, system, meaning in chassis_items:
        is_wheel = "Wheel Speed" in system or "Tone Wheel" in title
        causes = (
            ["Swollen, rusty, or cracked magnetic wheel bearing encoder ring", "Chafed wheel-arch ABS sensor cable or corroded 2-pin plug", "Failed wheel speed sensor"]
            if is_wheel
            else ["Blown ABS/ESP main fuse, low battery voltage, or corroded multi-pin connector", "Sensor zero-point calibration needed after battery disconnect or alignment", "Internal hydraulic block valve or sensor fault"]
        )
        fixes = (
            ["Inspect the wheel-arch sensor wiring and remove the sensor to check its tip for rub marks from a swollen bearing ring", "Compare live wheel speeds across all four corners while rolling straight"]
            if is_wheel
            else ["Check ABS/ESP fuses on the battery fusebox and inspect the connector for moisture", "If steering/ESP sensors report uncalibrated after battery work, drive briefly in a straight line and turn lock-to-lock or run sensor basic setting"]
        )
        db[code] = make_entry(title, system, meaning, causes, fixes, severity="danger" if "ABS" in system or "Brakes" in system else "warning")

    # ── U0001–U0079: Standardized SAE J2012 Physical CAN / LIN Bus Faults ──
    bus_faults = [
        ("U0001", "High Speed CAN Communication Bus", "Primary 500 kbit/s powertrain CAN bus experienced physical short, open, or dominant-stuck error frames."),
        ("U0002", "High Speed CAN Communication Bus Performance", "High error-frame rate or degraded signal integrity on the primary 500 kbit/s CAN bus."),
        ("U0003", "High Speed CAN Communication Bus (+) Open", "CAN-High conductor is open circuit on the primary high-speed bus."),
        ("U0004", "High Speed CAN Communication Bus (+) Low", "CAN-High conductor is shorted to chassis ground."),
        ("U0005", "High Speed CAN Communication Bus (+) High", "CAN-High conductor is shorted to battery positive."),
        ("U0006", "High Speed CAN Communication Bus (-) Open", "CAN-Low conductor is open circuit on the primary high-speed bus."),
        ("U0007", "High Speed CAN Communication Bus (-) Low", "CAN-Low conductor is shorted to chassis ground."),
        ("U0008", "High Speed CAN Communication Bus (-) High", "CAN-Low conductor is shorted to battery positive."),
        ("U0009", "High Speed CAN Communication Bus (-) Shorted to Bus (+)", "CAN-High and CAN-Low twisted pair are shorted together, halting communication."),
        ("U0010", "Medium Speed CAN Communication Bus", "Physical bus fault on the medium-speed (comfort/infotainment) CAN bus."),
        ("U0011", "Medium Speed CAN Communication Bus Performance", "Excessive bus errors or single-wire limp operation on the comfort/infotainment CAN bus."),
        ("U0019", "Low Speed CAN Communication Bus", "Physical layer fault on a low-speed body/comfort CAN sub-bus."),
        ("U0028", "Vehicle Communication Bus A", "General physical communication failure on Vehicle Bus A."),
        ("U0029", "Vehicle Communication Bus A Performance", "Degraded signal quality or error frames on Vehicle Bus A."),
        ("U0037", "Vehicle Communication Bus B", "General physical communication failure on Vehicle Bus B."),
        ("U0046", "Vehicle Communication Bus C", "General physical communication failure on Vehicle Bus C."),
        ("U0055", "Vehicle Communication Bus D", "General physical communication failure on Vehicle Bus D."),
        ("U0064", "Vehicle Communication Bus E", "General physical communication failure on Vehicle Bus E."),
        ("U0073", "Control Module Communication Bus A Off", "Transceiver entered Bus-Off state after excessive CAN transmit errors, isolating this module from the network."),
        ("U0074", "Control Module Communication Bus B Off", "Module CAN controller on Bus B entered Bus-Off protection state."),
        ("U0075", "Control Module Communication Bus C Off", "Module CAN controller on Bus C entered Bus-Off protection state."),
    ]
    for code, title, meaning in bus_faults:
        db[code] = make_entry(
            title, "CAN / LIN Network Communication", meaning,
            ["Damaged/pinched twisted CAN wire pair (commonly inside door bellows, seat looms, or behind aftermarket radio)",
             "Water-damaged control module pulling CAN-H or CAN-L to ground/supply",
             "Missing or damaged 120-ohm bus termination resistor"],
            ["With battery disconnected, measure resistance between CAN-H and CAN-L at the affected branch (~60 ohms nominal)",
             "Check resting voltages with ignition ON (CAN-H ~2.6–2.8V, CAN-L ~2.2–2.4V) and disconnect suspect/aftermarket modules one by one"],
            severity="danger",
        )

    # ── U0100–U02FF: Standardized SAE J2012 Lost Communication With Modules ──
    lost_comm_modules = [
        ("U0100", "ECM / PCM A (Engine Control Module)"),
        ("U0101", "TCM (Transmission Control Module)"),
        ("U0102", "Transfer Case / All-Wheel Drive Control Module"),
        ("U0103", "Gear Shift Control Module A"),
        ("U0104", "Cruise Control / Adaptive Cruise Control Module"),
        ("U0105", "Fuel Injector Control Module"),
        ("U0106", "Glow Plug Control Module"),
        ("U0107", "Throttle Actuator Control Module"),
        ("U0108", "Alternative Fuel Control Module"),
        ("U0109", "Fuel Pump Control Module"),
        ("U010A", "Exhaust Gas Recirculation Control Module A"),
        ("U010C", "Turbocharger / Supercharger Control Module A"),
        ("U010E", "Reductant (AdBlue) Control Module"),
        ("U010F", "Air Conditioning Control Module"),
        ("U0110", "Drive Motor Control Module A"),
        ("U0111", "Battery Energy Control Module A"),
        ("U0112", "Battery Energy Control Module B"),
        ("U0113", "Emissions Critical Control Information"),
        ("U0114", "Four-Wheel Drive Clutch / Haldex Control Module"),
        ("U0115", "ECM / PCM B"),
        ("U0121", "Anti-Lock Brake System (ABS / ESP) Control Module"),
        ("U0122", "Vehicle Dynamics Control Module"),
        ("U0123", "Yaw Rate Sensor Module"),
        ("U0124", "Lateral Acceleration Sensor Module"),
        ("U0125", "Multi-Axis Acceleration Sensor Module"),
        ("U0126", "Steering Angle Sensor Module (G85)"),
        ("U0127", "Tire Pressure Monitor Module"),
        ("U0128", "Park Brake Control Module (EPB)"),
        ("U0129", "Brake System Control Module"),
        ("U0130", "Steering Effort Control Module"),
        ("U0131", "Power Steering Control Module (EPS)"),
        ("U0132", "Ride Level / Adaptive Suspension (DCC) Control Module"),
        ("U0140", "Body Control Module (BCM / Central Electrics)"),
        ("U0141", "Body Control Module A"),
        ("U0142", "Body Control Module B"),
        ("U0146", "CAN Gateway A"),
        ("U0147", "CAN Gateway B"),
        ("U0151", "Restraints Control Module (Airbag / SRS)"),
        ("U0152", "Side Restraints Control Module Left"),
        ("U0153", "Side Restraints Control Module Right"),
        ("U0154", "Restraints Occupant Sensing Control Module"),
        ("U0155", "Instrument Panel Cluster (IPC) Control Module"),
        ("U0156", "Information Center A"),
        ("U0159", "Parking Assist Control Module (PDC)"),
        ("U0164", "HVAC / Climatronic Control Module"),
        ("U0166", "Auxiliary Heater Control Module"),
        ("U0167", "Vehicle Immobilizer Control Module"),
        ("U0168", "Vehicle Security / Alarm Control Module"),
        ("U0169", "Sunroof Control Module"),
        ("U0170", "Restraints System Sensor A"),
        ("U0181", "Headlamp Leveling / AFS Control Module"),
        ("U0182", "Lighting Control Module Front"),
        ("U0184", "Radio / Infotainment Head Unit"),
        ("U0186", "Audio Amplifier"),
        ("U0193", "Digital Audio Control Module"),
        ("U0195", "Subscription Entertainment Receiver Module"),
        ("U0197", "Telephone / Bluetooth Control Module"),
        ("U0198", "Telematic Control Module (SOS / OCU)"),
        ("U0199", "Door Control Module A (Driver Door)"),
        ("U0200", "Door Control Module B (Passenger Door)"),
        ("U0201", "Door Control Module C (Rear Left Door)"),
        ("U0202", "Door Control Module D (Rear Right Door)"),
        ("U0208", "Seat Control Module A"),
        ("U0209", "Seat Control Module B"),
        ("U0212", "Steering Column Control Module"),
        ("U0214", "Remote Function Actuation / KESSY Module"),
        ("U0215", "Door Switch A"),
        ("U0230", "Rear Gate / Tailgate Module"),
        ("U0231", "Rain Sensing Module (LIN)"),
        ("U0232", "Side Obstacle Detection Control Module Left (Blind Spot)"),
        ("U0233", "Side Obstacle Detection Control Module Right (Blind Spot)"),
        ("U0235", "Cruise Control Front Distance Range Sensor (ACC Radar)"),
        ("U0236", "Column Lock Module (ELV)"),
        ("U023A", "Image Processing Module A (Front Camera / Lane Assist)"),
        ("U0243", "Parking Assist Control Module B"),
        ("U0252", "Lighting Control Module Rear"),
        ("U0256", "Front Controls Interface Module A"),
        ("U0264", "Camera Module Rear"),
        ("U0265", "Trailer Interface Control Module"),
        ("U0284", "Active Grille Air Shutter Module A"),
        ("U0293", "Hybrid Powertrain Control Module"),
        ("U0298", "DC to DC Converter Control Module A"),
        ("U029D", "NOx Sensor A"),
        ("U029E", "NOx Sensor B"),
    ]
    for code, name in lost_comm_modules:
        add_lost_comm(db, code, name)

    # ── U0300–U0330: Software Incompatibility ──
    for code, target in [
        ("U0300", "Internal Control Module Software"),
        ("U0301", "ECM / PCM"),
        ("U0302", "Transmission Control Module"),
        ("U0315", "Anti-Lock Brake System (ABS)"),
        ("U0321", "Ride Level / Suspension Control Module"),
        ("U0322", "Body Control Module"),
        ("U0323", "Instrument Panel Control Module"),
        ("U0326", "Vehicle Immobilizer Control Module"),
        ("U0327", "Vehicle Security Control Module"),
    ]:
        db[code] = make_entry(
            f"Software Incompatibility With {target}", "CAN / LIN Network Communication",
            f"Software or dataset version reported by the {target} is incompatible with the companion module.",
            [f"Replacement or retrofitted {target} installed with mismatched firmware or dataset", "Interrupted software flash or incorrect variant coding"],
            ["Verify ECU part number and software version (DID 0xF187 / 0xF189) against vehicle build specification"],
            severity="warning",
        )

    # ── U0400–U0460: Invalid Data Received From Companion Modules ──
    invalid_data_modules = [
        ("U0400", "Generic CAN Bus / Companion Module"),
        ("U0401", "ECM / PCM A (Engine Control Module)"),
        ("U0402", "TCM (Transmission Control Module)"),
        ("U0403", "Transfer Case / AWD Control Module"),
        ("U0404", "Gear Shift Control Module A"),
        ("U0405", "Cruise Control / ACC Module"),
        ("U0415", "Anti-Lock Brake System (ABS / ESP) Control Module"),
        ("U0416", "Vehicle Dynamics Control Module"),
        ("U0417", "Park Brake Control Module (EPB)"),
        ("U0418", "Brake System Control Module"),
        ("U0420", "Power Steering Control Module (EPS)"),
        ("U0422", "Body Control Module (BCM)"),
        ("U0423", "Instrument Panel Cluster (IPC)"),
        ("U0424", "HVAC / Climatronic Control Module"),
        ("U0428", "Steering Angle Sensor Module (G85)"),
        ("U0429", "Steering Column Control Module"),
        ("U0431", "Body Control Module A"),
        ("U0433", "Front Distance Range Sensor (ACC Radar)"),
        ("U0447", "CAN Gateway A"),
        ("U0452", "Restraints Control Module (Airbag / SRS)"),
        ("U045A", "Parking Assist Control Module A"),
        ("U046B", "Front Camera / Lane Assist Module"),
    ]
    for code, name in invalid_data_modules:
        add_invalid_data(db, code, name)

    return db
