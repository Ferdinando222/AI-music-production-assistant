#!/usr/bin/env python3
"""Genera il dispositivo Max for Live (device/Producer Assistant.amxd) dal patch descritto qui.

Il patch e' tenuto come codice, cosi' su GitHub si vedono le modifiche e non serve
aprire Max per ricostruirlo. Uso: python3 tools/build_device.py
"""

import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEVICE_DIR = ROOT / "device"
NAME = "Producer Assistant"

ACCENT = [1.0, 0.624, 0.18, 1.0]
INK = [0.114, 0.114, 0.114, 1.0]

WINDOW_W, WINDOW_H = 760, 680
DEVICE_W = 220


def box(obj_id, maxclass, rect, text=None, inlets=1, outlets=0, outlettype=None, **extra):
    b = {
        "id": obj_id,
        "maxclass": maxclass,
        "numinlets": inlets,
        "numoutlets": outlets,
        "patching_rect": [float(v) for v in rect],
    }
    if outlets:
        b["outlettype"] = outlettype if outlettype is not None else [""] * outlets
    if text is not None:
        b["text"] = text
    b.update(extra)
    return {"box": b}


def obj(obj_id, text, rect, inlets=1, outlets=1, outlettype=None, **extra):
    return box(obj_id, "newobj", rect, text=text, inlets=inlets, outlets=outlets, outlettype=outlettype, **extra)


def line(src, src_out, dst, dst_in):
    return {"patchline": {"source": [src, src_out], "destination": [dst, dst_in]}}


def presentation(rect):
    return {"presentation": 1, "presentation_rect": [float(v) for v in rect]}


def patcher_base(rect, boxes, lines, **extra):
    p = {
        "fileversion": 1,
        "appversion": {"major": 9, "minor": 1, "revision": 4, "architecture": "x64", "modernui": 1},
        "classnamespace": "box",
        "rect": [float(v) for v in rect],
        "bglocked": 0,
        "openinpresentation": 1,
        "default_fontsize": 10.0,
        "default_fontface": 0,
        "default_fontname": "Arial",
        "gridonopen": 1,
        "gridsize": [8.0, 8.0],
        "gridsnaponopen": 1,
        "objectsnaponopen": 1,
        "statusbarvisible": 2,
        "toolbarvisible": 1,
        "boxanimatetime": 200,
        "enablehscroll": 1,
        "enablevscroll": 1,
        "description": "",
        "digest": "",
        "tags": "",
        "style": "",
        "subpatcher_template": "",
        "assistshowspatchername": 0,
        "boxes": boxes,
        "lines": lines,
    }
    p.update(extra)
    return p


def window_patcher():
    """Sottopatch che si apre come finestra: contiene il browser [jweb] con la chat."""
    boxes = [
        box("obj-1", "inlet", [20, 20, 30, 30], inlets=0, outlets=1, comment=""),
        obj("obj-2", "r ---pa_jweb", [20, 60, 90, 22], inlets=0, outlets=1),
        box(
            "obj-3", "jweb", [0, 0, WINDOW_W, WINDOW_H], inlets=1, outlets=1,
            url="", **presentation([0, 0, WINDOW_W, WINDOW_H]),
        ),
    ]
    lines = [line("obj-2", 0, "obj-3", 0)]
    return patcher_base(
        [80, 80, WINDOW_W, WINDOW_H], boxes, lines,
        toolbarvisible=0, statusbarvisible=0, enablehscroll=0, enablevscroll=0,
    )


