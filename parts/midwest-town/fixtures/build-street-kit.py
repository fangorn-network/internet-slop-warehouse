"""Author the Greywater street hardware and dead hardwood kit in Blender."""
# SPDX-License-Identifier: MIT
from math import cos, sin, pi
from pathlib import Path
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def standard(name, color, metal=0, rough=.8):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    return mat


steel=standard("Galvanized zinc",(.29,.285,.253),.63,.71)
aged=standard("Bare iron",(.10,.09,.073),.65,.85)
rust=standard("Oxidation",(.19,.074,.032),.2,.93)
foundation=standard("Spalled footing",(.225,.198,.167),0,.94)
traffic=standard("Faded ochre powder coat",(.38,.248,.066),.29,.73)
rubber=standard("Black gasket and visor interior",(.033,.035,.031),.1,.84)
glass=standard("Smoked polycarbonate",(.083,.089,.079),.07,.4)
red=standard("Dark red lens",(.16,.037,.03),.04,.45)
yellow=standard("Dark amber lens",(.16,.095,.028),.04,.45)
green=standard("Dark green lens",(.037,.115,.066),.04,.45)
sign=standard("Weathered enamel",(.42,.42,.34),.28,.71)
black=standard("Charcoal lettering",(.029,.031,.027),0,.81)
park_green=standard("Chalked forest green enamel",(.076,.125,.088),.2,.78)
plate_text=standard("Letter enamel",(.65,.62,.5),0,.76)
bark=standard("Hardwood bark",(.18,.13,.093),0,.96)
splinter=standard("Exposed dry wood",(.17,.115,.067),0,.94)


def assign(obj,name,mat,root):
    obj.name=name
    obj.data.materials.append(mat)
    obj.parent=root
    return obj


def group(name):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    return obj


def poly(name,vertices,faces,mat,root):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return assign(obj,name,mat,root)


def box(name,at,size,mat,root,bevel=.007):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj=assign(bpy.context.object,name,mat,root)
    obj.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=obj.modifiers.new("Rolled edges","BEVEL")
        mod.width=bevel
        mod.segments=2
    return obj


def cyl(name,x,y,sections,mat,root,sides=14,phase=0):
    vertices=[(x+r*cos(phase+i*2*pi/sides),y+r*sin(phase+i*2*pi/sides),z)
        for z,r in sections for i in range(sides)]
    last=(len(sections)-1)*sides
    faces=[tuple(reversed(range(sides))),tuple(last+i for i in range(sides))]
    for j in range(len(sections)-1):
        for i in range(sides):
            a=j*sides+i
            b=j*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    obj=poly(name,vertices,faces,mat,root)
    for face in list(obj.data.polygons)[2:]:
        face.use_smooth=sides>10
    return obj


def lens(name,x,z,r,y,length,mat,root):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18,ring_count=8,location=(x,y,z))
    obj=assign(bpy.context.object,name,mat,root)
    obj.scale=(r,length,r)
    for face in obj.data.polygons:
        face.use_smooth=True


def visor(z,r,y,depth,root,mat=None):
    vertices=[]
    for width in (r,r+.016):
        for side in (0,1):
            for i in range(17):
                t=-.29+(pi+.58)*i/16
                tip=depth*(.25+.75*max(0,sin(t)))
                vertices.append((width*cos(t),y-side*tip,z+width*sin(t)))
    faces=[]
    for i in range(16):
        faces.extend([(i+1,i,i+17,i+18),(i+34,i+35,i+52,i+51),
            (i+17,i+51,i+52,i+18),(i,i+1,i+35,i+34)])
    obj=poly("Tunnel visor",vertices,faces,mat or aged,root)
    for f in obj.data.polygons:
        f.use_smooth=True


def text(name,letters,x,y,z,size,mat,root):
    curve=bpy.data.curves.new(name,'FONT')
    curve.body=letters
    curve.size=size
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.resolution_u=3
    obj=bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    obj.location=(x,y,z)
    obj.rotation_euler=(pi/2,0,0)
    obj.parent=root
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')


