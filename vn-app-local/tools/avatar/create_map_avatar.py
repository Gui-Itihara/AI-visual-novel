import bpy
import math
import os
import random
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "models")
PREVIEW_DIR = os.path.join(ROOT, "tools", "avatar", "renders")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)
GLB_PATH = os.path.join(OUT_DIR, "map-avatar-rigged.glb")
BLEND_PATH = os.path.join(OUT_DIR, "map-avatar-rigged.blend")
FACE_PATH = os.path.join(ROOT, "public", "avatars", "test-3d-cutout.png")

random.seed(8142)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.armatures):
    for data in list(datablocks):
        if data.users == 0:
            datablocks.remove(data)

def make_tile(name, base, size=256, weave="knit"):
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            if weave == "knit":
                ridge = 0.026 if (x + y * 2) % 7 in (0, 1) else -0.012
                fine = 0.012 if y % 3 == 0 else -0.004
            else:
                ridge = 0.035 if (x - y) % 9 in (0, 1) else -0.018
                fine = 0.012 if x % 5 == 0 else -0.003
            noise = (((x * 37 + y * 91 + (x * y) % 53) % 101) / 100.0 - .5) * .018
            delta = ridge + fine + noise
            i = (y * size + x) * 4
            pixels[i:i+4] = [max(0, min(1, c + delta)) for c in base] + [1.0]
    image.pixels.foreach_set(pixels)
    image.file_format = "PNG"
    image.filepath_raw = os.path.join(OUT_DIR, name.lower().replace(" ", "-") + ".png")
    image.save()
    image.pack()
    return image

