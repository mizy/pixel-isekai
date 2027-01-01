"""Import only explicitly verified CC0 non-music SFX; local downloaded archives.
No audio generation, no protected music, no membership or authentication needed."""
from pathlib import Path
import re,html,json,hashlib,zipfile,subprocess,sys
r=Path(__file__).parent;t=Path(sys.argv[1])
spec={
 'kenney':('Kenney Vleugels','50 RPG sound effects','https://opengameart.org/content/50-rpg-sound-effects','https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip','kenney-oga.html','RPGsounds_Kenney.zip','license.txt'),
 'tinyworlds':('TinyWorlds','Different steps on wood, stone, leaves, gravel and mud','https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud','https://opengameart.org/sites/default/files/%5Bkdd%5DDifferentSteps_0.zip','different-steps-on-wood-stone-leaves-gravel-and-mud.html','tinyworlds-steps.zip',None),
 'fantozzi':('Fantozzi (submitted by qubodup)','Fantozzi’s Footsteps (Grass/Sand & Stone)','https://opengameart.org/content/fantozzis-footsteps-grasssand-stone','https://opengameart.org/sites/default/files/Fantozzi-footsteps.7z','stone.html','fantozzi.7z',None),
 'vehicle':('Vehicle / Jan Schupke','Fantasy Sound Effects (Tinysized SFX)','https://opengameart.org/content/fantasy-sound-effects-tinysized-sfx','https://opengameart.org/sites/default/files/tinysized.zip','fantasy-sound-effects-tinysized-sfx.html','vehicle-tinysized.zip','readme.txt')
}
groups=[
 ('door-open-wood','木门开启','scene','door-open',-7,[('kenney','OGG/doorOpen_1.ogg'),('kenney','OGG/doorOpen_2.ogg')]),
 ('door-close-wood','木门合拢','scene','door-close',-6,[('kenney','OGG/doorClose_1.ogg'),('kenney','OGG/doorClose_2.ogg'),('kenney','OGG/doorClose_3.ogg'),('kenney','OGG/doorClose_4.ogg')]),
 ('footstep-wood','木板脚步','scene','footstep-wood',-10,[('tinyworlds','wood01.ogg'),('tinyworlds','wood02.ogg'),('tinyworlds','wood03.ogg')]),
 ('footstep-stone','石板脚步','scene','footstep-stone',-10,[('fantozzi','Fantozzi-footsteps/flac/Fantozzi-StoneL1.flac'),('fantozzi','Fantozzi-footsteps/flac/Fantozzi-StoneR1.flac'),('fantozzi','Fantozzi-footsteps/flac/Fantozzi-StoneL2.flac'),('tinyworlds','stone01.ogg')]),
 ('scroll-turn-paper','纸页翻动','interaction','scroll',-8,[('vehicle','sfx-cc0/book-page-01.wav'),('vehicle','sfx-cc0/book-page-02.wav'),('kenney','OGG/bookFlip1.ogg'),('kenney','OGG/bookFlip2.ogg')]),
 ('coin-pouch','金币收纳','interaction','coin',-7,[('vehicle','sfx-cc0/coins-shake-01.wav'),('kenney','OGG/handleCoins.ogg'),('kenney','OGG/handleCoins2.ogg')]),
 ('equip-leather-buckle','装备 / 皮革扣件','equipment','equip',-8,[('kenney','OGG/clothBelt.ogg'),('kenney','OGG/clothBelt2.ogg'),('kenney','OGG/beltHandle1.ogg'),('kenney','OGG/handleSmallLeather.ogg')]),
 ('cork-potion','药瓶拔塞','interaction','potion',-8,[('vehicle','sfx-cc0/vial-glass-uncork-01.wav'),('vehicle','sfx-cc0/bottle-glass-uncork-01.wav'),('vehicle','sfx-cc0/bottle-clay-uncork-01.wav')])
]
def sha(b):return hashlib.sha256(b).hexdigest()
receipts={}
for key,(author,title,page,url,pageFile,archive,licenseFile) in spec.items():
 s=(t/pageFile).read_text();assert re.search(r"class=['\"]license-name['\"]>CC0",s),key
 assert re.search(r'https?://creativecommons.org/publicdomain/zero/1.0/',s),key
 assert url in html.unescape(s),key
 d=(t/archive).read_bytes(); assert len(d)>1000
 receipt=dict(key=key,author=author,title=title,sourcePage=page,downloadUrl=url,license='CC0-1.0',licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/',pageSha256=sha((t/pageFile).read_bytes()),archiveSha256=sha(d),archiveBytes=len(d),verifiedOn='2027-01-01',pageLicenseBadge='CC0',bundleLicense=None)
 if key=='vehicle':receipt['sourceProvenance']='Author describes organic unprocessed recordings except normalization on source page.'
 if key=='fantozzi':receipt['sourceProvenance']='OpenGameArt credits Fantozzi and states original Freesound pack CC0; submitted by qubodup.'
 if licenseFile:
  with zipfile.ZipFile(t/archive) as z:blob=z.read(licenseFile)
  assert b'CC0' in blob or b'Creative Commons Zero' in blob
  file=r/'licenses'/f'{key}-original.txt';file.write_bytes(blob.replace(b'\r\n',b'\n'));receipt['bundleLicenseOriginalSha256']=sha(blob);receipt['bundleLicenseNewlines']='CRLF to LF only; text otherwise unchanged';receipt['bundleLicense']=str(file.relative_to(r))
 else:
  file=r/'licenses'/f'{key}-source-receipt.txt';file.write_text(f'{title}\nAuthor: {author}\nSource: {page}\nSource page verified 2027-01-01. License badge: CC0\nhttps://creativecommons.org/publicdomain/zero/1.0/\nArchive: {url}\nSHA-256: {receipt["archiveSha256"]}\n')
  receipt['bundleLicense']=str(file.relative_to(r))
 receipts[key]=receipt
rep=[]
for ident,title,group,event,target,variants in groups:
 out=[]
 for j,(key,name) in enumerate(variants):
  ar=t/spec[key][5];fn=Path(name).name
  if ar.suffix=='.7z':b=subprocess.check_output(['tar','-xOf',str(ar),name])
  else:
   with zipfile.ZipFile(ar) as z:b=z.read(name)
  assert len(b)>500
  dest=r/'source'/key/fn;dest.parent.mkdir(exist_ok=True);dest.write_bytes(b)
  out.append(dict(id=f'{ident}-v{j+1:02}',sourceKey=key,originalEntry=name,sourceFile=str(dest.relative_to(r)),sourceSha256=sha(b)))
 rep.append(dict(id=ident,title=title,group=group,eventSuggestion=event,targetPeakDbFS=target,variants=out))
(r/'source-receipts.json').write_text(json.dumps(receipts,ensure_ascii=False,indent=2)+'\n')
(r/'selection.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)+'\n')
print('Verified CC0 sources:',list(receipts),'selected',sum(len(g['variants']) for g in rep),'variants across',len(rep),'events')