def base_and_pole(root,height,sizes):
    cyl("Anchor concrete",0,0,[(-.13,.28),(0,.28),(.10,.25),(.14,.23)],foundation,root)
    cyl("Cast flange",0,0,[(.13,sizes[0]*1.68),(.145,sizes[0]*1.68),(.216,sizes[0]*1.17)],aged,root,12)
    for x in (-1,1):
        for y in (-1,1):
            cyl("Anchor bolt",x*sizes[0],y*sizes[0],[(.142,.023),(.183,.023)],rust,root,6)
    cyl("Tapered pole",0,0,[(.19,sizes[0]),(.43,sizes[0]*.97),(height-.50,sizes[1]*1.07),
        (height,sizes[1])],steel,root,16)
    box("Service handhole",(.53*sizes[0],-sizes[0]+.006,.62),(.113,.032,.235),aged,root,.012)
    box("Handhole cover",(.53*sizes[0],-sizes[0]-.014,.62),(.097,.018,.205),steel,root,.010)


# --- Signal hardware v2: construction detail + weathered materials baked to PBR (weathering.py). ---
import sys
sys.path.insert(0, str(OUT))
from weathering import weathered, bake_component

zinc = weathered("Weathered galvanizing", (.40, .40, .385), metal=.85, rough=.42, spangle=.35,
                 fade=(.52, .52, .50), fade_amount=.55, streaks=.55, grime=.75, chip=(.16, .075, .035),
                 chip_amount=.12, chip_rough=.9, bump=.18)
zinc_dark = weathered("Dull zinc fittings", (.25, .25, .24), metal=.8, rough=.55, fade=(.4, .4, .38),
                      fade_amount=.5, chip=(.15, .07, .03), chip_amount=.35, chip_rough=.92, bump=.3)
bolt_rust = weathered("Rusted hardware", (.17, .075, .035), rough=.88, fade=(.25, .14, .07), fade_amount=.7,
                      chip=(.32, .31, .29), chip_amount=.2, chip_metal=.8, chip_rough=.45, bump=.5)
footing = weathered("Weathered footing concrete", (.33, .31, .28), rough=.93, fade=(.42, .40, .36),
                    fade_amount=.6, grime=1.0, ground=(-.15, .25), chip=(.45, .43, .40), chip_amount=.15,
                    chip_rough=.96, bump=.6)
housing = weathered("Faded federal yellow polycarbonate", (.50, .34, .045), rough=.5, fade=(.56, .47, .27),
                    fade_amount=.75, streaks=.6, grime=.3, ground=(-.6, .1), dust=.6,
                    chip=(.08, .075, .065), chip_amount=.08, chip_rough=.7, bump=.25)
backplate = weathered("Chalked black aluminium backplate", (.022, .022, .021), rough=.55,
                      fade=(.085, .085, .08), fade_amount=.8, streaks=.5, grime=.2, ground=(-.7, .1), dust=.5,
                      chip=(.45, .45, .44), chip_amount=.2, chip_metal=.9, chip_rough=.4, bump=.2)
reflective = weathered("Worn retroreflective border", (.62, .46, .03), rough=.35, fade=(.45, .4, .25),
                       fade_amount=.5, grime=.2, ground=(-.7, .1), chip=(.03, .03, .03), chip_amount=.4,
                       chip_rough=.6, bump=.15)
gasket = weathered("Perished black rubber", (.025, .025, .024), rough=.85, fade=(.07, .07, .068),
                   fade_amount=.6, bump=.35)
lens_red = weathered("Dead red LED lens", (.10, .018, .012), rough=.22, grime=.25, ground=(-.6, .1),
                     dots=260.0, emissive_dots=(.16, .03, .02), bump=.35)
lens_amber = weathered("Dead amber LED lens", (.12, .055, .01), rough=.22, grime=.25, ground=(-.6, .1),
                       dots=260.0, emissive_dots=(.2, .1, .02), bump=.35)