def material(name, color, roughness=.8, tile=None, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if tile:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = tile
        tex.interpolation = "Linear"
        tex.extension = "REPEAT"
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat

knit = make_tile("Pink knit", (.72, .105, .32), weave="knit")
denim = make_tile("Blue denim", (.045, .19, .33), weave="denim")
shirt_mat = material("Sweater • rose knit", (.72, .105, .32), .94, knit)
jeans_mat = material("Jeans • blue denim", (.045, .19, .33), .9, denim)
skin_mat = material("Skin • warm porcelain", (.72, .48, .37), .66)
hair_mat = material("Hair • dimensional honey blonde", (.31, .16, .065), .78)
hair_light = material("Hair • sunlit strands", (.58, .37, .17), .76)
shoe_mat = material("Shoes • soft leather", (.055, .045, .04), .74)
sole_mat = material("Soles • warm rubber", (.78, .75, .69), .87)
eye_white = material("Eyes • ivory", (.86, .82, .76), .34)
iris_mat = material("Eyes • blue grey iris", (.18, .32, .37), .28)
pupil_mat = material("Eyes • pupil", (.025, .02, .018), .22)
brow_mat = material("Brows • ash blonde", (.45, .29, .17), .84)
lip_mat = material("Lips • muted rose", (.52, .18, .19), .56)
seam_mat = material("Thread • pale rose", (.92, .42, .56), .88)

body_parts = []
def ellipsoid(name, loc, scale, seg=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for p in obj.data.polygons:
        p.use_smooth = True
    body_parts.append(obj)
    return obj

# Fused anatomical masses make the neck, shoulders, torso and limbs one surface.
ellipsoid("pelvis volume", (0, 0, .88), (.202, .135, .18))
ellipsoid("waist volume", (0, 0, 1.055), (.153, .116, .20))
ellipsoid("abdomen volume", (0, -.002, 1.205), (.171, .127, .16))
ellipsoid("ribcage volume", (0, -.004, 1.34), (.205, .136, .185))
ellipsoid("shoulder bridge", (0, 0, 1.468), (.216, .125, .105))
ellipsoid("neck", (0, .006, 1.565), (.066, .062, .15))

for side in (-1, 1):
    # Deltoid into tapered upper arm, elbow, forearm and palm.
    ellipsoid("shoulder", (side*.217, 0, 1.423), (.078, .103, .092))
    ellipsoid("upper arm", (side*.278, -.002, 1.245), (.060, .067, .19))
    ellipsoid("elbow", (side*.320, -.004, 1.085), (.049, .055, .064))
    ellipsoid("forearm", (side*.348, -.012, .936), (.048, .056, .157))
    ellipsoid("wrist", (side*.364, -.018, .812), (.036, .041, .061))
    ellipsoid("palm", (side*.377, -.027, .758), (.044, .032, .064))
    for finger in range(4):
        fx = side*(.375 + finger*.020)
        ellipsoid("finger", (fx, -.034, .697-(.008 if finger in (0, 3) else 0)), (.012, .013, .055), 16, 10)
    ellipsoid("thumb", (side*.455, -.035, .758), (.018, .018, .047), 16, 10)

    # Softly joined hips, knees, calves and ankles in a relaxed A stance.
    ellipsoid("hip", (side*.11, .004, .805), (.112, .108, .17))
    ellipsoid("thigh", (side*.115, .002, .637), (.101, .095, .25))
    ellipsoid("knee", (side*.129, -.002, .425), (.073, .078, .092))
    ellipsoid("calf", (side*.132, .005, .25), (.073, .079, .205))
    ellipsoid("ankle", (side*.132, .003, .094), (.054, .059, .078))

# Skull; reshape the jaw before joining it to the neck and body.
head = ellipsoid("head volume", (0, -.002, 1.704), (.115, .103, .14), 40, 32)
for v in head.data.vertices:
    rel = v.co.z / .14
    taper = .77 + .23 * max(0, min(1, (rel + .78) / .9))
    v.co.x *= taper
    v.co.y *= .96 if rel < -.35 else 1.0

# Fuse the body with a fine voxel field, then smooth the shared junctions.
bpy.ops.object.select_all(action="DESELECT")
for obj in body_parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = body_parts[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = "Continuous human surface"
remesh = body.modifiers.new("Fuse anatomical transitions", "REMESH")
remesh.mode = "VOXEL"
remesh.voxel_size = .018
remesh.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier=remesh.name)
smooth = body.modifiers.new("Relax voxel surface", "SMOOTH")
smooth.factor = 1.12
smooth.iterations = 5
bpy.ops.object.modifier_apply(modifier=smooth.name)
for p in body.data.polygons:
    p.use_smooth = True

body.data.materials.clear()
for mat in (skin_mat, shirt_mat, jeans_mat):
    body.data.materials.append(mat)
for poly in body.data.polygons:
    world_center = body.matrix_world @ poly.center
    x, z = abs(world_center.x), world_center.z
    if z < .83 and x > .31:
        poly.material_index = 0
    elif .91 < z < 1.575 and ((x < .275) or (.26 < x < .44 and z < 1.49)):
        poly.material_index = 1
    elif .095 < z < .94 and x < .25:
        poly.material_index = 2
    else:
        poly.material_index = 0

# Shallow facial relief gives the side view a nose and ears with real depth.
face_details = []
for side in (-1,1):
    ear = ellipsoid("Ear", (side*.112, -.002, 1.684), (.017, .014, .030), 24, 16)
    ear.data.materials.append(skin_mat)
    face_details.append(ear)
nose_bridge = ellipsoid("Nose bridge", (0, -.106, 1.681), (.009, .011, .035), 24, 16)
nose_bridge.data.materials.append(skin_mat)
face_details.append(nose_bridge)
nose_tip = ellipsoid("Nose tip", (0, -.118, 1.657), (.014, .012, .013), 24, 16)
nose_tip.data.materials.append(skin_mat)
face_details.append(nose_tip)

# Fine UVs for the textile tiles.
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=.012, angle_limit=math.radians(68))
bpy.ops.object.mode_set(mode="OBJECT")

def mesh_object(name, verts, faces, mat, uv_coords=None):
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    if uv_coords:
        layer = mesh.uv_layers.new(name="UVMap")
        for poly in mesh.polygons:
            for loop_index in poly.loop_indices:
                vertex_index = mesh.loops[loop_index].vertex_index
                layer.data[loop_index].uv = uv_coords[vertex_index]
    return obj

# A curved facial texture patch follows the ellipsoid instead of standing flat.
face_mesh = None
if os.path.exists(FACE_PATH):
    face_img = bpy.data.images.load(FACE_PATH, check_existing=True)
    face_mat = bpy.data.materials.new("Facial portrait texture")
    face_mat.use_nodes = True
    nodes, links = face_mat.node_tree.nodes, face_mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = face_img
    tex.interpolation = "Linear"
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = .78
    try:
        face_mat.surface_render_method = "DITHERED"
    except Exception:
        pass
    verts, faces, uvs = [], [], []
    rows, cols = 72, 64
    for j in range(rows+1):
        v = j/rows
        z = 1.842 - v*.276
        dz = (z-1.704)/.14
        row_width = .115*math.sqrt(max(.001, 1-dz*dz))
        for i in range(cols+1):
            u = i/cols
            x = (u-.5)*2*row_width
            q = max(.001, 1-(x/.115)**2-dz*dz)
            nose = .009*math.exp(-((x/.022)**2)-(((z-1.662)/.036)**2))
            y = -.104*math.sqrt(q)-.003-nose
            verts.append((x, y, z))
            src_x = u
            src_y_top = .015+v*.78
            uvs.append((src_x, 1-src_y_top))
            if i < cols and j < rows:
                a = j*(cols+1)+i
                b = a+cols+1
                faces.append((a, a+1, b+1, b))
    face_mesh = mesh_object("Curved facial portrait", verts, faces, face_mat, uvs)

# Hair cap with a high forehead and a lower nape line.
hair_verts, hair_faces = [], []
rows, cols = 26, 72
for j in range(rows+1):
    t = j/rows
    for i in range(cols+1):
        phi = i/cols*math.tau
        front = max(0, math.sin(phi))
        back = max(0, -math.sin(phi))
        end = 1.08 + .34*(1-front) + 1.52*back
        theta = t*end
        hair_verts.append((.122*math.sin(theta)*math.cos(phi),
                           -.107*math.sin(theta)*math.sin(phi)+.008,
                           1.704+.146*math.cos(theta)))
        if i < cols and j < rows:
            a = j*(cols+1)+i
            b = a+cols+1
            hair_faces.append((a, a+1, b+1, b))
cap = mesh_object("Scalp shell", hair_verts, hair_faces, hair_mat)
cap_solid = cap.modifiers.new("Hair shell thickness", "SOLIDIFY")
cap_solid.thickness = .006
cap_solid.offset = 0
cap_bevel = cap.modifiers.new("Soft hairline", "SUBSURF")
cap_bevel.levels = 1

# Layered back volume and tapered, flowing locks (broad elliptical clumps).
hair_parts = [cap]
hair_verts, hair_faces = [], []
hair_rows, hair_cols = 38, 32
for j in range(hair_rows+1):
    t = j/hair_rows
    width = .006 + .119*math.sin(min(1, t*1.8)*math.pi/2)
    for i in range(hair_cols+1):
        u = i/hair_cols
        x = (u-.5)*2*width
        across = (u-.5)*2
        z = 1.818 - t*.455 + .10*(abs(across)**1.7)*(t**5)
        y = .103 + .017*math.sqrt(max(0, 1-across*across)) + .004*math.sin(t*math.pi*2+across*4)
        hair_verts.append((x,y,z))
        if i < hair_cols and j < hair_rows:
            a=j*(hair_cols+1)+i;b=a+hair_cols+1
            hair_faces.append((a,a+1,b+1,b))
mass = mesh_object("Back hair curtain", hair_verts, hair_faces, hair_mat)
solid = mass.modifiers.new("Fine hair shell", "SOLIDIFY")
solid.thickness = .012
solid.offset = 0
bpy.context.view_layer.objects.active = mass
bpy.ops.object.modifier_apply(modifier=solid.name)
soft_edges = mass.modifiers.new("Soft layered hair edges", "SUBSURF")
soft_edges.levels = 2
bpy.ops.object.modifier_apply(modifier=soft_edges.name)
hair_parts.append(mass)

def bezier(p0, p1, p2, p3, t):
    q = 1-t
    return Vector(p0)*(q*q*q)+Vector(p1)*(3*q*q*t)+Vector(p2)*(3*q*t*t)+Vector(p3)*(t*t*t)

def hair_lock(index, p0, p1, p2, p3, width, mat):
    verts, faces = [], []
    steps, radial = 18, 8
    for k in range(steps+1):
        t = k/steps
        center = bezier(p0,p1,p2,p3,t)
        tangent = (bezier(p0,p1,p2,p3,min(1,t+.005))-bezier(p0,p1,p2,p3,max(0,t-.005))).normalized()
        side = Vector((1,0,0)) - tangent*tangent.x
        if side.length < .01:
            side = Vector((0,1,0))
        side.normalize()
        normal = tangent.cross(side).normalized()
        taper = (0.55+0.45*math.sin(min(1,t*5)*math.pi/2)) * max(.12, (1-t)**.23)
        for s in range(radial):
            a = s/radial*math.tau
            p = center + side*(math.cos(a)*width*taper) + normal*(math.sin(a)*width*.38*taper)
            verts.append(tuple(p))
        if k < steps:
            for s in range(radial):
                a=k*radial+s;b=k*radial+(s+1)%radial
                c=(k+1)*radial+(s+1)%radial;d=(k+1)*radial+s
                faces.append((a,b,c,d))
    obj = mesh_object("Hair lock %02d"%index, verts, faces, mat)
    hair_parts.append(obj)
    return obj

idx = 0
# Fine, curved locks laid across the rear hair curtain.
for n in range(23):
    t=n/22
    x0=(t-.5)*.205
    x3=x0*.88
    z3=1.405+(.018 if n%4==0 else 0)
    hair_lock(idx,(x0,.075,1.79-abs(t-.5)*.035),(x0*1.02,.116,1.68),(x3,.143,1.53),(x3,.125,z3),.009+(n%3)*.0015,hair_light if n%4==0 else hair_mat)
    idx+=1
# Side locks sweep around the temples and rest over the shoulders.
for side in (-1,1):
    for n in range(3):
        x=side*(.085+n*.014)
        hair_lock(idx,(side*.045,-.082,1.77),(side*.12,-.048,1.68),(side*.14,.018,1.52),(side*.105,.064,1.40),.011,hair_light if n==1 else hair_mat)
        idx+=1

# Rounded stitched collar and simple seam details.
def curve_tube(name, points, radius, mat):
    curve=bpy.data.curves.new(name+" curve","CURVE")
    curve.dimensions="3D";curve.resolution_u=18;curve.bevel_depth=radius;curve.bevel_resolution=3
    spline=curve.splines.new("POLY");spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):p.co=(*co,1)
    obj=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
    return obj

