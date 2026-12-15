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

WINDOW_W, WINDOW_H = 560, 720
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
    """Sottopatch che si apre come finestra: contiene il browser [jweb] con la chat.

    "Sempre in primo piano": Node manda "pin 0/1"; il valore resta in [i] e si applica con
    "topmost" a [thispatcher] subito e ogni volta che la finestra si apre.
    """
    boxes = [
        box("obj-1", "inlet", [20, 20, 30, 30], inlets=0, outlets=1, comment=""),
        obj("obj-2", "r ---pa_jweb", [20, 60, 90, 22], inlets=0, outlets=1),
        box(
            "obj-3", "jweb", [0, 0, WINDOW_W, WINDOW_H], inlets=1, outlets=1,
            url="", **presentation([0, 0, WINDOW_W, WINDOW_H]),
        ),
        obj("obj-4", "r ---pa_pin", [600, 20, 80, 22], inlets=0, outlets=1),
        obj("obj-5", "t i i", [600, 50, 40, 22], inlets=1, outlets=2, outlettype=["int", "int"]),
        obj("obj-6", "i", [600, 110, 30, 22], inlets=2, outlets=1, outlettype=["int"]),
        obj("obj-7", "r ---pa_opened", [700, 80, 100, 22], inlets=0, outlets=1),
        obj("obj-8", "prepend topmost", [600, 140, 100, 22], inlets=2, outlets=1),
        obj("obj-9", "thispatcher", [600, 170, 80, 22], inlets=1, outlets=2),
    ]
    lines = [
        line("obj-2", 0, "obj-3", 0),
        line("obj-4", 0, "obj-5", 0),
        line("obj-5", 1, "obj-6", 1),
        line("obj-5", 0, "obj-8", 0),
        line("obj-7", 0, "obj-6", 0),
        line("obj-6", 0, "obj-8", 0),
        line("obj-8", 0, "obj-9", 0),
    ]
    return patcher_base(
        [80, 80, WINDOW_W, WINDOW_H], boxes, lines,
        toolbarvisible=0, statusbarvisible=0, enablehscroll=0, enablevscroll=0,
    )


# ---------- misure audio sul Master ----------
# Filtro K-weighting (BS.1770) a 48 kHz come valore iniziale; Node manda i coefficienti giusti
# per la frequenza di campionamento di Live ("kw1", "kw2") e la durata dei blocchi ("win").
K1_48K = "1.53512485958697 -2.69169618940638 1.19839281085285 -1.69065929318241 0.73248077421585"
K2_48K = "1. -2. 1. -1.99004745483398 0.99007225036621"
AVG_MAX = 19200  # 100 ms a 192 kHz
BANDS = 10
# Ordine dei valori nel pacchetto "meter": msL msR peakL peakR LL RR LR b0..b9
SOURCES = ["obj-snKL", "obj-snKR", "obj-pkL", "obj-pkR", "obj-snLL", "obj-snRR", "obj-snLR"] + [f"obj-snB{k}" for k in range(BANDS)]
AVERAGES = ["obj-avgKL", "obj-avgKR", "obj-avgLL", "obj-avgRR", "obj-avgLR"] + [f"obj-avgB{k}" for k in range(BANDS)]