lens_green = weathered("Dead green LED lens", (.012, .06, .045), rough=.22, grime=.25, ground=(-.6, .1),
                       dots=260.0, emissive_dots=(.03, .11, .08), bump=.35)
ped_face = weathered("Dark pedestrian lens", (.018, .018, .017), rough=.25, grime=.3, ground=(2.4, 2.9),
                     dots=420.0, emissive_dots=(.05, .045, .04), bump=.3)
enamel = weathered("Weathered white sign sheeting", (.62, .62, .58), rough=.45, fade=(.55, .54, .48),
                   fade_amount=.5, streaks=.5, grime=.2, ground=(.9, 1.1), chip=(.4, .4, .4), chip_amount=.1,
                   chip_metal=.8, bump=.15)
ink = weathered("Sign legend", (.03, .03, .03), rough=.5, fade=(.12, .12, .115), fade_amount=.5, bump=.1)
cabinet_skin = weathered("Weathered aluminium cabinet", (.46, .46, .44), metal=.7, rough=.48,
                         fade=(.55, .55, .52), fade_amount=.6, streaks=.8, grime=1.0, ground=(.0, .55),
                         chip=(.3, .3, .29), chip_amount=.1, chip_metal=.9, chip_rough=.35, bump=.25, dust=.4)


def ring(name, z, r, height, mat, root, sides=24, x=0, y=0):
    return cyl(name, x, y, [(z, r), (z + height, r)], mat, root, sides)


def bolt(name, x, y, z, root, axis="z", length=.05, r=.013):
    if axis == "z":
        cyl(name + " shank", x, y, [(z, r * .8), (z + length, r * .8)], bolt_rust, root, 8)
        cyl(name + " nut", x, y, [(z + length * .45, r * 1.7), (z + length * .45 + r * 1.4, r * 1.7)],
            bolt_rust, root, 6)
    else:
        b = box(name, (x, y, z), (r * 2.6, length, r * 2.6), bolt_rust, root, .003)


def footing_and_base(root, plate, bolt_circle, pole_r, pad_r):
    # Cast-in-place footing standing 15 cm proud of grade with a chamfered top, grout, and a slip base plate.
    cyl("Footing", 0, 0, [(-.30, pad_r), (.10, pad_r), (.14, pad_r - .035), (.15, pad_r - .04)], footing, root, 28)
    box("Grout bed", (0, 0, .162), (plate * .92, plate * .92, .024), footing, root, .01)
    box("Base plate", (0, 0, .195), (plate, plate, .038), zinc_dark, root, .006)
    for x in (-1, 1):
        for y in (-1, 1):
            bx, by = x * bolt_circle, y * bolt_circle
            cyl("Anchor rod", bx, by, [(.14, .012), (.31, .012)], bolt_rust, root, 8)
            cyl("Leveling nut", bx, by, [(.15, .022), (.172, .022)], bolt_rust, root, 6)
            cyl("Washer", bx, by, [(.214, .026), (.22, .026)], zinc_dark, root, 12)
            cyl("Top nut", bx, by, [(.22, .022), (.245, .022)], bolt_rust, root, 6)
            cyl("Nut cap", bx, by, [(.245, .02), (.262, .016), (.27, .008)], zinc_dark, root, 10)
    cyl("Pole fillet weld", 0, 0, [(.214, pole_r + .018), (.235, pole_r + .003)], zinc_dark, root, 24)


def tapered_pole(root, height, r0, r1, sides=28, pieces=4):
    # Built as stacked sections so the unwrap packs as several short islands instead of one long strip.
    radius = lambda z: r0 + (r1 - r0) * (z - .21) / (height - .21)
    cuts = [.21 + (height - .21) * k / pieces for k in range(pieces + 1)]
    for a, b in zip(cuts, cuts[1:]):
        cyl("Tapered pole section", 0, 0, [(a, radius(a)), (b, radius(b))], zinc, root, sides)
    cyl("Pole cap", 0, 0, [(height, r1 * 1.08), (height + .03, r1 * 1.08), (height + .06, r1 * .8),
                           (height + .075, r1 * .2)], zinc_dark, root, 20)