def device_patcher():
    boxes = [
        # Audio: il dispositivo lascia passare il suono senza toccarlo (si mette sul Master).
        obj("obj-plugin", "plugin~", [20, 420, 60, 22], inlets=2, outlets=2, outlettype=["signal", "signal"]),
        obj("obj-plugout", "plugout~", [20, 470, 60, 22], inlets=2, outlets=2, outlettype=["signal", "signal"]),

        # Interfaccia del dispositivo
        box("obj-title", "comment", [300, 20, 200, 20], text=NAME, inlets=1, outlets=0,
            fontface=1, fontsize=12.0, **presentation([8, 6, DEVICE_W - 16, 20])),
        box("obj-open", "message", [300, 60, 140, 24], text="Apri assistente", inlets=2, outlets=1,
            bgcolor=ACCENT, textcolor=INK, fontface=1, fontsize=11.0, textjustification=1,
            **presentation([8, 30, DEVICE_W - 16, 26])),
        box("obj-browser", "message", [460, 60, 140, 22], text="Apri nel browser", inlets=2, outlets=1,
            textjustification=1, **presentation([8, 62, DEVICE_W - 16, 22])),
        box("obj-status", "comment", [300, 300, 200, 40], text="Avvio...", inlets=1, outlets=0,
            fontsize=10.0, **presentation([8, 92, DEVICE_W - 16, 70])),

        # Apertura della finestra con la chat
        obj("obj-tb1", "t b", [300, 100, 30, 22], inlets=1, outlets=1, outlettype=["bang"]),
        box("obj-openmsg", "message", [300, 130, 40, 22], text="open", inlets=2, outlets=1),
        obj("obj-pcontrol", "pcontrol", [300, 160, 60, 22], inlets=1, outlets=1),
        obj("obj-window", "p Producer-Assistant", [300, 190, 140, 22], inlets=1, outlets=0,
            patcher=window_patcher()),

        # Apertura nel browser di sistema (alternativa se jweb da' problemi)
        obj("obj-tb2", "t b", [460, 100, 30, 22], inlets=1, outlets=1, outlettype=["bang"]),
        box("obj-obmsg", "message", [460, 130, 90, 22], text="open_browser", inlets=2, outlets=1),

        # Motore: Node.js con il server locale e i due motori Claude
        obj("obj-node", "node.script pa_main.js @autostart 1 @watch 0", [460, 200, 260, 22],
            inlets=1, outlets=2, saved_object_attributes={"autostart": 1, "defer": 0, "watch": 0}),
        obj("obj-route", "route status", [460, 240, 80, 22], inlets=2, outlets=2),
        obj("obj-prepend", "prepend set", [300, 270, 80, 22], inlets=2, outlets=1),
        obj("obj-send", "s ---pa_jweb", [560, 270, 90, 22], inlets=1, outlets=0),
    ]
    lines = [
        line("obj-plugin", 0, "obj-plugout", 0),
        line("obj-plugin", 1, "obj-plugout", 1),
        line("obj-open", 0, "obj-tb1", 0),
        line("obj-tb1", 0, "obj-openmsg", 0),
        line("obj-openmsg", 0, "obj-pcontrol", 0),
        line("obj-pcontrol", 0, "obj-window", 0),
        line("obj-browser", 0, "obj-tb2", 0),
        line("obj-tb2", 0, "obj-obmsg", 0),
        line("obj-obmsg", 0, "obj-node", 0),
        line("obj-node", 0, "obj-route", 0),
        line("obj-route", 0, "obj-prepend", 0),
        line("obj-prepend", 0, "obj-status", 0),
        line("obj-route", 1, "obj-send", 0),
    ]
    return patcher_base(
        [100, 100, 900, 560], boxes, lines,
        openrect=[0.0, 0.0, float(DEVICE_W), 169.0],
        devicewidth=float(DEVICE_W),
        dependency_cache=[],
        latency=0,
        is_mpe=0,
        external_mpe_tuning_enabled=0,
        minimum_live_version="",
        minimum_max_version="",
        platform_compatibility=0,
        autosave=0,
    )


def write_amxd(patch, path):
    """Formato .amxd: intestazione 'ampf', tipo dispositivo ('aaaa' = effetto audio), poi il JSON."""
    data = json.dumps(patch, indent=1, ensure_ascii=False).encode("utf-8") + b"\n\x00"
    header = (
        b"ampf" + struct.pack("<I", 4) + b"aaaa"
        + b"meta" + struct.pack("<I", 4) + b"\x00\x00\x00\x00"
        + b"ptch" + struct.pack("<I", len(data))
    )
    path.write_bytes(header + data)


def main():
    patch = {"patcher": device_patcher()}
    amxd = DEVICE_DIR / f"{NAME}.amxd"
    write_amxd(patch, amxd)
    (DEVICE_DIR / f"{NAME}.maxpat").write_text(json.dumps(patch, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Scritto {amxd.relative_to(ROOT)} ({amxd.stat().st_size} byte)")


if __name__ == "__main__":
    main()
