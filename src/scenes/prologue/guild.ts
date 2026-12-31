export const guildScene=Object.freeze({
  start:58,end:126,
  chapters:Object.freeze([
    [58,'问回家的路'],[70,'空空的口袋'],[79,'今晚住哪儿'],[89,'靠什么谋生'],
    [99,'从没摸过剑'],[109,'预支委托金'],[116,'做出决定'],
  ] as const),
});

export function guildGesture(t:number){
  const cue=(id:string,start:number,duration:number)=>{
    if(t>=start&&t<start+duration)return {id,seconds:t-start};
  };
  return cue('lower',67,1.6)??cue('pockets',70,3.2)??cue('hunger',79,2)??cue('lower',84,1.6)??
    cue('recoil',99,1.2)??cue('lower',106,1.6)??cue('lower',114,1.6)??cue('nod',120,2);
}