def handhole(root, r, z):
    box("Handhole frame", (0, -r - .004, z), (.15, .03, .27), zinc_dark, root, .012)
    box("Handhole cover", (0, -r - .021, z), (.128, .012, .245), zinc, root, .01)
    for dz in (-.095, .095):
        box("Cover screw", (0, -r - .03, z + dz), (.018, .01, .018), bolt_rust, root, .003)
    box("Ground lug boss", (.03, -r - .01, z - .2), (.03, .02, .03), bolt_rust, root, .004)


mast = group("Signal mast")
footing_and_base(mast, .50, .165, .155, .36)
tapered_pole(mast, 6.25, .155, .092)
handhole(mast, .152, .62)
box("Pole ID tag", (0, -.149, 1.75), (.075, .006, .11), enamel, mast, .003)
text("Pole number", "S-14", 0, -.153, 1.76, .028, ink, mast)
# Arm connection: pole-side clamp plate and the arm's flange plate, six high-strength bolts.
box("Pole clamp plate", (.112, 0, 5.49), (.03, .30, .36), zinc_dark, mast, .01)
box("Clamp shoulder", (.07, 0, 5.49), (.07, .22, .34), zinc_dark, mast, .02)
for y in (-.11, .11):
    for z in (-.14, 0, .14):
        box("Flange bolt head", (.137, y, 5.49 + z), (.022, .034, .034), bolt_rust, mast, .004)
cyl("Wire inlet grommet", -.095, 0, [(5.2, .022), (5.25, .022)], gasket, mast, 10)

ARM = 11.0
arm = group("Signal mast arm")
# +X is the span: 11 m authored; the assembly scales X to the surveyed reach. Upswept, tapered, end-capped.
sections = []
for i in range(9):
    t = i / 8
    sections.append((t * ARM, .118 - .058 * t, .25 * t * t + .05 * t))
sides = 22
for row in range(len(sections) - 1):
    pair = sections[row:row + 2]
    vertices = [(x + .148, r * cos(j * 2 * pi / sides), r * sin(j * 2 * pi / sides) + rise)
                for x, r, rise in pair for j in range(sides)]
    faces = [(j, (j + 1) % sides, (j + 1) % sides + sides, j + sides) for j in range(sides)]
    tube = poly("Upswept mast arm section", vertices, faces, zinc, arm)
    for face in tube.data.polygons:
        face.use_smooth = True
box("Arm flange plate", (.137, 0, 0), (.026, .30, .36), zinc_dark, arm, .01)
box("Arm end cap", (ARM + .148, 0, .30), (.016, .13, .13), zinc_dark, arm, .02)
for x in (ARM * .58, ARM * .98):
    rise = .25 * (x / ARM) ** 2 + .05 * (x / ARM)
    r = .118 - .058 * x / ARM
    box("Hanger clamp band", (x + .148, 0, rise), (.05, r * 2.25, r * 2.25), zinc_dark, arm, .015)

head = group("Three aspect head")
# 12 in. three-section polycarbonate head with tunnel visors and a louvered backplate with a reflective border.
box("Backplate", (0, .062, 0), (.66, .028, 1.22), backplate, head, .03)
for z in (-.5, .5):
    box("Backplate louver band", (0, .046, z), (.6, .006, .05), backplate, head, .004)
for side in (-1, 1):
    box("Reflective border", (side * .307, .046, 0), (.046, .005, 1.18), reflective, head, .004)
for side in (-1, 1):
    box("Reflective border", (0, .046, side * .587), (.66, .005, .046), reflective, head, .004)
