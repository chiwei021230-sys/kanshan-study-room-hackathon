#!/usr/bin/env python3
"""
Surgical pixel-level fix for Kanshan Study Room v2 layered assets:
1. Exact wood desk top/bottom occlusion boundaries (desk-day.png / desk-night.png)
   - Eliminates the 3-8px sky/chair-post strip on top of Kanshan's belly
   - Eliminates the 5-11px chair-cushion wedge slicing Kanshan's right leg
2. Clean all 8 pose-*-body.png (and kanshan-body-noeye.png):
   - Extend torso bottom behind desk top edge (zero hairline gap)
   - Strip all under-desk dashed chair noise & chair cushion crescent
   - Extend both black legs cleanly up behind desk underside (zero gap)
3. Clean pose-*-front.png:
   - Strip stray blue scarf / belly / dark wood chunks above the desk top edge
   - In pose-drink-front.png, keep mug + paws + forearm cleanly while removing blue scarf
4. Fix empty-saucer-day.png / empty-saucer-night.png:
   - Remove oversized scarf rectangle above desk; cleanly cover mug + mug handle
5. Eliminate ALL blue scarf bleed across all 3 non-base outfits (hat, scholar, traveler):
   - Clean stray floating artifacts in outfit-{hat,scholar,traveler}.png
   - Generate per-pose outfit-{outfit}-{pose}.png (recolored scarf underlayer + accessory overlay)
   - Generate per-outfit pose-wave-front-{outfit}.png and pose-doze-front-{outfit}.png
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROTO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V2_DIR = os.path.join(PROTO_DIR, 'assets/v2')
LAYERS_DIR = os.path.join(V2_DIR, 'layers')
BACKUP_DIR = os.path.join(V2_DIR, 'layers_backup')
RAW_DIR = os.path.join(V2_DIR, 'raw')

W, H = 2047, 1152


def load_backup(name):
    p = os.path.join(BACKUP_DIR, name)
    if not os.path.exists(p):
        p = os.path.join(LAYERS_DIR, name)
    return np.array(Image.open(p).convert('RGBA'))


def save_layer(name, arr):
    Image.fromarray(arr, 'RGBA').save(os.path.join(LAYERS_DIR, name), optimize=True)


def y_top_true(x):
    """Exact wood desk back top rim in Kanshan zone (verified sub-pixel on day & night)."""
    return 564.0 + (642.0 - 564.0) * (x - 777.0) / (1210.0 - 777.0)


def y_bot_true(x):
    """Exact wood desk front underside rim in Kanshan zone (verified sub-pixel on day & night)."""
    return 791.0 + (875.0 - 791.0) * (x - 880.0) / (1200.0 - 880.0)


def connected_components(mask):
    """Fast 8-connected components on a small 2D boolean array. Returns list of (area, coords_list)."""
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=bool)
    comps = []
    ys, xs = np.where(mask)
    for y0, x0 in zip(ys, xs):
        if visited[y0, x0]:
            continue
        q = deque([(y0, x0)])
        visited[y0, x0] = True
        pts = []
        while q:
            cy, cx = q.popleft()
            pts.append((cy, cx))
            for dy in (-1, 0, 1):
                ny = cy + dy
                if ny < 0 or ny >= h:
                    continue
                for dx in (-1, 0, 1):
                    nx = cx + dx
                    if 0 <= nx < w and not visited[ny, nx] and mask[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
        comps.append(pts)
    comps.sort(key=len, reverse=True)
    return comps


def dilate_mask(mask, radius=1):
    im = Image.fromarray((mask.astype(np.uint8) * 255), 'L')
    for _ in range(radius):
        im = im.filter(ImageFilter.MaxFilter(3))
    return np.array(im) > 127


def fix_desks():
    print('1. Fixing desk-day.png and desk-night.png...')
    xs = np.arange(W, dtype=np.float32)
    yt = y_top_true(xs)
    yb = y_bot_true(xs)

    for theme, room_file, desk_file in [
        ('day', 'room-v2-day.png', 'desk-day.png'),
        ('night', 'room-v2-night.png', 'desk-night.png'),
    ]:
        room = np.array(Image.open(os.path.join(V2_DIR, room_file)).convert('RGBA'))
        desk = load_backup(desk_file)
        alpha = desk[:, :, 3].astype(np.float32)

        # Inside Kanshan + mug zone (x = 777..1350), clip top & bottom to exact wood rim with 1px AA.
        # Transition smoothly from x=1350..1420 back to original desk mask on far right.
        for x in range(777, 1380):
            # Top edge: exact wood rim (shift down so sky & chair post are NEVER included)
            t_edge = yt[x]
            # Fill from t_edge+1 down to old top if old top was lower (around x=777..840)
            y_arr = np.arange(H, dtype=np.float32)
            top_a = np.clip((y_arr - (t_edge - 0.5)) * 255.0, 0.0, 255.0)
            bot_a = np.clip(((yb[x] + 0.5) - y_arr) * 255.0, 0.0, 255.0)
            new_col_a = np.minimum(top_a, bot_a)
            if x <= 1320:
                alpha[:, x] = new_col_a
            else:
                # Smooth blend from x=1320..1380 back to original desk mask
                w_blend = (x - 1320.0) / 60.0
                alpha[:, x] = new_col_a * (1.0 - w_blend) + alpha[:, x] * w_blend

        # Rebuild desk RGB directly from room image so newly exposed wood pixels at x=777..840 are crisp
        out = room.copy()
        out[:, :, 3] = np.clip(np.round(alpha), 0, 255).astype(np.uint8)
        save_layer(desk_file, out)
    print('   Done fixing desks.')


def clean_under_desk_legs(arr, pose_name):
    """Strip all chair-outline noise & chair cushion below desk; extend the 2 clean black legs up under desk."""
    x0, x1, y0, y1 = 870, 1210, 775, 950
    sub = arr[y0:y1, x0:x1].copy()
    r = sub[:, :, 0].astype(np.int16)
    g = sub[:, :, 1].astype(np.int16)
    b = sub[:, :, 2].astype(np.int16)
    a = sub[:, :, 3]

    # Pure charcoal-black leg pixels (strictly rejects blue-grey chair cushion where b-r >= 8 or brightness > 52)
    black_mask = (a > 110) & (r < 54) & (g < 54) & (b < 58) & ((b - r) < 10)
    comps = connected_components(black_mask)
    leg_comps = [c for c in comps if len(c) >= 350][:2]

    # Wipe the entire under-desk region below (y_bot_true(x) - 10) in x=870..1210
    for gx in range(x0, x1):
        yb_cut = int(y_bot_true(gx)) - 10
        arr[yb_cut:y1, gx, :] = 0

    # Restore ONLY the 2 clean legs (+ 1px anti-aliased halo around them from original sub)
    # AND extrude top of each leg upward by 22px along its shaft slope so it tucks behind deskLayer!
    for pts in leg_comps:
        leg_mask = np.zeros((y1 - y0, x1 - x0), dtype=bool)
        for py, px in pts:
            leg_mask[py, px] = True

        # Keep 1px AA halo around clean leg (only dark pixels)
        halo = dilate_mask(leg_mask, 1) & (a > 20) & (r < 68) & (g < 68) & (b < 72) & ((b - r) < 12)
        ys_h, xs_h = np.where(halo)
        arr[y0 + ys_h, x0 + xs_h] = sub[ys_h, xs_h]

        # Estimate leg top shaft slant and extrude upward into desk underside
        ys_l, xs_l = np.where(leg_mask)
        y_min = int(ys_l.min())
        # Take rows y_min+4 .. y_min+22 for stable width & slope
        row_info = []
        for ry in range(y_min + 3, min(y_min + 24, y1 - y0)):
            rxs = np.where(leg_mask[ry])[0]
            if len(rxs) >= 12:
                row_info.append((ry, float(rxs.min()), float(rxs.max())))
        if len(row_info) >= 3:
            # Linear fit of left and right edges vs y
            rys = np.array([t[0] for t in row_info])
            lxs = np.array([t[1] for t in row_info])
            rxs = np.array([t[2] for t in row_info])
            # Slope dx/dy
            m_l = np.polyfit(rys, lxs, 1)[0]
            m_r = np.polyfit(rys, rxs, 1)[0]
            # Clamp slope to reasonable leg angle
            m_l = float(np.clip(m_l, -0.8, 0.8))
            m_r = float(np.clip(m_r, -0.8, 0.8))
            ref_y, ref_l, ref_r = row_info[0]
            # Sample median leg fill color
            leg_rgb = np.median(sub[ys_l, xs_l, :3], axis=0).astype(np.uint8)
            for ext_y in range(max(0, y_min - 24), ref_y + 1):
                dy = ext_y - ref_y
                el = ref_l + m_l * dy
                er = ref_r + m_r * dy
                il0, il1 = max(0, int(np.floor(el)) - 1), min(x1 - x0 - 1, int(np.ceil(er)) + 1)
                for rx in range(il0, il1 + 1):
                    # Smooth 1px edge AA
                    cov = min(rx - el + 0.5, er - rx + 0.5, 1.0)
                    if cov > 0:
                        na = int(round(cov * 255))
                        cur_a = int(arr[y0 + ext_y, x0 + rx, 3])
                        if na > cur_a:
                            arr[y0 + ext_y, x0 + rx, :3] = leg_rgb
                            arr[y0 + ext_y, x0 + rx, 3] = na


def extend_torso_behind_desk(arr, raw_name=None):
    """Ensure Kanshan's torso/arms cleanly extend 14px BELOW true desk top edge so ZERO seam can show."""
    raw = np.array(Image.open(os.path.join(RAW_DIR, raw_name)).convert('RGBA')) if raw_name and os.path.exists(os.path.join(RAW_DIR, raw_name)) else None
    for x in range(780, 1340):
        yt = int(round(y_top_true(x)))
        col_a = arr[:, x, 3]
        # Look for solid body pixels in [yt - 22, yt + 6]
        band = np.where(col_a[max(0, yt - 22):yt + 8] > 210)[0]
        if len(band) == 0:
            continue
        y_last = max(0, yt - 22) + int(band[-1])
        # Sample clean solid pixel slightly above any cutoff AA edge
        y_src = max(0, y_last - 3)
        if col_a[y_src] < 210:
            y_src = y_last
        # If raw exists and has clean pixels between y_last and yt+6, prefer raw for the gap above yt!
        for y in range(y_last + 1, min(H, yt + 15)):
            if arr[y, x, 3] < 245:
                if raw is not None and y <= yt + 2:
                    arr[y, x, :3] = raw[y, x, :3]
                    arr[y, x, 3] = 255
                else:
                    arr[y, x, :3] = arr[y_src, x, :3]
                    arr[y, x, 3] = 255


