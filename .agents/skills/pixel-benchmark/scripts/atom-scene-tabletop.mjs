// Local horizontal support plane, measured with actual native projected masks.
// No inference of tabletop from host bounding rectangle or floor shadows.
import assert from'node:assert/strict';
export function auditTabletopSupport({id,host,polygon,foot,cast,contact,minimum=15}){
 assert(Number.isInteger(minimum)&&minimum>0);const {width:w,height:h}=host;assert(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0);
 for(const im of [host,polygon,foot,cast,contact])assert(im.width===w&&im.height===h&&im.data?.length===w*h*4);
 const fact=(m,threshold)=>{let total=0,outside=0,unbacked=0;for(let i=0;i<m.data.length;i+=4)if(m.data[i+3]>=threshold){total++;if(polygon.data[i+3]<128)outside++;if(host.data[i+3]<128)unbacked++;}return {total,outside,unbacked,coverage:total?(total-outside)/total:0};};
 const rows={foot:fact(foot,128),cast:fact(cast,8),contact:fact(contact,8)};
 const fields={meaningfulFoot:rows.foot.total>=minimum,footOnSurface:rows.foot.outside===0&&rows.foot.unbacked===0,castOnSurface:rows.cast.total>=minimum&&rows.cast.outside===0&&rows.cast.unbacked===0,contactOnSurface:rows.contact.total>=minimum&&rows.contact.outside===0&&rows.contact.unbacked===0};
 return {id,status:Object.values(fields).every(Boolean)?'OBSERVED':'FAIL',fields,rows};
}
export function tabletopSupportStatus(r){
 if(!r||r.status!=='OBSERVED'||!Array.isArray(r.hosts)||r.hosts.map(h=>h.name).join(',')!=='desk,sideboard')return 'PENDING';
 return r.hosts.every(h=>h.status==='OBSERVED'&&['meaningfulFoot','footOnSurface','castOnSurface','contactOnSurface'].every(k=>h.fields?.[k]===true)&&['foot','cast','contact'].every(k=>h.rows?.[k]?.total>=15&&h.rows[k].outside===0&&h.rows[k].unbacked===0)&&h.changed>20&&h.opaqueObjects>20&&h.changedOpaque===0&&h.changedOutsideSurface===0&&h.negative?.status==='FAIL')?'OBSERVED':'PENDING';
}