collar_points=[]
for i in range(64):
    a=i/64*math.tau
    collar_points.append((.077*math.cos(a),.068*math.sin(a),1.495))
collar=curve_tube("Ribbed sweater neckline",collar_points,.009,shirt_mat)

# Shoes with a rounded upper and an outsole that meets the ground.
shoe_parts=[]
for side in (-1,1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(side*.132,-.055,.065))
    shoe=bpy.context.object;shoe.name="Sneaker upper";shoe.dimensions=(.145,.25,.092)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=shoe.modifiers.new("Rounded shoe silhouette","BEVEL");bevel.width=.045;bevel.segments=5
    bpy.context.view_layer.objects.active=shoe;bpy.ops.object.modifier_apply(modifier=bevel.name)
    shoe.data.materials.append(shoe_mat)
    for p in shoe.data.polygons:p.use_smooth=True
    shoe_parts.append(shoe)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(side*.132,-.055,.019))
    sole=bpy.context.object;sole.name="Sneaker sole";sole.dimensions=(.15,.258,.026)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=sole.modifiers.new("Sole roundover","BEVEL");bevel.width=.012;bevel.segments=3
    bpy.context.view_layer.objects.active=sole;bpy.ops.object.modifier_apply(modifier=bevel.name)
    sole.data.materials.append(sole_mat)
    for p in sole.data.polygons:p.use_smooth=True
    shoe_parts.append(sole)