def fix_bodies():
    print('2. Fixing all 8 body PNGs (under-desk legs + desk-edge overlap)...')
    bodies = [
        ('pose-idle-body.png', 'aligned-idle.png', True),
        ('pose-read-body.png', 'aligned-read.png', True),
        ('kanshan-body-noeye.png', None, True),
        ('pose-think-body.png', 'aligned-think.png', True),
        ('pose-drink-body.png', 'aligned-drink.png', True),
        ('pose-stretch-body.png', 'aligned-stretch.png', True),
        ('pose-wave-body.png', 'aligned-wave.png', True),
        ('pose-doze-body.png', None, False),
    ]
    for fname, raw_name, has_torso in bodies:
        arr = load_backup(fname)
        if has_torso:
            extend_torso_behind_desk(arr, raw_name)
            # Special check for pose-idle-body right-side notch near mug (x=1140..1210, y=585..650):
            # Fill from aligned-idle where aligned-idle has Kanshan's white arm/belly/outline!
            if fname == 'pose-idle-body.png' and raw_name:
                raw = np.array(Image.open(os.path.join(RAW_DIR, raw_name)).convert('RGBA'))
                for x in range(1140, 1215):
                    yt = int(round(y_top_true(x)))
                    # Find where white arm / body exists in arr above yt
                    col_a = arr[:yt, x, 3]
                    ys = np.where(col_a > 200)[0]
                    if len(ys) and ys[-1] >= yt - 25:
                        for y in range(int(ys[-1]), yt + 14):
                            if arr[y, x, 3] < 245:
                                arr[y, x, :3] = raw[y, x, :3] if y <= yt + 1 else arr[int(ys[-1]) - 2, x, :3]
                                arr[y, x, 3] = 255
        clean_under_desk_legs(arr, fname)
        save_layer(fname, arr)
    print('   Done fixing bodies.')