for z, lens_mat in [(.355, lens_red), (0, lens_amber), (-.355, lens_green)]:
    box("Section body", (0, 0, z), (.36, .24, .345), housing, head, .03)
    for side in (-1, 1):
        for k in range(4):
            box("Moulded side rib", (side * .184, .04 - k * .045, z), (.01, .014, .3), housing, head, .003)
    box("Lens door", (0, -.128, z), (.33, .028, .33), housing, head, .02)
    lens("Lens gasket", 0, z, .147, -.142, .012, gasket, head)
    lens("LED lens", 0, z, .138, -.15, .016, lens_mat, head)
    visor(z, .152, -.146, .26, head, housing)
    box("Wing latch", (.172, -.13, z - .02), (.025, .03, .06), bolt_rust, head, .005)
    for zz in (z - .11, z + .11):
        box("Door hinge pin", (-.172, -.13, zz), (.02, .03, .045), zinc_dark, head, .004)
cyl("Top mounting tube", 0, 0, [(.52, .03), (.71, .03)], zinc_dark, head, 14)
box("Top hub", (0, 0, .535), (.14, .14, .05), housing, head, .012)
box("Bottom hub", (0, 0, -.535), (.14, .14, .05), housing, head, .012)
cyl("Astro clamp", 0, 0, [(.66, .045), (.71, .045)], zinc_dark, head, 14)

ped = group("Pedestrian assembly")
footing_and_base(ped, .30, .095, .062, .22)
tapered_pole(ped, 2.95, .062, .052, 20)
handhole(ped, .061, .5)
box("Countdown housing", (0, -.04, 2.67), (.40, .24, .40), housing, ped, .03)
box("Clamshell bracket", (0, .1, 2.67), (.12, .06, .3), zinc_dark, ped, .01)
box("Face gasket", (0, -.162, 2.67), (.355, .012, .355), gasket, ped, .008)
box("Dark pedestrian face", (0, -.17, 2.67), (.33, .01, .33), ped_face, ped, .006)
box("Egg-crate visor top", (0, -.25, 2.86), (.38, .17, .014), housing, ped, .004)
for x in (-.19, .19):
    box("Egg-crate visor side", (x, -.25, 2.67), (.014, .17, .39), housing, ped, .004)
for z in (2.57, 2.67, 2.77):
    box("Visor slat", (0, -.25, z), (.37, .16, .006), housing, ped, .002)
# Accessible push button station with tactile arrow and speaker grille, and the R10-3e plaque above it.
box("APS housing", (0, .085, 1.07), (.13, .07, .25), cabinet_skin, ped, .02)
lens("Push button", 0, 1.03, .026, .126, .012, cabinet_skin, ped)
box("Tactile arrow", (0, .128, 1.1), (.05, .01, .014), bolt_rust, ped, .003)
for k in range(5):
    box("Speaker slot", (0, .122, 1.15 + k * .012), (.06, .006, .004), gasket, ped, .001)
box("Plaque", (0, .07, 1.36), (.23, .016, .3), enamel, ped, .01)
for z, words, size in [(1.45, "PUSH", .034), (1.40, "BUTTON", .03), (1.355, "FOR", .024), (1.31, "WALK", .03)]:
    glyph = text("Plaque legend", words, 0, .079, z, size, ink, ped)
    bpy.context.view_layer.objects.active.rotation_euler[2] = pi
for z in (1.235, 1.485):
    box("Plaque strap", (0, .064, z), (.08, .022, .02), zinc_dark, ped, .003)

cab = group("Signal controller cabinet")
box("Concrete controller pad", (0, 0, .03), (1.05, .82, .2), footing, cab, .03)
box("Pad apron", (0, 0, -.06), (1.12, .9, .04), footing, cab, .02)
box("Cabinet plinth", (0, 0, .2), (.72, .54, .14), cabinet_skin, cab, .012)
box("NEMA enclosure", (0, 0, .87), (.72, .54, 1.2), cabinet_skin, cab, .018)
box("Drip roof", (0, 0, 1.49), (.76, .58, .03), cabinet_skin, cab, .01)
box("Door", (0, -.279, .86), (.64, .02, 1.08), cabinet_skin, cab, .012)
box("Police panel door", (.17, -.292, 1.08), (.18, .008, .22), cabinet_skin, cab, .006)
for z in (.5, 1.2):
    box("Hinge", (-.33, -.285, z), (.02, .03, .12), zinc_dark, cab, .004)