# Humanoid skeleton in a relaxed A-pose with forearms slightly flexed.
arm_data=bpy.data.armatures.new("Humanoid skeleton")
arm=bpy.data.objects.new("Humanoid rig",arm_data)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm;arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bones={}
def bone(name,head,tail,parent=None,connect=False):
    b=arm_data.edit_bones.new(name);b.head=head;b.tail=tail
    if parent:b.parent=bones[parent];b.use_connect=connect
    bones[name]=b;return b
bone("root",(0,0,0),(0,0,.87))
bone("pelvis",(0,0,.87),(0,0,1.02),"root")
bone("spine",(0,0,1.02),(0,0,1.24),"pelvis",True)
bone("chest",(0,0,1.24),(0,0,1.43),"spine",True)
bone("neck",(0,.006,1.43),(0,.006,1.57),"chest",True)
bone("head",(0,0,1.57),(0,0,1.82),"neck",True)
for side,label in ((-1,"L"),(1,"R")):
    bone("clavicle."+label,(0,0,1.405),(side*.245,0,1.414),"chest")
    bone("upperArm."+label,(side*.245,0,1.414),(side*.34,-.004,1.085),"clavicle."+label)
    bone("lowerArm."+label,(side*.34,-.004,1.085),(side*.391,-.018,.812),"upperArm."+label,True)
    bone("hand."+label,(side*.391,-.018,.812),(side*.405,-.03,.70),"lowerArm."+label,True)
    for f in range(4):
        fx=side*(.375+f*.020)
        bone("finger%d.%s"%(f+1,label),(fx,-.034,.72),(fx,-.035,.646),"hand."+label)
    bone("thumb."+label,(side*.444,-.03,.77),(side*.475,-.03,.72),"hand."+label)
    bone("thigh."+label,(side*.12,.004,.86),(side*.129,-.002,.425),"pelvis")
    bone("calf."+label,(side*.129,-.002,.425),(side*.132,.003,.094),"thigh."+label,True)
    bone("foot."+label,(side*.132,.003,.094),(side*.132,-.18,.055),"calf."+label,True)
    bone("toe."+label,(side*.132,-.12,.055),(side*.132,-.19,.05),"foot."+label)
    bone("hairSide.%s.1"%label,(side*.065,.02,1.78),(side*.12,.07,1.58),"head")
    bone("hairSide.%s.2"%label,(side*.12,.07,1.58),(side*.105,.07,1.40),"hairSide.%s.1"%label,True)
