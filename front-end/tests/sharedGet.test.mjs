import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSharedGet } from '../src/services/sharedGet.js';
import { buildCacheKey } from '../src/services/apiCache.js';
function harness() {
  let session=0, revision=0, calls=0;
  const jobs=[], cache=new Map();
  const get=createSharedGet({
    request: () => {calls++; return new Promise((resolve,reject)=>jobs.push({resolve,reject}));},
    uri: (url,c) => { const u=new URL(url,'https://example.test'); for(const [k,v] of Object.entries(c.params||{})) if(v!=null)u.searchParams.append(k,v); return buildCacheKey(u.href); },
    scope:()=>session,revision:()=>revision,read:k=>cache.get(k),write:(k,u,r)=>cache.set(k,r),cancelled:()=>new Error('cancelled'),
  });
  return {get,jobs,cache,calls:()=>calls,changeSession:()=>session++,invalidate:()=>revision++};
}
const tick=()=>Promise.resolve();
const response={status:200,data:['ok']};
test('identical forced and normal requests join; equivalent URL params share',async()=>{
 const h=harness(); const a=h.get('/patients?q=a'), b=h.get('/patients',{params:{q:'a'},skipCache:true}); await tick();assert.equal(h.calls(),1);h.jobs[0].resolve(response);assert.deepEqual(await a,await b);
});
test('distinct query strings never collide',async()=>{
 const h=harness();const a=h.get('/patients?q=a'),b=h.get('/patients?q=b');await tick();assert.equal(h.calls(),2);h.jobs.forEach(j=>j.resolve(response));await Promise.all([a,b]);
});
test('cancel one subscriber without cancelling others',async()=>{
 const h=harness(), c=new AbortController();const a=h.get('/beds',{signal:c.signal}),b=h.get('/beds');const rejected=assert.rejects(a,/cancelled/);c.abort();await tick();assert.equal(h.calls(),1);h.jobs[0].resolve(response);await rejected;assert.equal(await b,response);
});
test('old session response cannot be returned or cached',async()=>{
 const h=harness();const a=h.get('/patients');const rejected=assert.rejects(a,/cancelled/);await tick();h.changeSession();const b=h.get('/patients');await tick();h.jobs[0].resolve(response);h.jobs[1].resolve(response);await rejected;await b;assert.equal(h.cache.size,1);
});
test('mutation invalidation prevents joining stale request and recaching it',async()=>{
 const h=harness();const a=h.get('/beds');await tick();h.invalidate();const b=h.get('/beds');await tick();assert.equal(h.calls(),2);h.jobs.forEach(j=>j.resolve(response));await Promise.all([a,b]);assert.equal(h.cache.size,1);
});
test('failure is not cached and next call retries',async()=>{
 const h=harness();const a=h.get('/beds');const rejected=assert.rejects(a,/failed/);await tick();h.jobs[0].reject(new Error('failed'));await rejected;const b=h.get('/beds');await tick();assert.equal(h.calls(),2);h.jobs[1].resolve(response);await b;
});
test('cache bypass fetches fresh response',async()=>{
 const h=harness();const a=h.get('/beds');await tick();h.jobs[0].resolve(response);await a;assert.equal(await h.get('/beds'),response);assert.equal(h.calls(),1);const b=h.get('/beds',{skipCache:true});await tick();assert.equal(h.calls(),2);h.jobs[1].resolve(response);await b;
});
test('reference-only real cache, invalidation, and separation of repeated parameter order',async()=>{
 const c=await import('../src/services/apiCache.js');
 c.clearAllApiCache();
 c.setCachedResponse('patients','/patients',response);
 assert.equal(c.getCachedResponse('patients'),undefined);
 c.setCachedResponse('doctors','/public-services/doctors',response);
 assert.equal(c.getCachedResponse('doctors'),response);
 c.invalidateCacheByPrefix('/admin/staff');
 assert.equal(c.getCachedResponse('doctors'),undefined);
 assert.notEqual(buildCacheKey('/x?a=1&a=2'),buildCacheKey('/x?a=2&a=1'));
});
