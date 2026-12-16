"""Build the Still Choir's woven-coat figures and the outpost watcher’s field kit."""
from pathlib import Path
from math import cos, sin, pi, tau
import sys
import bpy

PROJECT = Path(__file__).resolve().parents[1]
FABRIC = PROJECT.parents[1] / "parts" / "haven"
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, color, denim=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = (*color, 1)
    node.inputs["Roughness"].default_value = .93
    if denim:
        for kind, input_name in (("color", "Base Color"), ("normal", "Normal"), ("roughness", "Roughness")):
            file = FABRIC / f"ph-store-denim-{kind}.jpg"
            image = bpy.data.images.load(str(file), check_existing=True)
            if max(image.size) > 768:
                factor = 768 / max(image.size)
                image.scale(round(image.size[0]*factor), round(image.size[1]*factor))
            if kind != "color":
                image.colorspace_settings.name = "Non-Color"
            tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
            tex.image = image
            image.pack()
            source = tex.outputs["Color"]
            if kind == "color":
                # The base photo supplies the weave. The game dyes and soils it per figure.
                tex.label = "Photographed denim weave"
            if kind == "normal":
                normal = mat.node_tree.nodes.new("ShaderNodeNormalMap")
                normal.inputs["Strength"].default_value = .84
                mat.node_tree.links.new(source, normal.inputs["Color"])
                source = normal.outputs["Normal"]
            mat.node_tree.links.new(source, node.inputs[input_name])
    return mat


fabric = material("Faded canvas", (.21,.19,.15), True)
lining = material("Damp wool and trousers", (.043,.036,.027))
leather = material("Scuffed boot leather", (.021,.017,.013))
mask = material("Stained linen face wrap", (.136,.120,.094))
metal = material("Pitted brass and iron", (.16,.115,.061))
rubber = material("Blackened rubber", (.014,.014,.012))
stone = material("Salt stained limestone", (.30,.265,.211))
survey_canvas = material("Survey bag canvas", (.19,.15,.09), True)
neck_wrap = material("Olive neck wrap", (.115,.128,.091), True)
webbing = material("Faded brown webbing", (.086,.063,.041))
face_shadow = material("Blackened eye lining", (.021,.016,.013))
materials = [fabric, lining, leather, mask, metal, rubber, stone, survey_canvas, neck_wrap, webbing, face_shadow]


class Garment:
    def __init__(self, variant):
        self.variant = variant
        self.positions = []
        self.uvs = []
        self.weights = []
        self.faces = []
        self.mat_ids = []

    def strip(self, rings, sample, mat=0, steps=30, closed=True, weight=("body",0)):
        start = len(self.positions)
        for row, ring in enumerate(rings):
            for i in range(steps+1):
                u = i/steps
                x,z,h = sample(ring,u,row)
                self.positions.append((x,-z,h))
                self.uvs.append((u*1.13,h*.92+z*.37))
                self.weights.append(weight)
        for j in range(len(rings)-1):
            for i in range(steps):
                a=start+j*(steps+1)+i
                b=a+steps+1
                self.faces.append((a,a+1,b+1,b))
                self.mat_ids.append(mat)
        if closed:
            for edge in (0,len(rings)-1):
                a=start+edge*(steps+1)
                face=list(range(a,a+steps))
                self.faces.append(face if edge==0 else face[::-1])
                self.mat_ids.append(mat)

    def tube(self, rows, mat, weight=("body",0), steps=22):
        def sample(ring,u,j):
            x,z,h,rx,rz=ring
            t=u*tau
            fold=1+(.047*cos(t*5+j*.72)+.024*sin(t*8-j*.7+self.variant))
            return x+rx*sin(t)*fold,z+rz*cos(t)*fold,h
        self.strip(rows,sample,mat,steps,weight=weight)

    def finish(self, name, walk=False):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.positions,[],self.faces)
        mesh.update()
        for mat in materials:
            mesh.materials.append(mat)
        uv=mesh.uv_layers.new(name="Fabric UV")
        for face, mat in zip(mesh.polygons,self.mat_ids):
            face.material_index=mat
            face.use_smooth=len(face.vertices)==4
            for i in face.loop_indices:
                uv.data[i].uv=self.uvs[mesh.loops[i].vertex_index]
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.objects.active=obj
        obj.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        obj.select_set(False)
        if walk:
            obj.shape_key_add(name="Standing")
            for frame in range(8):
                phase=tau*frame/8
                key=obj.shape_key_add(name=f"Stride {frame+1}")
                for i, ((x,y,h),(kind,side)) in enumerate(zip(self.positions,self.weights)):
                    swing=cos(phase)*side
                    air=max(0,sin(phase)*side)
                    if kind=="leg":
                        reach=max(0,min(1,(.76-h)/.59))
                        y-=swing*.225*reach
                        h+=air*.077*reach
                        y+=air*.068*max(0,1-abs(h-.40)*4)
                    elif kind=="sleeve":
                        reach=max(0,min(1,(1.37-h)/.47))
                        y+=swing*.122*reach
                        x+=air*side*.018*reach
                    elif kind=="coat":
                        hem=max(0,1-(h-.33)/.80)
                        y-=cos(phase+.52)*(.076*sin(x*9)+.029)*hem
                        x+=sin(phase+1.1)*.036*hem
                    else:
                        h+=.012*abs(sin(phase))
                        x+=.012*cos(phase)
                    key.data[i].co=(x,y,h)
        return obj