def fix_fronts():
    print('3. Fixing front layers (removing blue scarf bleed & stray desk artifacts)...')
    xs = np.arange(W, dtype=np.float32)
    yt = y_top_true(xs)

    # 3a. pose-idle-front.png: strictly below desk top edge (removes stray blue scarf & purple shadow above right arm)
    idle_f = load_backup('pose-idle-front.png')
    for x in range(W):
        cut = int(round(yt[x]))
        idle_f[:cut, x, :] = 0
        # Soft 1px feather at cut
        if cut < H:
            idle_f[cut, x, 3] = (idle_f[cut, x, 3].astype(np.int32) * 180 // 255).astype(np.uint8)
    save_layer('pose-idle-front.png', idle_f)

    # 3b. pose-think-front.png: strictly below desk top edge (removes entire blue scarf & belly on handsLayer!)
    think_f = load_backup('pose-think-front.png')
    for x in range(W):
        cut = int(round(yt[x]))
        think_f[:cut, x, :] = 0
        if cut < H:
            think_f[cut, x, 3] = (think_f[cut, x, 3].astype(np.int32) * 180 // 255).astype(np.uint8)
    save_layer('pose-think-front.png', think_f)

    # 3c. pose-wave-front.png: strictly below desk top edge (keeps left paw + hanging scarf fringe on desk)
    wave_f = load_backup('pose-wave-front.png')
    for x in range(W):
        cut = int(round(yt[x]))
        wave_f[:cut, x, :] = 0
    save_layer('pose-wave-front.png', wave_f)

    # 3c2. write-left-arm.png: remove stray blue scarf pixels above desk top edge (already on body + outfit!)
    wla = load_backup('write-left-arm.png')
    for x in range(1060, 1140):
        cut = int(round(yt[x]))
        wla[:cut, x, :] = 0
    save_layer('write-left-arm.png', wla)

    # 3d. pose-read-front.png & pose-page-front.png: zap stray floating sliver at bottom-left (x<830, y>695)
    for fname in ('pose-read-front.png', 'pose-page-front.png'):
        arr = load_backup(fname)
        # Keep only main connected components (book + arms) in x=700..1260, y=540..780
        sub = arr[540:780, 700:1260]
        comps = connected_components(sub[:, :, 3] > 20)
        keep = np.zeros(sub.shape[:2], dtype=bool)
        for pts in comps:
            if len(pts) >= 400:
                for py, px in pts:
                    keep[py, px] = True
        sub[~keep] = 0
        arr[540:780, 700:1260] = sub
        save_layer(fname, arr)

    # 3e. pose-drink-front.png: remove ALL blue scarf & upper-chest/chin pixels so v2Outfit shows cleanly!
    # Keep: (1) everything below y_top_true(x) (arms resting on desk),
    #       (2) above y_top_true(x): ONLY mug + two black paws + white forearm below the scarf!
    drink_f = load_backup('pose-drink-front.png')
    r = drink_f[:, :, 0].astype(np.int16)
    g = drink_f[:, :, 1].astype(np.int16)
    b = drink_f[:, :, 2].astype(np.int16)
    a = drink_f[:, :, 3]
    # Detect blue scarf pixels inside drink-front
    blue_scarf = (a > 20) & ((b - r) > 15) & (b > 72) & (r < 145)
    # Dilate by 4px to cover dark ink outlines of the scarf too
    blue_dil = dilate_mask(blue_scarf, 4)
    for x in range(900, 1220):
        cut = int(round(yt[x]))
        # Erase chin/cheek/nose above y=515 completely (already in pose-drink-body!)
        if x < 955:
            # Keep left paw & mug left edge (y >= 518)
            drink_f[:518, x, :] = 0
        elif x <= 1055:
            # Keep mug (y >= 492) & right paw; erase white cheek above mug
            # Mug top rim is around y=492..508
            pass
        # Erase blue scarf and everything ABOVE the blue scarf for x >= 1044
        if x >= 1044:
            bys = np.where(blue_dil[:cut, x])[0]
            if len(bys):
                y_scarf_bot = int(bys[-1])
                # Erase from top down to bottom of blue scarf (exposes v2Outfit scarf + keeps white forearm below it!)
                # At x=1044..1072, the right black paw sits at y=535..588; don't erase the black paw!
                for y in range(0, y_scarf_bot + 1):
                    is_paw = (x <= 1076) and (y >= 530) and (r[y, x] < 55) and (g[y, x] < 55) and (b[y, x] < 55)
                    is_mug = (x <= 1068) and (y >= 496) and (r[y, x] > 160) and (g[y, x] > 155) and (b[y, x] > 145) and ((b[y, x] - r[y, x]) < 10)
                    if not is_paw and not is_mug:
                        drink_f[y, x, :] = 0
            else:
                # Also erase cheek/neck above y=535 on right side (already in pose-drink-body)
                drink_f[:min(cut, 555), x, :] = 0
    # Also erase stray cheek/chin pixels above mug top (y < 495) and nose on far left (x < 940, y < 530)
    drink_f[:494, :, :] = 0
    drink_f[:532, :942, :] = 0
    # Erase small triangle of cheek/chin above mug at x=942..1055 where white cheek sits above mug dark outline
    # Actually mug top oval starts at y=494..510; anything above y=494 is already gone.
    # Let's clean any white pixels above the mug top rim (connected to top edge y=494)
    for x in range(940, 1055):
        # Find dark mug top rim line in y=492..525
        col_dark = np.where((drink_f[492:526, x, 3] > 150) & (drink_f[492:526, x, :3].mean(axis=1) < 110))[0]
        if len(col_dark):
            rim_y = 492 + int(col_dark[0])
            drink_f[:rim_y, x, :] = 0
    save_layer('pose-drink-front.png', drink_f)
    print('   Done fixing front layers.')


def fix_saucers():
    print('4. Fixing empty-saucer-day.png and empty-saucer-night.png...')
    for theme, room_file, saucer_file in [
        ('day', 'room-v2-day.png', 'empty-saucer-day.png'),
        ('night', 'room-v2-night.png', 'empty-saucer-night.png'),
    ]:
        room = np.array(Image.open(os.path.join(V2_DIR, room_file)).convert('RGBA'))
        old_s = load_backup(saucer_file)
        out = np.zeros_like(old_s)

        # Clean wood sample on desk above saucer (x=1295..1316, y=664..676) — never touches white saucer rim!
        wood_rgb = np.median(old_s[664:676, 1295:1316, :3], axis=(0, 1))
        # Slightly darker shadow wood near bottom right (y=705..722)
        shadow_wood_rgb = np.median(room[716:728, 1315:1330, :3], axis=(0, 1))

        # 1) Below desk top rim (y >= y_top_true(x)):
        #    Keep crisp empty saucer from old_s for x=1198..1318, and fill mug-handle zone x=1318..1344
        #    with smooth wood gradient (fg-props-nomug renders the green book spine ON TOP starting at x=1323!).
        for x in range(1198, 1345):
            yt = int(round(y_top_true(x)))
            for y in range(yt, 730):
                if x <= 1318:
                    out[y, x] = old_s[y, x]
                else:
                    t = np.clip((y - 692.0) / 30.0, 0.0, 1.0)
                    c = wood_rgb * (1.0 - t) + shadow_wood_rgb * t
                    out[y, x, :3] = np.clip(np.round(c), 0, 255).astype(np.uint8)
                    out[y, x, 3] = 255

        # 2) Above desk top rim (y < y_top_true(x)):
        #    ONLY cover the actual mug top silhouette (x=1212..1314, y=602..yt)
        #    with smooth clean room wall gradient matching left/right wall around the mug!
        left_wall = np.median(room[608:624, 1188:1202, :3], axis=(0, 1))
        right_wall = np.median(room[592:608, 1316:1328, :3], axis=(0, 1))
        for x in range(1212, 1316):
            yt = int(round(y_top_true(x)))
            tx = (x - 1212.0) / (1315.0 - 1212.0)
            base_w = left_wall * (1.0 - tx) + right_wall * tx
            for y in range(602, yt):
                out[y, x, :3] = np.clip(np.round(base_w), 0, 255).astype(np.uint8)
                out[y, x, 3] = 255

        # Soft 3px feather along outer boundary so there is zero hard box seam
        mask = (out[:, :, 3] > 128).astype(np.uint8) * 255
        m_im = Image.fromarray(mask).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.5))
        out[:, :, 3] = np.minimum(out[:, :, 3], np.array(m_im))
        save_layer(saucer_file, out)
    print('   Done fixing saucers.')


