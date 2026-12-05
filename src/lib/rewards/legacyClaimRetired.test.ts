import { expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({ signedIn: true }));
vi.mock('@/lib/api-auth.server',()=>({getAuthUser:async()=>auth.signedIn?{id:'user',emailVerified:true}:null,jsonResponse:(v:unknown,status=200)=>new Response(JSON.stringify(v),{status}),unauthorized:()=>new Response(null,{status:401})}));
import { Route as claimRoute } from '../../routes/api/users.claim';
import { Route as convertRoute } from '../../routes/api/rewards.convert';
it('legacy conversion and claim cannot write even with the old environment override',async()=>{
  vi.stubEnv('FLOW_LEGACY_CLAIM_UNLOCKED','true');
  try {
    for(const route of [claimRoute,convertRoute]){
      const handlers=route.options.server?.handlers;
      if (!handlers || typeof handlers === 'function') throw Error('expected handler record');
      const handler=handlers.POST;
      if(typeof handler!=='function')throw Error('missing handler');
      const response=await handler({request:new Request('http://localhost/api',{method:'POST'})} as never);
      if (!(response instanceof Response)) throw Error('expected response');
      expect(response.status).toBe(410);
    }
  } finally {vi.unstubAllEnvs();}
});
it('legacy endpoints still require authentication',async()=>{
  auth.signedIn=false;
  for(const route of [claimRoute,convertRoute]){const handlers=route.options.server?.handlers;if(!handlers || typeof handlers==='function')throw Error('expected record');const handler=handlers.POST;if(typeof handler!=='function')throw Error('handler');const response=await handler({request:new Request('http://localhost/api',{method:'POST'})} as never);if(!(response instanceof Response))throw Error('expected response');expect(response.status).toBe(401);}
  auth.signedIn=true;
});