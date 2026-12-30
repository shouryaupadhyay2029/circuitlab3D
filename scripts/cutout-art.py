import os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

ART_DIR = r"C:\Users\Shourya Upadhyay\.gemini\antigravity\scratch\circuit-lab-3d\public\art"
os.makedirs(ART_DIR, exist_ok=True)

SOURCES = [
    ("uno", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\raw_uno_v2_1798313417020.jpg", False),
    ("ledjelly", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\raw_ledjelly_1798313388075.jpg", False),
    ("breadpod", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\vintage_breadboard_engraving_v2_1798314340084.jpg", False),
    ("coil", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\qfp_microchip_engraving_1798314313071.jpg", False),
    ("probes", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\raw_probes_1798313389572.jpg", False),
    ("sensorbot", r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\raw_sensorbot_1798313397275.jpg", True),
]

def remove_exterior_white(src_path: str, dst_path: str, flip_x: bool):
    img = Image.open(src_path).convert("RGBA")
    if flip_x:
        img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    arr = np.array(img, dtype=np.uint8)
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    # Include very pale exterior icy-cyan outer glow halos (outside closed dark contours) in exterior background flood
    is_white_bg = (min_c >= 232) & ((max_c - min_c) <= 18)
    is_pale_cyan_halo = (b >= 225) & (g >= 222) & (r >= 200) & (b > r + 4)
    is_bg_candidate = is_white_bg | is_pale_cyan_halo

    visited = np.zeros((h, w), dtype=np.bool_)
    q = deque()

    for x in range(w):
        if is_bg_candidate[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_candidate[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_candidate[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_candidate[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    pure_white = (min_c >= 248) & ((max_c - min_c) <= 8)
    ys, xs = np.where(pure_white & (~visited))
    for y, x in zip(ys[::4], xs[::4]):
        if not visited[y, x]:
            visited[y, x] = True
            q.append((int(y), int(x)))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_candidate[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Restore soft translucent optical glow where pale cyan halo touched exterior!
    glow_px = visited & is_pale_cyan_halo
    cyan_strength = np.clip((b - r).astype(np.float32) * 3.2, 0, 145).astype(np.uint8)
    alpha[glow_px] = cyan_strength[glow_px]
    arr[glow_px, 0] = 165
    arr[glow_px, 1] = 224
    arr[glow_px, 2] = 240

    # Smooth edge anti-aliasing on solid contours (without erasing soft cyan glow)
    solid_mask = Image.fromarray(np.where(visited, 0, 255).astype(np.uint8), mode="L")
    eroded = solid_mask.filter(ImageFilter.MinFilter(3))
    soft_solid = np.array(eroded.filter(ImageFilter.GaussianBlur(0.8)), dtype=np.uint8)
    alpha_arr = np.where(glow_px, alpha, np.minimum(alpha, soft_solid))

    arr[:, :, 3] = alpha_arr
    out = Image.fromarray(arr, mode="RGBA")

    bbox = out.getbbox()
    if bbox:
        pad = 12
        out = out.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))

    if out.width > 1024 or out.height > 1024:
        out.thumbnail((1024, 1024), Image.Resampling.LANCZOS)

    out.save(dst_path, "PNG", optimize=True)
    print(f"[OK] {os.path.basename(dst_path)}: {out.width}x{out.height}")

for name, src, flip in SOURCES:
    remove_exterior_white(src, os.path.join(ART_DIR, f"{name}.png"), flip)
