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


def visor(z,r,y,depth,root):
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
    obj=poly("Tunnel visor",vertices,faces,aged,root)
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


mast=group("Signal mast")
base_and_pole(mast,5.98,(.153,.079))
box("Mast saddle",(.025,-.026,5.49),(.286,.28,.26),aged,mast,.026)

arm=group("Signal mast arm")
# +X is the span. Its one metre authored length stretches to the surveyed span.
sections=[(0,.108),(.11,.100),(.60,.078),(1,.054)]
vertices=[(x,r*cos(i*pi/8),r*sin(i*pi/8)+x*.08) for x,r in sections for i in range(16)]
faces=[]
for row in range(3):
    for i in range(16):
        a=row*16+i
        b=row*16+(i+1)%16
        faces.append((a,b,b+16,a+16))
tube=poly("Tapered steel mast tube",vertices,faces,steel,arm)
for face in tube.data.polygons: face.use_smooth=True

head=group("Three aspect head")
box("Sectional cast metal housing",(0,0,0),(.332,.235,.946),traffic,head,.036)
box("Rounded backplate",(0,.047,0),(.49,.055,1.11),aged,head,.023)
box("Hanger bracket",(0,.07,.50),(.112,.13,.20),steel,head,.013)
for z,color in [(.29,red),(0,yellow),(-.29,green)]:
    box("Lens door",(0,-.113,z),(.302,.051,.284),traffic,head,.013)
    lens("Recess and seal",0,z,.119,-.144,.023,rubber,head)
    lens("Unpowered ribbed lens",0,z,.098,-.157,.021,color,head)
    for i in range(-4,5):
        rib=box("Fresnel rib",(0,-.166,z+i*.018),
                (.17*(1-abs(i)*.115),.007,.004),color,head,.001)
    visor(z,.112,-.139,.21,head)
    for x in [-.151,.151]:
        box("Door hinge",(x,-.129,z-.024),(.021,.027,.086),aged,head,.003)

ped=group("Pedestrian assembly")
base_and_pole(ped,2.83,(.055,.042))
box("Aluminum signal housing",(0,-.035,2.67),(.368,.226,.367),aged,ped,.026)
box("Raised gasket",(0,-.147,2.67),(.317,.044,.316),rubber,ped,.011)
box("Dark LED face",(0,-.172,2.67),(.291,.016,.287),glass,ped,.008)
for x in [-.159,.159]:
    box("Side baffle",(x,-.220,2.684),(.019,.133,.315),aged,ped,.006)
roof=box("Rain hood",(0,-.214,2.837),(.35,.167,.021),aged,ped,.008)
roof.rotation_euler[0]=-.18
box("Button casting",(0,.070,1.04),(.127,.118,.16),aged,ped,.015)
lens("Button elastomer",0,1.04,.034,.139,.012,rubber,ped)
button=box("Side arrow insert",(0,.138,1.04),(.039,.012,.016),sign,ped,.003)
plate=box("Press for crossing enamel plaque",(0,.064,1.32),(.21,.022,.245),sign,ped,.012)
for z,words in [(1.375,"PUSH BUTTON"),(1.332,"FOR"),(1.287,"WALK SIGNAL")]:
    glyph=text("Plaque lettering",words,0,.077,z,.026,black,ped)
    bpy.context.view_layer.objects.active.update_tag()
    bpy.context.view_layer.objects.active.rotation_euler[2]=pi

cab=group("Signal controller cabinet")
box("Concrete controller pad",(0,0,.035),(.88,.69,.17),foundation,cab,.029)
box("Cabinet base",(0,0,.22),(.65,.48,.28),aged,cab,.015)
box("Aluminum NEMA enclosure",(0,0,.86),(.65,.50,1.18),steel,cab,.022)
box("Door seam",(0,-.254,.87),(.596,.018,1.084),aged,cab,.018)
box("Door skin",(0,-.271,.87),(.568,.018,1.056),steel,cab,.016)
for x in (-.22,-.145,-.070,.005,.08,.155,.23):
    box("Stamped ventilation louver",(x,-.282,1.26),(.047,.015,.012),aged,cab,.002)
box("Latch plate",(.213,-.286,.76),(.047,.022,.136),aged,cab,.008)
cyl("Conduit stub",.29,.215,[(.0,.036),(.41,.033)],rust,cab,10)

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
    root.location.x=5*i
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'street-infrastructure.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'street-infrastructure.glb'),export_format="GLB",export_apply=True)
