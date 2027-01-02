"""Four adult female heads and separate hair texture sets, in actual categorized factory format."""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import label,binary_dilation,map_coordinates
from PIL import Image
HERE=Path(__file__).resolve().parent;REPO=HERE.parents[2]
dirs=['down','se','right','ne','up']
people={'rosa':('罗莎·琥珀温柔眼','罗莎·酒红盘发'),'vera':('薇拉·雀斑绿瞳','薇拉·鼠尾草辫发'),'aila':('艾拉·蓝瞳英气脸','艾拉·浅紫编冠长卷发'),'tiya':('缇雅·暮青眼','缇雅·深棕短束发')}
# Current native female head cells measured from art-source/actor-parts/bodies/female and rig pivots.
face_boxes=[[-139,-298,278,310],[-113,-299,258,311],[-95,-299,250,311],[-115,-298,247,310],[-130,-299,260,311]]
hair_centers=[0,8,14,0,0]
hair_width=[326,310,315,320,314]
# The back hair sits naturally at nape; long, pinned and short variants retain their real silhouette.
hair_styles={
 # User-approved adult head scale leaves independently fitted hair; front opening is widened.
 'rosa':([403.65,369.17,341.575,340.524,336.32],[-359,-350.2,-340.6,-341.6,-339.6],[338,334.848,343.068,329.912,312.708]),
 'vera':([366,348,330,323,320],[-340,-340,-335,-331,-329],[342,340,347,348,321]),
 'aila':([450,351,339,334,330],[-327,-341,-336,-333,-332],[366,362,366,367,364]),
 'tiya':([357,338,322,318,316],[-349,-346,-338,-335,-334],[320,320,323,324,330]),
}
def crop_component(im,cell):
 a=np.array(im.crop(cell).convert('RGBA'));l,n=label(a[:,:,3]>96)
 counts=np.bincount(l.ravel());counts[0]=0;largest=int(counts.argmax())
 assert counts[largest]>40000,(cell,counts[largest])
 m=binary_dilation(l==largest,iterations=2);a[:,:,3]=np.where(m,a[:,:,3],0);a[a[:,:,3]<7]=0
 out=Image.fromarray(a);return out.crop(out.getbbox())
def eye_clearance(c,who,d,face_crop):
 # Adjust only the original hair texture's face opening horizontally, not paint or replace pixels.
 # Preserve its silhouette at the crown/nape. Front and diagonal side locks originally sat over the eyes.
 if who=='rosa' or d not in ('down','se'):return c
 strength={'vera':.082,'aila':.105,'tiya':.073}[who]*(1 if d=='down' else .52)
 center=.5 if d=='down' else .61
 a=np.asarray(c).astype(float)/255;h,w=a.shape[:2]
 x=np.linspace(0,1,w);y=np.linspace(0,1,h)
 X=np.empty((h,w));Y=np.broadcast_to(np.arange(h)[:,None],(h,w))
 for i,t in enumerate(y):
  e=strength*np.exp(-((t-.65)/.24)**2)
  src=[0,center-.16,center,center+.16,1]
  dest=[0,center-.16-e,center,center+.16+e,1]
  if d=='se':
   # Diagonal face opening is offset toward the nose, and the far curl needs its own clearance.
   peak=np.exp(-((t-.755)/.16)**2)
   knobs={'aila':([0,.44,.52,.62,.83,1],[0,.38,.45,.81,.91,1]),'vera':([0,.39,.48,.71,.87,1],[0,.37,.44,.84,.93,1]),'tiya':([0,.38,.48,.72,.86,1],[0,.36,.44,.84,.93,1])}
   ks,kd=knobs[who]
   src=ks;dest=[v+(u-v)*peak for v,u in zip(ks,kd)]
  elif who=='aila':
   peak=np.exp(-((t-.748)/.15)**2)
   src=[0,.30,.44,.59,.72,1];target=[0,.24,.34,.69,.78,1]
   dest=[v+(u-v)*peak for v,u in zip(src,target)]
  X[i]=np.interp(x,dest,src)*(w-1)
 prem=a.copy();prem[:,:,:3]*=prem[:,:,3:4]
 out=np.stack([map_coordinates(prem[:,:,j],[Y,X],order=1,mode='constant',cval=0) for j in range(4)],axis=-1)
 np.divide(out[:,:,:3],np.maximum(out[:,:,3:4],1e-6),out=out[:,:,:3])
 if d=='se' and who in ('vera','tiya'):
  # Native head is front of the far lock at cheek level. Keep the far lock silhouette,
  # remove only the portion that should be behind the actual head alpha.
  ws,ys,hs=hair_styles[who];hw,hh=ws[1],hs[1]
  hx=hair_centers[1]-hw/2;hy=ys[1]
  fx,fy,fw,fh=face_boxes[1]
  f=np.asarray(face_crop.convert('RGBA'))[:,:,3]/255.
  px=hx+np.linspace(0,hw,w);py=hy+np.linspace(0,hh,h)
  xx=np.broadcast_to((px-fx)/fw*(f.shape[1]-1),(h,w))
  yy=np.broadcast_to(((py-fy)/fh*(f.shape[0]-1))[:,None],(h,w))
  visible=map_coordinates(f,[yy,xx],order=1,mode='constant',cval=0)
  # Preserve the near-side fringe and braids; mask the hidden far side only.
  horiz=np.clip((px-28)/24,0,1);vert=np.clip((py+155)/30,0,1)
  out[:,:,3]*=(1-visible*vert[:,None]*horiz[None,:])
 return Image.fromarray(np.uint8(np.clip(np.rint(out*255),0,255)))