bone("hairBack.1",(0,.025,1.80),(0,.08,1.62),"head")
bone("hairBack.2",(0,.08,1.62),(0,.09,1.40),"hairBack.1",True)
bpy.ops.object.mode_set(mode="OBJECT")
for b in arm.data.bones:b.use_deform=b.name not in ("root",)

def segment_dist(p,a,b):
    ab=b-a
    denom=ab.length_squared
    t=0 if denom<1e-10 else max(0,min(1,(p-a).dot(ab)/denom))
    return (p-(a+ab*t)).length

def bind_by_distance(obj, arm_obj, sigma=.075):
    obj.parent=arm_obj
    mod=obj.modifiers.new("Humanoid skin","ARMATURE");mod.object=arm_obj
    deform_bones=[b for b in arm_obj.data.bones if b.use_deform]
    groups={b.name:obj.vertex_groups.new(name=b.name) for b in deform_bones}
    heads={b.name:Vector(b.head_local) for b in deform_bones}
    tails={b.name:Vector(b.tail_local) for b in deform_bones}
    bucket={b.name:[] for b in deform_bones}
    for vertex in obj.data.vertices:
        p=obj.matrix_world @ vertex.co
        candidates=[]
        for b in deform_bones:
            d=segment_dist(p,heads[b.name],tails[b.name])
            w=math.exp(-(d*d)/(2*sigma*sigma))
            candidates.append((w,b.name))
        candidates.sort(reverse=True)
        top=candidates[:4];total=sum(w for w,_ in top) or 1
        for w,name in top:
            if w/total>.015:bucket[name].append((vertex.index,w/total))
    for name,weights in bucket.items():
        for start in range(0,len(weights),512):
            batch=weights[start:start+512]
            for index,weight in batch:groups[name].add([index],weight,"REPLACE")