def analysis_boxes():
    y = 560
    b = [
        obj("obj-ltd", "live.thisdevice", [20, y, 90, 22], inlets=1, outlets=3, outlettype=["bang", "int", "int"]),
        obj("obj-tinit", "t b b", [20, y + 30, 40, 22], inlets=1, outlets=2, outlettype=["bang", "bang"]),
        box("obj-on", "message", [70, y + 60, 30, 22], text="1", inlets=2, outlets=1),
        obj("obj-metro", "metro 100", [70, y + 90, 70, 22], inlets=2, outlets=1, outlettype=["bang"]),
        obj("obj-sr", "samplerate~", [160, y + 60, 80, 22], inlets=1, outlets=2, outlettype=["float", "float"]),
        obj("obj-psr", "prepend sr", [160, y + 90, 70, 22], inlets=2, outlets=1),
        obj("obj-tick", "t " + " ".join(["b"] * len(SOURCES)), [20, y + 130, 420, 22],
            inlets=1, outlets=len(SOURCES), outlettype=["bang"] * len(SOURCES)),
        obj("obj-pack", "pack " + " ".join(["0."] * len(SOURCES)), [20, y + 420, 420, 22], inlets=len(SOURCES), outlets=1),
        obj("obj-pmeter", "prepend meter", [20, y + 450, 90, 22], inlets=2, outlets=1),
        # K-weighting, quadrato e media su 100 ms per canale
        obj("obj-kL1", "biquad~ " + K1_48K, [500, y, 300, 22], inlets=6, outlets=1, outlettype=["signal"]),
        obj("obj-kL2", "biquad~ " + K2_48K, [500, y + 30, 300, 22], inlets=6, outlets=1, outlettype=["signal"]),
        obj("obj-sqKL", "*~", [500, y + 60, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        obj("obj-kR1", "biquad~ " + K1_48K, [820, y, 300, 22], inlets=6, outlets=1, outlettype=["signal"]),
        obj("obj-kR2", "biquad~ " + K2_48K, [820, y + 30, 300, 22], inlets=6, outlets=1, outlettype=["signal"]),
        obj("obj-sqKR", "*~", [820, y + 60, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        # Picchi
        obj("obj-pkL", "peakamp~", [1140, y + 60, 70, 22], inlets=2, outlets=1, outlettype=["float"]),
        obj("obj-pkR", "peakamp~", [1220, y + 60, 70, 22], inlets=2, outlets=1, outlettype=["float"]),
        # Prodotti per correlazione e larghezza stereo
        obj("obj-mLL", "*~", [1300, y + 60, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        obj("obj-mRR", "*~", [1350, y + 60, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        obj("obj-mLR", "*~", [1400, y + 60, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        # Bande d'ottava sul segnale mono
        obj("obj-sum", "+~", [1460, y, 40, 22], inlets=2, outlets=1, outlettype=["signal"]),
        obj("obj-half", "*~ 0.5", [1460, y + 30, 50, 22], inlets=2, outlets=1, outlettype=["signal"]),
        obj("obj-fb", f"fffb~ {BANDS} 31.25 2. 1.414", [1460, y + 60, 300, 22], inlets=1, outlets=BANDS, outlettype=["signal"] * BANDS),
    ]
    avg_x = {"obj-avgKL": 500, "obj-avgKR": 820, "obj-avgLL": 1300, "obj-avgRR": 1350, "obj-avgLR": 1400}
    for k in range(BANDS):
        avg_x[f"obj-avgB{k}"] = 1460 + k * 60
    for a in AVERAGES:
        mode = "rms" if a.startswith("obj-avgB") else "bipolar"
        b.append(obj(a, f"average~ {AVG_MAX} {mode}", [avg_x[a], y + 100, 55, 22], inlets=1, outlets=1, outlettype=["signal"]))
        sn = a.replace("obj-avg", "obj-sn")
        b.append(obj(sn, "snapshot~", [avg_x[a], y + 300, 55, 22], inlets=2, outlets=1, outlettype=["float"]))
    return b


def analysis_lines():
    L = [
        line("obj-ltd", 0, "obj-tinit", 0),
        line("obj-tinit", 1, "obj-on", 0),
        line("obj-on", 0, "obj-metro", 0),
        line("obj-tinit", 0, "obj-sr", 0),
        line("obj-sr", 0, "obj-psr", 0),
        line("obj-psr", 0, "obj-node", 0),
        line("obj-route", 4, "obj-sr", 0),
        line("obj-route", 1, "obj-kL1", 0),
        line("obj-route", 1, "obj-kR1", 0),
        line("obj-route", 2, "obj-kL2", 0),
        line("obj-route", 2, "obj-kR2", 0),
        # catene di segnale
        line("obj-plugin", 0, "obj-kL1", 0), line("obj-kL1", 0, "obj-kL2", 0),
        line("obj-kL2", 0, "obj-sqKL", 0), line("obj-kL2", 0, "obj-sqKL", 1), line("obj-sqKL", 0, "obj-avgKL", 0),
        line("obj-plugin", 1, "obj-kR1", 0), line("obj-kR1", 0, "obj-kR2", 0),
        line("obj-kR2", 0, "obj-sqKR", 0), line("obj-kR2", 0, "obj-sqKR", 1), line("obj-sqKR", 0, "obj-avgKR", 0),
        line("obj-plugin", 0, "obj-pkL", 0), line("obj-plugin", 1, "obj-pkR", 0),
        line("obj-plugin", 0, "obj-mLL", 0), line("obj-plugin", 0, "obj-mLL", 1), line("obj-mLL", 0, "obj-avgLL", 0),
        line("obj-plugin", 1, "obj-mRR", 0), line("obj-plugin", 1, "obj-mRR", 1), line("obj-mRR", 0, "obj-avgRR", 0),
        line("obj-plugin", 0, "obj-mLR", 0), line("obj-plugin", 1, "obj-mLR", 1), line("obj-mLR", 0, "obj-avgLR", 0),
        line("obj-plugin", 0, "obj-sum", 0), line("obj-plugin", 1, "obj-sum", 1),
        line("obj-sum", 0, "obj-half", 0), line("obj-half", 0, "obj-fb", 0),
        line("obj-metro", 0, "obj-tick", 0),
        line("obj-pack", 0, "obj-pmeter", 0),
        line("obj-pmeter", 0, "obj-node", 0),
    ]
    for k in range(BANDS):
        L.append(line("obj-fb", k, f"obj-avgB{k}", 0))
    for a in AVERAGES:
        L.append(line(a, 0, a.replace("obj-avg", "obj-sn"), 0))
        L.append(line("obj-route", 3, a, 0))  # "win": durata del blocco in campioni
    # Il trigger scatta da destra a sinistra: l'uscita 0 (msL, ingresso "caldo" del pack) per ultima.
    for j, src in enumerate(SOURCES):
        L.append(line("obj-tick", j, src, 0))
        L.append(line(src, 0, "obj-pack", j))
    return L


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
        box("obj-browser", "message", [460, 60, 140, 22], text="Open in Browser", inlets=2, outlets=1,
            textjustification=1, **presentation([8, 62, DEVICE_W - 16, 22])),
        box("obj-status", "comment", [300, 300, 200, 40], text="Starting...", inlets=1, outlets=0,
            fontsize=10.0, **presentation([8, 92, DEVICE_W - 16, 70])),

        # Apertura della finestra con la chat
        obj("obj-tb1", "t b b", [300, 100, 40, 22], inlets=1, outlets=2, outlettype=["bang", "bang"]),
        obj("obj-sopened", "s ---pa_opened", [360, 130, 100, 22], inlets=1, outlets=0),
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
        obj("obj-route", "route status kw1 kw2 win get_sr live pin", [460, 240, 320, 22], inlets=2, outlets=8),
        obj("obj-spin", "s ---pa_pin", [660, 270, 80, 22], inlets=1, outlets=0),
        obj("obj-prepend", "prepend set", [300, 270, 80, 22], inlets=2, outlets=1),
        obj("obj-send", "s ---pa_jweb", [760, 270, 90, 22], inlets=1, outlets=0),

        # Ponte nativo per il mixer (volume, pan, mandate, mute) con la Live API
        obj("obj-defer", "deferlow", [680, 300, 60, 22], inlets=1, outlets=1),
        obj("obj-v8", "v8 pa_live.js", [680, 330, 90, 22], inlets=1, outlets=1),
    ] + analysis_boxes()
    lines = [
        line("obj-plugin", 0, "obj-plugout", 0),
        line("obj-plugin", 1, "obj-plugout", 1),
        line("obj-open", 0, "obj-tb1", 0),
        line("obj-tb1", 1, "obj-openmsg", 0),
        line("obj-tb1", 0, "obj-sopened", 0),
        line("obj-openmsg", 0, "obj-pcontrol", 0),
        line("obj-pcontrol", 0, "obj-window", 0),
        line("obj-browser", 0, "obj-tb2", 0),
        line("obj-tb2", 0, "obj-obmsg", 0),
        line("obj-obmsg", 0, "obj-node", 0),
        line("obj-node", 0, "obj-route", 0),
        line("obj-route", 0, "obj-prepend", 0),
        line("obj-prepend", 0, "obj-status", 0),
        line("obj-route", 7, "obj-send", 0),
        line("obj-route", 6, "obj-spin", 0),
        line("obj-route", 5, "obj-defer", 0),
        line("obj-defer", 0, "obj-v8", 0),
        line("obj-v8", 0, "obj-node", 0),
    ] + analysis_lines()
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
