"""Tests for SAE J2012-DA / UDS 3-byte DTC encoding and decoding in Python simulator and UDSClient."""

from __future__ import annotations

import pytest

from vibesodb2.adapter.elm327 import ELM327Adapter
from vibesodb2.sim.transport import SimulatedTransport
from vibesodb2.sim.vehicle import SimulatedDTC, SimulatedVehicle
from vibesodb2.uds.client import (
    UDSClient,
    _UDS_FTB_LABELS,
    decode_dtc_status_byte,
    decode_uds_dtc_bytes,
    encode_sae_dtc_hex,
)


def test_encode_and_decode_sae_j2012_dtc_bytes():
    assert encode_sae_dtc_hex("B104A15") == "904A15"
    assert encode_sae_dtc_hex("P0299") == "029900"
    assert encode_sae_dtc_hex("P2015", 0x00) == "201500"
    assert encode_sae_dtc_hex("U010087") == "C10087"
    assert encode_sae_dtc_hex("C10AC07") == "50AC07"

    b104a = decode_uds_dtc_bytes(0x90, 0x4A, 0x15, module_addr=0x09)
    assert b104a["formatted_code"] == "B104A-15"
    assert "short to battery" in b104a["failure_type"].lower() or "open" in b104a["failure_type"].lower()

    vag_532 = decode_uds_dtc_bytes(0x02, 0x14, 0x02, module_addr=0x09)
    assert vag_532["formatted_code"] == "00532"

    p0101 = decode_uds_dtc_bytes(0x01, 0x01, 0x00, module_addr=0x01)
    assert p0101["formatted_code"] == "P0101"


@pytest.mark.asyncio
async def test_python_simulator_and_uds_client_decode_transporter_t51_dtcs():
    vehicle = SimulatedVehicle(profile_id="transporter_t51", engine_running=False)
    vehicle.inject_dtc(0x01, SimulatedDTC(code="P0101", status_mask=0x2F))
    transport = SimulatedTransport(vehicle=vehicle)
    await transport.connect()

    adapter = ELM327Adapter(transport)
    await adapter.initialize()

    # Check BCM 0x09 (B104A15 + 00532)
    await adapter.set_module_address(0x09)
    uds = UDSClient(adapter)
    bcm_dtcs = await uds.read_dtcs()
    formatted_bcm = [d["formatted_code"] for d in bcm_dtcs]
    assert "B104A-15" in formatted_bcm
    assert "00532" in formatted_bcm

    # Check Engine 0x01 (P0101)
    await adapter.set_module_address(0x01)
    ecm_dtcs = await uds.read_dtcs()
    formatted_ecm = [d["formatted_code"] for d in ecm_dtcs]
    assert "P0101" in formatted_ecm

    await transport.disconnect()


class _RawReplyTransport:
    def __init__(self, reply: str):
        self.reply = reply

    async def send_command(self, cmd: str, timeout: float = 3.0) -> str:
        return self.reply


@pytest.mark.asyncio
async def test_python_elm327_strips_indexed_multiframe_aa_padding():
    raw = "00F\r0: 59 02 FF 00 2A 18\r1: 28 00 2A 1A 28 00 2A\r2: 3C 28 AA AA AA AA AA"
    adapter = ELM327Adapter(_RawReplyTransport(raw))
    clean_hex = await adapter.send_uds_hex("190209")
    assert clean_hex == "5902FF002A1828002A1A28002A3C28"


def test_python_vag_odx_24bit_event_decoding_and_honest_unlisted():
    glow = decode_uds_dtc_bytes(0x00, 0x3E, 0x2C, module_addr=0x01, odx_name="EV_ECM16TDI01104L906056HE")
    assert glow["formatted_code"] == "P0671"
    assert glow["vag_code"] == "15916"

    dsg1 = decode_uds_dtc_bytes(0x00, 0x2A, 0x18, module_addr=0x02, odx_name="EV_TCMDQ200021")
    assert dsg1["formatted_code"] == "P177B"
    assert dsg1["vag_code"] == "10776"

    dsg3 = decode_uds_dtc_bytes(0x00, 0x2A, 0x3C, module_addr=0x02, odx_name="EV_TCMDQ200021")
    assert dsg3["formatted_code"] == "P1895"
    assert dsg3["vag_code"] == "10812"

    unlisted = decode_uds_dtc_bytes(0x00, 0x4E, 0x21, module_addr=0x09, odx_name="EV_BCMMQB")
    assert unlisted["formatted_code"] == "VAG 20001"
    assert unlisted["failure_type"] == ""


def test_cleanroom_dtc_json_integrity_and_coverage():
    import json
    import re
    from pathlib import Path

    code_re = re.compile(r"^(?:[PCBU][0-3][0-9A-F]{3}|\d{5})$")
    json_path = Path(__file__).resolve().parent.parent / "pwa" / "data" / "dtcs.json"
    raw = json.loads(json_path.read_text(encoding="utf-8"))
    codes = raw["codes"]
    assert raw["_meta"]["count"] == len(codes)
    assert len(codes) >= 1500, f"expected >= 1500 clean-room codes, got {len(codes)}"

    forbidden = ("ross-tech", "vcds", "obdeleven", "carista", "autel", "snap-on")
    valid_sev = {"danger", "warning", "info"}
    families = set()
    for code, entry in codes.items():
        assert code_re.match(code), f"malformed DTC code key: {code!r}"
        families.add("VAG5" if code[0].isdigit() else code[:2])
        assert entry.get("title"), f"missing title for {code}"
        assert entry.get("system"), f"missing system for {code}"
        assert len(entry.get("meaning", "")) >= 20, f"short meaning for {code}"
        assert entry.get("severity") in valid_sev, f"invalid severity for {code}"
        assert isinstance(entry.get("causes"), list) and len(entry["causes"]) >= 1, f"missing causes for {code}"
        assert isinstance(entry.get("fixes"), list) and len(entry["fixes"]) >= 1, f"missing fixes for {code}"
        blob = " ".join([entry["title"], entry["meaning"], *entry["causes"], *entry["fixes"]]).lower()
        for bad in forbidden:
            assert bad not in blob, f"forbidden vendor term {bad!r} found in {code}"

    for required_prefix in ("P0", "P1", "P2", "P3", "B0", "B1", "C0", "C1", "U0", "U1", "VAG5"):
        assert required_prefix in families, f"missing family prefix {required_prefix}"


def test_python_ftb_catalog_and_status_byte_decoder():
    assert len(_UDS_FTB_LABELS) >= 80
    assert "bus off" in _UDS_FTB_LABELS[0x88].lower()
    st = decode_dtc_status_byte(0xAF)
    assert st["warning_indicator_requested"] is True
    assert st["confirmed"] is True
    assert st["pending"] is True
    assert st["test_failed"] is True
    assert st["test_not_completed_since_last_clear"] is False


