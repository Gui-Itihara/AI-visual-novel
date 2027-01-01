#!/usr/bin/env python3
"""Converte os corpos CC0 "Human Base Meshes 1.4.1" (Blender Studio) para o formato do app.

Entrada: o pacote form3d-basemeshes 0.1.1 descompactado (meshes/*.f3base), de
https://github.com/nodemode-dev/formai-binaries/releases/tag/form3d-basemeshes-0.1.1
Uso: python3 export_blender_human.py <pasta do pacote> <pasta de saída>
Saída por sexo: <sexo>.bin = u32 tamanho do JSON, JSON (alinhado em 4), blocos binários.
"""
import json, struct, sys
import numpy as np

# nome no pacote (VRM) -> nome do osso no esqueleto do Ara (Mixamo)
BONES = {"root": "Hips", "hips": "Hips", "spine": "Spine", "chest": "Spine1", "upperChest": "Spine2", "neck": "Neck",
         "head": "Head", "leftEye": "Head", "rightEye": "Head", "jaw": "Head"}
for side, S in (("left", "Left"), ("right", "Right")):
    for a, b in (("Shoulder", "Shoulder"), ("UpperArm", "Arm"), ("LowerArm", "ForeArm"), ("Hand", "Hand"),
                 ("UpperLeg", "UpLeg"), ("LowerLeg", "Leg"), ("Foot", "Foot"), ("Toes", "ToeBase")):
        BONES[side + a] = S + b
    for finger, F in (("Thumb", "Thumb"), ("Index", "Index"), ("Middle", "Middle"), ("Ring", "Ring"), ("Little", "Pinky")):
        parts = ("Metacarpal", "Proximal", "Distal") if finger == "Thumb" else ("Proximal", "Intermediate", "Distal")
        for i, p in enumerate(parts, 1):
            BONES[side + finger + p] = f"{S}Hand{F}{i}"

def refine(count, sizes, corners):
    """Um nível: vértices antigos, depois meios de aresta (ordem menor/maior), depois centros de face."""
    start = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int64)
    face = np.repeat(np.arange(len(sizes)), sizes)
    k = np.arange(len(corners)) - start[face]
    after = np.where(k + 1 == sizes[face], start[face], np.arange(len(corners)) + 1)
    before = np.where(k == 0, start[face] + sizes[face] - 1, np.arange(len(corners)) - 1)
    edges, edge = np.unique(np.sort(np.stack([corners, corners[after]], 1), 1), axis=0, return_inverse=True)
    edge = edge.reshape(-1)
    mid, centre = count + edge, count + len(edges) + face
    quads = np.stack([corners, mid, centre, mid[before]], 1).reshape(-1)
    def step(v):
        total = np.zeros((len(sizes), v.shape[1]))
        np.add.at(total, face, v[corners])
        return np.concatenate([v, (v[edges[:, 0]] + v[edges[:, 1]]) / 2, total / sizes[:, None]])
    return count + len(edges) + len(sizes), np.full(len(corners), 4), quads, step

def triangles(sizes, corners):
    out, o = [], 0
    for k in sizes:
        out += [(corners[o], corners[o + t], corners[o + t + 1]) for t in range(1, k - 1)]
        o += k
    return np.array(out, "<u4")

def export(source, sex, out):
    raw = open(f"{source}/meshes/body-{sex}-realistic.f3base", "rb").read()
    size = struct.unpack("<I", raw[12:16])[0]
    meta, data = json.loads(raw[16:16 + size]), raw[16 + size:]
    read = lambda ref, kind, width=1: np.frombuffer(data, kind, ref["n"] * width, ref["at"]).reshape(-1, width)
    body = meta["parts"][0]
    cage = read(body["positions"], "<f4", 3).astype(np.float64)
    sizes = read(body["sizes"], "u1").ravel().astype(np.int64) if "sizes" in body else np.full(body["faces"], 4)
    corners = np.frombuffer(data, "<u4", body["indices"]["n"], body["indices"]["at"]).astype(np.int64)
    # pesos da gaiola -> matriz densa pelos ossos do Ara
    w = meta["weights"]
    counts = np.frombuffer(data, "u1", w["counts"]["n"], w["counts"]["at"])
    total = int(counts.sum())
    influences = np.frombuffer(data, "u1", total, w["influences"]["at"])
    values = np.frombuffer(data, "<u2", total, w["values"]["at"]) / 65535
    names = sorted(set(BONES.values()))
    dense = np.zeros((len(cage), len(names)))
    rows = np.repeat(np.arange(len(cage)), counts)
    np.add.at(dense, (rows, [names.index(BONES[w["joints"][i]]) for i in influences]), values)

    positions, weights, count, fs, fc, level1 = cage, dense, len(cage), sizes, corners, None
    for level in range(body["levels"]):
        count, fs, fc, step = refine(count, fs, fc)
        positions = step(positions)
        if level == 0:
            weights, level1 = step(weights), (fs, fc, count)
    fine = positions + np.frombuffer(data, "<i2", body["detail"]["n"] * 3, body["detail"]["at"]).reshape(-1, 3) * body["detail"]["step"]
    sizes1, corners1, n1 = level1
    positions = fine[:n1]  # os primeiros vértices do nível fino são os do nível 1 (e os da gaiola)

    top = np.argsort(-weights, axis=1)[:, :4]
    picked = np.take_along_axis(weights, top, axis=1)
    picked /= picked.sum(axis=1, keepdims=True)

    joints = {}
    for j in meta["joints"]["joints"]:
        if j["name"] in BONES and j["name"] not in ("root", "jaw", "leftEye", "rightEye"):
            joints[BONES[j["name"]]] = sum(share * cage[idx].mean(axis=0) for share, idx in j["of"])

    blocks = [positions.astype("<f4"), top.astype("u1"), np.rint(picked * 255).astype("u1"),
              triangles(sizes, corners), triangles(sizes1, corners1)]
    keys = ["positions", "skinIndex", "skinWeight", "index0", "index1"]
    for part in meta["parts"][1:]:
        if part["role"] != "eye":
            continue
        v = read(part["positions"], "<f4", 3)
        es = read(part["sizes"], "u1").ravel() if "sizes" in part else np.full(part["faces"], 4)
        tris = triangles(es, np.frombuffer(data, "<u4", part["indices"]["n"], part["indices"]["at"]))
        blocks += [v.astype("<f4"), tris]
        keys += [f"eye{part['side']}", f"eye{part['side']}Index"]

    header, body_bytes = {"cageVertices": len(cage), "bones": names, "joints": {k: [round(float(x), 5) for x in v] for k, v in joints.items()}, "blocks": {}}, b""
    for key, block in zip(keys, blocks):
        body_bytes += b"\0" * (-len(body_bytes) % 4)
        header["blocks"][key] = [len(body_bytes), block.size]
        body_bytes += block.tobytes()
    text = json.dumps(header, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    open(f"{out}/{sex}.bin", "wb").write(struct.pack("<I", len(text)) + text + body_bytes)
    print(sex, "vértices", n1, "triângulos", len(blocks[3]), "/", len(blocks[4]), "left x", round(float(joints["LeftArm"][0]), 3))

for sex in ("male", "female"):
    export(sys.argv[1], sex, sys.argv[2])
