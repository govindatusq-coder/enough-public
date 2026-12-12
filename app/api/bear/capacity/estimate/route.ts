import {json,readJson,withBear} from '@/lib/bear/server/context';
import {flags} from '@/lib/bear/flags';
import {EconError,hourlyCost,productivityChange,productivityCost,timeValue} from '@/lib/bear/capacity/economics';
import {recordBehaviour} from '@/lib/bear/services/behaviour';
export const dynamic='force-dynamic';
// Optional money estimates from her own inputs (Economic Impact Engine). OFF unless BEAR_CAPACITY_ECONOMICS=on. Worked out here
// with plain arithmetic; pay and hours are never sent to an AI. Each estimate is saved with its mode, version and assumptions.
export const POST=(req:Request)=>withBear(req,async({store})=>{
 if(!flags.capacityEconomics())return json({error:'Not available.'},404);
 const b=await readJson(req,4096) as Record<string,never>;
 try{
  const labour=b.kind==='time'?null:hourlyCost(b.pay);
  const est=b.kind==='cost'?productivityCost({mode:b.mode,hoursWorked:b.hoursWorked,labour:labour!,fraction:b.fraction})
   :b.kind==='change'?productivityChange({mode:b.mode,hoursWorked:b.hoursWorked,labour:labour!,baseline:b.baseline,followUp:b.followUp})
   :b.kind==='time'?timeValue(b.time):null;
  if(!est)return json({error:'Unknown kind.'},400);
  const {kind:estimate,...rest}=est;await recordBehaviour(store,'capacity',{...rest,kind:'estimate',estimate});
  return json(est);
 }catch(e){if(e instanceof EconError)return json({error:e.message},400);throw e;}
});
