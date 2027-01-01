"""FBX -> GLB para o laboratório local, com relatório do que foi (ou não) preservado.

Use somente com modelos que você tem direito de converter (ver README.md desta pasta).
Não edita geometria, esqueleto nem pesos.

  blender -b -P convert_fbx.py -- entrada.fbx saida.glb [--textures PASTA] [--render PASTA]

--textures  procura ali as texturas que o FBX não encontrar e lê arquivos .vmat de mesmo nome do material
--render    salva renders de frente, 3/4, perfil e corpo inteiro para comparar com o navegador
"""
import argparse, json, math, os, re, sys
import bpy
from mathutils import Vector

def arguments():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser()
    p.add_argument("source"); p.add_argument("output")
    p.add_argument("--textures"); p.add_argument("--render")
    return p.parse_args(argv)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]

def bounds():
    points = [o.matrix_world @ Vector(c) for o in meshes() for c in o.bound_box]
    return [min(p[i] for p in points) for i in range(3)], [max(p[i] for p in points) for i in range(3)]

def describe():
    info = {"meshes": [], "armatures": [], "materials": [], "animations": [a.name for a in bpy.data.actions]}
    for o in meshes():
        m = o.data
        m.calc_loop_triangles()
        weights = [len([g for g in v.groups if g.weight > 0]) for v in m.vertices]
        info["meshes"].append({
            "name": o.name, "vertices": len(m.vertices), "triangles": len(m.loop_triangles),
            "uvLayers": len(m.uv_layers), "vertexGroups": len(o.vertex_groups),
            "unweightedVertices": weights.count(0) if o.vertex_groups else None,
            "maxInfluences": max(weights, default=0),
            "shapeKeys": [k.name for k in m.shape_keys.key_blocks][1:] if m.shape_keys else [],
        })
    for o in bpy.context.scene.objects:
        if o.type == "ARMATURE":
            info["armatures"].append({"name": o.name, "bones": [[b.name, b.parent.name if b.parent else None] for b in o.data.bones]})
    for mat in bpy.data.materials:
        if not mat.users:
            continue
        images = [n.image for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image] if mat.use_nodes else []
        info["materials"].append({"name": mat.name, "textures": [
            {"file": os.path.basename(i.filepath) or i.name, "size": list(i.size), "found": i.size[0] > 0} for i in images]})
    if meshes():
        low, high = bounds()
        info["size"] = [round(high[i] - low[i], 4) for i in range(3)]
    return info

def index(folder):
    found = {}
    for root, _, files in os.walk(folder):
        for name in files:
            found.setdefault(name.lower(), os.path.join(root, name))
    return found

def attach_textures(folder):
    """Reaponta imagens perdidas e liga as texturas citadas em .vmat (Source 2)."""
    files, notes = index(folder), []
    for image in bpy.data.images:
        name = os.path.basename(image.filepath.replace("\\", "/")).lower()
        if name in files:
            image.filepath = files[name]; image.reload()
    for mat in bpy.data.materials:
        key = re.sub(r"\.\d+$", "", mat.name.lower().replace("\\", "/")).split("/")[-1]
        key = key if key.endswith(".vmat") else key + ".vmat"
        if key not in files:
            continue
        text = open(files[key], encoding="utf-8", errors="ignore").read()
        mat.use_nodes = True
        tree = mat.node_tree
        shader = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not shader:
            notes.append(f"{mat.name}: sem Principled BSDF"); continue
        for slot, target in (("TextureColor", "Base Color"), ("TextureNormal", "Normal"), ("TextureRoughness", "Roughness")):
            hit = re.search(rf'"?{slot}\w*"?\s+"([^"]+)"', text)
            if not hit:
                continue
            path = files.get(os.path.basename(hit.group(1)).lower())
            if not path:
                notes.append(f"{mat.name}: {slot} ausente ({hit.group(1)})"); continue
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = bpy.data.images.load(path, check_existing=True)
            if target != "Base Color":
                node.image.colorspace_settings.name = "Non-Color"
            if target == "Normal":
                bump = tree.nodes.new("ShaderNodeNormalMap")
                tree.links.new(node.outputs["Color"], bump.inputs["Color"])
                tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
            else:
                tree.links.new(node.outputs["Color"], shader.inputs[target])
    return notes

def render(folder):
    os.makedirs(folder, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"; scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 420, 520
    world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.05, .05, .07, 1)
    for energy, rotation in ((2.5, (50, 0, -30)), (1.0, (65, 0, 55)), (1.5, (60, 0, 160))):
        light = bpy.data.lights.new("sun", "SUN"); light.energy = energy
        o = bpy.data.objects.new("sun", light); scene.collection.objects.link(o)
        o.rotation_euler = [math.radians(a) for a in rotation]
    camera = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", camera)
    scene.collection.objects.link(cam); scene.camera = cam
    low, high = bounds()
    height, cx, cy = high[2] - low[2], (low[0] + high[0]) / 2, (low[1] + high[1]) / 2
    for name, angle, body in (("frente", 0, False), ("tresquartos", 45, False), ("perfil", 90, False), ("corpo", 0, True)):
        target = Vector((cx, cy, low[2] + height * (.5 if body else .915)))
        distance = height * (1.9 if body else .62)
        camera.sensor_fit = "VERTICAL"; camera.angle_y = math.radians(31 if body else 24)
        a = math.radians(angle)
        cam.location = target + Vector((math.sin(a) * distance, -math.cos(a) * distance, 0))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(folder, name + ".png")
        bpy.ops.render.render(write_still=True)

def main():
    args = arguments()
    reset()
    bpy.ops.import_scene.fbx(filepath=os.path.abspath(args.source), use_anim=True)
    notes = attach_textures(os.path.abspath(args.textures)) if args.textures else []
    before = describe()
    if args.render:
        render(os.path.abspath(args.render))
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.output), export_format="GLB",
                              export_skins=True, export_morph=True, export_animations=True,
                              export_all_influences=False, export_cameras=False, export_lights=False)
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.output))
    after = describe()
    total = lambda d, k: sum(m[k] for m in d["meshes"])
    check = {
        "triangles": [total(before, "triangles"), total(after, "triangles")],
        "shapeKeys": [sum(len(m["shapeKeys"]) for m in d["meshes"]) for d in (before, after)],
        "bones": [sum(len(a["bones"]) for a in d["armatures"]) for d in (before, after)],
        "missingTextures": [t["file"] for m in before["materials"] for t in m["textures"] if not t["found"]],
        "materialsWithoutTexture": [m["name"] for m in before["materials"] if not m["textures"]],
    }
    report = {"source": before, "glb": after, "check": check, "notes": notes}
    with open(os.path.splitext(args.output)[0] + ".report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)
    print("CONVERSAO", json.dumps(check), notes)

main()
