"""Build footprint-anchored, 3x native textures from preserved generated sources.
No new gameplay semantics; faded/lit are existing branch presentation states."""
from pathlib import Path
from PIL import Image
import hashlib,json
ROOT=Path(__file__).resolve().parent
PUBLIC=ROOT.parent.parent/'public/assets/ai/env/valley-ferry-volume'
PUBLIC.mkdir(parents=True,exist_ok=True)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def crop(source,w,h):
    im=Image.open(source).convert("RGBA")
    bbox=im.getchannel("A").point(lambda a:255 if a>=8 else 0).getbbox()
    tile=im.crop(bbox)
    tile.thumbnail((w*3,h*3),Image.Resampling.LANCZOS)
    out=Image.new("RGBA",(w*3,h*3))
    offset=((w*3-tile.width)//2,h*3-tile.height)
    out.alpha_composite(tile,offset)
    # Remove isolated almost-transparent colour noise from source edges only.
    out.putalpha(out.getchannel("A").point(lambda a:0 if a<24 else a))
    return out,bbox,offset

def grade(im,mode):
    out=im.copy()
    for y in range(im.height):
        for x in range(im.width):
            r,g,b,a=im.getpixel((x,y))
            if not a:
                out.putpixel((x,y),(0,0,0,0));continue
            lum=.2126*r+.7152*g+.0722*b
            if mode=="faded":
                # Aged pigments in the unchosen branch; preserve real value/texture.
                v=[lum*.80+c*.20+k for c,k in zip((r,g,b),(-5,2,8))]
            elif mode=="lamp":
                # Brighten the actual glass panes (native coordinates), not frame.
                glass=(13<=x<=15 and 29<=y<=37) or (18<=x<=24 and 29<=y<=39) or (27<=x<=29 and 29<=y<=37)
                v=[min(255,c*m+n) for c,m,n in zip((r,g,b),(1.14,.98,.72),(12,4,-4))] if glass else [r*1.02,g,b*.97]
            else:
                v=[r,g,b]
            out.putpixel((x,y),tuple(max(0,min(255,round(c))) for c in v)+(a,))
    return out
manifest={"source":"original generated bitmap sprites; no baked terrain shadows","hdScale":3,"sources":{},"assets":[]}
for source_name,dimensions,base,variants in [
 ("lantern",(14,36),(-7,-31),[("lamp-faded","faded"),("lamp-lit","lamp")]),
 ("boat",(40,20),(-20,-14),[("boat-faded","faded"),("boat-restored","restored")])
]:
    src=ROOT/'source'/('original-'+source_name+'.png');raw,bbox,offset=crop(src,*dimensions)
    manifest["sources"][source_name]={"file":src.name,"sha256":sha(src),"solidBBox":bbox,"nativeOffset":offset}
    for ident,mode in variants:
        im=grade(raw,mode);png=ROOT/'baked'/(ident+'.png');webp=ROOT/'baked'/(ident+'.webp');im.save(png);im.save(webp,lossless=True,quality=100,method=6,exact=True)
        assert Image.open(webp).convert("RGBA").tobytes()==im.tobytes()
        runtime=PUBLIC/webp.name;runtime.write_bytes(webp.read_bytes())
        manifest["assets"].append({"id":ident,"file":"valley-ferry-volume/"+webp.name,"width":dimensions[0],"height":dimensions[1],"anchor":base,"alphaSHA256":hashlib.sha256(im.getchannel("A").tobytes()).hexdigest(),"sourceSHA256":sha(png),"runtimeSHA256":sha(runtime)})
# Preserve the original existing flag source texture, static faded grade only.
flag=ROOT.parent/'valley-route-hints-v1'/'baked'/'route-memory-cloth.png'
im=grade(Image.open(flag).convert("RGBA"),'faded');png=ROOT/'baked'/'flag-faded.png';webp=ROOT/'baked'/'flag-faded.webp';im.save(png);im.save(webp,lossless=True,quality=100,method=6,exact=True)
assert im.tobytes()==Image.open(webp).convert("RGBA").tobytes()
(PUBLIC/webp.name).write_bytes(webp.read_bytes())
manifest["sources"]["flag"]={"file":str(flag.relative_to(ROOT.parent)),"sha256":sha(flag)}
manifest["assets"].append({"id":"flag-faded","file":"valley-ferry-volume/flag-faded.webp","width":9,"height":6,"anchor":[0,0],"alphaSHA256":hashlib.sha256(im.getchannel("A").tobytes()).hexdigest(),"sourceSHA256":sha(png),"runtimeSHA256":sha(PUBLIC/webp.name)})
(ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
