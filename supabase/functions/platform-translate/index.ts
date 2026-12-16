import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createHandler, createProviderChain } from './core.mjs';

// Secrets are read only in the deployed backend, never shipped in the EXE.
const url = Deno.env.get('SUPABASE_URL')!;
const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
const key = keys ? JSON.parse(keys).default : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(url,key!,{ auth:{ persistSession:false,autoRefreshToken:false } });
async function rpc(name:string,args:Record<string,unknown> = {}) {
  const {data,error} = await admin.rpc(name,args);
  if(error) throw new Error('Database operation denied');
  return data;
}
const providers = JSON.parse(Deno.env.get('HAITUO_TRANSLATION_PROVIDERS') || '[]');
let translate;
const slots={
  async take(entries:Array<{key:string,limit:number}>){
    const options=await Promise.all(entries.map(async e=>{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(e.key));
      return {key:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join(''),capacity:e.limit};
    }));
    return rpc('take_history_slot',{options});
  },
  async release(ticket:{lease:string},delay:number){
    // An unreachable database will reclaim the lease automatically. A completed
    // model response must still go through the normal billing settlement.
    await rpc('release_history_slot',{token:ticket.lease,delay_ms:Math.ceil(delay)}).catch(()=>{});
  }
};
try { translate = createProviderChain(providers,fetch,slots); }
catch { translate = async () => { throw new Error('Platform providers not configured'); }; }
Deno.serve(createHandler({
  authenticate: async (token:string) => {
    const {data,error} = await admin.auth.getUser(token);
    if(error) return null;
    return data.user;
  },
  releaseExpired: () => rpc('release_expired_platform_translations'),
  reserve: (v:any) => rpc('reserve_platform_translation',{p_user:v.userId,p_request:v.requestId,p_port:v.portId,p_fingerprint:v.fingerprint,p_chars:v.chars,p_language:v.language}),
  finish: (v:any) => rpc('finish_platform_translation',{p_user:v.userId,p_request:v.requestId,p_lease:v.lease,p_success:v.success,p_result:v.text || null,p_provider:v.provider || null}),
  translate
}));