box("Handle", (.27, -.30, .82), (.03, .03, .16), zinc_dark, cab, .008)
box("Lock cylinder", (.27, -.31, .93), (.025, .01, .025), bolt_rust, cab, .004)
for k in range(9):
    box("Louver", (0, -.294, .42 + k * .02), (.42, .012, .006), cabinet_skin, cab, .002)
for k in range(9):
    box("Upper louver", (0, -.294, 1.24 + k * .02), (.42, .012, .006), cabinet_skin, cab, .002)
box("Warning decal", (-.12, -.291, 1.02), (.16, .004, .1), enamel, cab, .002)
text("Decal text", "DANGER 120V", -.12, -.294, 1.02, .016, ink, cab)
cyl("Conduit sweep", .3, .2, [(-.05, .035), (.24, .033)], bolt_rust, cab, 12)
cyl("Ground rod clamp", -.38, .3, [(.05, .012), (.2, .012)], bolt_rust, cab, 8)

grate=group("Gutter grate")
box("Cast frame",(0,0,.004),(.61,.38,.035),aged,grate,.012)
box("Shadow well",(0,0,.023),(.54,.313,.008),rubber,grate,.005)
for i in range(-6,7):
    box("Ductile iron rib",(i*.039,0,.041),(.017,.330,.021),aged,grate,.004)
for y in (-.172,.172):
    box("Lug carrier",(0,y,.041),(.56,.018,.025),aged,grate,.004)

way=group("Park wayfinding")
cyl("Driven galvanized sign post",0,0,[(-.17,.037),(1.52,.028)],steel,way,11)
box("Rounded trail sign",(0,-.044,1.28),(.535,.029,.36),park_green,way,.023)
for z,words,size in [(1.368,"SILTBANK PARK",.047),(1.277,"RIVER TRAIL",.033),(1.192,"DOGS ON LEASH",.027)]:
    text("Raised sign lettering",words,0,-.060,z,size,plate_text,way)
for z in (1.424,1.127):
    lens("Rounded rivet",0,z,.008,-.062,.005,steel,way)

wood=standard("Dried gray cedar",(.192,.166,.125),0,.95)
wood_light=standard("Faded cedar edge",(.24,.22,.181),0,.92)
asphalt=standard("Asphalt roof covering",(.078,.074,.068),0,.95)


def member(name,a,b,width,depth,mat,root):
    a,b=Vector(a),Vector(b)
    obj=box(name,(a+b)*.5,(width,depth,(b-a).length),mat,root,.006)
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return obj


bench=group("Slatted park bench")
for x in [-.73,.73]:
    box("Concrete bench pad",(x,0,-.015),(.30,.63,.11),foundation,bench,.025)
    for y in [-.20,.20]:
        member("Cast bench leg",(x,y,0),(x,y*.67,.43),.058,.068,aged,bench)
    member("Curved back upright",(x,.18,.24),(x,.29,.89),.063,.057,steel,bench)
    box("Seat rail",(x,0,.414),(.080,.52,.074),aged,bench,.009)
for i in range(5):
    y=-.208+i*.10
    box("Cedar seat slat",(0,y,.463),(1.88,.087,.039),wood if i%2 else wood_light,bench,.010)
for i in range(3):
    b=box("Cedar back slat",(0,.225+i*.019,.62+i*.105),
          (1.88,.029,.087),wood_light if i==1 else wood,bench,.008)
    b.rotation_euler[0]=-.16
box("Underside tension bar",(0,0,.215),(1.51,.032,.039),rust,bench,.005)

