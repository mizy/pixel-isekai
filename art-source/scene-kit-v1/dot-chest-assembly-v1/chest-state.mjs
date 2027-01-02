// Candidate asset transition helper; never writes game loot, saves or inventory.
export function operate(contract,state,actor,radius=1.5){
 const current=contract.interaction[state],point=contract.interaction.at;
 if(!current||!Array.isArray(actor)||actor.length!==2||!actor.every(Number.isFinite)||radius<=0||!Number.isFinite(radius))return{ok:false,state,reason:'invalid'};
 const collision=contract.recipe.collision.some(([x,y,w,h])=>Math.hypot(Math.max(x-actor[0],0,actor[0]-x-w),Math.max(y-actor[1],0,actor[1]-y-h))<radius);
 if(collision)return{ok:false,state,reason:'collision'};
 if(Math.hypot(actor[0]-point[0],actor[1]-point[1])>3)return{ok:false,state,reason:'out-of-reach'};
 return{ok:true,state:current.next,verb:current.verb};
}
