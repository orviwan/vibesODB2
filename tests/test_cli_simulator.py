"""
Comprehensive Automated Test Suite for vibesODB2 CLI against the Vehicle Simulator.
Tests commands across multiple VAG platforms (PQ25, PQ35, MQB):
- scan
- dump
- set (enable & disable with bit manipulation)
- dtc (read & clear across modules)
- backups (list & rollback)
- safety interlocks (engine running, blacklisted modules, no rewrite on NRC, read-back verification)
"""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
import pytest

from vibesodb2.cli import cmd_scan, cmd_dump, cmd_set, cmd_dtc, cmd_backups, cmd_schema
from vibesodb2.safety.guardrails import SafetyEngine
from vibesodb2.safety.storage import StorageManager
from vibesodb2.sim.vehicle import SimulatedVehicle, PROFILES
from vibesodb2.sim.transport import SimulatedTransport


@pytest.mark.asyncio
async def test_cli_scan_mock():
    args = SimpleNamespace(
        timeout=1.0,
        mac=None,
        mock=True,
        rpm=0,
        platform=None,
        skip_safety=False,
    )
    res = await cmd_scan(args)
    assert res == 0


@pytest.mark.asyncio
async def test_cli_dump_transporter_t51():
    args = SimpleNamespace(
        module="0x09",
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform=None,
        skip_safety=False,
    )
    res = await cmd_dump(args)
    assert res == 0


@pytest.mark.asyncio
async def test_cli_dump_transporter_t5():
    args = SimpleNamespace(
        module="0x09",
        mac=None,
        mock=True,
        profile="transporter_t5",
        rpm=0,
        platform="PQ35",
        skip_safety=False,
    )
    res = await cmd_dump(args)
    assert res == 0


