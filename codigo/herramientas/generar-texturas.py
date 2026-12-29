#!/usr/bin/env python3
"""Genera los mapas de src/motor3d/mapas. Recursos propios: no parten de fotos ni de archivos de terceros.
Requiere numpy y Pillow. Uso: python3 herramientas/generar-texturas.py [nombre ...]"""
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEST = Path(__file__).resolve().parent.parent / 'src/motor3d/mapas'
pedidos = set(sys.argv[1:])

def ruido(rng, alto, ancho, cy, cx, repetir=True):
    """Ruido de valor suave de cy × cx celdas; repite sin costura."""
    t = rng.random((cy, cx)) if repetir else rng.random((cy + 1, cx + 1))
    y = np.arange(alto) / alto * cy; x = np.arange(ancho) / ancho * cx
    i, j = y.astype(int), x.astype(int); fy, fx = y - i, x - j
    fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None, :]
    i1, j1 = ((i + 1) % cy, (j + 1) % cx) if repetir else (i + 1, j + 1)
    return (t[np.ix_(i, j)] * (1 - fx) + t[np.ix_(i, j1)] * fx) * (1 - fy) + (t[np.ix_(i1, j)] * (1 - fx) + t[np.ix_(i1, j1)] * fx) * fy

def fbm(rng, n, base, octavas=5, k=0.5):
    s = np.zeros((n, n)); a = 1.0; tot = 0
    for o in range(octavas):
        c = min(base * 2 ** o, n); s += a * ruido(rng, n, n, c, c); tot += a; a *= k
    return s / tot

def desenfocar(a, r):
    """Desenfoque que respeta la repetición."""
    n, m = a.shape; fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.fftfreq(m)[None, :]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (math.pi * r) ** 2 * (fx ** 2 + fy ** 2))))

def normal(h, fuerza_x, fuerza_y=None):
    fuerza_y = fuerza_y or fuerza_x
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * fuerza_x
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * fuerza_y  # la fila 0 de la imagen es v = 1
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([dx / l, dy / l, 1 / l], -1) * 0.5 + 0.5

def srgb(l): l = np.clip(l, 0, 1); return np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055)
def guardar(nombre, a, q=82, modo=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), modo) if isinstance(a, np.ndarray) else a
    im.save(DEST / f'{nombre}.webp', quality=q, method=6); print(nombre, im.size, round((DEST / f'{nombre}.webp').stat().st_size / 1024), 'KB')

MEDIA = 0.72  # valor medio (lineal) de los mapas de color: el material lo compensa para respetar el catálogo

