// Model registry for future calibrated predictions (CCI → work productivity). EMPTY on purpose: no model has been trained or
// validated. A model can only be used when it is in this registry with approval 'approved' AND external validation recorded AND
// the calibrated mode is switched on. Good performance on training data alone never qualifies.
export interface ModelCard{
 version:string;intendedUse:string;outcome:string;predictors:string[];
 trainingPopulation:string;validationPopulation:string|null;externalValidation:boolean;
 metrics:Record<string,number>;uncertainty:string;limitations:string[];
 structure:{multilevel:boolean;withinBetweenSplit:boolean;lagged:boolean;nonlinear:boolean;predictionIntervals:boolean};
 approval:'draft'|'under_review'|'approved'|'retired';approvedBy:string|null;driftCheckedAt:string|null;
}
export const MODEL_REGISTRY:ModelCard[]=[];
export const usable=(m:ModelCard)=>m.approval==='approved'&&m.externalValidation&&!!m.validationPopulation&&!!m.approvedBy&&m.structure.predictionIntervals;
export function calibratedModel(on:boolean,registry:ModelCard[]=MODEL_REGISTRY):{available:false;reason:string}|{available:true;model:ModelCard}{
 if(!on)return {available:false,reason:'Calibrated prediction is switched off.'};
 const m=registry.filter(usable).at(-1);
 return m?{available:true,model:m}:{available:false,reason:'No externally validated, approved model exists.'};
}
