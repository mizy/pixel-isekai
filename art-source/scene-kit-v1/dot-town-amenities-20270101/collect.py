"""Collect actual native scene-kit PNGs and MZ ambient layers. No runtime map modifications."""
from pathlib import Path
from PIL import Image,ImageFilter,ImageDraw
import numpy as np, json,math,hashlib,base64,io,shutil
r=Path(__file__).parent;repo=r.parents[2];m=repo/'art-source/chapter-one/A-town-ambient-atoms'
man=json.loads((r/'asset-manifest.json').read_text());batch=json.loads((r/'build-receipt.json').read_text())['batch'];src=repo/'.verify/scene-v2/assets'/batch
ix=json.loads((src/'index.json').read_text());mods=json.loads((r/'kit.json').read_text())['kit']['modules'];coverage={};rooms={};motion={}
for a in mods:
    file='kit-'+a['id']+'.png';shutil.copyfile(src/file,r/'preview'/file)
for name in ['market','garden']:
    off=Image.open(r/'preview'/f'kit-dot-town-{name}-off.png').convert('RGBA')
    on=Image.open(r/'preview'/f'kit-dot-town-{name}-on.png').convert('RGBA')
    a,b=np.array(off).astype(int),np.array(on).astype(int);diff=np.any(a!=b,axis=2);loss=(a[:,:,:3]-b[:,:,:3]).mean(2)
    assert diff.sum()>3000 and (loss[diff]>0).mean()>.98,(name,diff.sum(),(loss[diff]>0).mean())
    coverage[name]={'changedPixels':int(diff.sum()),'darkenedShare':float((loss[diff]>0).mean()),'meaningfulDarkenedPixels':int(np.count_nonzero(loss>5))}
    q=next(z for z in ix['pieces'] if z['id']=='kit-dot-town-'+name+'-on')
    spots={}
    for ident,ref in [('planter','dot-town-lavender-planter'),('pennant','dot-town-sun-pennant')]:
        layer=next(z for z in q['layers'] if z['ref']==ref)
        spots[ident]={'objectBox':layer['box']}
    rooms[name]=dict(off=f'preview/kit-dot-town-{name}-off.png',on=f'preview/kit-dot-town-{name}-on.png',motion=f'preview/kit-dot-town-{name}-motion.png',spots=spots)
def atlas(frames,path):
    w,h=frames[0].size;cols=8;tile=Image.new('RGBA',(w*cols,h*math.ceil(len(frames)/cols)))
    for i,img in enumerate(frames):tile.paste(img,((i%cols)*w,(i//cols)*h))
    tile.save(path,lossless=True,method=2,exact=True);assert Image.open(path).convert('RGBA').tobytes()==tile.tobytes()
    return {'file':str(path.relative_to(r)),'count':len(frames),'size':[w,h],'cols':cols}
raw=json.loads((m/'.frames.json').read_text())
for ident,rec in raw.items():
    imgs=[Image.open(io.BytesIO(base64.b64decode(z))).convert('RGBA') for z in rec['frames']]
    out=atlas(imgs,r/'preview'/f'{ident}-motion.webp');out['duration']=rec['duration'];motion[ident]=out
    shutil.copyfile(m/'preview'/f'{ident}-static.png',r/'preview'/f'{ident}-static.png');out['static']=f'preview/{ident}-static.png'
    if ident=='planter':
        rec0=man['shadow']['dot-town-lavender-planter'];ax,ay=rec0['projectedOffset'];W=H=384;pad=32;fy=232
        masks=[]
        for im in imgs:
            cast=im.getchannel('A').transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC)
            cast=cast.filter(ImageFilter.GaussianBlur(1.15*4)).point(lambda x:round(x*.33));masks.append(cast)
        peak=np.maximum.reduce([np.array(x) for x in masks]);ys,xs=np.where(peak>=1);x0=xs.min()//4*4;y0=ys.min()//4*4;x1=math.ceil((xs.max()+1)/4)*4;y1=math.ceil((ys.max()+1)/4)*4
        crop=[int((x0-pad)//4),int((y0-pad)//4),int((x1-x0)//4),int((y1-y0)//4)]
        sh=[]
        for a in masks:
            outim=Image.new('RGBA',(x1-x0,y1-y0),(32,37,49,0));outim.putalpha(a.crop((x0,y0,x1,y1)));sh.append(outim)
        out['cast']=atlas(sh,r/'preview'/f'{ident}-cast.webp');out['cast']['rect']=crop
        aa=Image.new('RGBA',(W,H));dx,dy,_,_=rec0['cast']['rect'];aa.paste(Image.open(r/rec0['cast']['art4x']).convert('RGBA'),(dx*4+pad,dy*4+pad));bb=Image.new('RGBA',(W,H));bb.paste(sh[0],(x0,y0))
        assert aa.getchannel('A').tobytes()==bb.getchannel('A').tobytes()
        for room in rooms.values():
            x,y,w,h=room['spots']['planter']['objectBox'];dx,dy,sw,shh=crop
            room['spots']['planter']['castBox']=[round(x+dx*w/64),round(y+dy*h/64),round(sw*w/64),round(shh*h/64)]
    seq=[0,round(len(imgs)*.28),round(len(imgs)*.49),round(len(imgs)*.70)]
    c=Image.new('RGBA',(4*256,256),(54,64,68,255))
    for x,i in enumerate(seq):c.alpha_composite(imgs[i],(x*256,0))
    c.convert('RGB').save(r/'preview'/f'{ident}-phases.jpg',quality=94)
(r/'review-manifest.json').write_text(json.dumps(dict(batch=batch,coverage=coverage,rooms=rooms,motion=motion),ensure_ascii=False,indent=2)+'\n')
print('native scene shadow contrast',coverage,'two animated textures')
