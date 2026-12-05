"""Copy the tracked memory spots from Blender's coords JSON into the scene files.

A composition may not fetch, so the tracks live inline between `/* track:begin */` and
`/* track:end */`. Run after build_scene.py --coords:  python3 promo/blender/tracks.py
Each point is [frame, x px, y px, r px] (r: the coin's on-screen radius), every 2nd frame plus the last.
"""
import json
import os
import re

PROMO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCENES = {
    'day.html': ('day', ['batulao', 'anilao', 'volcano', 'taal', 'steam']),
    'night.html': ('night', ['lipa']),
    'endcard.html': ('night', ['lipa']),
}


def block(shot, names):
    with open(os.path.join(PROMO, 'assets', 'blender', f'{shot}-coords.json')) as fh:
        pins = json.load(fh)['pins']
    rows = []
    for n in names:
        track = pins[n]
        frames = list(range(0, len(track), 2))
        if frames[-1] != len(track) - 1:
            frames.append(len(track) - 1)
        rows.append(f'  {n}: {json.dumps([[f, track[f][0], track[f][1], track[f][3]] for f in frames], separators=(",", ":"))},')
    return '/* track:begin */\nconst TRACK = {\n' + '\n'.join(rows) + '\n};\n/* track:end */'


for scene, (shot, names) in SCENES.items():
    path = os.path.join(PROMO, 'compositions', scene)
    with open(path) as fh:
        html = fh.read()
    new, n = re.subn(r'/\* track:begin \*/.*?/\* track:end \*/', lambda _: block(shot, names), html, flags=re.S)
    assert n == 1, f'{scene}: expected one track block, found {n}'
    with open(path, 'w') as fh:
        fh.write(new)
    print(scene, shot, len(names), 'tracks')