entries={'face':[],'hair':[]}; assets={'face':[],'hair':[]}; density=[]
canvas=Image.new('RGBA',(5*410,4*440),(35,43,57,255))
for ri,(who,names) in enumerate(people.items()):
 im=Image.open(HERE/'source'/f'{who}.png').convert('RGBA');assert im.size==(1983,793)
 atom={slot:{'slot':slot,'id':f'dot-{who}-{slot}','name':names[k],'views':{}} for k,slot in enumerate(['face','hair'])}
 for di,d in enumerate(dirs):
  for si,slot in enumerate(['face','hair']):
   row=(0,370) if si==0 else (370,793)
   c=crop_component(im,(round(di*im.width/5),row[0],round((di+1)*im.width/5),row[1]))
   stem=f'{who}-{d}-{slot}';c.save(HERE/'atoms'/f'{stem}-raw.png')
   low=(c.width//4,c.height//4);high=(low[0]*4,low[1]*4)
   for dn,dim in [('1x',low),('4x',high)]:c.resize(dim,Image.Resampling.LANCZOS).save(HERE/'atoms'/f'{stem}-{dn}.png')
   density.append({'atom':f'dot-{who}-{slot}','dir':d,'sourcePixels':list(c.size),'logical1x':list(low),'native4x':list(high),'upscale':False})
   if slot=='hair' and who!='rosa' and d in ('down','se'):
    c=eye_clearance(c,who,d,assets['face'][-1][2]);c.save(HERE/'atoms'/f'{stem}-bound.png')
   assets[slot].append((atom[slot],d,c))
   if slot=='face':box=face_boxes[di];mode='replace'
   else:
    ws,ys,hs=hair_styles[who];w,h=ws[di],hs[di];x=hair_centers[di]-w/2;box=[x,ys[di],w,h];mode='over'
   atom[slot]['views'][d]={'head':{'uv':None,'box':box,'mode':mode}}
  for slot in ['face','hair']:
   x,y,w,h=[round(v) for v in atom[slot]['views'][d]['head']['box']]
   c=assets[slot][-1][2].resize((w,h),Image.Resampling.LANCZOS)
   canvas.alpha_composite(c,(di*410+205+x,ri*440+365+y))
 for s in entries:entries[s].append(atom[s])
for slot,folder in [('face','faces'),('hair','hair')]:
 output=REPO/'art-source/actor-parts'/folder;output.mkdir(parents=True,exist_ok=True)
 page=Image.new('RGBA',(2000,1700))
 for i,(a,d,c) in enumerate(assets[slot]):
  x=i%5*400+4;y=i//5*424+4;assert c.width<392 and c.height<416
  a['views'][d]['head']['uv']=[x,y,c.width,c.height];page.alpha_composite(c,(x,y))
 page.save(output/'dot-female-npc-heads.png',optimize=True)
 (output/'dot-female-npc-heads.json').write_text(json.dumps(entries[slot],ensure_ascii=False,indent=2)+'\n')
canvas.save(HERE/'preview'/'fit-original-scale.png')
(HERE/'density.json').write_text(json.dumps(density,ensure_ascii=False,indent=2)+'\n')
print('40 genuine source components; 8 atoms; two categorized pages')
