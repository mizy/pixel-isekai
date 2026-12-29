"""Offline study consistency only, not a real door/physics test."""
from pathlib import Path
import json,re,sys
p=Path('art-source/interior-isekai-v1/studies')
rows=[]
for key in ['studio-first-hall','studio-deep-paper-hall','studio-final-paper-canvas']:
 d=p/key;v=json.loads((d/'layout.json').read_text());src=(d/'render.mjs').read_text()
 floor=v['floor'];x,y,w,h=floor;door=v.get('door',v.get('proposedSouthThreshold'));dx,dy=door['at'];entry=v['entry']
 assert dy==y+h and dx==x+w/2 and door['width']==48
 assert x<=entry[0]<=x+w and y<=entry[1]<=y+h
 if key=='studio-first-hall':
  assert "tile('wall',x,48)" in src and 'B(8,80,8,148' in src and 'B(272,80,8,148' in src and 'B(16,224,104,11' in src
  assert y==80 and y-48==32
  south=11
 else:
  assert "tile('wall',x,y0-32)" in src and 'B(x0-8,y0,8,h+4' in src and 'B(x0+w,y0,8,h+4' in src and 'B(x0,dy,dx-24-x0,10' in src
  south=10
 rows.append({'study':key,'candidateCanvas':v['canvas'],'candidateFloor':floor,'visualNorthWallBandPx':32,'visualSideWallPx':8,'visualForegroundLipPx':south,'visualDoorWidthPx':door['width'],'doorAt':door['at'],'entry':entry,'marginFromFloorEdges':[dx-24-x,x+w-(dx+24)],'state':'offline candidate only; no runtime door or collision'})
places=Path('src/data/maps/places.ts').read_text();travel=Path('src/application/sessions/innTravel.ts').read_text()
x=re.search(r'export const INTERIORS = freezeData\(\{(.+?)\} as const\);',places,re.S)
assert x
existing=re.findall(r"'([^']+)':\s*\{\s*door:",x.group(1))
assert sorted(existing)==sorted(['moon-deer-tavern','morningstar-guild','morningstar-smithy','star-tower'])
assert "s.areas.id()!=='world'" in travel and 's.world.circleBlocked(p.x,p.y,5)' in travel
assert "region:{id,x,y}" in travel
assert "switchScene(visit.returnPos)" in travel
result={'candidates':rows,'publicActualInteriorIds':existing,'blockingInterfaces':['actual typed region and registered valley-origin room/door','reciprocal region-aware return anchor and legal collision','transactional region saving and old-save restore','actual transition between first/deep/final room and final encounter contract'],'note':'8px side and 32px north bands align as visual design; first foreground lip 11 vs later 10 is candidate-only and must be unified with actual shared room bounds. The original world-only travel gate is unchanged, none of the three halls are opened. No fake doors or partial scene counters.'}
Path(sys.argv[1]).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('PASS offline three-study seam and 48px visual threshold; actual shared route/region/save remains blocked')
