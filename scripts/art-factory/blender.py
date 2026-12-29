"""Open the pixel baker's exact reusable meshes in Blender, with grip at the origin."""
import json
import sys
from pathlib import Path
import bpy

source, output = map(Path, sys.argv[sys.argv.index('--') + 1:])
if output.exists() or output.suffix != '.blend':
    raise ValueError("Choose a new .blend path")
project = json.loads(source.read_text(encoding='utf-8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
root = bpy.data.objects.new("grip-or-base", None)
scene.collection.objects.link(root)
for key, ramp in project['materials'].items():
    mat = bpy.data.materials.new(key)
    mat.diffuse_color = tuple((v / 255) ** 2.2 for v in bytes.fromhex(ramp[2])) + (1,)
for part in project['parts']:
    mesh = bpy.data.meshes.new(part['name'])
    mesh.from_pydata(part['vertices'], [], [face['indices'] for face in part['faces']])
    mesh.update()
    for key in project['materials']:
        mesh.materials.append(bpy.data.materials[key])
    for poly, face in zip(mesh.polygons, part['faces']):
        poly.material_index = list(project['materials']).index(face['mat'])
    obj = bpy.data.objects.new(part['name'], mesh)
    scene.collection.objects.link(obj)
    obj.parent = root
for i in range(9):
    root.rotation_euler.z = i * 3.141592653589793 / 4
    root.keyframe_insert(data_path='rotation_euler', frame=1+i, index=2)
scene.frame_end = 8
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
