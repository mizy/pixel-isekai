// Run in the Codex tools host. Pass the result of exec_command or write_stdin.
export default async (res,enableYield=true)=>{
let pending='';
while(true){
pending+=res.output.replaceAll('\r','');store('session',res.session_id||0)
let request=pending.split('\n').find(s=>s.startsWith('RESIDENT_REQUEST '));
if(!request&&res.session_id){res=await tools.write_stdin({session_id:res.session_id,chars:'',yield_time_ms:10000,max_output_tokens:3000});continue}
if(!request){text(pending.slice(-850));if(res.exit_code)throw Error("角色生产失败");break}
const job=JSON.parse(request.slice(17));text(pending.split('RESIDENT_REQUEST')[0].slice(-260));pending='';
if(job.kind!=='image'){text(job);return job}
if(enableYield)await yield_control();
if(job.reference){
  image(await tools.view_image({path:job.reference}));
  await yield_control();
}
const result=await tools.image_gen__imagegen({prompt:job.brief,transparent_background:true,...(job.reference?{referenced_image_paths:[job.reference]}:{})})
generatedImage(result);
const file=result.output_hint.match(/as (\/[^\n]+?\.png) by default/)[1];
store('file',file);
res=await tools.write_stdin({session_id:res.session_id,chars:JSON.stringify({file})+'\n',yield_time_ms:2000,max_output_tokens:2500})
}
}
