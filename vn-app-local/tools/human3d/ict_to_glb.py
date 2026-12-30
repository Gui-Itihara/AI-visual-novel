"""Converte o ICT-FaceKit (MIT, github.com/ICT-VGL/ICT-FaceKit) numa cabeça GLB
com morph targets ARKit, para testar o renderizador 3D. Requer numpy.
Uso: python ict_to_glb.py <pasta FaceXModel> <saida.glb>
"""
import json, struct, sys
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]

def read(name, faces=False):
    v, f = [], []
    for line in open(f"{SRC}/{name}.obj"):
        if line.startswith("v "): v.append(line.split()[1:4])
        elif faces and line.startswith("f "): f.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
    v = np.array(v, dtype=np.float32)
    return (v, f) if faces else v

base, polys = read("generic_neutral_mesh", faces=True)
marks = json.load(open(f"{SRC}/vertex_indices.json"))["idx_to_landmark_verts"]

SHAPES = {"browInnerUp": ["browInnerUp_L", "browInnerUp_R"], "jawOpen": ["jawOpen"], "mouthPucker": ["mouthPucker"]}
for n in ["browDown", "browOuterUp", "cheekSquint", "eyeBlink", "eyeLookDown", "eyeLookIn", "eyeLookOut", "eyeLookUp",
          "eyeSquint", "eyeWide", "mouthFrown", "mouthPress", "mouthSmile", "mouthStretch", "noseSneer"]:
    SHAPES[n + "Left"] = [n + "_L"]
    SHAPES[n + "Right"] = [n + "_R"]
deltas = {k: sum(read(s) - base for s in v) for k, v in SHAPES.items()}

# Cores por vértice: o kit leve não traz texturas.
def near(line, radius):
    d = np.full(len(base), 1e9)
    for a, b in zip(line[:-1], line[1:]):
        pa, ab = base[:, :2] - base[a, :2], base[b, :2] - base[a, :2]
        t = np.clip(pa @ ab / max(ab @ ab, 1e-9), 0, 1)
        d = np.minimum(d, np.linalg.norm(pa - t[:, None] * ab, axis=1))
    return np.clip(1.6 - d / radius, 0, 1)[:, None]

def inside(ring):
    poly = base[ring, :2]; hit = np.zeros(len(base), bool)
    for (x1, y1), (x2, y2) in zip(poly, np.roll(poly, -1, axis=0)):
        if y1 != y2:
            hit ^= ((y1 > base[:, 1]) != (y2 > base[:, 1])) & (base[:, 0] < (x2 - x1) * (base[:, 1] - y1) / (y2 - y1) + x1)
    return hit[:, None]

def linear(c): return (np.array(c) / 255.0) ** 2.2
color = np.tile(linear((205, 156, 132)), (len(base), 1))
face = np.arange(len(base))[:, None] <= 9408
size = np.linalg.norm(base[marks[36]] - base[marks[45]])
for ring in (marks[17:22], marks[22:27]):
    w = near(ring, size * .035) * face
    color = color * (1 - w) + linear((70, 45, 34)) * w
lips = inside(marks[48:60]) & ~inside(marks[60:68]) & face
color = np.where(lips, linear((170, 88, 88)), color)
color[11248:14062] = linear((110, 50, 50))
color[14062:17039] = linear((165, 75, 80))
color[17039:21451] = linear((225, 215, 200))

def part(lo, hi):
    return [p for p in polys if lo <= p[0] <= hi]

PARTS = {"head": part(0, 21450), "eyeLeft": None, "eyeRight": None}
for name, (lo, hi) in {"a": (21451, 23020), "b": (23021, 24590)}.items():
    side = "eyeLeft" if base[lo:hi + 1, 0].mean() > 0 else "eyeRight"
    PARTS[side] = (part(lo, hi), lo, hi)

binary, views, accessors, meshes, nodes = bytearray(), [], [], [], []
def accessor(array, kind, ctype=5126, bounds=False):
    while len(binary) % 4: binary.append(0)
    views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": array.nbytes})
    binary.extend(array.tobytes())
    acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(array), "type": kind}
    if bounds: acc["min"], acc["max"] = array.min(0).tolist(), array.max(0).tolist()
    accessors.append(acc)
    return len(accessors) - 1

for name, data in PARTS.items():
    faces, colors, pivot, morph = data, color, np.zeros(3, np.float32), name == "head"
    if not morph:
        faces, lo, hi = data
        pts = base[lo:hi + 1]
        pivot = (pts.max(0) + pts.min(0)) / 2
        radius = (pts[:, 0].max() - pts[:, 0].min()) / 2
        r = np.linalg.norm(base[:, :2] - pivot[:2], axis=1) / radius
        front = base[:, 2] > pivot[2]
        colors = np.tile(linear((225, 218, 212)), (len(base), 1))
        colors[(r < .5) & front] = linear((88, 104, 96))
        colors[(r < .2) & front] = linear((18, 14, 14))
    tris = [t for p in faces for i in range(1, len(p) - 1) for t in (p[0], p[i], p[i + 1])]
    used, index = np.unique(np.array(tris), return_inverse=True)
    index = index.astype(np.uint32).reshape(-1)
    pos = (base[used] - pivot).astype(np.float32)
    normal = np.zeros_like(pos)
    t = index.reshape(-1, 3)
    fn = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
    for i in range(3): np.add.at(normal, t[:, i], fn)
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
    prim = {"attributes": {"POSITION": accessor(pos, "VEC3", bounds=True), "NORMAL": accessor(normal, "VEC3"),
                           "COLOR_0": accessor(colors[used].astype(np.float32), "VEC3")},
            "indices": accessor(index, "SCALAR", 5125), "material": 0}
    mesh = {"primitives": [prim]}
    if morph:
        prim["targets"] = [{"POSITION": accessor(d[used].astype(np.float32), "VEC3", bounds=True)} for d in deltas.values()]
        mesh["extras"] = {"targetNames": list(deltas)}
    meshes.append(mesh)
    nodes.append({"name": name, "mesh": len(meshes) - 1, "translation": pivot.tolist()})

gltf = {"asset": {"version": "2.0", "copyright": "ICT-FaceKit (c) 2020 USC ICT, MIT"}, "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": meshes,
        "materials": [{"pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .65}, "doubleSided": True}],
        "buffers": [{"byteLength": len(binary)}], "bufferViews": views, "accessors": accessors}
head = json.dumps(gltf).encode()
head += b" " * (-len(head) % 4)
binary.extend(b"\0" * (-len(binary) % 4))
with open(OUT, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(binary)))
    f.write(struct.pack("<I4s", len(head), b"JSON") + head)
    f.write(struct.pack("<I4s", len(binary), b"BIN\0") + bytes(binary))
print("ok", OUT, len(binary) // 1024, "KB")
