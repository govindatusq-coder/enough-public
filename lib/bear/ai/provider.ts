// Model provider abstraction. The application only ever talks to StructuredModelProvider,
// so the vendor can be swapped without touching services. Keys live server-side only.
import {modelFor,providerKey} from './models.ts';
export interface ExtractInput{schema:Record<string,unknown>;system:string;text:string|null;images:{mime:string;bytes:Uint8Array}[];documents:{mime:string;bytes:Uint8Array}[];maxOutputTokens?:number;
 // Ask the service for its own summary of the model's thinking (the supported way to see how it read something).
 thinkingSummary?:boolean;
 // How hard the model works on it. Documents with tables and calendars need more than a short message.
 effort?:'low'|'medium'|'high';
 // A long reading (a 40-line list) needs longer than the default wait; retries count against the same time limit.
 timeoutMs?:number;maxRetries?:number;
 // A different model for this one request (a small, cheap one for a simple yes/no), instead of Bear's main model.
 model?:string;
 // Cancels the request when the caller stops waiting, so an abandoned call isn't left running (and billed).
 signal?:AbortSignal;
 // For calls the service doesn't log itself: the name the metering wrapper records it under (lib/bear/ai/logged.ts).
 meter?:string}
export interface ExtractResult{output:unknown;raw:unknown;provider:string;model:string;latencyMs:number;thinking?:string|null;
 // Tokens used, added up across any retries the adapter made, so the log never undercounts.
 usage?:{inputTokens:number;outputTokens:number}|null}
export interface StructuredModelProvider{readonly name:string;readonly model:string;readonly supportsVision:boolean;extract(input:ExtractInput):Promise<ExtractResult>}
export type ProviderErrorKind='unavailable'|'refused'|'invalid_output'|'rate_limited'|'network'|'unsupported';
export class ProviderError extends Error{readonly kind:ProviderErrorKind;constructor(message:string,kind:ProviderErrorKind='unavailable'){super(message);this.name='ProviderError';this.kind=kind;}}

// No provider configured. Services detect this and keep text/manual paths working.
export const noProvider:StructuredModelProvider|null=null;
export function providerFromEnv():StructuredModelProvider|null{
 const key=providerKey();if(!key)return null;
 // Lazy import keeps the SDK out of the client bundle and out of tests that never use it.
 return new LazyAnthropicProvider(key,modelFor('main'));
}
class LazyAnthropicProvider implements StructuredModelProvider{
 readonly name='anthropic';readonly supportsVision=true;
 private key:string;readonly model:string;
 constructor(key:string,model:string){this.key=key;this.model=model;}
 async extract(input:ExtractInput){const {AnthropicProvider}=await import('./anthropic.ts');return new AnthropicProvider(this.key,this.model).extract(input);}
}
