"""Segunda parte de menus-3ds.mjs: das figuras para usum_ui.bin (letras como distância da borda, desenhos como cobertura) e usum_ui.h."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt

work, target = sys.argv[1:3]
info = json.load(open(os.path.join(work, 'pieces.json')))
EM, BIG, MARGIN, STEPS = info['em'], info['big'], 7, 18  # folga em volta da letra; passos de distância por ponto
grey = lambda name: np.asarray(Image.open(os.path.join(work, name + '.png')).convert('L'))


def pack(items, width, gap):
    """Prateleiras: cada item no primeiro lugar livre, dos mais altos para os mais baixos."""
    places, x, y, row = {}, 0, 0, 0
    for key, (h, w) in sorted(items.items(), key=lambda item: -item[1][0]):
        if x + w > width: x, y, row = 0, y + row + gap, 0
        places[key] = (x, y)
        x, row = x + w + gap, max(row, h)
    return places, y + row


art = {name: grey(name) for name in info['art']}
places, height = pack({name: image.shape for name, image in art.items()}, 512, 2)
sheet = np.zeros((height, 512), np.uint8)
for name, (x, y) in places.items(): sheet[y:y + art[name].shape[0], x:x + art[name].shape[1]] = art[name]

fields = {}
for index, (code, advance) in enumerate(info['glyphs']):
    inside = grey(f'g{index}') > 127
    step, pad = BIG, MARGIN * BIG
    if not inside.any(): fields[code] = (np.zeros((1, 1), np.uint8), 0, 0, advance / BIG); continue
    ys, xs = np.where(inside.any(1))[0], np.where(inside.any(0))[0]
    ox, oy = EM * BIG // 2, int(EM * BIG * 1.3)
    x0, y0 = (xs[0] - ox) // step * step + ox - pad, (ys[0] - oy) // step * step + oy - pad
    w, h = -(-(xs[-1] + 1 + pad - x0) // step), -(-(ys[-1] + 1 + pad - y0) // step)
    big = np.pad(inside, pad * 2)
    big = big[y0 + pad * 2:y0 + pad * 2 + h * step, x0 + pad * 2:x0 + pad * 2 + w * step]
    distance = np.where(big, -(edt(big) - 0.5), edt(~big) - 0.5) / BIG
    distance = distance.reshape(h, step, w, step).mean((1, 3))
    fields[code] = (np.clip(np.rint(128 + distance * STEPS), 0, 255).astype(np.uint8), (x0 - ox) // step, (y0 - oy) // step, advance / BIG)
spots, tall = pack({code: field[0].shape for code, field in fields.items()}, 1024, 0)
letters = np.full((tall, 1024), 255, np.uint8)
for code, (x, y) in spots.items(): letters[y:y + fields[code][0].shape[0], x:x + fields[code][0].shape[1]] = fields[code][0]

open(os.path.join(target, 'usum_ui.bin'), 'wb').write(sheet.tobytes() + letters.tobytes())
with open(os.path.join(target, 'usum_ui.h'), 'w', newline='\n') as out:
    out.write('/* made by the launcher\'s forks/ferramentas/menus-3ds.mjs: the letters (Fredoka, SIL Open Font License) and drawings of\n   our own menus. usum_ui.bin: the drawings (coverage, 512 wide), then the letters (distance from their edge, 1024 wide) */\n')
    out.write(f'#define UI_ART_H {height}\n#define UI_TEXT_H {tall}\n#define UI_EM {EM}\n#define UI_STEPS {STEPS}\n#define UI_MARGIN {MARGIN}\n')
    out.write('enum { ' + ', '.join('UA_' + name for name in art) + ' };\nstatic const short UI_ART[][4] = { ' + ', '.join('{ %d, %d, %d, %d }' % (*places[name], image.shape[1], image.shape[0]) for name, image in art.items()) + ' };\n')
    out.write('/* a letter: its code, place and size in the sheet, where its corner goes from the pen (on the baseline), the pen\'s step */\n')
    out.write('typedef struct { unsigned short code, x, y; unsigned char w, h; signed char ox, oy; float step; } UiGlyph;\nstatic const UiGlyph UI_GLYPHS[] = {\n')
    for code in sorted(fields):
        field, ox, oy, advance = fields[code]
        out.write('    { %d, %d, %d, %d, %d, %d, %d, %.3ff },\n' % (code, *spots[code], field.shape[1], field.shape[0], ox, oy, advance))
    out.write('};\n')
Image.fromarray(sheet).save(os.path.join(work, 'desenhos.png')); Image.fromarray(letters).save(os.path.join(work, 'letras.png'))
print('desenhos', sheet.shape, 'letras', letters.shape, len(fields), work)