def clean_small_blobs(arr, min_area=180):
    """Remove tiny disconnected stray noise pixels from outfit overlay PNGs."""
    comps = connected_components(arr[:, :, 3] > 20)
    keep = np.zeros(arr.shape[:2], dtype=bool)
    for pts in comps:
        if len(pts) >= min_area:
            for py, px in pts:
                keep[py, px] = True
    out = arr.copy()
    out[~keep] = 0
    return out


def recolor_blue_scarf(arr, target_rgb, plaid=False, box=(860, 420, 1360, 740)):
    """Extract & recolor ONLY blue scarf pixels inside box, returning (full_recolored_arr, scarf_only_rgba)."""
    x0, y0, x1, y1 = box
    sub = arr[y0:y1, x0:x1].copy()
    r = sub[:, :, 0].astype(np.float32)
    g = sub[:, :, 1].astype(np.float32)
    b = sub[:, :, 2].astype(np.float32)
    a = sub[:, :, 3]

    # Core blue scarf mask: saturated medium-blue scarf pixels.
    # Exclude dark grey-blue chair backrest on far right (x > 1245 where b - r < 28 or b < 95).
    yy_abs, xx_abs = np.mgrid[y0:y1, x0:x1]
    not_chair = ~((xx_abs > 1238) & (((b - r) < 30) | (b < 96)))
    core = (a > 40) & ((b - r) > 22) & (b > 82) & (r < 140) & not_chair
    # Remove tiny noise spots (< 30 px) so stray chair dots never survive
    c_comps = connected_components(core)
    core_clean = np.zeros_like(core)
    for pts in c_comps:
        if len(pts) >= 35:
            for py, px in pts:
                core_clean[py, px] = True
    # Include 2px anti-aliased bluish fringe around verified scarf components
    fringe = dilate_mask(core_clean, 2) & (a > 20) & ((b - r) > 10) & (b > 58) & not_chair
    mask = core_clean | fringe

    # Base blue scarf luminance reference (~86 for RGB [59, 94, 133])
    base_lum = 0.299 * 59.0 + 0.587 * 94.0 + 0.114 * 133.0
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    scale = np.clip(lum / base_lum, 0.28, 1.55)

    tr, tg, tb = target_rgb
    nr = np.clip(tr * scale, 0, 255)
    ng = np.clip(tg * scale, 0, 255)
    nb = np.clip(tb * scale, 0, 255)

    if plaid:
        # Subtle warm-tan plaid stripe pattern matching outfit-scholar.png
        yy, xx = np.mgrid[y0:y1, x0:x1]
        grid_line = (((xx + yy // 3) % 18) < 2) | (((yy - xx // 4) % 18) < 2)
        plaid_m = mask & grid_line & (lum > 45)
        nr[plaid_m] = np.clip(nr[plaid_m] * 0.55 + 150 * 0.45, 0, 255)
        ng[plaid_m] = np.clip(ng[plaid_m] * 0.55 + 140 * 0.45, 0, 255)
        nb[plaid_m] = np.clip(nb[plaid_m] * 0.55 + 105 * 0.45, 0, 255)

    scarf_only = np.zeros_like(arr)
    sub_out = sub.copy()
    sub_out[mask, 0] = nr[mask].astype(np.uint8)
    sub_out[mask, 1] = ng[mask].astype(np.uint8)
    sub_out[mask, 2] = nb[mask].astype(np.uint8)

    full_out = arr.copy()
    full_out[y0:y1, x0:x1] = sub_out

    s_sub = np.zeros_like(sub)
    s_sub[mask] = sub_out[mask]
    scarf_only[y0:y1, x0:x1] = s_sub
    return full_out, scarf_only


def alpha_over(dst, src):
    """Standard Porter-Duff src over dst on uint8 RGBA numpy arrays."""
    sa = src[:, :, 3:4].astype(np.float32) / 255.0
    da = dst[:, :, 3:4].astype(np.float32) / 255.0
    oa = sa + da * (1.0 - sa)
    safe_oa = np.where(oa > 1e-6, oa, 1.0)
    out_rgb = (src[:, :, :3].astype(np.float32) * sa + dst[:, :, :3].astype(np.float32) * da * (1.0 - sa)) / safe_oa
    out = np.zeros_like(dst)
    out[:, :, :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(np.round(oa[:, :, 0] * 255.0), 0, 255).astype(np.uint8)
    return out


def shift_rgba(arr, dx, dy):
    im = Image.fromarray(arr, 'RGBA')
    shifted = im.transform(im.size, Image.Transform.AFFINE, (1, 0, -dx, 0, 1, -dy), resample=Image.Resampling.BICUBIC)
    return np.array(shifted)


def fix_outfits():
    print('5. Cleaning outfits & generating zero-blue-bleed per-pose outfit layers...')
    outfit_defs = {
        'hat':      {'file': 'outfit-hat.png',      'rgb': (176, 82, 54),  'plaid': False},
        'scholar':  {'file': 'outfit-scholar.png',  'rgb': (54, 86, 62),   'plaid': True},
        'traveler': {'file': 'outfit-traveler.png', 'rgb': (176, 138, 66), 'plaid': False},
    }

    # Clean stray artifacts in the 3 base outfit overlay files first
    cleaned_overlays = {}
    for oid, cfg in outfit_defs.items():
        arr = load_backup(cfg['file'])
        cleaned = clean_small_blobs(arr, min_area=180)
        save_layer(cfg['file'], cleaned)
        cleaned_overlays[oid] = cleaned

    # Per-pose body files and verified outfit shifts
    pose_defs = {
        'idle':    ('pose-idle-body.png',     (-0.5, -7.5)),
        'read':    ('pose-read-body.png',     (0.0,  -5.0)),
        'page':    ('pose-read-body.png',     (0.0,  -5.0)),
        'write':   ('kanshan-body-noeye.png', (0.0,   0.0)),
        'think':   ('pose-think-body.png',    (-0.5, -8.5)),
        'drink':   ('pose-drink-body.png',    (7.5,   1.0)),
        'stretch': ('pose-stretch-body.png',  None),
        'wave':    ('pose-wave-body.png',     (-0.5, -9.0)),
    }

    # Load FIXED body files (from LAYERS_DIR!) so extended torso pixels are included
    for oid, cfg in outfit_defs.items():
        ov = cleaned_overlays[oid]
        for pid, (body_file, shift) in pose_defs.items():
            if pid == 'page':
                continue  # shares read overlay
            body = np.array(Image.open(os.path.join(LAYERS_DIR, body_file)).convert('RGBA'))
            _, scarf_only = recolor_blue_scarf(body, cfg['rgb'], plaid=cfg['plaid'])
            if shift is not None:
                ov_shifted = shift_rgba(ov, shift[0], shift[1])
                combined = alpha_over(scarf_only, ov_shifted)
            else:
                combined = scarf_only
            save_layer(f'outfit-{oid}-{pid}.png', combined)

        # Also recolor pose-wave-front.png (hanging scarf fringe on desk) and pose-doze-front.png (resting scarf)
        wave_f = np.array(Image.open(os.path.join(LAYERS_DIR, 'pose-wave-front.png')).convert('RGBA'))
        wave_recol, _ = recolor_blue_scarf(wave_f, cfg['rgb'], plaid=cfg['plaid'], box=(950, 580, 1260, 760))
        save_layer(f'pose-wave-front-{oid}.png', wave_recol)

        doze_f = load_backup('pose-doze-front.png')
        doze_recol, _ = recolor_blue_scarf(doze_f, cfg['rgb'], plaid=cfg['plaid'], box=(800, 400, 1340, 740))
        save_layer(f'pose-doze-front-{oid}.png', doze_recol)

    print('   Done fixing outfits.')


if __name__ == '__main__':
    fix_desks()
    fix_bodies()
    fix_fronts()
    fix_saucers()
    fix_outfits()
    print('ALL V2 LAYER FIXES COMPLETE!')
