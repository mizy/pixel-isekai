"""Run with blender -b --factory-startup -P blender.py -- output.blend [action] [name]."""
import bpy, json, math, pathlib, subprocess, sys
from mathutils import Vector
args = sys.argv[sys.argv.index('--')+1:]
target = pathlib.Path(args[0]).resolve()
action, name = (args[1:] + ['heavy','铁剑主角'])[:2] if len(args)!=2 else (args[1],'铁剑主角')
source = """import {model,recipe} from './model.mjs';
const [a,n]=process.argv.slice(1);
console.log(JSON.stringify(Array.from({length:12},(_,i)=>model(recipe(n),a,i).tris)))"""
frames = json.loads(subprocess.check_output(['node','--input-type=module','-e',source,action,name],
    cwd=pathlib.Path(__file__).parent))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start,scene.frame_end,scene.render.fps=1,12,18
scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.render.resolution_x=scene.render.resolution_y=384
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
palette=list(dict.fromkeys(t[3] for t in frames[0]))
mesh=bpy.data.meshes.new(action)
mesh.from_pydata([p for t in frames[0] for p in t[:3]],[],[(i,i+1,i+2) for i in range(0,3*len(frames[0]),3)])
for color in palette:
    mat=bpy.data.materials.new(color)
    mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(color))+(1,)
    mesh.materials.append(mat)
for poly,t in zip(mesh.polygons,frames[0]):
    poly.material_index=palette.index(t[3])
obj=bpy.data.objects.new(name,mesh)
scene.collection.objects.link(obj)
obj.shape_key_add(name='Base')
for i,frame in enumerate(frames,1):
    key=obj.shape_key_add(name=f'{action}-{i:02}',from_mix=False)
    key.data.foreach_set('co',[v for tri in frame for p in tri[:3] for v in p])
    for k,value in ((i-1,0),(i,1),(i+1,0)):
        key.value=value
        key.keyframe_insert('value',frame=k)
def point(o):
    o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(5,3,3))
scene.camera=bpy.context.object
point(scene.camera)
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=3.9
for pos,energy in [((3,4,6),850),((-4,1,2),220)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    point(lamp)
    lamp.data.energy=energy
    lamp.data.size=4
scene.frame_set(7)
bpy.ops.wm.save_as_mainfile(filepath=str(target))
scene.render.filepath=str(target.with_suffix('.png'))
bpy.ops.render.render(write_still=True)
