"""Stitch the terrarium tiles into one elevation grid (metres) with its Web Mercator frame."""
import math, os
import numpy as np
import bpy

# z11 (~76 m a pixel): the same area as z10 tiles 854-857 x 470-473, at twice the detail,
# plus one column east so the wide night shot never sees the edge of the land.
Z, XS, YS = 11, range(1708, 1717), range(940, 948)
HERE = os.path.dirname(os.path.abspath(__file__))

def load():
    rows = []
    for y in YS:
        row = []
        for x in XS:
            img = bpy.data.images.load(os.path.join(HERE, f'tiles{Z}', f'{Z}_{x}_{y}.png'), check_existing=True)
            img.colorspace_settings.name = 'Non-Color'
            px = np.empty(256 * 256 * 4, dtype=np.float32)
            img.pixels.foreach_get(px)
            px = np.rint(px.reshape(256, 256, 4)[::-1] * 255)  # Blender stores rows bottom-up
            row.append(px[..., 0] * 256 + px[..., 1] + px[..., 2] / 256 - 32768)
        rows.append(np.hstack(row))
    h = np.vstack(rows)  # row 0 = north
    # A few tile pixels are spikes hundreds of metres off their neighbours: replace them with the local median.
    pad = np.pad(h, 1, mode='edge')
    med = np.median(np.stack([pad[dy:dy + h.shape[0], dx:dx + h.shape[1]] for dy in range(3) for dx in range(3)]), axis=0)
    h = np.where(np.abs(h - med) > 150, med, h)
    # One pass of a 1-2-1 blur: the raw grid otherwise shows as little dark facets on low shots.
    pad = np.pad(h, 1, mode='edge')
    k = np.array([1, 2, 1], dtype=np.float32) / 4
    h = sum(k[d] * pad[d:d + h.shape[0], 1:-1] for d in range(3))
    pad = np.pad(h, ((0, 0), (1, 1)), mode='edge')
    return sum(k[d] * pad[:, d:d + h.shape[1]] for d in range(3))

def lonlat_to_px(lon, lat):
    n = 2 ** Z * 256
    x = (lon + 180) / 360 * n - XS[0] * 256
    r = math.radians(lat)
    y = (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n - YS[0] * 256
    return x, y

if __name__ == '__main__':
    h = load()
    print('grid', h.shape, 'min', h.min(), 'max', h.max())
    for name, lon, lat in [('Taal Lake', 121.02, 13.96), ('Taal Volcano', 120.998, 14.01), ('Batangas Bay', 121.03, 13.70),
                           ('Balayan Bay', 120.80, 13.80), ('Lipa', 121.16, 13.94), ('Malarayat', 121.27, 13.96), ('Batulao', 120.80, 14.04), ('Anilao', 120.93, 13.76)]:
        x, y = lonlat_to_px(lon, lat)
        print(f'{name:13s} px({x:6.1f},{y:6.1f}) {h[int(y), int(x)]:8.1f} m')
