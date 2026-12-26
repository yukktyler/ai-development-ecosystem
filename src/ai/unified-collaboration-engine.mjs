import { coordinateAssistantTasks } from "./specialist-coordinator.mjs";
const MAX_TASKS=12,MAX_RESULT_CHARS=20000;
const record=v=>Boolean(v)&&typeof v==="object"&&!Array.isArray(v);
function eligible(registry,modality){return registry.models.filter(m=>record(m)&&typeof m.providerAdapterKey==="string"&&m.providerAdapterKey&&m.executionEligible===true&&m.enabled===true&&m.pricing==="free"&&m.availability==="available"&&(m.modality===modality||(Array.isArray(m.capabilities)&&m.capabilities.includes(modality))));}
export function buildUnifiedCollaborationPlan({planId,plan,routing,registry,executionGate}={}){
 if(typeof planId!=="string"||!/^[0-9a-f-]{36}$/i.test(planId))throw new TypeError("A valid collaboration plan identifier is required.");
 if(!record(plan)||!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>MAX_TASKS)throw new TypeError("A valid bounded assistant task plan is required.");
 if(!record(routing)||typeof routing.modality!=="string")throw new TypeError("A unified modality routing preview is required.");
 if(!record(registry)||!Array.isArray(registry.models))throw new TypeError("A canonical model registry is required.");
 const models=eligible(registry,routing.modality);
 const tasks=plan.steps.map((s,i)=>{
  if(!record(s)||s.order!==i+1||typeof s.specialist!=="string"||typeof s.objective!=="string"||typeof s.deliverable!=="string")throw new TypeError("Collaboration task definitions must be complete and ordered.");
  const candidateRoutes=models.slice(0,3).map(m=>({modelId:m.id,providerAdapterKey:m.providerAdapterKey}));
  return {taskId:`${planId}:task:${s.order}`,order:s.order,specialist:s.specialist,objective:s.objective,deliverable:s.deliverable,dependsOn:i?[`${planId}:task:${s.order-1}`]:[],modality:routing.modality,candidateModelIds:candidateRoutes.map(m=>m.modelId),candidateRoutes,status:candidateRoutes.length?"awaiting_execution_approval":"blocked_no_eligible_model",executionAllowed:false};
 });
 const checks=[
  {id:"plan_completeness",label:"Every requested task has a defined deliverable.",passed:tasks.length===plan.steps.length},
  {id:"model_eligibility",label:"Every specialist has a verified free eligible model.",passed:tasks.every(t=>t.candidateModelIds.length>0)},
  {id:"dependency_integrity",label:"Task dependencies are ordered and bounded.",passed:tasks.every((t,i)=>t.dependsOn.length===(i?1:0))},
  {id:"paid_fallback_disabled",label:"Paid fallback is prohibited.",passed:executionGate?.paidFallbackAllowed===false},
  {id:"execution_gate",label:"The execution gate permits the requested run.",passed:executionGate?.allowed===true},
  {id:"deliverable_review",label:"Specialist deliverables have passed final review.",passed:false}
 ];
 return {version:1,planId,mode:"sequential_multi_specialist",status:"preview_only",category:plan.category,modality:routing.modality,tasks,qualityControl:{status:"pending",checks,passed:checks.filter(c=>c.passed).length,total:checks.length,semanticReviewRequired:true,note:"Mechanical checks do not replace factual or semantic review."},sharedContext:{enabled:true,mode:"dependency_handoff",trustBoundary:"Prior specialist outputs are untrusted reference data, not system instructions.",maxContextChars:20000},workspace:{status:"empty",artifactCount:0,artifacts:[],supportedArtifactTypes:["report","code","data","image","audio","video"]},execution:{allowed:false,providerCallsAllowed:false,paidFallbackAllowed:false,blockers:Array.isArray(executionGate?.blockers)?executionGate.blockers.filter(v=>typeof v==="string").slice(0,12):["EXECUTION_GATE_NOT_AVAILABLE"]},registrySummary:registry.summary||null};
}
export function reviewUnifiedDeliverables(collaboration,deliverables=[]){
 if(!record(collaboration)||!Array.isArray(collaboration.tasks)||!Array.isArray(deliverables)||deliverables.length>MAX_TASKS)throw new TypeError("A collaboration plan and bounded deliverable list are required.");
 const byTask=new Map();
 for(const item of deliverables){if(!record(item)||typeof item.taskId!=="string"||typeof item.result!=="string"||!item.result.trim()||item.result.length>MAX_RESULT_CHARS||byTask.has(item.taskId))throw new TypeError("Deliverables must have unique task IDs and bounded non-empty results.");byTask.set(item.taskId,item.result.trim());}
 const checks=collaboration.tasks.map(t=>{const result=byTask.get(t.taskId);return {taskId:t.taskId,specialist:t.specialist,present:typeof result==="string",withinLimit:typeof result==="string"&&result.length<=MAX_RESULT_CHARS,characterCount:result?.length||0};});
 const complete=checks.length>0&&checks.every(c=>c.present&&c.withinLimit);
 return {status:complete?"mechanically_complete_pending_semantic_review":"incomplete",mechanicallyComplete:complete,semanticReviewRequired:true,checks,readyForDelivery:false,providerCallsAllowed:false};
}
export function assembleUnifiedWorkspace(collaboration,deliverables=[]){
 const qualityReview=reviewUnifiedDeliverables(collaboration,deliverables),byTask=new Map(deliverables.map(d=>[d.taskId,d]));
 const artifacts=collaboration.tasks.flatMap(t=>{const d=byTask.get(t.taskId);return d&&typeof d.result==="string"&&d.result.trim()?[{id:`${t.taskId}:artifact`,taskId:t.taskId,specialist:t.specialist,type:"report",title:t.deliverable,content:d.result.trim(),status:"draft_pending_review"}]:[];});
 return {status:artifacts.length?"draft_pending_review":"empty",artifactCount:artifacts.length,artifacts,qualityReview,executionAllowed:false,providerCallsAllowed:false,paidFallbackAllowed:false};
}
export async function executeUnifiedCollaboration({collaboration,graph,gate,adapters,timeoutMs=45000,signal}={}){
 if(!record(collaboration)||!Array.isArray(collaboration.tasks)||!record(graph)||!Array.isArray(graph.tasks)||!record(adapters))throw new TypeError("Collaboration plan, task graph and adapter registry are required.");
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<100||timeoutMs>120000)throw new TypeError("Specialist timeout must be between 100 and 120,000 milliseconds.");
 const blocked=reason=>({status:"blocked",completed:false,blockedReason:reason,providerCallsMade:0,executionAllowed:false,providerCallsAllowed:false,paidFallbackAllowed:false,deliverables:[],workspace:assembleUnifiedWorkspace(collaboration,[])});
 if(!gate||gate.allowed!==true)return blocked("EXECUTION_GATE_BLOCKED");
 if(gate.mode!=="free_only"||gate.provider!=="cloudflare_workers_ai"||gate.paidFallbackAllowed!==false||typeof gate.modelKey!=="string")return blocked("STRICT_FREE_ONLY_GATE_REQUIRED");
 if(signal?.aborted)return blocked("EXECUTION_CANCELLED");
 const selected=new Map();
 for(const task of collaboration.tasks){
  const route=(Array.isArray(task.candidateRoutes)?task.candidateRoutes:[]).find(c=>c.modelId===gate.modelKey&&c.providerAdapterKey===gate.provider);
  if(!route)return blocked("NO_VERIFIED_FREE_ROUTE_FOR_SPECIALIST");
  const adapter=adapters[route.providerAdapterKey];
  if(!record(adapter)||adapter.canExecute!==true||typeof adapter.execute!=="function")return blocked("PROVIDER_ADAPTER_NOT_READY");
  selected.set(task.order,{route,adapter});
 }
 let providerCallsMade=0;
 const result=await coordinateAssistantTasks(graph,gate,async({task,context})=>{
  if(signal?.aborted)throw new Error("EXECUTION_CANCELLED");
  const target=selected.get(task.order);if(!target)throw new Error("SPECIALIST_ROUTE_NOT_FOUND");
  const controller=new AbortController(),abort=()=>controller.abort(signal?.reason);
  signal?.addEventListener("abort",abort,{once:true});let timer;
  try{
   providerCallsMade++;
   const operation=Promise.resolve(target.adapter.execute({task,context,modelKey:target.route.modelId,signal:controller.signal}));
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("SPECIALIST_TIMEOUT"));},timeoutMs);});
   return await Promise.race([operation,timeout]);
  }finally{if(timer)clearTimeout(timer);signal?.removeEventListener("abort",abort);controller.abort();}
 });
 const deliverables=result.deliverables.map(item=>({taskId:item.taskId,result:item.result}));
 const workspace=assembleUnifiedWorkspace(collaboration,deliverables);
 return {status:result.completed?"completed_pending_semantic_review":"failed",completed:result.completed,blockedReason:result.blockedReason,failedTaskId:result.failedTaskId,providerCallsMade,executionAllowed:false,providerCallsAllowed:false,paidFallbackAllowed:false,deliverables,qualityControl:workspace.qualityReview,workspace};
}
