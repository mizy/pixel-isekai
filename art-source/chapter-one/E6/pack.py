from pathlib import Path
from PIL import Image,ImageOps
import numpy as np
import json,hashlib
root=Path(__file__).resolve().parent;s=root/'source';parts=s/'parts';parts.mkdir(exist_ok=True)
cov=json.loads((root/'coverage.json').read_text());tile=Image.open(s/'original-tileset.png').convert('RGBA');deck=Image.open(s/'original-deck.webp').convert('RGBA');foam=Image.open(s/'original-foam.webp').convert('RGBA')
meta=[]
for key,offset in [('lakePatch',0),('riverPatch',160)]:
 base=Image.new('RGBA',(146,146));preview=Image.new('RGBA',(144,144))
 for j,row in enumerate(cov[key]):
  for i,c in enumerate(row):
   n=c['tile'];x=n%8*48;y=n//8*48
   if key=='lakePatch' and n==17:
    tx=(c['x']-200)*48;tz=(c['z']-66)*48;im=deck.crop((tx,tz,tx+48,tz+48))
   else:im=tile.crop((x,y,x+48,y+48))
   base.alpha_composite(im,(i*48+1,j*48+1));preview.alpha_composite(im,(i*48,j*48))
   if c['wet']:
    # Use actual brighter water pixels within the original tile, not a generated line shape.
    a=np.array(im.crop((10,14,38,30)));rgb=a[:,:,:3].astype(float);lum=rgb.mean(axis=2);low=np.percentile(lum,56);high=np.percentile(lum,93)
    strength=np.clip((lum-low)/max(1,high-low),0,1);edge=np.minimum(np.minimum(np.arange(28)+1,28-np.arange(28))[None,:]/5,np.minimum(np.arange(16)+1,16-np.arange(16))[:,None]/4);alpha=(strength*155*np.clip(edge,0,1)).astype(np.uint8);
    if alpha.max()==0:continue # original flat deep water remains entirely unchanged
    a[:,:,3]=alpha
    v=Image.fromarray(a);out=Image.new('RGBA',(30,18));out.alpha_composite(v,(1,1));id=f'{key}_shimmer_{i}_{j}';out.save(parts/(id+'.png'))
    meta.append({'id':id,'pos':[offset+i*48+10,j*48+14],'pivot':[1,1],'wetCell':[c['x'],c['z']],'motion':'shimmer'})
 base.save(parts/(key+'_base.png'));meta.append({'id':key+'_base','pos':[offset,0],'pivot':[1,1],'motion':'static'})
 preview.save(s/(key+'-original.png'))
# Actual top lip of old deck tile, reflected only just north of its real wooden edge.
for i,tx in enumerate([201,202]):
 x=(tx-200)*48;im=ImageOps.flip(deck.crop((x+7,0,x+41,14)));a=np.array(im).astype(float)
 for y in range(14):
  mix=(y+1)/14
  a[y,:,:3]=a[y,:,:3]*.38+np.array([37,104,132])*.62
  edge=np.sin(np.pi*(np.arange(34)+.5)/34)**1.4;grain=np.clip(im.getchannel('R').getextrema()[1]/255,.4,1);a[y,:,3]=mix*95*edge*grain
 v=Image.fromarray(a.astype(np.uint8));out=Image.new('RGBA',(36,16));out.alpha_composite(v,(1,1));id='dock_reflect_'+str(i);out.save(parts/(id+'.png'));meta.append({'id':id,'pos':[i*48+7,81],'pivot':[1,1],'wetCell':[tx,65],'motion':'reflection'})
# Existing real texture (not a duplicate lake ambient foam); river replacement and a local cast cue.
for id,pos,cell,m in [('river_return_texture',[160+48+24,48+24],[146,314],'river_foam'),('lake_cast_cue',[48+24,48+24],[202,65],'cast_cue')]:
 im=foam.copy();im.thumbnail((34,21) if m=='cast_cue' else (27,18),Image.Resampling.LANCZOS);
 if m=='cast_cue':
  a=np.array(im);a[:,:,3]=np.clip(a[:,:,3].astype(float)*220/max(1,a[:,:,3].max()),0,255).astype(np.uint8);im=Image.fromarray(a)
 out=Image.new('RGBA',(im.width+2,im.height+2));out.alpha_composite(im,(1,1));out.save(parts/(id+'.png'));meta.append({'id':id,'pos':pos,'pivot':[out.width/2,out.height/2],'wetCell':cell,'motion':m})
(root/'parts-receipt.json').write_text(json.dumps({'sourceSha':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in [s/'original-tileset.png',s/'original-deck.webp',s/'original-foam.webp']},'parts':meta,'scope':'exact existing tile patch plus textured local reflections and original foam only on wet cells; no geography or new gameplay'},indent=2)+'\n')
print(len(meta),'source parts')
