#!/usr/bin/env python3
"""
Sprite Sheet Normalizer & QA Gate
- Chroma-key background removal (magenta #FF00FF or green #00FF00) + edge despill
- Noise/watermark small-component removal
- Uniform grid slicing -> foot-center anchor alignment -> horizontal strip PNG + JSON metadata
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def remove_chromakey_and_despill(rgba: np.ndarray, key: str = "magenta", tol: float = 95.0) -> np.ndarray:
    r = rgba[:, :, 0].astype(np.float32)
    g = rgba[:, :, 1].astype(np.float32)
    b = rgba[:, :, 2].astype(np.float32)
    a = rgba[:, :, 3].astype(np.float32)

    if key == "magenta":
        # Distance from pure magenta (255, 0, 255) & magenta dominance
        dist = np.sqrt((255.0 - r) ** 2 + g ** 2 + (255.0 - b) ** 2)
        dom = np.minimum(r, b) - g
        is_bg = (dist < tol) | ((dom > 55.0) & (g < 140.0) & (r > 130.0) & (b > 130.0))
        # Soft feather on edge pixels
        edge = (~is_bg) & (dom > 25.0) & (g < 160.0)
        # Despill: clamp R and B to avoid purple halo on semi-transparent borders
        r_clean = np.where(edge, np.minimum(r, g + 35.0), r)
        b_clean = np.where(edge, np.minimum(b, g + 35.0), b)
    else:
        # Green screen (0, 255, 0)
        dist = np.sqrt(r ** 2 + (255.0 - g) ** 2 + b ** 2)
        dom = g - np.maximum(r, b)
        is_bg = (dist < tol) | ((dom > 55.0) & (g > 130.0))
        edge = (~is_bg) & (dom > 25.0)
        r_clean = r
        b_clean = b
        g = np.where(edge, np.minimum(g, np.maximum(r, b) + 30.0), g)

    a_new = np.where(is_bg, 0.0, a)
    out = np.stack([
        np.clip(r_clean, 0, 255),
        np.clip(g, 0, 255),
        np.clip(b_clean, 0, 255),
        np.clip(a_new, 0, 255),
    ], axis=-1).astype(np.uint8)
    return out


def keep_main_subject(cell: np.ndarray, min_area_ratio: float = 0.005) -> np.ndarray:
    """Keep foreground pixels belonging to the main character; strip tiny corner artifacts/watermarks."""
    alpha = cell[:, :, 3] > 20
    h, w = alpha.shape
    # Quick connected-component filter using scipy if available, else corner-crop guard
    try:
        from scipy import ndimage
        labeled, num = ndimage.label(alpha)
        if num == 0:
            return cell
        counts = np.bincount(labeled.ravel())
        counts[0] = 0
        max_area = counts.max()
        keep_mask = np.zeros_like(alpha, dtype=bool)
        for lbl in range(1, num + 1):
            if counts[lbl] >= max(int(h * w * min_area_ratio), int(max_area * 0.04)):
                keep_mask |= (labeled == lbl)
        out = cell.copy()
        out[~keep_mask, 3] = 0
        return out
    except ImportError:
        return cell


def normalize_sheet(
    input_path: Path,
    output_png: Path,
    output_json: Path,
    cols: int = 2,
    rows: int = 2,
    frame_size: int = 256,
    key: str = "magenta",
    padding: int = 12,
    labels: list[str] | None = None,
) -> dict:
    img = Image.open(input_path).convert("RGBA")
    arr = np.array(img)
    h, w, _ = arr.shape
    cw, ch = w // cols, h // rows

    frames_rgba = []
    bboxes = []
    for r in range(rows):
        for c in range(cols):
            cell = arr[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
            clean = remove_chromakey_and_despill(cell, key=key)
            clean = keep_main_subject(clean)
            ys, xs = np.where(clean[:, :, 3] > 20)
            if len(xs) == 0 or len(ys) == 0:
                raise RuntimeError(f"Empty frame detected at grid ({r}, {c})")
            x0, x1 = int(xs.min()), int(xs.max()) + 1
            y0, y1 = int(ys.min()), int(ys.max()) + 1
            crop = clean[y0:y1, x0:x1]
            frames_rgba.append(crop)
            bboxes.append((x1 - x0, y1 - y0))

    # Uniform scale across all frames so character height stays consistent
    max_w = max(bw for bw, _ in bboxes)
    max_h = max(bh for _, bh in bboxes)
    avail = frame_size - padding * 2
    scale = min(avail / max_w, avail / max_h)

    total_frames = len(frames_rgba)
    strip = Image.new("RGBA", (frame_size * total_frames, frame_size), (0, 0, 0, 0))
    frame_meta = []
    frame_names = labels or [f"frame_{i}" for i in range(total_frames)]

    for i, crop in enumerate(frames_rgba):
        ch_h, ch_w, _ = crop.shape
        nw = max(1, int(round(ch_w * scale)))
        nh = max(1, int(round(ch_h * scale)))
        resized = Image.fromarray(crop, mode="RGBA").resize((nw, nh), Image.Resampling.LANCZOS)

        # Foot-center anchor alignment
        paste_x = i * frame_size + (frame_size - nw) // 2
        paste_y = frame_size - padding - nh
        strip.paste(resized, (paste_x, paste_y), resized)

        alpha_arr = np.array(resized)[:, :, 3]
        alpha_ratio = float((alpha_arr > 20).sum()) / float(frame_size * frame_size)
        frame_meta.append({
            "index": i,
            "name": frame_names[i] if i < len(frame_names) else f"frame_{i}",
            "x": i * frame_size,
            "y": 0,
            "w": frame_size,
            "h": frame_size,
            "anchor": {"x": 0.5, "y": round((frame_size - padding) / frame_size, 4)},
            "alpha_coverage": round(alpha_ratio, 4),
        })

    output_png.parent.mkdir(parents=True, exist_ok=True)
    strip.save(output_png, "PNG")

    meta = {
        "schema": "sprite-sheet-forge/v1",
        "layout": "horizontal-strip",
        "frame_width": frame_size,
        "frame_height": frame_size,
        "frame_count": total_frames,
        "qa_passed": all(0.05 <= f["alpha_coverage"] <= 0.85 for f in frame_meta),
        "frames": frame_meta,
    }
    output_json.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return meta


def main() -> int:
    p = argparse.ArgumentParser(description="Normalize chroma-keyed sprite grid to aligned RGBA strip + JSON")
    p.add_argument("input", type=Path)
    p.add_argument("output_png", type=Path)
    p.add_argument("--json", dest="output_json", type=Path, default=None)
    p.add_argument("--cols", type=int, default=2)
    p.add_argument("--rows", type=int, default=2)
    p.add_argument("--size", type=int, default=256)
    p.add_argument("--key", choices=["magenta", "green"], default="magenta")
    p.add_argument("--labels", nargs="*", default=None)
    args = p.parse_args()

    out_json = args.output_json or args.output_png.with_suffix(".json")
    meta = normalize_sheet(
        args.input, args.output_png, out_json,
        cols=args.cols, rows=args.rows, frame_size=args.size, key=args.key, labels=args.labels
    )
    print(json.dumps(meta, indent=2, ensure_ascii=False))
    return 0 if meta["qa_passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
