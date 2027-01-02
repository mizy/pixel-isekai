"""Refine source-registered semantic ownership. No image RGB is changed."""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
HERE=Path(__file__).resolve().parent/'standing'
COLORS=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
# Beard, eyes and eyebrows belong to face, not the removable chestnut hair.
face_polys=[[(137,171),(253,169),(267,222),(265,263),(249,292),(224,309),(179,310),(148,290),(132,251)],[(514,183),(622,171),(635,228),(629,274),(610,301),(570,310),(538,297),(520,272)],[(905,190),(966,169),(987,231),(993,261),(975,296),(951,308),(928,302),(906,283),(894,247)],[(1279,220),(1310,207),(1319,264),(1305,303),(1284,312),(1272,295),(1269,265)]]
for arg,source in [('semantic','concept'),('no-hat-semantic','completion-hair')]:
    src_path=HERE/(arg+'-ai.png');
    if not src_path.exists():continue
    s=np.asarray(Image.open(HERE/(source+'.png')).convert('RGB'),dtype=np.int32); a=np.asarray(Image.open(src_path).convert('RGB'),dtype=np.int32)
    ids=np.argmin(((a[:,:,None,:]-COLORS[None,None,:,:])**2).sum(3),axis=2)
    yy,xx=np.indices(ids.shape);r,g,b=np.moveaxis(s,-1,0)
    ar,ag,ab=np.moveaxis(a,-1,0)
    purple=(ar>55)&(ab>55)&(ag<40)&(ar>ag*2)&(ab>ag*2)
    ids[purple&(yy<622)]=9
    ids[purple&(yy>=622)]=10
    m=Image.new('L',(a.shape[1],a.shape[0]));d=ImageDraw.Draw(m)
    for p in face_polys:d.polygon(p,fill=255)
    f=np.array(m)>0
    ids[f&(ids==2)]=3
    if source=='completion-hair':
        # Raised hair crown is an actual re-authored source, not a new silhouette from code.
        real_hair=(r-g>15)&(g-b>5)&(r<230)&(yy<165)
        ids[real_hair]=2
    # Sideburn and neck are separately drawn in the actual right profile.
    ids[(xx>=886)&(xx<=925)&(yy>=176)&(yy<240)&(ids==3)&(r<170)&(g<110)]=2
    side_neck=(xx>=853)&(xx<=925)&(yy>=301)&(yy<=321)&np.isin(ids,[2,3,6])&(r>155)&(g>85)&(r-g>20)
    ids[side_neck]=4
    ids[(xx>=760)&(xx<1020)&(yy>303)&(yy<330)&(ids==3)]=4
    # All apron breast straps and upper pockets are part of the torso.
    ids[(yy<457)&(yy>306)&np.isin(ids,[9,10])]=6
    # On the two rear views the olive trousers are visible behind the side flap.
    # Keep original material and pixels, correct the overbroad generated purple apron.
    olive=(r>=g)&(r-g<46)&(g-b>13)&(r-b<76)&(g>38)
    ids[(xx>1100)&(yy>488)&(yy<635)&olive&np.isin(ids,[9,10])]=10
    ids[(xx>760)&(xx<1020)&(yy>595)&(yy<626)&olive&(ids==9)]=10
    ids[(xx>=1554)&(xx<=1591)&(yy>540)&(yy<635)&(ids==9)]=10
    ids[(xx>=1192)&(xx<=1230)&(yy>542)&(yy<635)&(ids==9)]=10
    # The belt/pockets continue to the hem on front/SE/right, not separate leggings.
    for x0,x1,end in [(0,360,624),(360,715,621),(715,1070,626)]:
        ids[(xx>=x0)&(xx<x1)&(yy>=457)&(yy<end)&(ids==10)&(~olive)]=9
    Image.fromarray(COLORS[ids].astype('uint8'),'RGB').save(HERE/(arg+'.png'))