def choir(variant, name, bearer=False):
    g=Garment(variant)
    cuff = (.102,.105,.122)[variant]
    for side in (-1,1):
        x=side*(.127+variant*.005)
        g.tube([(x,.041,.045,.095,.172),(x,.043,.090,.097,.174),
                (x,.012,.146,.089,.131),(x,-.017,.24,.097,.118),
                (x,-.012,.325,.094,.108)],2,("leg",side))
        g.tube([(x,-.012,.24,.091,.102),(x,-.02,.43,.111,.106),
                (x,.022,.57,.122,.128),(x,.003,.74,.127,.128),
                (x,-.03,.97,.141,.154)],1,("leg",side))

    # Open front, offset coat overlaps, long folds and torn hem. Rows define the
    # anatomy under the fabric, with dropped shoulders and a narrow throat.
    rows=[
        (.309+variant*.017,.226,(.18,.43,.30)[variant]),(.337,.221,(.31,.56,.44)[variant]),
        (.334,.205,(.54,.72,.63)[variant]),(.299,.174,1.02),(.263,.167,1.22),
        (.301,.179,1.40),(.332,.181,1.60),(.234,.148,1.73),(.15,.128,1.83),
    ]
    def coat(ring,u,j):
        rx,rz,h=ring
        opening=(.42,.31,.21,.14,.06,.045,.065,.11,.19)[j]
        t=opening+u*(tau-opening*2)
        folds=.052*cos(7*t+j*.55+variant)+.036*sin(11*t-j*.26)+.018*cos(19*t+j*.5)
        offset=.024*sin(t*2+j*.71+variant)
        hem=(.070*cos(3*t+variant)-.035*sin(11*t))*(1 if j==0 else .31 if j==1 else .05)
        return rx*sin(t)*(1+folds)+offset,rz*cos(t)*(1+folds)+.028*sin(h*3),h+hem
    g.strip(rows,coat,0,steps=48,closed=False,weight=("coat",0))
    g.tube([(0,-.010,.61,.198,.124),(0,-.004,1.02,.188,.108),(0,-.008,1.38,.203,.111),
            (0,.000,1.65,.181,.095),(0,.003,1.77,.104,.085)],1)
    for side in (-1,1):
        if bearer:
            sleeve=[(side*.277,.51,1.37,.103,.102),(side*.331,.33,1.32,.117,.111),
                    (side*.341,.145,1.40,.14,.138),(side*.288,.002,1.59,.135,.151),
                    (side*.234,-.014,1.64,.081,.086)]
            hand=[(side*.272,.525,1.355,.065,.093),(side*.276,.57,1.425,.065,.085)]
        else:
            sleeve=[(side*.325,.039,.947,.083,.103),(side*.330,.012,1.11,cuff*.92,.097),
                    (side*.337,-.054,1.29,.099,.118),(side*.323,-.044,1.50,.128,.150),
                    (side*.260,-.028,1.68,.137,.14)]
            hand=[(side*.327,.038,.849,.053,.072),(side*.325,.05,.987,.062,.075)]
        weight=("body",0) if bearer else ("sleeve",side)
        g.tube(sleeve,0,weight)
        g.tube(hand,2,weight,16)
    # The outer hood has a real opening. A wool wrap and recessed eye slit
    # sit independently of the hood so front views have depth.
    hood=[
        (0,-.018,1.68,.140,.117),(-.014,-.022,1.81,.169,.153),
        (-.013,-.023,1.95,.164,.161),(-.020,-.038,2.06,.139,.147),
        (-.029,-.061,2.139,.080,.093),(-.038,-.069,2.158,.015,.028),
    ]
    def cowl(row,u,j):
        x,z,h,rx,rz=row
        opening=max(.002,(.21,.63,.73,.24,.025,.002)[j]+(0,.04,-.035)[variant])
        t=opening+(tau-2*opening)*u
        wrinkle=1+.045*cos(6*t+j*.8)+.024*sin(11*t+variant)
        return x+rx*sin(t)*wrinkle,z+rz*cos(t)*wrinkle,h+.013*sin(t+j*.6)
    g.strip(hood,cowl,0,steps=40,closed=False)
    veil=[(1.725,.059,.108),(1.804,.081,.139),(1.881,.087,.145),(1.914,.085,.139)]
    def drape(row,u,j):
        h,width,z=row
        x=(u-.5)*2*width
        return x,z+.015*cos((u-.5)*pi)+.005*sin(u*19+j*.36),h+.016*sin(u*pi+j*.33)
    g.strip(veil,drape,3 if variant==1 else 1,steps=20,closed=False)
    g.tube([(-.010,.048,1.796,.105,.070),(-.011,.058,1.907,.107,.070),
            (-.013,.038,2.015,.104,.075)],10,steps=18)
    if variant==1:
        g.tube([(-.179,-.018,.933,.088,.095),(-.184,-.009,.981,.096,.106),
                (-.193,-.006,1.144,.088,.098),(-.19,-.009,1.182,.080,.089)],9,steps=14)
        g.tube([(0,.002,1.272,.268,.182),(0,.003,1.312,.271,.184)],9,steps=28)
    if bearer:
        g.tube([(0,-.002,1.18,.289,.195),(0,-.002,1.235,.290,.193)],9,steps=24)
        for side in (-1,1):
            def binding(row,u,j):
                x,z,h=row
                return x+.037*cos(u*tau),z+.015*sin(u*tau),h
            g.strip([(side*.226,.018,1.728),(side*.198,.140,1.626),
                     (side*.166,.185,1.44),(side*.137,.185,1.234)],binding,9,steps=10)
    # Cloth tabs and worn clasp interrupt the silhouette without armor-like bulk.
    for i in range(2):
        x=(-.13+i*.24)+.019*variant
        g.tube([(x,.181,1.21+i*.08,.026,.012),(x+.008,.196,1.265+i*.08,.032,.014)],3,steps=12)
    g.tube([(0,.176,1.548,.029,.019),(0,.179,1.574,.026,.016)],4,steps=12)
    for i,(x,y,z) in enumerate(g.positions):
        g.positions[i]=(x*.88,y*.93,(z-.045)*(.82,.79,.805)[variant])
    return g.finish(name,True)


