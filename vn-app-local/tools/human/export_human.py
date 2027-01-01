"""Converte os FBX Human da SUA instalacao do s&box em GLB local (nunca versionar).
blender -b --factory-startup -P tools/human/export_human.py -- [--sbox PASTA]"""
import bpy, json, math, re, sys
from pathlib import Path
from mathutils import Vector

REL = Path("addons/citizen/Assets/models/citizen_human")
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
roots = [Path(args[args.index("--sbox") + 1])] if "--sbox" in args else []
libs = [Path(f"{d}:/{p}") for d in "CDEF" for p in ("Program Files (x86)/Steam", "Steam", "SteamLibrary")]
libs += [Path.home() / ".steam/steam", Path.home() / ".local/share/Steam"]
for lib in list(libs):
    vdf = lib / "steamapps/libraryfolders.vdf"
    if vdf.is_file():
        libs += [Path(p.replace("\\\\", "/")) for p in re.findall(r'"path"\s+"([^"]+)"', vdf.read_text(errors="ignore"))]
roots += [lib / "steamapps/common/sbox" for lib in libs]
root = next((r for r in roots if (r / REL).is_dir()), None)
if not root:
    sys.exit("s&box nao encontrado. Use --sbox PASTA_DA_INSTALACAO. Procurei:\n" + "\n".join(map(str, roots)))

out = Path(__file__).resolve().parents[2] / "public/models/local-human"
out.mkdir(parents=True, exist_ok=True)
vmats = {p.stem.lower(): p for p in (root / "addons/citizen/Assets").rglob("*.vmat")}
report = {"source": str(root / REL), "files": sorted(p.name for p in (root / REL).iterdir()), "models": {}}
vmdl = root / REL / "human.vmdl"
report["vmdl_remaps"] = re.findall(r'from\s*=\s*"([^"]+)"\s*to\s*=\s*"([^"]+)"', vmdl.read_text(errors="ignore")) if vmdl.is_file() else []
remap = {Path(a).stem.lower(): Path(b).stem.lower() for a, b in report["vmdl_remaps"]}

def texture(vmat, key):
    found = re.search(rf'"?{key}"?\s+"([^"]+)"', vmat.read_text(errors="ignore"))
    if not found:
        return None
    for base in (root / "addons/citizen/Assets", root / "core"):
        if (base / found[1]).is_file() and not found[1].endswith("_c"):
            return base / found[1]

def wire(mat, notes):
    name = re.sub(r"\.\d+$", "", Path(mat.name).stem.lower())
    vmat = vmats.get(remap.get(name, name))
    entry = notes[mat.name] = {"vmat": vmat.name if vmat else None, "wired": []}
    if not vmat:
        return
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    for key, socket in (("TextureColor", "Base Color"), ("TextureNormal", "Normal")):
        file = texture(vmat, key)
        if not bsdf or not file:
            continue
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(file), check_existing=True)
        source = node.outputs["Color"]
        if socket == "Normal":
            node.image.colorspace_settings.name = "Non-Color"
            normal = tree.nodes.new("ShaderNodeNormalMap")
            tree.links.new(source, normal.inputs["Color"])
            source = normal.outputs["Normal"]
        tree.links.new(source, bsdf.inputs[socket])
        entry["wired"].append(key)

def render(meshes, sex):
    pts = [m.matrix_world @ Vector(c) for m in meshes for c in m.bound_box]
    low, high = min(p.z for p in pts), max(p.z for p in pts)
    h = high - low
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 640, 800
    scene.world = bpy.data.worlds.new("w")
    scene.world.color = (0.09, 0.085, 0.14)
    for angle, power in ((-35, 3.0), (55, 1.0), (150, 2.0)):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = power
        sun.rotation_euler = (math.radians(60), 0, math.radians(angle))
        scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 85
    scene.collection.objects.link(cam)
    scene.camera = cam
    for view, angle, body in (("frontal", 0, False), ("tres-quartos", 40, False), ("perfil", 90, False), ("corpo", 0, True)):
        target = Vector((0, 0, low + h * (0.5 if body else 0.9)))
        dist = h * (2.9 if body else 0.85)
        a = math.radians(angle)
        cam.location = target + Vector((math.sin(a) * dist, -math.cos(a) * dist, 0))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out / f"blender-{sex}-{view}.png")
        bpy.ops.render.render(write_still=True)
    return round(h, 3)

for sex in ("male", "female"):
    fbx = root / REL / f"citizen_human_{sex}_REF.fbx"
    if not fbx.is_file():
        report["models"][sex] = {"missing": str(fbx)}
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(fbx))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    materials = {}
    for mat in bpy.data.materials:
        wire(mat, materials)
    bpy.ops.export_scene.gltf(filepath=str(out / f"{sex}.glb"), export_format="GLB",
        export_skins=True, export_morph=True, export_animations=True)
    report["models"][sex] = {
        "meshes": {m.name: {"vertices": len(m.data.vertices), "polygons": len(m.data.polygons), "uvs": len(m.data.uv_layers),
            "shape_keys": [k.name for k in m.data.shape_keys.key_blocks] if m.data.shape_keys else [],
            "max_influences": max((len(v.groups) for v in m.data.vertices), default=0)} for m in meshes},
        "bones": [b.name for a in bpy.data.armatures for b in a.bones],
        "materials": materials, "glb_bytes": (out / f"{sex}.glb").stat().st_size,
    }
    report["models"][sex]["height"] = render(meshes, sex)
(out / "report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
print("Pronto:", out)
