#!/usr/bin/env python3
"""Prépare les visuels du carrousel 3D « Ce que je propose ».

Entrées  : design/carousel/config.json + design/carousel/dossiers/*.png (fond transparent)
Sorties  : src/assets/carousel/<slug>-dossier.webp   façade du dossier (fond comblé, sans liseré)
           src/assets/carousel/<slug>-apercu-<n>.webp fiches d'aperçu (cadre crème, coins arrondis)
           src/content/carousel.json                 contour, couleur de tranche, proportions

Usage : python3 scripts/carousel/prepare.py   (dépendances : pip install pillow opencv-python-headless)
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((ROOT / "design/carousel/config.json").read_text())
SRC = ROOT / "design/carousel/dossiers"
OUT = ROOT / "src/assets/carousel"
OUT.mkdir(parents=True, exist_ok=True)

# Règle de voisinage : jamais deux dossiers « classique », « jaune » ou « bleu » côte à côte (la roue boucle).
items = CFG["items"]
for i, it in enumerate(items):
    nxt = items[(i + 1) % len(items)]
    for tag in ("classique", "jaune", "bleu"):
        if tag in it["tags"] and tag in nxt["tags"]:
            raise SystemExit(f"Ordre invalide : deux dossiers « {tag} » voisins ({it['folder']} / {nxt['folder']})")


def key(it):
    return it["slug"] or f"service-{it['service']}"


def folder(it):
    im = Image.open(SRC / it["folder"]).convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 100 else 0).getbbox())
    if it.get("tint") == "nebula":  # dossier provisoire : teinte vers le bleu Nebula, nuances conservées
        a = np.asarray(im).copy()
        hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2HSV).astype(np.int16)
        hsv[..., 0] = 89
        hsv[..., 1] = (hsv[..., 1] * 0.55).astype(np.int16)
        a[..., :3] = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)
        im = Image.fromarray(a, "RGBA")
    w = 1024  # assez pour un dossier central net sur écran Retina
    h = round(im.height * w / im.width)
    a = np.asarray(im.resize((w, h), Image.LANCZOS))
    mask = (a[..., 3] > 128).astype(np.uint8) * 255
    # contour extérieur (forme découpée en 3D)
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = cv2.approxPolyDP(max(cs, key=cv2.contourArea), 1.9, True)[:, 0, :]
    pts = [[round(x / w, 4), round(1 - y / h, 4)] for x, y in c]
    # couleur de tranche : bande intérieure le long du bord, assombrie
    band = (mask > 0) & (cv2.erode(mask, np.ones((15, 15), np.uint8)) == 0)
    side = a[..., :3][band].mean(axis=0) * 0.82
    if "bleu" in it["tags"] and "motif" in it["tags"]:
        side = np.array([168, 205, 224])  # les rayures blanches donnent un gris : on force un bleu
    # fond comblé par les couleurs voisines (pas de liseré sombre sur la 3D)
    holes = (a[..., 3] < 200).astype(np.uint8) * 255
    rgb = cv2.inpaint(np.ascontiguousarray(a[..., :3]), holes, 5, cv2.INPAINT_TELEA)
    Image.fromarray(rgb).save(OUT / f"{key(it)}-dossier.webp", quality=92, method=6)
    return {"aspect": round(h / w, 4), "pts": pts, "side": "#%02x%02x%02x" % tuple(int(v) for v in side)}


def preview(path, dest):
    cw, ch, pad, r = 600, 800, 28, 44
    im = Image.open(ROOT / path).convert("RGBA")
    bg = Image.new("RGBA", im.size, (252, 253, 246, 255))
    bg.alpha_composite(im)
    im = bg.convert("RGB")
    iw, ih = cw - 2 * pad, ch - 2 * pad
    if path.endswith(".png") and im.width > im.height * 1.2:  # logo large : contenu entier
        inner = Image.new("RGB", (iw, ih), (252, 253, 246))
        t = ImageOps.contain(im, (iw - 40, ih - 40))
        inner.paste(t, ((iw - t.width) // 2, (ih - t.height) // 2))
    else:  # photo / affiche : recadrée
        inner = ImageOps.fit(im, (iw, ih), Image.LANCZOS, centering=(0.5, 0.35))
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle((0, 0, cw - 1, ch - 1), r, fill=(252, 253, 246, 255), outline=(70, 46, 35, 60), width=4)
    m = Image.new("L", (iw, ih), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, iw - 1, ih - 1), 24, fill=255)
    card.paste(inner, (pad, pad), m)
    card.save(dest, quality=88, method=6)


out = []
for it in items:
    k = key(it)
    entry = {"service": it["service"], "slug": it["slug"], "key": k, **folder(it)}
    for n, p in enumerate(it["previews"], 1):
        preview(p, OUT / f"{k}-apercu-{n}.webp")
    entry["previews"] = len(it["previews"])
    out.append(entry)
    print(f"{k:24} {len(entry['pts']):3} pts  tranche {entry['side']}")

(ROOT / "src/content/carousel.json").write_text(
    json.dumps({"frontTop": CFG["front_top"], "items": out}, ensure_ascii=False, indent=1) + "\n"
)
print("OK : src/content/carousel.json")