def madera():
    """Lámina con 8 tablas distintas de 0,14 × 3 m. La veta sale de cortar un tronco virtual con anillos."""
    W, H, N = 1024, 2048, 8; w = W // N
    color = np.zeros((H, W, 3)); alt = np.zeros((H, W)); rug = np.zeros((H, W))
    for k in range(N):
        r = np.random.default_rng(100 + k)
        x = (np.arange(w) + 0.5) / w * 0.14; y = (np.arange(H) + 0.5) / H * 3.0; X, Y = np.meshgrid(x, y)
        # posición del corazón del tronco respecto de la cara de la tabla
        centro = r.uniform(-0.03, 0.17) if k % 3 else r.choice([-0.12, 0.27])
        prof = r.uniform(0.012, 0.075) * (1 if k % 3 else 0.6)
        onda = lambda f: ruido(r, H, 1, f, 1, False)[:, :1] - 0.5
        eje = centro + 0.035 * onda(3) + 0.008 * onda(11)
        hondo = prof + r.choice([-1, 1]) * r.uniform(0.012, 0.03) * (Y / 3 - 0.5) + 0.02 * onda(4) + 0.004 * onda(16)
        despl = 0.0035 * (ruido(r, H, w, 22, 3, False) - 0.5) + 0.0011 * (ruido(r, H, w, 90, 8, False) - 0.5)
        nudo = np.zeros_like(X); halo = np.zeros_like(X)
        for _ in range([0, 1, 0, 2, 0, 1, 0, 1][k]):
            nx, ny, nr = r.uniform(0.03, 0.11), r.uniform(0.3, 2.7), r.uniform(0.004, 0.0085)
            d = np.sqrt((X - nx) ** 2 + ((Y - ny) / 1.5) ** 2)
            despl += 0.017 * np.exp(-(d / (nr * 3.2)) ** 2); nudo = np.maximum(nudo, np.clip((nr - d) / 0.0016 + 0.5, 0, 1)); halo = np.maximum(halo, np.exp(-(d / (nr * 1.9)) ** 2))
        R = np.sqrt((X - eje) ** 2 + hondo ** 2) + despl
        paso = r.uniform(0.0042, 0.0066); fase = R / paso + 1.1 * (np.interp(R, np.linspace(0, 0.4, 40), r.random(40)) - 0.5)
        f = fase % 1
        tardia = np.clip(f / 0.82, 0, 1) ** 3.2 * np.clip((1 - f) / 0.09, 0, 1)            # madera tardía: borde neto
        intens = 0.55 + 0.45 * np.interp(np.floor(fase) % 61, np.arange(61), r.random(61))   # cada anillo pesa distinto
        fibra = 0.55 * ruido(r, H, w, 26, 64, False) + 0.45 * ruido(r, H, w, 70, 126, False)
        manchas = ruido(r, H, w, 5, 2, False) - 0.5
        poro = (ruido(r, H, w, 260, 120, False) > 0.86) * 0.5
        o = np.clip(0.62 * tardia * intens + 0.24 * (fibra - 0.4) + 0.16 * manchas + 0.10 * poro + 0.35 * halo, 0, 1.1)
        o = o * (1 - nudo) + nudo * (0.85 + 0.15 * np.sin(R * 5200))
        c = np.stack([1 - 0.50 * o, 1 - 0.66 * o, 1 - 0.76 * o], -1); c /= c.mean((0, 1))
        b = np.minimum(X, 0.14 - X); canto = np.clip(b / 0.004, 0, 1); canto = np.sqrt(1 - (1 - canto) ** 2)
        color[:, k * w:(k + 1) * w] = c * (0.86 + 0.14 * canto)[..., None]
        alt[:, k * w:(k + 1) * w] = 0.5 * tardia * intens + 0.5 * fibra - 0.4 * poro + 2.6 * canto - 0.6 * nudo
        rug[:, k * w:(k + 1) * w] = 0.86 - 0.16 * tardia * intens + 0.10 * (fibra - 0.5)
    color = color / color.mean((0, 1)) * MEDIA
    guardar('madera-color', srgb(color)[::-1], 80); guardar('madera-relieve', normal(alt[::-1], 0.55, 0.3), 82)
    guardar('madera-rugosidad', Image.fromarray((np.clip(rug[::-1], 0, 1) * 255).astype(np.uint8)).resize((512, 1024), Image.LANCZOS).convert('RGB'), 70)

def cesped():
    n = 1024; r = np.random.default_rng(7); im = Image.new('RGB', (n, n), (52, 60, 33)); al = Image.new('L', (n, n), 40); d, da = ImageDraw.Draw(im), ImageDraw.Draw(al)
    tono = fbm(np.random.default_rng(8), n, 5, 3)
    for i in range(26000):
        x, y = r.integers(0, n, 2); a = r.uniform(0, 2 * math.pi); l = r.uniform(9, 26); p = i / 26000; t = tono[y, x]; seco = r.random() < 0.10 + 0.22 * max(0, t - 0.5)
        base = np.array([128, 118, 74]) if seco else np.array([84, 100, 48]) + (t - 0.5) * np.array([46, 26, 18])
        c = tuple(int(v) for v in np.clip(base * (0.52 + 0.62 * p) * r.uniform(0.86, 1.14), 0, 255)); dx, dy = math.cos(a) * l, math.sin(a) * l
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if -30 < x + ox < n + 30 and -30 < y + oy < n + 30:
                    q = [(x + ox, y + oy), (x + ox + dx * 0.55 - dy * 0.06, y + oy + dy * 0.55 + dx * 0.06), (x + ox + dx, y + oy + dy)]; d.line(q, c, 2); da.line(q, int(70 + 170 * p), 2)
    guardar('cesped-color', im.filter(ImageFilter.GaussianBlur(0.5)), 74); guardar('cesped-relieve', normal(desenfocar(np.asarray(al) / 255.0, 0.8), 1.5), 72)

