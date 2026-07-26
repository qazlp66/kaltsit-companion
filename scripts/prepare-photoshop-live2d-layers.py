from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import json

PROJECT = Path('D:/ai/kaltsit-companion')
OUT = PROJECT / 'assets/live2d/psd-work'
OUT.mkdir(parents=True, exist_ok=True)

SOURCES = [
    ('default', PROJECT / 'assets/live2d/source/front-master-v1-transparent.png'),
    ('swimsuit', PROJECT / 'assets/live2d/variants/05-swimsuit.png'),
    ('cheongsam', PROJECT / 'assets/live2d/variants/06-cheongsam.png'),
]


def polygon_mask(size, points):
    mask = Image.new('L', size, 0)
    draw = ImageDraw.Draw(mask)
    w, h = size
    draw.polygon([(round(x * w), round(y * h)) for x, y in points], fill=255)
    return np.array(mask) > 0


def ellipse_mask(size, box):
    mask = Image.new('L', size, 0)
    draw = ImageDraw.Draw(mask)
    w, h = size
    draw.ellipse((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)), fill=255)
    return np.array(mask) > 0


def rect_mask(size, box):
    mask = Image.new('L', size, 0)
    draw = ImageDraw.Draw(mask)
    w, h = size
    draw.rectangle((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)), fill=255)
    return np.array(mask) > 0


def save_partition(source_name, source_path):
    rgba = np.array(Image.open(source_path).convert('RGBA'))
    h, w = rgba.shape[:2]
    subject = rgba[:, :, 3] > 0
    rgb = rgba[:, :, :3]

    # High-priority small facial and accent parts first; remaining pixels are partitioned by body region.
    candidates = [
        ('Eye_L', rect_mask((w, h), (0.33, 0.135, 0.48, 0.205))),
        ('Eye_R', rect_mask((w, h), (0.52, 0.135, 0.67, 0.205))),
        ('Brow_L', rect_mask((w, h), (0.32, 0.105, 0.48, 0.15))),
        ('Brow_R', rect_mask((w, h), (0.52, 0.105, 0.68, 0.15))),
        ('Mouth', rect_mask((w, h), (0.42, 0.205, 0.58, 0.265))),
        ('Ear_L', polygon_mask((w, h), [(0.08,0.0),(0.39,0.0),(0.36,0.16),(0.18,0.20)])),
        ('Ear_R', polygon_mask((w, h), [(0.61,0.0),(0.92,0.0),(0.82,0.20),(0.64,0.16)])),
        ('Face_Base', ellipse_mask((w, h), (0.27, 0.055, 0.73, 0.31))),
        ('Hair_Front', polygon_mask((w, h), [(0.20,0.0),(0.80,0.0),(0.76,0.21),(0.66,0.28),(0.57,0.16),(0.49,0.26),(0.39,0.16),(0.29,0.28),(0.20,0.20)])),
        ('Hair_Back', rect_mask((w, h), (0.12, 0.0, 0.88, 0.36))),
        ('Neck', rect_mask((w, h), (0.39, 0.25, 0.61, 0.38))),
        ('Hand_L', ellipse_mask((w, h), (0.02, 0.44, 0.30, 0.64))),
        ('Hand_R', ellipse_mask((w, h), (0.70, 0.44, 0.98, 0.64))),
        ('Arm_L', polygon_mask((w, h), [(0.08,0.30),(0.37,0.30),(0.31,0.67),(0.02,0.65)])),
        ('Arm_R', polygon_mask((w, h), [(0.63,0.30),(0.92,0.30),(0.98,0.65),(0.69,0.67)])),
        ('Shoe_L', rect_mask((w, h), (0.18, 0.90, 0.49, 1.0))),
        ('Shoe_R', rect_mask((w, h), (0.51, 0.90, 0.82, 1.0))),
        ('Leg_L', polygon_mask((w, h), [(0.18,0.66),(0.51,0.66),(0.49,0.95),(0.15,0.98)])),
        ('Leg_R', polygon_mask((w, h), [(0.49,0.66),(0.82,0.66),(0.85,0.98),(0.51,0.95)])),
        ('Skirt_Lower', rect_mask((w, h), (0.10, 0.53, 0.90, 0.78))),
        ('Torso_Costume', polygon_mask((w, h), [(0.22,0.27),(0.78,0.27),(0.86,0.62),(0.14,0.62)])),
    ]

    # Isolate distinctive green accents as an independent toggleable layer.
    green = (rgb[:, :, 1] > rgb[:, :, 0] * 1.10) & (rgb[:, :, 1] > rgb[:, :, 2] * 1.05) & (rgb[:, :, 1] > 80)
    candidates.insert(0, ('Accent_Green', green))

    remaining = subject.copy()
    layers = []
    for name, candidate in candidates:
        mask = candidate & remaining
        if mask.sum() < 8:
            continue
        remaining[mask] = False
        layer = np.zeros_like(rgba)
        layer[mask] = rgba[mask]
        layers.append((name, layer, int(mask.sum())))

    # Preserve every source pixel exactly; anything not semantically captured remains editable.
    remainder = np.zeros_like(rgba)
    remainder[remaining] = rgba[remaining]
    layers.append(('Body_Remainder', remainder, int(remaining.sum())))

    out_dir = OUT / source_name
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob('*.png'):
        old.unlink()
    manifest = []
    # Bottom-to-top order. Photoshop importer will preserve this list order.
    for index, (name, layer, pixels) in enumerate(reversed(layers), 1):
        path = out_dir / f'{index:02d}_{name}.png'
        Image.fromarray(layer, 'RGBA').save(path, optimize=True)
        manifest.append({'name': name, 'file': path.as_posix(), 'pixels': pixels})

    # Full composite reference is hidden by default in Photoshop.
    ref_path = out_dir / '00_REFERENCE.png'
    Image.fromarray(rgba, 'RGBA').save(ref_path, optimize=True)
    spec = {
        'id': source_name,
        'source': source_path.as_posix(),
        'width': w,
        'height': h,
        'reference': ref_path.as_posix(),
        'layers': manifest,
        'compositeExact': True,
        'hiddenAreasPainted': False,
        'status': 'real-pixel-cut-draft-needs-manual-mask-refinement-and-hidden-area-paint'
    }
    (out_dir / 'layers.json').write_text(json.dumps(spec, ensure_ascii=False, indent=2), encoding='utf-8')
    print(source_name, w, h, 'layers', len(manifest), 'subject pixels', int(subject.sum()), 'partition pixels', sum(x['pixels'] for x in manifest))


for name, source in SOURCES:
    save_partition(name, source)