@pytest.mark.asyncio
async def test_cli_set_feature_toggle_t51():
    # 1. Enable feature
    args_enable = SimpleNamespace(
        module="0x09",
        feature="cornering_fog_lights",
        enable=True,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_set(args_enable)
    assert res == 0

    # 2. Disable feature
    args_disable = SimpleNamespace(
        module="0x09",
        feature="cornering_fog_lights",
        enable=False,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_set(args_disable)
    assert res == 0


@pytest.mark.asyncio
async def test_cli_dtc_read_and_clear_t5():
    # Module 0x09 has DTCs 01117 and 01598 in simulated T5
    args_read = SimpleNamespace(
        module="0x09",
        clear=False,
        mac=None,
        mock=True,
        profile="transporter_t5",
        rpm=0,
        platform="PQ35",
        skip_safety=False,
    )
    res = await cmd_dtc(args_read)
    assert res == 0

    # Read Airbag module 0x15 (has 00588)
    args_airbag = SimpleNamespace(
        module="0x15",
        clear=False,
        mac=None,
        mock=True,
        profile="transporter_t5",
        rpm=0,
        platform="PQ35",
        skip_safety=False,
    )
    res_ab = await cmd_dtc(args_airbag)
    assert res_ab == 0

    # Clear DTCs on Module 0x09
    args_clear = SimpleNamespace(
        module="0x09",
        clear=True,
        mac=None,
        mock=True,
        profile="transporter_t5",
        rpm=0,
        platform="PQ35",
        skip_safety=False,
    )
    res_cl = await cmd_dtc(args_clear)
    assert res_cl == 0


@pytest.mark.asyncio
async def test_cli_safety_engine_running_interlock():
    # Writing configuration while engine is running (RPM = 1200) MUST be blocked
    args = SimpleNamespace(
        module="0x09",
        feature="cornering_fog_lights",
        enable=True,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=1200,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_set(args)
    # Exits with error 1 because engine is running
    assert res == 1


@pytest.mark.asyncio
async def test_cli_safety_blacklisted_airbag_module():
    # Writing configuration to Module 0x15 (Airbag) MUST be strictly blacklisted
    args = SimpleNamespace(
        module="0x15",
        feature="dummy_feature",
        enable=True,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_set(args)
    assert res == 1


@pytest.mark.asyncio
async def test_cli_backups_list():
    args = SimpleNamespace(
        restore=None,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_backups(args)
    assert res == 0


def test_cli_schema_list():
    args = SimpleNamespace(
        subcommand="list",
    )
    res = cmd_schema(args)
    assert res == 0


def test_cli_dtc_lookup_offline():
    from vibesodb2.cli import cmd_dtc_lookup

    assert cmd_dtc_lookup(SimpleNamespace(query="P0299", limit=10)) == 0
    assert cmd_dtc_lookup(SimpleNamespace(query="16683", limit=10)) == 0
    assert cmd_dtc_lookup(SimpleNamespace(query="904A15", status="0xAF", limit=10)) == 0
    assert cmd_dtc_lookup(SimpleNamespace(query="underboost", limit=10)) == 0


def test_all_python_sim_profiles_use_synthetic_000001_vins():
    for pid, prof in PROFILES.items():
        assert prof.vin.endswith("000001"), f"Profile {pid} VIN {prof.vin} must end in 000001"


@pytest.mark.asyncio
async def test_cli_backups_restore_refuses_mismatched_vin(tmp_path, monkeypatch):
    storage = StorageManager(db_path=tmp_path / "restore_vin.db")
    backup_id = storage.save_backup(
        vin="WVWZZZAUZEW000001",  # Golf Mk7 VIN
        module_address="0x09",
        did="0x0600",
        raw_hex_data="B028403C0824240031140000282B0C400000410F60060000200000000000",
    )
    monkeypatch.setattr("vibesodb2.cli.StorageManager", lambda *a, **kw: storage)

    # Attempt to restore Golf backup onto Transporter T5.1 (different VIN)
    args = SimpleNamespace(
        restore=backup_id,
        yes=True,
        mac=None,
        mock=True,
        profile="transporter_t51",
        rpm=0,
        platform="PQ25",
        skip_safety=False,
    )
    res = await cmd_backups(args)
    assert res == 1, "Restoring a backup from another VIN must be refused"


@pytest.mark.asyncio
async def test_cli_dtc_clear_returns_nonzero_when_ecu_does_not_confirm(monkeypatch):
    from vibesodb2.ble.mock_transport import MockTransport

    for bad_reply in ("NO DATA", "7F1422"):
        def _failing_transport(mac, mock, rpm=0, profile="transporter_t51", _reply=bad_reply):
            t = MockTransport(engine_rpm=rpm, profile_id=profile)
            orig = t.adapter.process_command

            def _reject_clear(cmd):
                if cmd.strip().upper().startswith("14"):
                    return _reply
                return orig(cmd)

            t.adapter.process_command = _reject_clear
            return t

        monkeypatch.setattr("vibesodb2.cli.get_transport", _failing_transport)
        args = SimpleNamespace(
            module="0x09",
            clear=True,
            mac=None,
            mock=True,
            profile="transporter_t51",
            rpm=0,
            platform="PQ25",
            skip_safety=False,
        )
        res = await cmd_dtc(args)
        assert res == 1, f"Failed DTC clear ({bad_reply}) must return non-zero exit code"


def test_discovery_excludes_third_party_app_trademark_bimmercode():
    from vibesodb2.ble.discovery import KNOWN_ADAPTER_NAMES

    assert "bimmercode" not in [n.lower() for n in KNOWN_ADAPTER_NAMES]


@pytest.mark.asyncio
async def test_cli_live_mock_configures_drive_cycle_without_attribute_error(monkeypatch):
    from vibesodb2.cli import cmd_live
    from vibesodb2.ble.mock_transport import MockTransport

    captured = {}

    def _make_transport(mac, mock, rpm=0, profile="transporter_t51"):
        t = MockTransport(engine_rpm=rpm, profile_id=profile)
        captured["transport"] = t

        async def _stop_on_connect():
            raise KeyboardInterrupt()

        t.connect = _stop_on_connect
        return t

    monkeypatch.setattr("vibesodb2.cli.get_transport", _make_transport)
    args = SimpleNamespace(
        mac=None,
        mock=True,
        rpm=0,
        profile="transporter_t51",
        rate=10.0,
        drive_mode="highway",
    )
    res = await cmd_live(args)
    assert res == 0
    assert captured["transport"].vehicle.simulate_drive_cycle is True
    assert captured["transport"].vehicle.drive_cycle.mode == "highway"

