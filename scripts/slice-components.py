import os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

OUT_DIR = r"C:\Users\Shourya Upadhyay\.gemini\antigravity\scratch\circuit-lab-3d\public\art\components"
os.makedirs(OUT_DIR, exist_ok=True)

SHEETS = [
    (
        r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\sheet_01_arduino_1798316920301.jpg",
        [
            ("arduino-uno-r3", (0.0, 0.0, 0.5, 0.5)),
            ("arduino-nano", (0.5, 0.0, 1.0, 0.5)),
            ("arduino-mega-2560", (0.0, 0.5, 0.5, 1.0)),
            ("arduino-leonardo", (0.5, 0.5, 1.0, 1.0)),
        ],
    ),
    (
        r"C:\Users\Shourya Upadhyay\.gemini\antigravity\brain\0ce005f6-4f72-426c-a783-c0983209ecc8\sheet_05_sensors_actuators_1798316921053.jpg",
        [
            ("pir-hcsr501", (0.0, 0.0, 0.5, 0.5)),
            ("ldr-potentiometer", (0.5, 0.0, 1.0, 0.5)),
            ("sg90-servo", (0.0, 0.5, 0.5, 1.0)),
            ("l298n-motor-driver", (0.5, 0.5, 1.0, 1.0)),
        ],
    ),
]


def cutout_sand_bg(pil_img: Image.Image, dst_path: str):
    img = pil_img.convert("RGBA")
    arr = np.array(img, dtype=np.uint8)
    h, w, _ = arr.shape

    # Sample actual sand background color from the 4 corners of this quadrant
    corners = np.array([
        arr[4, 4, :3],
        arr[4, w - 5, :3],
        arr[h - 5, 4, :3],
        arr[h - 5, w - 5, :3],
    ], dtype=np.float32)
    bg_rgb = np.median(corners, axis=0)

    rgb = arr[:, :, :3].astype(np.float32)
    dist = np.sqrt(np.sum((rgb - bg_rgb) ** 2, axis=2))
    # Exterior sand pixels are close in RGB distance to the sampled sand background
    is_bg = dist < 24.0

    visited = np.zeros((h, w), dtype=np.bool_)
    q = deque()

    # Flood fill strictly from the outer boundary so interior white/sand PCB areas stay opaque!
    for x in range(w):
        if is_bg[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)
    # Feather just 1px around edges to kill sand fringe without losing thin legs/pins
    mask_img = Image.fromarray(alpha, mode="L")
    soft = np.array(mask_img.filter(ImageFilter.GaussianBlur(0.6)), dtype=np.uint8)
    arr[:, :, 3] = np.minimum(alpha, soft)

    out = Image.fromarray(arr, mode="RGBA")
    bbox = out.getbbox()
    if bbox:
        pad = 10
        out = out.crop((
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(w, bbox[2] + pad),
            min(h, bbox[3] + pad),
        ))

    if out.width > 760 or out.height > 760:
        out.thumbnail((760, 760), Image.Resampling.LANCZOS)

    out.save(dst_path, "PNG", optimize=True)
    print(f"[OK] {os.path.basename(dst_path)}: {out.width}x{out.height}")


for sheet_path, crops in SHEETS:
    sheet = Image.open(sheet_path)
    sw, sh = sheet.size
    for name, (x0, y0, x1, y1) in crops:
        quad = sheet.crop((int(x0 * sw), int(y0 * sh), int(x1 * sw), int(y1 * sh)))
        cutout_sand_bg(quad, os.path.join(OUT_DIR, f"{name}.png"))
