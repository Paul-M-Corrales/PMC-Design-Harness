# OCR of video frames with RapidOCR (optional).
import ctypes
import json
import os
import sys
import time

inicio = time.time()
import math

import cv2
import numpy as np
from PIL import Image
from rapidocr import RapidOCR

def memoria_pico_mb():
    if os.name != "nt":
        import resource
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)

    class PMC(ctypes.Structure):
        _fields_ = [("cb", ctypes.c_ulong), ("fallos", ctypes.c_ulong)] + [(n, ctypes.c_size_t) for n in (
            "PeakWorkingSetSize", "WorkingSetSize", "a", "b", "c", "d", "e", "f")]

    pmc = PMC()
    pmc.cb = ctypes.sizeof(pmc)
    ctypes.windll.kernel32.GetCurrentProcess.restype = ctypes.c_void_p
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
    ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.windll.kernel32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb)
    return round(pmc.PeakWorkingSetSize / 1048576)

def luminancia(rgb):
    """Luminancia relativa WCAG de píxeles RGB (N,3)."""
    c = rgb.astype(float) / 255
    lin = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[:, 0] + 0.7152 * lin[:, 1] + 0.0722 * lin[:, 2]

def razon_contraste(rgb, x0, y0, x1, y1, tinta):
    """Razón WCAG entre la mediana de luminancia de la tinta y la del fondo de la caja (None si no hay de dónde medir).
    La usa el adaptador para ser TAN ciego como el OCR de Windows ante texto invisible."""
    rec = rgb[y0:y1, x0:x1].reshape(-1, 3)
    m = tinta.reshape(-1)
    if m.sum() < 8 or (~m).sum() < 8:
        return None
    a, b = float(np.median(luminancia(rec[m]))), float(np.median(luminancia(rec[~m])))
    return round((max(a, b) + 0.05) / (min(a, b) + 0.05), 2)

def alto_en_su_marco(gris, caja):
    """Alto de la tinta del renglón medido en SU PROPIO marco: se endereza el recorte según la inclinación de la caja y se ajusta a la tinta.
    Un renglón girado (p. ej. un título que entra rotando) tiene una caja alineada a los ejes más alta que su letra y eso partía el seguimiento de bloques. Con inclinación < 0,5° devuelve None y vale la medida de siempre."""
    p = caja.astype(np.float32)
    ang = math.degrees(math.atan2(float(p[1][1] - p[0][1]), float(p[1][0] - p[0][0])))
    if abs(ang) < 0.5:
        return None
    alto, ancho = gris.shape
    c = p.mean(axis=0)
    m = cv2.getRotationMatrix2D((float(c[0]), float(c[1])), ang, 1.0)
    rot = cv2.warpAffine(gris, m, (ancho, alto), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    q = cv2.transform(p[None, :, :], m)[0]
    x0, y0 = max(0, int(q[:, 0].min())), max(0, int(q[:, 1].min()))
    x1, y1 = min(ancho, int(math.ceil(q[:, 0].max()))), min(alto, int(math.ceil(q[:, 1].max())))
    if x1 - x0 < 4 or y1 - y0 < 4:
        return None
    _, b0, _, b1, _ = ajustar(rot, x0, y0, x1, y1)
    return b1 - b0

def ajustar(gris, x0, y0, x1, y1, rgb=None):
    """Recorta la caja a las filas y columnas con tinta (separación de Otsu entre texto y fondo)."""
    rec = gris[y0:y1, x0:x1]
    if rec.size < 16 or int(rec.max()) - int(rec.min()) < 8:
        return x0, y0, x1, y1, None
    hist = np.bincount(rec.ravel(), minlength=256).astype(float)
    peso = np.cumsum(hist)
    suma = np.cumsum(hist * np.arange(256))
    total, media = peso[-1], suma[-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        entre = (media * peso - suma * total) ** 2 / (peso * (total - peso))
    corte = int(np.nanargmax(entre))
    claro = rec > corte
    borde = np.concatenate([claro[0], claro[-1], claro[:, 0], claro[:, -1]])
    tinta = claro if borde.mean() < 0.5 else ~claro  # el fondo es lo que domina el borde de la caja
    filas = np.where(tinta.sum(axis=1) >= 2)[0]
    cols = np.where(tinta.sum(axis=0) >= 1)[0]
    if filas.size < 4 or cols.size < 2:
        return x0, y0, x1, y1, None
    ratio = razon_contraste(rgb, x0, y0, x1, y1, tinta) if rgb is not None else None
    return x0 + int(cols[0]), y0 + int(filas[0]), x0 + int(cols[-1]) + 1, y0 + int(filas[-1]) + 1, ratio

def main(carpeta, salida):
    motor = RapidOCR(params={"Global.log_level": "error"})
    ajustadas, crudas = [], []
    for nombre in sorted(f for f in os.listdir(carpeta) if f.endswith(".png")):
        ruta = os.path.join(carpeta, nombre)
        res = motor(ruta)
        img = Image.open(ruta)
        rgb = np.asarray(img.convert("RGB"))
        gris = np.asarray(img.convert("L"))
        alto, ancho = gris.shape
        la, lc = [], []
        cajas = res.boxes if res.boxes is not None else []
        for caja, texto in zip(cajas, res.txts or []):
            x0, y0 = max(0, int(caja[:, 0].min())), max(0, int(caja[:, 1].min()))
            x1, y1 = min(ancho, int(np.ceil(caja[:, 0].max()))), min(alto, int(np.ceil(caja[:, 1].max())))
            lc.append({"text": texto, "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0})
            a0, b0, a1, b1, ratio = ajustar(gris, x0, y0, x1, y1, rgb)
            h = b1 - b0
            h_marco = alto_en_su_marco(gris, caja)
            if h_marco is not None and h_marco < h:
                centro = (b0 + b1) / 2
                b0, h = int(round(centro - h_marco / 2)), h_marco
            la.append({"text": texto, "x": a0, "y": b0, "w": a1 - a0, "h": h, "contraste": ratio})
        ajustadas.append({"file": nombre, "lines": la})
        crudas.append({"file": nombre, "lines": lc})
    for ruta, datos in ((salida, ajustadas), (salida + ".crudo.json", crudas)):
        with open(ruta, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False)
    t = os.times()
    with open(salida + ".medidas.json", "w", encoding="utf-8") as f:
        json.dump({"ram_pico_mb": memoria_pico_mb(), "cpu_s": round(t.user + t.system, 1), "segundos": round(time.time() - inicio, 1), "nucleos": os.cpu_count()}, f)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