def grava():
    n = 1024; r = np.random.default_rng(5); im = np.full((n, n, 3), 0.30); h = np.zeros((n, n))
    yy, xx = np.mgrid[0:64, 0:64] - 32.0
    for i in range(9000):
        cx, cy = r.integers(0, n, 2); a, b = r.uniform(5, 15) * (0.75 if i > 4500 else 1), 0; b = a * r.uniform(0.6, 0.95); t = r.uniform(0, math.pi)
        u = xx * math.cos(t) + yy * math.sin(t); v = -xx * math.sin(t) + yy * math.cos(t); ang = np.arctan2(v, u)
        e = 1 - ((u / a) ** 2 + (v / b) ** 2) * (1 + 0.16 * np.sin(3 * ang + i) + 0.1 * np.sin(5 * ang + 2 * i)); m = e > 0
        ys, xs = (cy + yy[m].astype(int)) % n, (cx + xx[m].astype(int)) % n; dome = np.sqrt(e[m]); z = dome * a / 15 + 0.35 * i / 9000
        base = np.array([0.66, 0.62, 0.55]) * r.uniform(0.66, 1.16) * (1 + r.uniform(-0.05, 0.05, 3)); im[ys, xs] = base * (0.62 + 0.38 * dome)[:, None]; h[ys, xs] = z
    guardar('grava-color', im * (0.94 + 0.12 * fbm(r, n, 30, 4))[..., None], 72); guardar('grava-relieve', normal(desenfocar(h, 0.9), 2.4), 72)

def hoja(d, x, y, a, l, an, c, S):
    p = []; ca, sa = math.cos(a), math.sin(a)
    for k in range(17):
        t = k / 16; w = an * math.sin(math.pi * t ** 0.8) * (1 if k <= 16 else 0); p.append((t * l, w))
    p += [(q, -w) for q, w in reversed(p)]
    T = lambda q, w: ((x + q * ca - w * sa) * S, (y + q * sa + w * ca) * S)
    mitad = [T(q, w) for q, w in p[:17]] + [T(l, 0), T(0, 0)]
    d.polygon([T(q, w) for q, w in p], fill=c); d.polygon(mitad, fill=tuple(int(v * 0.84) for v in c[:3]) + (255,))
    d.line([T(0, 0), T(l * 0.95, 0)], fill=tuple(min(255, int(v * 1.22)) for v in c[:3]) + (255,), width=max(1, int(0.9 * S)))

def relleno(im):
    """Extiende el color bajo la transparencia para que los bordes no queden oscuros."""
    a = np.asarray(im).astype(float); rgb, al = a[..., :3], a[..., 3:] / 255; acc, w = rgb * al, al.copy()
    b = Image.fromarray((np.concatenate([acc, w * 255], -1)).astype(np.uint8)); out = rgb.copy(); falta = al[..., 0] < 0.98
    for rad in (3, 9, 27, 81):
        q = np.asarray(b.filter(ImageFilter.GaussianBlur(rad))).astype(float); m = falta & (q[..., 3] > 3); out[m] = q[..., :3][m] / (q[..., 3:][m] / 255); falta = falta & ~m
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')

