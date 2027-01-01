from pathlib import Path
import base64,json,re,html
root=Path(__file__).resolve().parent;base=root.parent;dest=base.parents[1].parent/'pixel-dot-delivery'/'Pixel-Isekai-Dot-P5-visual-index.html'
manifest=json.loads((root/'manifest.json').read_text());source=(root/'review.html').read_text()
def url(p):
 mime='image/webp' if p.suffix=='.webp' else 'image/png'
 return 'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
images=sorted({i for r in manifest['rows'] for i in r['images']});keys={x:f'p{i}' for i,x in enumerate(images)}
full={keys[x]:url(base/x) for x in images}
source=re.sub(r'href="\.\./([^"]+)" target="_blank"><img loading="lazy" src="(thumbs/[^"]+)"',lambda m:'href="#view" data-full="'+keys[html.unescape(m.group(1))]+'"><img loading="lazy" src="'+url(root/m.group(2))+'"',source)
source=re.sub(r'<a class="open" href="\.\./([^"]+)" target="_blank">[^<]+</a>',lambda m:'<span class="minor">完整原稿与交互页：<code>art-source/chapter-one/'+m.group(1)+'</code></span>',source)
source=source.replace('展开详情可离线复核完整逐帧与反例','完整版逐帧与反例另在项目路径，本页内嵌全部索引证据可离线查看')
source=source.replace('</main><script>','</main><dialog id="zoom" style="border:1px solid #647d97;width:94vw;max-width:1200px;background:#1d3147;color:#fff"><button id="close">关闭</button><img id="full" style="display:block;width:100%;height:min(78vh,850px);object-fit:contain"><p id="caption"></p></dialog><script>const images='+json.dumps(full,separators=(',',':'))+';document.querySelectorAll("[data-full]").forEach(a=>a.onclick=e=>{e.preventDefault();const dlg=document.getElementById("zoom");document.getElementById("caption").textContent=a.querySelector("img").alt;document.getElementById("full").src=images[a.dataset.full];dlg.showModal()});document.getElementById("close").onclick=()=>{document.getElementById("full").removeAttribute("src");document.getElementById("zoom").close()};')
assert len(re.findall(r'data-full="p\d+"',source))==sum(len(r['images']) for r in manifest['rows'])
dest.write_text(source)
print(dest,dest.stat().st_size)