table=group("Steel frame picnic table")
for x in [-.64,.64]:
    for y in [-.48,.48]:
        member("Table leg",(x,y,0),(x,y*.46,.69),.055,.055,aged,table)
    box("Seat support",(x,0,.402),(.053,1.41,.069),steel,table,.006)
    box("Tabletop rail",(x,0,.692),(.063,.74,.069),aged,table,.006)
for i in range(5):
    box("Split tabletop board",(0,-.29+i*.144,.751),(1.93,.132,.064),wood if i%2 else wood_light,table,.008)
for y in [-.58,.58]:
    for j in [-.048,.048]:
        box("Picnic seat slat",(0,y+j,.47),(1.93,.089,.063),wood,table,.008)

grill=group("Park charcoal grill")
cyl("Rusting grill stand",0,0,[(-.15,.047),(.12,.055),(.76,.050),(.83,.045)],rust,grill,12)
box("Welded firebox floor",(0,0,.835),(.49,.363,.058),aged,grill,.012)
for x in (-.236,.236):
    box("Vent and side wall",(x,0,.941),(.021,.371,.207),rust,grill,.009)
for y in (-.178,.178):
    box("Blackened lip",(0,y,.951),(.473,.023,.183),aged,grill,.006)
for x in range(-6,7):
    box("Cooking grate",(x*.034,0,1.023),(.011,.344,.018),aged,grill,.003)
for x in (-.286,.286):
    box("Cool grip handle",(x,-.022,1.020),(.113,.035,.034),rust,grill,.006)

shelter=group("Timber picnic shelter")
box("Broom-finished slab",(0,0,-.10),(6.00,5.30,.22),foundation,shelter,.038)
for x in (-2.57,2.57):
    for y in (-2.14,2.14):
        box("Grouted post block",(x,y,.057),(.245,.244,.123),foundation,shelter,.021)
        box("Square cedar support",(x,y,1.245),(.168,.171,2.41),wood,shelter,.012)
        member("Timber knee brace",(x,y,1.92),(x*.77,y,2.43),.094,.103,wood_light,shelter)
for y in (-2.20,2.20):
    box("Eave beam",(0,y,2.48),(6.04,.16,.18),wood,shelter,.015)
for x in [-2.86,-1.43,0,1.43,2.86]:
    for sign_y in [-1,1]:
        member("Rafter",(x,2.53*sign_y,2.43),(x,0,3.25),.075,.138,wood,shelter)
for sign_y in [-1,1]:
    roof=box("Weathered asphalt slope",(0,1.31*sign_y,2.89),(6.38,2.77,.085),asphalt,shelter,.009)
    roof.rotation_euler[0]=sign_y*-.298
    for y in [2.64*sign_y]:
        box("Dark eave fascia",(0,y,2.466),(6.41,.078,.132),wood,shelter,.010)
box("Capped ridge",(0,0,3.323),(6.42,.177,.063),asphalt,shelter,.017)

rail_post=group("Bridge rail post")
box("Rail anchor plate",(0,0,.025),(.254,.211,.056),aged,rail_post,.011)
box("Galvanized post",(0,0,.368),(.090,.105,.70),steel,rail_post,.016)
for x in (-.078,.078):
    for y in (-.064,.064):
        cyl("Rail anchor nut",x,y,[(.052,.016),(.073,.016)],rust,rail_post,6)

rail=group("Bridge horizontal rail")
box("Traffic-side rolled rail",(.5,0,0),(1,.126,.102),steel,rail,.016)
box("Bottom return",(.5,.014,-.038),(1,.073,.025),aged,rail,.005)

roots=[mast,arm,head,ped,cab,grate,way,bench,table,grill,shelter,rail_post,rail]
for i,root in enumerate(roots):
    root.location.x=5*i if i<2 else 5*i+12
bpy.context.view_layer.update()
for root, size in [(mast, 2048), (arm, 1024), (head, 1024), (ped, 1024), (cab, 1024)]:
    bake_component(root, OUT, size)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'street-infrastructure.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'street-infrastructure.glb'),export_format="GLB",export_apply=True,
    export_tangents=True,export_image_format='JPEG',export_image_quality=88)