bind_by_distance(body,arm,.085)
for obj in face_details:
    bind_by_distance(obj,arm,.032)
if face_mesh:
    face_mesh.parent=arm
    face_group=face_mesh.vertex_groups.new(name="head")
    face_group.add(list(range(len(face_mesh.data.vertices))),1.0,"REPLACE")
    face_mod=face_mesh.modifiers.new("Head attachment","ARMATURE");face_mod.object=arm
for obj in hair_parts:
    if obj is cap:
        obj.parent=arm
        g=obj.vertex_groups.new(name="head");g.add(list(range(len(obj.data.vertices))),1.0,"REPLACE")
        m=obj.modifiers.new("Hair follows head","ARMATURE");m.object=arm
    else:
        bind_by_distance(obj,arm,.065)
for obj in shoe_parts:
    bind_by_distance(obj,arm,.045)

# Render and authoring cameras.
def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

world=bpy.context.scene.world
world.color=(.17,.17,.17)
world.use_nodes=True
world.node_tree.nodes["Background"].inputs["Color"].default_value=(.31,.34,.39,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value=.55
def area(name,loc,power,size,color):
    light_data=bpy.data.lights.new(name,"AREA");light_data.energy=power;light_data.shape="DISK";light_data.size=size;light_data.color=color
    obj=bpy.data.objects.new(name,light_data);bpy.context.collection.objects.link(obj);obj.location=loc;aim(obj,(0,0,1))
area("Key softbox",(-3,-4,4),470,3.2,(1.0,.82,.72))
area("Fill softbox",(3,-2,2.8),280,3.0,(.72,.83,1.0))
area("Hair rim",(0,2.5,3.4),430,2.8,(1.0,.78,.55))

scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=16
scene.render.resolution_x=700;scene.render.resolution_y=875;scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.film_transparent=False
scene.world.color=(.2,.2,.2)
scene.view_settings.view_transform="AgX"
camera_data=bpy.data.cameras.new("Inspection camera")
camera=bpy.data.objects.new("Inspection camera",camera_data);bpy.context.collection.objects.link(camera)
camera_data.type="ORTHO";camera_data.ortho_scale=2.08
scene.camera=camera
camera.location=(2.4,-4.5,2.3);aim(camera,(0,0,1.0))
scene.render.filepath=os.path.join(PREVIEW_DIR,"avatar-front.png")
bpy.ops.render.render(write_still=True)
camera.location=(2.4,4.5,2.25);aim(camera,(0,0,1.0))
scene.render.filepath=os.path.join(PREVIEW_DIR,"avatar-back.png")
bpy.ops.render.render(write_still=True)
camera.location=(4.5,-2.4,2.25);aim(camera,(0,0,1.0))
scene.render.filepath=os.path.join(PREVIEW_DIR,"avatar-profile.png")
bpy.ops.render.render(write_still=True)

# Save editable authoring project, then export a portable rigged GLB.
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=GLB_PATH,export_format="GLB",export_skins=True,export_animations=False,export_yup=True,export_materials="EXPORT",export_lights=False,export_cameras=False)
print("Wrote",GLB_PATH)
