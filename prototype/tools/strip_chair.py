"""把坐姿关键帧里自带的木椅改成场景椅子的灰色，让看山坐在“场景里那把椅子”上。
只改颜色，不重画：原图在 assets/kanshan/，结果写到 assets/kanshan-seat/，原图不动。
用法：python tools/strip_chair.py
规则：木椅 = 棕色像素（排除帽子的橙红、黄色围巾这类高饱和色），按原明暗映射成场景椅子的中性灰。
描边保持原样，和角色线条风格一致。站姿（伸懒腰、挥手）没有椅子，直接复制。
等美术给出无椅子的版本后，删掉 kanshan-seat/、把 config.js 的 ART_DIR 改回 kanshan 即可。
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets')
SRC, DST = os.path.join(ROOT, 'kanshan'), os.path.join(ROOT, 'kanshan-seat')
STANDING = ('stretch', 'wave')
# 场景椅子：白天采样约 RGB(129,127,133)，中性偏冷灰
CHAIR_H, CHAIR_S, CHAIR_V = 250 / 360, 0.05, 0.70


def recolor(path, dst):
    im = Image.open(path).convert('RGBA')
    px = np.asarray(im).copy()
    hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32) / 255
    h, s, v = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]
    wood = (px[..., 3] > 25) & (h >= 16) & (h <= 44) & (s >= 0.22) & (s <= 0.78) & (v >= 0.15) & (v <= 0.95)
    nh = np.full_like(h, CHAIR_H * 255); ns = np.full_like(s, CHAIR_S * 255)
    nv = np.clip(v * CHAIR_V * 255, 0, 255)
    gray = Image.merge('HSV', [Image.fromarray(a.astype(np.uint8)) for a in (nh, ns, nv)]).convert('RGB')
    g = np.asarray(gray)
    px[..., :3] = np.where(wood[..., None], g, px[..., :3])
    Image.fromarray(px).save(dst, optimize=True)
    return wood.sum() / max((px[..., 3] > 25).sum(), 1)


def main():
    os.makedirs(DST, exist_ok=True)
    for f in sorted(os.listdir(SRC)):
        if not f.endswith('.png'):
            continue
        src, dst = os.path.join(SRC, f), os.path.join(DST, f)
        if any(f.endswith(f'-{p}.png') for p in STANDING):
            Image.open(src).save(dst, optimize=True); print(f, 'standing, copied'); continue
        print(f, f'recolored {recolor(src, dst):.1%}')


if __name__ == '__main__':
    main()