def ramas():
    """Ramita con hojas para copas y arbustos."""
    n, S = 512, 3; r = np.random.default_rng(21); im = Image.new('RGBA', (n * S, n * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def tallo(x, y, a, l, g):
        p = [(x, y)]
        for _ in range(9): a += r.uniform(-0.13, 0.13); x += math.cos(a) * l / 9; y += math.sin(a) * l / 9; p.append((x, y))
        d.line([(q[0] * S, q[1] * S) for q in p], fill=(92, 78, 58, 255), width=int(g * S)); return p, a
    hojas = []
    p, a = tallo(256, 500, -math.pi / 2, 430, 4)
    for k in range(2, 10):
        for s in (-1, 1):
            if k < 9:
                q, b = tallo(*p[k], -math.pi / 2 + s * r.uniform(0.75, 1.25), r.uniform(110, 210) * (1.1 - k / 13), 2.2)
                hojas += [(*q[j], b + t * r.uniform(0.45, 1.05)) for j in range(1, 10) for t in (-1, 1) if r.random() < 0.9] + [(*q[-1], b)]
            hojas.append((*p[k], -math.pi / 2 + s * r.uniform(0.4, 0.9)))
    r.shuffle(hojas)
    for i, (x, y, a) in enumerate(hojas):
        f = 0.60 + 0.5 * i / len(hojas) + r.uniform(-0.08, 0.08); c = np.array([112, 124, 72]) * f + r.uniform(-7, 7) * np.array([1.6, 0.8, 0.2]); l = r.uniform(26, 42)
        x, y = np.clip(x, 40, n - 40), np.clip(y, 40, n - 20)
        hoja(d, x, y, a, l, l * r.uniform(0.17, 0.24), tuple(int(v) for v in np.clip(c, 0, 255)) + (255,), S)
    guardar('rama', relleno(im.resize((n, n), Image.LANCZOS)), 78)

def pastos():
    """Mata de gramínea vista de costado."""
    n, S = 512, 3; r = np.random.default_rng(33); im = Image.new('RGBA', (n * S, n * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); N = 150
    for i in range(N):
        x = 256 + r.normal(0, 34); incl = np.clip((x - 256) / 90 + r.normal(0, 0.34), -1.6, 1.6); h = r.uniform(190, 480) * (1 - 0.22 * abs(incl)); an = r.uniform(3, 6); q = i / N; seco = r.random() < 0.28
        base = np.array([176, 158, 108]) if seco else np.array([118, 126, 76]); izq, der = [], []
        for k in range(15):
            t = k / 14; px = np.clip(x + incl * 135 * t ** 1.9, 8, n - 8); py = n - 4 - h * (t - 0.16 * abs(incl) * t ** 3); w = an * (1 - t) ** 0.7 * 0.5 + 0.3; izq.append((px - w, py)); der.append((px + w, py))
        for k in range(14):
            c = np.clip(base * (0.42 + 0.4 * q + 0.42 * k / 14), 0, 255).astype(int); d.polygon([(a * S, b * S) for a, b in (izq[k], izq[k + 1], der[k + 1], der[k])], fill=tuple(int(v) for v in c) + (255,))
    guardar('pastos', relleno(im.resize((n, n), Image.LANCZOS)), 78)

def chapa():
    n = 512; r = np.random.default_rng(12); suave = fbm(r, n, 3, 2); fino = fbm(r, n, 60, 3)
    guardar('chapa-relieve', normal(7 * suave + 0.05 * fino, 1.0), 88)
    guardar('chapa-rugosidad', np.repeat((0.80 + 0.16 * (fbm(r, n, 6, 5) - 0.5) * 2 + 0.05 * (fino - 0.5))[..., None], 3, -1), 72)

def enchapado():
    """Chapa de madera sin juntas para muebles y puertas: 0,9 × 1,8 m, repite en ambos sentidos."""
    W, H = 512, 1024; r = np.random.default_rng(61); X = (np.arange(W) + 0.5)[None, :] / W
    warp = 0.030 * (ruido(r, H, W, 3, 4) - 0.5) + 0.010 * (ruido(r, H, W, 9, 12) - 0.5) + 0.0025 * (ruido(r, H, W, 30, 40) - 0.5)
    fase = (X + warp) * 34; peso = np.interp(np.floor(fase) % 34, np.arange(35), np.r_[(q := r.random(34)), q[0]])
    f = fase % 1; veta = np.clip(f / 0.8, 0, 1) ** 2.6 * np.clip((1 - f) / 0.12, 0, 1) * (0.35 + 0.65 * peso)
    fibra = 0.5 * ruido(r, H, W, 12, 256) + 0.5 * ruido(r, H, W, 40, 512); poro = (ruido(r, H, W, 180, 400) > 0.84) * 1.0
    o = 0.42 * veta + 0.30 * (fibra - 0.4) + 0.22 * (ruido(r, H, W, 2, 5) - 0.5) + 0.10 * poro
    c = np.stack([1 - 0.42 * o, 1 - 0.56 * o, 1 - 0.66 * o], -1); c = c / c.mean((0, 1)) * MEDIA
    guardar('enchapado-color', srgb(c), 74)

def medias():
    """Mitad de tamaño para la calidad Esencial: el celular no baja lo que después achicaría."""
    for n in ('madera-color', 'madera-relieve', 'madera-rugosidad', 'cesped-color', 'cesped-relieve', 'grava-color', 'grava-relieve'):
        im = Image.open(DEST / f'{n}.webp').convert('RGB'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS); d = DEST / 'medias' / f'{n}.webp'; d.parent.mkdir(exist_ok=True)
        im.save(d, quality=90 if 'relieve' in n else 80, method=6); print('medias', n, im.size, round(d.stat().st_size / 1024), 'KB')

for f in (enchapado, madera, cesped, grava, ramas, pastos, chapa, medias):
    if not pedidos or f.__name__ in pedidos: f()