def keeper():
    g=Garment(2)
    def wrap(ring,u,j):
        h,rx,rz=ring
        angle=tau*u
        fold=1+.065*sin(4*angle+j*1.14)+.026*cos(9*angle-j*.7)
        return rx*sin(angle)*fold-.008,rz*cos(angle)*fold+.007,h+(.009+.005*sin(j))*sin(angle+.6)
    g.strip([(1.419,.100,.093),(1.433,.108,.096),(1.445,.103,.100),
             (1.459,.108,.094),(1.473,.098,.090),(1.484,.087,.078)],wrap,8)
    def tail(ring,u,j):
        x,z,h,width=ring
        across=(u-.5)*width
        return x+across,z+.008*sin(u*tau+j*.9),h+.012*sin(u*tau+j*.5)
    g.strip([(.031,.085,1.463,.083),(.048,.110,1.427,.078),
             (.062,.133,1.365,.065),(.075,.144,1.333,.052)],tail,8,steps=15,closed=False)
    scarf=g.finish("Ruth neck wrap")
    g=Garment(2)
    g.tube([(.211,-.038,.784,.064,.085),(.214,-.043,.803,.087,.111),
            (.216,-.039,.937,.089,.114),(.216,-.044,.975,.072,.102)],7)
    g.tube([(.216,.041,.911,.078,.028),(.216,.033,.956,.081,.043),(.217,-.032,.984,.068,.049)],7)
    g.tube([(.216,.065,.894,.021,.011),(.216,.069,.923,.023,.009)],4,steps=12)
    def strap(ring,u,j):
        x,z,h=ring
        return x+.016*cos(u*tau),z+.0045*sin(u*tau),h
    g.strip([(-.15,.035,1.48),(-.117,.102,1.418),(-.055,.145,1.31),(.010,.143,1.19),
             (.08,.136,1.08),(.16,.098,.972),(.216,.013,.955)],strap,9,steps=10)
    g.strip([(-.15,.034,1.48),(-.133,-.075,1.433),(-.083,-.128,1.35),(-.016,-.135,1.25),
             (.067,-.134,1.099),(.16,-.121,1.01),(.219,-.084,.957)],strap,9,steps=10)
    g.tube([(-.047,.148,1.281,.019,.006),(-.043,.150,1.310,.019,.006)],4,steps=12)
    return [scarf, g.finish("Ruth survey satchel")]


field_only="--field-kit-only" in sys.argv
choir_only="--choir-only" in sys.argv
exports=[] if choir_only else [("ruth-field-kit",keeper())]
if not field_only:
    a=choir(0,"Choir coat — sanded black")
    b=choir(1,"Choir coat — river silt")
    c=choir(2,"Choir coat — bearers",True)
    exports.append(("choir-procession",[a,b,c]))
    if not choir_only:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(PROJECT / "blender" / "wardrobe.blend"))
for name, objects in exports:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(PROJECT / "assets" / f"{name}.glb"),
                             export_format="GLB", use_selection=True, export_morph_animation=False)
