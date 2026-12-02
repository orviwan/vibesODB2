#!/usr/bin/env python3
"""
Deterministic Clean-Room DTC Reference Database Builder for vibesODB2.

Combines original clean-room SAE J2012 / ISO 15031-6 and VAG reference modules with
vibesODB2's curated hand-written overrides (curated overrides always take precedence),
runs strict clean-room quality and trademark checks, and writes pwa/data/dtcs.json.
"""

from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

CODE_KEY_RE = re.compile(r"^(?:[PCBU][0-3][0-9A-F]{3}|\d{5})$")

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from scripts.dtc_cleanroom.sae_body_chassis_net import build_sae_b_c_u_codes
from scripts.dtc_cleanroom.sae_p0_core import build_sae_p0_codes
from scripts.dtc_cleanroom.sae_p2_p3 import build_sae_p2_p3_codes
from scripts.dtc_cleanroom.vag_specific import build_vag_specific_codes

CURATED_PATH = ROOT / "scripts" / "dtc_cleanroom" / "curated_overrides.json"
OUTPUT_PATH = ROOT / "pwa" / "data" / "dtcs.json"

FORBIDDEN_VENDOR_TERMS = (
    "ross-tech",
    "vcds",
    "obdeleven",
    "carista",
    "autel",
    "snap-on",
    "launch x431",
)
VALID_SEVERITIES = {"danger", "warning", "info"}


def build_database() -> dict:
    codes = {}
    for builder in (
        build_sae_p0_codes,
        build_sae_p2_p3_codes,
        build_sae_b_c_u_codes,
        build_vag_specific_codes,
    ):
        for k, v in builder().items():
            codes[k.strip().upper()] = v

    # Preserve verified UDS events and hand-curated overrides (curated wins on overlap)
    uds_events = {}
    if CURATED_PATH.exists():
        curated = json.loads(CURATED_PATH.read_text(encoding="utf-8"))
        uds_events.update(curated.get("uds_events", {}))
        for k, v in curated.get("codes", {}).items():
            codes[k.strip().upper()] = v

    # Deterministic sort and strict clean-room validation
    sorted_codes = dict(sorted(codes.items(), key=lambda kv: kv[0]))
    for code, entry in sorted_codes.items():
        if not CODE_KEY_RE.match(code):
            raise ValueError(f"Invalid DTC code format: {code!r}")
        if not entry.get("title") or not entry.get("system"):
            raise ValueError(f"Incomplete entry for {code}: missing title or system")
        if len(entry.get("meaning", "")) < 20:
            raise ValueError(f"Short/missing meaning for {code}")
        if entry.get("severity") not in VALID_SEVERITIES:
            raise ValueError(f"Invalid severity for {code}: {entry.get('severity')}")
        if not entry.get("causes") or not entry.get("fixes"):
            raise ValueError(f"Missing causes or fixes for {code}")

        blob = " ".join(
            [
                entry["title"],
                entry["meaning"],
                *entry["causes"],
                *entry["fixes"],
            ]
        ).lower()
        for bad in FORBIDDEN_VENDOR_TERMS:
            if bad in blob:
                raise ValueError(f"Forbidden vendor term {bad!r} found in {code}")

    return {
        "_meta": {
            "project": "vibesODB2",
            "license": "MIT",
            "provenance": (
                "Clean-room fault-code reference database authored originally for vibesODB2 "
                "from ISO 15031-6 / SAE J2012 standard allocations and documented VAG subsystem "
                "codes. General diagnostic guidance only; not a diagnosis of any specific vehicle."
            ),
            "count": len(sorted_codes),
            "uds_event_count": len(uds_events),
        },
        "uds_events": uds_events,
        "codes": sorted_codes,
    }


def main() -> int:
    data = build_database()
    # One-line-per-code compact JSON keeps git diffs readable while reducing bundle size ~35%
    lines = [
        "{",
        f'  "_meta": {json.dumps(data["_meta"], ensure_ascii=False)},',
        f'  "uds_events": {json.dumps(data["uds_events"], ensure_ascii=False)},',
        '  "codes": {',
    ]
    items = list(data["codes"].items())
    for idx, (code, entry) in enumerate(items):
        comma = "," if idx < len(items) - 1 else ""
        lines.append(f'    {json.dumps(code)}: {json.dumps(entry, ensure_ascii=False, separators=(",", ":"))}{comma}')
    lines.append("  }")
    lines.append("}")
    OUTPUT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")

    counts = collections.Counter()
    for code in data["codes"]:
        counts["VAG_5digit" if code[0].isdigit() else code[:2]] += 1

    size_kb = OUTPUT_PATH.stat().st_size / 1024
    print(f"Built {OUTPUT_PATH} ({size_kb:.1f} KB) with {data['_meta']['count']} clean-room codes:")
    for prefix, cnt in sorted(counts.items()):
        print(f"  {prefix}: {cnt}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
