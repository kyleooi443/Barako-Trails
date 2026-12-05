"""Batangas relief for the promo "A day in Batangas".

Builds the province from real elevation, flies one camera through a whole day (the sun and sky
move with it), raises 3D memory pins and landmark miniatures, renders, and writes where each pin
and landmark lands on screen per frame, for the HyperFrames cards.

  Blender -b --factory-startup --python-exit-code 1 -P build_scene.py -- --shot day|night --out DIR [--frames 0,115] [--coords FILE]

Rebuilt from tiles11/ on every run, so this script, not a .blend, is the source of truth.
1 Blender unit = 1 km; heights are exaggerated 2.5x; pins and landmarks are miniatures at km scale.
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PROMO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from heights import Z, load, lonlat_to_px  # noqa: E402

EX = 2.5
KM_PX = 40075.016686 * math.cos(math.radians(13.9)) / (256 * 2 ** Z)
WATER_M = 6.0  # Taal Lake reads 5 m in the tiles, the sea is below 0
WATER_Z = WATER_M / 1000 * EX
FPS, W, H = 30, 1920, 1080
HEIGHTS = load()
NY, NX = HEIGHTS.shape
ORIGIN = 1024  # grid pixel at the world origin (the centre of the first 8 x 8 tiles), fixed so every place keeps its coordinates

# Memory spots, real places. True = photo pin from assets/pins/<name>.jpg; None = the app's person on Oat.
PINS = {
    'batulao': (120.803, 14.040, True), 'anilao': (120.928, 13.760, True), 'volcano': (121.000, 14.000, True),
    'taal': (120.923, 13.879, True), 'lipa': (121.163, 13.941, True), 'batangas': (121.058, 13.756, True),
    'laiya': (121.403, 13.670, True), 'masasa': (120.875, 13.655, True), 'tanauan': (121.150, 14.085, True),
    'nasugbu': (120.632, 14.068, None), 'calatagan': (120.632, 13.833, None), 'rosario': (121.205, 13.846, None),
    'lobo': (121.212, 13.648, None),
}

# The day: five memories, one 90 bpm bar (80 frames) each. Camera per memory: arrival frame, look bearing
# (deg from north), ground distance (km) and height above the spot (km), extra pitch past the spot (deg).
MEMORIES = [
    ('batulao', 85, 80, 6.0, 1.8, 4),
    ('anilao', 165, 45, 6.5, 3.2, 5),
    ('volcano', 245, 10, 6.0, 2.2, 6),
    ('taal', 325, 70, 6.0, 2.8, 5),  # sun behind the camera: the town lit gold
    ('lipa', 405, 75, 4.0, 1.5, 6),
]
HOLD = 55  # frames the camera drifts at a memory before flying on
OPENING = ((121.0, 13.93), 40, 42.0, 22.0, 4)  # wide pre-dawn view from over Balayan Bay
# Clock: frame -> hour of day, linear between keys; transits sweep hours, like a time-lapse.
DAY_HOURS = [(0, 5.0), (50, 5.2), (85, 5.6), (140, 5.9), (165, 9.1), (220, 9.4), (245, 12.4), (300, 12.6),
             (325, 17.55), (380, 17.9), (405, 20.9), (479, 21.2)]
NIGHT_HOUR = 21.2
NIGHT_VIEW, NIGHT_PIN = (121.0, 13.82), 4.5  # the whole province, nearly top-down like the app, in the lower 70% (the title takes the top); pins scaled to read
# Sun by hour: elevation and compass azimuth (deg); hand-tuned for a December day at 14 N.
SUN = [(5.0, -5, 100), (5.6, 1, 102), (5.9, 6, 103), (9.25, 38, 115), (12.5, 78, 185), (17.5, 6, 256), (17.95, 1, 258), (18.6, -8, 262), (21.0, -25, 270), (21.3, -27, 272)]
NIGHT = [(4.0, 1.0), (5.0, 0.85), (5.6, 0.3), (6.4, 0.0), (17.3, 0.0), (17.95, 0.2), (18.8, 0.8), (21.0, 1.0), (24, 1.0)]

SHOTS = {'day': 480, 'night': 120}
POST, HEAD = 0.9, 0.42  # km: a pin's post height and coin radius
BIG = 2.5  # landmark miniatures, scaled up to read from the air


def hex_lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


def interp(table, x):
    """Piecewise-linear lookup; table rows are (x, *values); returns the values."""
    xs = [r[0] for r in table]
    i = max(0, min(len(table) - 2, int(np.searchsorted(xs, x, side='right')) - 1))
    (x0, *a), (x1, *b) = table[i], table[i + 1]
    t = min(1.0, max(0.0, (x - x0) / (x1 - x0)))
    return [p + (q - p) * t for p, q in zip(a, b)]


def ground_m(lon, lat):
    x, y = lonlat_to_px(lon, lat)
    x0, y0 = int(x), int(y)
    fx, fy = x - x0, y - y0
    g = HEIGHTS[y0:y0 + 2, x0:x0 + 2]
    return g[0, 0] * (1 - fx) * (1 - fy) + g[0, 1] * fx * (1 - fy) + g[1, 0] * (1 - fx) * fy + g[1, 1] * fx * fy


def to_world(lon, lat, z=None):
    x, y = lonlat_to_px(lon, lat)
    if z is None:
        z = max(ground_m(lon, lat), WATER_M) / 1000 * EX
    return Vector(((x - ORIGIN) * KM_PX, -(y - ORIGIN) * KM_PX, z))


def material(name, color, rough=0.8, emit=None):
    """Principled material. With emit, also returns its Emission Strength socket, to key."""
    mat = bpy.data.materials.new(name)
    b = next(nd for nd in mat.node_tree.nodes if nd.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = hex_lin(color)
    b.inputs['Roughness'].default_value = rough
    if not emit:
        return mat
    b.inputs['Emission Color'].default_value = hex_lin(emit)
    b.inputs['Emission Strength'].default_value = 0.0
    return mat, b.inputs['Emission Strength']


def mesh_ob(name, build, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=False):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        me.materials.append(mat)
    ob.parent = parent
    ob.location, ob.rotation_euler, ob.scale = loc, rot, scale
    return ob


def empty(name, loc, rot=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    ob.location, ob.rotation_euler = loc, rot
    bpy.context.scene.collection.objects.link(ob)
    return ob


def box(name, size, loc, mat, parent=None):
    return mesh_ob(name, lambda bm: bmesh.ops.create_cube(bm, size=1.0), mat, parent, loc, scale=size)


def cyl(name, r, depth, loc, mat, parent=None, segs=32, rot=(0, 0, 0), r2=None):
    return mesh_ob(name, lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=depth),
                   mat, parent, loc, rot)


def disc(name, r, loc, mat, parent=None, segs=48):
    return mesh_ob(name, lambda bm: bmesh.ops.create_circle(bm, cap_ends=True, segments=segs, radius=r), mat, parent, loc)


def prism(name, w, d, h, loc, mat, parent=None, rot=(0, 0, 0)):
    """A gable roof or a tent: triangle section across x (width w), running d along y."""
    def build(bm):
        v = [bm.verts.new(p) for p in [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (0, -d / 2, h), (-w / 2, d / 2, 0), (w / 2, d / 2, 0), (0, d / 2, h)]]
        for f in [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]:
            bm.faces.new([v[i] for i in f])
    return mesh_ob(name, build, mat, parent, loc, rot)


# ---------------------------------------------------------------- world


def land_material():
    """Warm diorama land: sand at the coast, soft sage lowlands, oat uplands, pale peaks (by height)."""
    mat = bpy.data.materials.new('Land')
    nt = mat.node_tree
    b = next(nd for nd in nt.nodes if nd.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = 0.92
    geo, sep, ramp = (nt.nodes.new(t) for t in ('ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB'))
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    scale = nt.nodes.new('ShaderNodeMath')
    scale.operation, scale.inputs[1].default_value = 'MULTIPLY', 0.4  # 1 = 2.5 km exaggerated = 1000 m real
    nt.links.new(sep.outputs['Z'], scale.inputs[0])
    nt.links.new(scale.outputs[0], ramp.inputs['Fac'])
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.0, hex_lin('#E2D3B0')
    els[1].position, els[1].color = 0.8, hex_lin('#E6DCC8')
    for pos, col in ((0.012, '#A9B585'), (0.2, '#B5B98A'), (0.45, '#CDBF9A')):
        el = els.new(pos)
        el.color = hex_lin(col)
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return mat


def build_terrain(cols):
    """The land as one grid mesh, its first `cols` columns (the extra east column is for the wide night shot only)."""
    # Deepen everything under the water 8x (continuous, so the coast stays put): no z-fighting on Taal Lake's 5 m bed from far away.
    h = HEIGHTS[:, :cols]
    h = np.where(h < WATER_M, WATER_M - (WATER_M - h) * 8, h)
    zs = np.clip(h, -60.0, None) / 1000 * EX  # the coast is where the surface crosses the water plane
    xs = (np.arange(cols) - ORIGIN) * KM_PX
    ys = (np.arange(NY) - ORIGIN) * KM_PX
    gx, gy = np.meshgrid(xs, -ys)
    verts = np.stack([gx, gy, zs], axis=-1).reshape(-1, 3).astype(np.float32)
    i = np.arange(NY * cols).reshape(NY, cols)
    quads = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], axis=-1).reshape(-1, 4)
    me = bpy.data.meshes.new('Batangas')
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set('vertex_index', quads.ravel().astype(np.int32))
    me.polygons.add(len(quads))
    me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(quads), dtype=bool))
    me.update()
    me.materials.append(land_material())
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('Batangas', me))
    mesh_ob('Water', lambda bm: bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=450), material('Water', '#5E93A8', 0.2), loc=(0, 0, WATER_Z))
    return len(quads)


class World:
    """Sky, sun, moon and everything that glows at night, keyed by hour of day."""

    def __init__(self):
        sc = bpy.context.scene
        sc.world = bpy.data.worlds.new('Day')
        nt = sc.world.node_tree
        out = next(nd for nd in nt.nodes if nd.type == 'OUTPUT_WORLD')
        for nd in [nd for nd in nt.nodes if nd.type == 'BACKGROUND']:
            nt.nodes.remove(nd)
        self.sky = nt.nodes.new('ShaderNodeTexSky')
        self.sky.sky_type = 'MULTIPLE_SCATTERING'
        self.sky.sun_disc = False  # the sun lamp lights the land; the sky only colours it
        day = self.day = nt.nodes.new('ShaderNodeBackground')
        nt.links.new(self.sky.outputs[0], day.inputs['Color'])
        dark = nt.nodes.new('ShaderNodeBackground')
        dark.inputs['Color'].default_value = hex_lin('#0B1834')
        dark.inputs['Strength'].default_value = 0.9
        self.mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(day.outputs[0], self.mix.inputs[1])
        nt.links.new(dark.outputs[0], self.mix.inputs[2])
        nt.links.new(self.mix.outputs[0], out.inputs['Surface'])

        self.sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        self.sun.data.angle = math.radians(1.5)
        self.sun.rotation_mode = 'QUATERNION'
        sc.collection.objects.link(self.sun)
        self.moon = bpy.data.objects.new('Moon', bpy.data.lights.new('Moon', 'SUN'))
        self.moon.data.color = hex_lin('#9DB2FF')[:3]
        self.moon.data.angle = math.radians(3)
        self.moon.data.specular_factor = 0.15  # no moon glare across the bays
        self.moon.rotation_euler = Euler((math.radians(35), 0, math.radians(-150)))
        sc.collection.objects.link(self.moon)
        self.glows = []  # (owner, property, value at full night): lights and emission that follow the night

    def key(self, frame, hour):
        elev, az = interp(SUN, hour)
        e, a = math.radians(elev), math.radians(az)
        self.sky.sun_elevation = max(e, math.radians(-4))
        self.sky.sun_rotation = a  # Blender's sky: 0 = north, 90 deg = east (measured)
        self.sky.keyframe_insert('sun_elevation', frame=frame)
        self.sky.keyframe_insert('sun_rotation', frame=frame)
        toward_sun = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
        self.sun.rotation_quaternion = toward_sun.to_track_quat('Z', 'Y')
        self.sun.keyframe_insert('rotation_quaternion', frame=frame)
        # The sky is orders of magnitude dimmer near sunrise: lift its fill as the sun drops.
        self.day.inputs['Strength'].default_value = min(0.12, 0.035 / (math.sin(max(e, 0.0)) + 0.15))
        self.day.inputs['Strength'].keyframe_insert('default_value', frame=frame)
        high = min(1.0, max(0.0, elev / 25))  # 0 at the horizon, 1 above 25 degrees
        self.sun.data.energy = 3.4 * min(1.0, max(0.0, (elev + 1.5) / 6)) * (0.8 + 0.2 * high)
        self.sun.data.color = [p + (q - p) * high for p, q in zip(hex_lin('#FF9E5E')[:3], hex_lin('#FFF6EA')[:3])]
        self.sun.data.keyframe_insert('energy', frame=frame)
        self.sun.data.keyframe_insert('color', frame=frame)
        night = interp(NIGHT, hour)[0]
        self.mix.inputs['Fac'].default_value = night
        self.mix.inputs['Fac'].keyframe_insert('default_value', frame=frame)
        self.moon.data.energy = 0.8 * night
        self.moon.data.keyframe_insert('energy', frame=frame)
        for owner, prop, full, *floor in self.glows:
            setattr(owner, prop, (floor or [0.0])[0] + (full - (floor or [0.0])[0]) * night)
            owner.keyframe_insert(prop, frame=frame)


# ---------------------------------------------------------------- pins and landmarks


def build_pin(name, cam, world, rise, lit, size=1.0):
    """A 3D memory pin: an Ember-rimmed photo coin on an Espresso post, turned to the camera.
    rise: frame it grows out of the ground (None: standing from the start).
    lit: frame its lantern glow switches on (None: it follows the night).
    size: scale, for wide shots where a real-size pin would be a few pixels."""
    lon, lat, photo = PINS[name]
    root = empty(f'pin-{name}', to_world(lon, lat))
    root.scale = (size,) * 3
    cyl(f'{name}-post', 0.03, POST, (0, 0, POST / 2), material(f'{name}-post', '#1E1512', 0.5), root, segs=12)
    head = empty(f'{name}-head', (0, 0, POST + HEAD * 0.92))
    head.parent = root
    turn = head.constraints.new('TRACK_TO')
    turn.target, turn.track_axis, turn.up_axis = cam, 'TRACK_Z', 'UP_Y'

    rim, rim_glow = material(f'{name}-rim', '#A8501F', 0.45, emit='#FFB36B')
    cyl(f'{name}-coin', HEAD, 0.08, (0, 0, 0), rim, head, segs=48)
    face_r = HEAD * 0.8
    if photo:
        fm = bpy.data.materials.new(f'{name}-photo')
        nt = fm.node_tree
        b = next(nd for nd in nt.nodes if nd.type == 'BSDF_PRINCIPLED')
        b.inputs['Roughness'].default_value = 0.6
        coords, mapping, tex = (nt.nodes.new(t) for t in ('ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeTexImage'))
        mapping.inputs['Scale'].default_value = (1 / (2 * face_r), 1 / (2 * face_r), 1)
        mapping.inputs['Location'].default_value = (0.5, 0.5, 0)
        tex.image = bpy.data.images.load(os.path.join(PROMO, 'assets', 'pins', f'{name}.jpg'), check_existing=True)
        tex.extension = 'CLIP'
        nt.links.new(coords.outputs['Object'], mapping.inputs['Vector'])
        nt.links.new(mapping.outputs[0], tex.inputs['Vector'])
        nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        nt.links.new(tex.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 0.0
        disc(f'{name}-face', face_r, (0, 0, 0.041), fm, head)
        face_glow = b.inputs['Emission Strength']
    else:  # the app's person: white on Oat
        oat, face_glow = material(f'{name}-oat', '#E8DCCB', 0.7, emit='#E8DCCB')
        disc(f'{name}-face', face_r, (0, 0, 0.041), oat, head)
        white = material(f'{name}-person', '#FFFFFF', 0.7)
        disc(f'{name}-person-head', face_r * 0.3, (0, face_r * 0.24, 0.043), white, head, segs=24)

        def shoulders(bm):  # the upper half of a disc, inside the face
            bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=face_r * 0.62)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, -1, 0), clear_outer=True)
        mesh_ob(f'{name}-person-body', shoulders, white, head, (0, -face_r * 0.78, 0.043))

    lamp = bpy.data.lights.new(f'{name}-glow', 'POINT')
    lamp.color = hex_lin('#FFB36B')[:3]
    lamp.shadow_soft_size = 0.2
    glow = bpy.data.objects.new(f'{name}-glow', lamp)
    glow.location, glow.parent = (0, 0, POST * 0.6), root
    bpy.context.scene.collection.objects.link(glow)

    glows = [(rim_glow, 'default_value', 3.0, 0.35), (face_glow, 'default_value', 0.9), (lamp, 'energy', 60.0)]
    if lit is None:
        world.glows += glows
    else:
        for owner, prop, full, *floor in glows:
            lo = (floor or [0.0])[0]
            for f, v in ((0, 0.0), (lit, 0.0), (lit + 8, 1.0)):
                setattr(owner, prop, lo + (full - lo) * v)
                owner.keyframe_insert(prop, frame=f)

    if size > 1:  # wide shot: a scaled-up coin's shadow reads as a hole in the land
        for ob in root.children_recursive:
            ob.visible_shadow = False
    if rise is not None:
        for f, s in ((0, 0.001), (rise, 0.001), (rise + 9, 1.14), (rise + 15, 1.0)):
            root.scale = (s * size,) * 3
            root.keyframe_insert('scale', frame=f)
        for f, hidden in ((0, True), (rise, False)):
            glow.hide_render = hidden
            glow.keyframe_insert('hide_render', frame=f)
    return head


def build_landmarks(world):
    """Miniatures at the memory spots; their windows glow at night. Returns anchors to track."""
    walls = material('walls', '#ECE3D4', 0.85)
    roof = material('roof', '#B5543A', 0.7)
    window, window_glow = material('window', '#3A2620', 0.4, emit='#FFC27A')
    world.glows.append((window_glow, 'default_value', 3.0))
    cream = material('cream', '#F4F1EA', 0.35)

    # Batulao: a tent and a flag on the summit, beside the pin.
    lon, lat, _ = PINS['batulao']
    camp = empty('camp', to_world(lon - 0.001, lat + 0.0045), (0, 0, math.radians(30)))
    camp.scale = (BIG * 0.8,) * 3
    prism('tent', 0.26, 0.36, 0.2, (0, 0, 0), material('tent', '#E0702F', 0.8), camp)
    cyl('flagpole', 0.008, 0.45, (0.2, 0.1, 0.225), material('pole', '#1E1512', 0.5), camp, segs=8)
    box('flag', (0.16, 0.004, 0.1), (0.28, 0.1, 0.39), material('flag', '#A8501F', 0.7), camp)

    # Anilao: a bangka with bamboo outriggers, off the coast.
    boat = empty('bangka', to_world(120.9182, 13.7696, WATER_Z), (0, 0, math.radians(45)))  # open water, left of the pin
    boat.scale = (BIG * 0.75,) * 3
    sphere = lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=1.0)  # noqa: E731
    mesh_ob('hull', sphere, cream, boat, scale=(0.34, 0.07, 0.06), smooth=True)
    mesh_ob('stripe', sphere, material('stripe', '#2F6FA3', 0.5), boat, (0, 0, 0.035), scale=(0.345, 0.072, 0.02), smooth=True)
    bamboo = material('bamboo', '#C9A36B', 0.8)
    for y in (-0.24, 0.24):
        cyl('outrigger', 0.012, 0.5, (0, y, 0), bamboo, boat, segs=8, rot=(0, math.radians(90), 0))
    for x in (-0.12, 0.12):
        cyl('arm', 0.008, 0.5, (x, 0, 0.05), bamboo, boat, segs=6, rot=(math.radians(90), 0, 0))
    cyl('mast', 0.006, 0.16, (0.05, 0, 0.12), bamboo, boat, segs=6)

    # Taal: the basilica, beside the pin.
    lon, lat, _ = PINS['taal']
    church = empty('basilica', to_world(lon + 0.0055, lat - 0.0067), (0, 0, math.radians(-40)))  # right of the pin, 3/4 to the camera
    church.scale = (BIG,) * 3
    box('nave', (0.5, 0.2, 0.15), (0, 0, 0.075), walls, church)
    prism('nave-roof', 0.22, 0.5, 0.08, (0, 0, 0.15), roof, church, (0, 0, math.radians(90)))
    box('facade', (0.04, 0.24, 0.22), (-0.27, 0, 0.11), walls, church)
    box('tower', (0.09, 0.09, 0.36), (-0.26, -0.15, 0.18), walls, church)
    cyl('tower-cap', 0.07, 0.1, (-0.26, -0.15, 0.41), roof, church, segs=4, rot=(0, 0, math.radians(45)), r2=0.0)
    for x in (-0.12, 0.0, 0.12):
        box('church-window', (0.05, 0.004, 0.06), (x, -0.102, 0.08), window, church)
    box('door', (0.004, 0.07, 0.1), (-0.292, 0, 0.05), window, church)

    # Lipa: a small house with lit windows, and a kapeng barako cup (its steam is drawn in HyperFrames).
    lon, lat, _ = PINS['lipa']
    house = empty('house', to_world(lon + 0.004, lat - 0.0025), (0, 0, math.radians(10)))
    house.scale = (BIG * 1.4,) * 3
    box('house-body', (0.28, 0.2, 0.13), (0, 0, 0.065), walls, house)
    prism('house-roof', 0.24, 0.3, 0.1, (0, 0, 0.13), roof, house, (0, 0, math.radians(90)))
    for x in (-0.07, 0.07):
        for y in (-0.102, 0.102):
            box('house-window', (0.05, 0.004, 0.05), (x, y, 0.07), window, house)
    for x in (-0.142, 0.142):
        box('house-window', (0.004, 0.05, 0.05), (x, 0, 0.07), window, house)
    cup = empty('cup', to_world(lon + 0.0009, lat + 0.0035), (0, 0, math.radians(-75)))  # front left of the house, clear of the pin; handle to the right
    cup.scale = (BIG * 0.9,) * 3
    cyl('cup-body', 0.065, 0.12, (0, 0, 0.065), cream, cup, segs=32, r2=0.09)
    cyl('saucer', 0.14, 0.012, (0, 0, 0.006), cream, cup, segs=40, r2=0.12)
    disc('coffee', 0.084, (0, 0, 0.126), material('coffee', '#3A2620', 0.2), cup, segs=32)
    mesh_ob('cup-handle', lambda bm: bmesh.ops.create_circle(bm, cap_ends=True, segments=16, radius=0.04), cream, cup,
            (0.1, 0, 0.07), (math.radians(90), 0, 0)).modifiers.new('thick', 'WIREFRAME').thickness = 0.02
    porch = bpy.data.lights.new('porch', 'POINT')
    porch.color, porch.shadow_soft_size = hex_lin('#FFB36B')[:3], 0.15
    porch.use_shadow = False  # at ground level it throws long saucer and house shadows across the land
    lamp = bpy.data.objects.new('porch', porch)
    lamp.location, lamp.parent = (-0.5, 0, 0.06), house  # the side the camera sees, out on the yard
    bpy.context.scene.collection.objects.link(lamp)
    world.glows.append((porch, 'energy', 45.0))
    steam = empty('steam', (0, 0, 0.14))
    steam.parent = cup
    return {'bangka': boat, 'house': house, 'steam': steam}


# ---------------------------------------------------------------- camera


def frame_keys(target, bearing, dist, height, extra):
    """Camera location, pitch and heading to look at target from dist km away along bearing, height km above it."""
    spot = to_world(*target)
    b = math.radians(bearing)
    loc = spot + Vector((-math.sin(b) * dist, -math.cos(b) * dist, height))
    return loc, math.degrees(math.atan2(dist, height)) + extra, -bearing


def build_camera(shot):
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    cam.data.lens = 35 if shot == 'day' else 24  # night: all 13 pins in frame
    cam.data.clip_start = 0.05 if shot == 'day' else 2.0
    cam.data.clip_end = 2000
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    if shot == 'day':
        t, b, d, h, e = OPENING
        keys = [(0, *frame_keys(t, b, d, h, e)), (50, *frame_keys(t, b, d * 0.93, h * 0.93, e))]
        for i, (name, arrive, b, d, h, e) in enumerate(MEMORIES):
            spot = PINS[name][:2]
            last = i == len(MEMORIES) - 1
            push = 0.78 if last else 0.9  # drift in while the memory holds
            keys.append((arrive, *frame_keys(spot, b, d, h, e)))
            keys.append((479 if last else arrive + HOLD, *frame_keys(spot, b, d * push, h * (push + 0.05), e)))
    else:  # night: the whole province, every pin lit
        keys = [(0, *frame_keys(NIGHT_VIEW, 0, 14.0, 88.0, 8)), (119, *frame_keys(NIGHT_VIEW, 0, 13.3, 83.6, 8))]
    prev = None
    for f, loc, pitch, heading in keys:
        if prev is not None:  # turn the short way round
            heading += 360 * round((prev - heading) / 360)
        prev = heading
        cam.location = loc
        cam.rotation_euler = Euler((math.radians(pitch), 0, math.radians(heading)), 'XYZ')
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_euler', frame=f)
    return cam


# ---------------------------------------------------------------- render and track


def setup_render(frames):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, frames - 1
    sc.eevee.taa_render_samples = 48
    sc.eevee.shadow_pool_size = '256'  # MB; the 8 GB machine swaps at the default 512
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.5
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.image_settings.file_format = 'PNG'


def track(cam, frames, points):
    """Screen position of each tracked object per frame: [x px, y px, visible 0/1, r px].
    r: on-screen radius of a pin's coin (HEAD at the object's world scale); for landmarks, of a HEAD-sized ball."""
    sc = bpy.context.scene
    out = {k: [] for k in points}
    for f in range(frames):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        cam_pos = cam.matrix_world.translation
        right = cam.matrix_world.to_3x3().col[0].normalized()
        for k, ob in points.items():
            p = ob.matrix_world.translation.copy()
            v = world_to_camera_view(sc, cam, p)
            seen = v.z > 0 and 0 <= v.x <= 1 and 0 <= v.y <= 1
            if seen:  # behind a ridge? (the pin's own coin does not count)
                d = p - cam_pos
                hit, loc, *_ = sc.ray_cast(dg, cam_pos, d.normalized(), distance=d.length)
                seen = not hit or (loc - p).length < HEAD * 1.6 * ob.matrix_world.to_scale().x
            edge = world_to_camera_view(sc, cam, p + right * HEAD * ob.matrix_world.to_scale().x)
            r = abs(edge.x - v.x) * W if v.z > 0 else 0.0
            out[k].append([round(v.x * W, 1), round((1 - v.y) * H, 1), int(seen), round(r, 1)])
    return out


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--shot', required=True, choices=SHOTS)
    ap.add_argument('--out', required=True)
    ap.add_argument('--frames', help='comma list of frames to render as stills; default renders the whole shot')
    ap.add_argument('--coords', help='write tracked pin and landmark positions to this JSON file')
    ap.add_argument('--no-render', action='store_true', help='only track (a separate run keeps the ray-cast tree out of the render)')
    a = ap.parse_args(argv)

    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    frames = SHOTS[a.shot]
    faces = build_terrain(NX if a.shot == 'night' else 2 * ORIGIN)
    world = World()
    cam = build_camera(a.shot)
    tracked = {}
    if a.shot == 'day':
        for name, arrive, *_ in MEMORIES:
            if name != 'lipa':  # Lipa's memory is the one posted in the app
                tracked[name] = build_pin(name, cam, world, rise=arrive + 10, lit=None)
    else:
        for name in ('batulao', 'anilao', 'volcano', 'taal'):
            tracked[name] = build_pin(name, cam, world, rise=None, lit=-8, size=NIGHT_PIN)
        tracked['lipa'] = build_pin('lipa', cam, world, rise=12, lit=12, size=NIGHT_PIN)
        for i, name in enumerate(n for n in PINS if n not in tracked):
            tracked[name] = build_pin(name, cam, world, rise=34 + 5 * i, lit=36 + 5 * i, size=NIGHT_PIN)
    tracked.update(build_landmarks(world))

    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    if a.shot == 'day':
        for f in list(range(0, frames, 4)) + [frames - 1]:
            world.key(f, interp(DAY_HOURS, f)[0])
    else:
        world.key(0, NIGHT_HOUR)
    setup_render(frames)
    os.makedirs(a.out, exist_ok=True)
    report = {'shot': a.shot, 'faces': faces, 'frames': frames, 'objects': len(bpy.data.objects)}

    if a.coords:
        with open(a.coords, 'w') as fh:
            json.dump({'fps': FPS, 'width': W, 'height': H, 'frames': frames, 'pins': track(cam, frames, tracked)}, fh)
        report['coords'] = a.coords

    sc = bpy.context.scene
    if a.no_render:
        pass
    elif a.frames:
        for f in [int(x) for x in a.frames.split(',')]:
            sc.frame_set(f)
            sc.render.filepath = os.path.join(a.out, f'{a.shot}_{f:04d}.png')
            bpy.ops.render.render(write_still=True)
    else:
        sc.render.filepath = os.path.join(a.out, f'{a.shot}_')
        bpy.ops.render.render(animation=True)
    print('@@JSON@@' + json.dumps(report))


main()
