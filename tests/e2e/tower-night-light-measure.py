#!/usr/bin/env python3
"""Measure displayed screenshot code values, not physical radiance.
Tower material crops and the accepted original night-fireball frame are
separate legal scenes at the same night hour; never claim casting inside."""
import json, pathlib, statistics, subprocess, sys
root=pathlib.Path(sys.argv[1])
data=json.loads((root/'receipt.json').read_text())
def decode(path):
    size=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=s=x:p=0',str(path)],text=True).strip().split('x')
    w,h=map(int,size);buf=subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','rawvideo','-pix_fmt','rgb24','-'])
    assert len(buf)==w*h*3
    return w,h,buf
def lum(r,g,b):return .2126*r+.7152*g+.0722*b
def stats(vals):
    vals=sorted(vals);assert vals
    return {'pixels':len(vals),'max':round(vals[-1],2),'p95':round(vals[int((len(vals)-1)*.95)],2),'median':round(statistics.median(vals),2)}
def crop_stats(path):
    _,_,b=decode(path);return stats([lum(*b[i:i+3]) for i in range(0,len(b),3)])
out=[]
for r in data['results']:
    w,h=r['width'],r['height'];basew,baseh,base=decode(root/f'{w}-world-before.png')
    assert (basew,baseh)==(w,h)
    room={kind:[crop_stats(root/f[kind]) for f in r['roomFrames']] for kind in ('crystal','window')}
    results=[]
    vx,vy=r['pre']['view']; sx,sy=w/vx,h/vy
    for f in r['frames']:
        fw,fh,pix=decode(root/f['file']);assert (fw,fh)==(w,h)
        p=f['projectiles'][0];cam=f['camera'];xx=(p['x']-cam['x'])*sx;yy=(p['y']-cam['y'])*sy
        # Screenshot follows state read; include close neighborhood and next
        # short flight interval. Reject unrelated bright HUD by orange color,
        # actual pre-cast pixel difference and bounded projectile-local box.
        lo=max(0,int(xx-22*sx));hi=min(w,int(xx+22*sx)+1)
        up=max(0,int(yy-18*sy));down=min(h,int(yy+36*sy)+1)
        vals=[];deltas=[]
        for y in range(up,down):
            for x in range(lo,hi):
                i=(y*w+x)*3;rgb=pix[i:i+3];v=lum(*rgb);prior=lum(*base[i:i+3]);rr,gg,bb=rgb
                if rr>=170 and rr>=gg+10 and gg>=bb+6 and v-prior>=35:
                    vals.append(v);deltas.append(v-prior)
        if vals:results.append({'file':f['file'],'projectileScreenBeforeCapture':[round(xx,2),round(yy,2)],'samples':stats(vals),'deltaOverWorldBefore':stats(deltas)})
    assert results and any(x['samples']['pixels']>=6 for x in results)
    out.append({'width':w,'height':h,'towerClock':r['actualRoom']['night'],'worldClock':r['frames'][0]['night'],'room':room,'cast':results})
assert len(out)==2
(root/'brightness-receipt.json').write_text(json.dumps({'method':'Rec.709 weighted displayed 8-bit RGB code values; cast pixels selected by state-local box, orange tint and positive luminance difference from same-camera pre-cast; no physical radiance claim','cases':out},indent=2)+'\n')
for r in out:
    print(r['width'],{k:{'peak':max(x['max'] for x in v),'p95':max(x['p95'] for x in v)} for k,v in r['room'].items()},'cast max',max(f['samples']['max'] for f in r['cast']),'cast p95',max(f['samples']['p95'] for f in r['cast']),'cast frames',len(r['cast']))
