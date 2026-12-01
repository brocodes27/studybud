import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
function routes() {
  const registered=[];let fallback;
  class Strategy {constructor(options){this.options=options;}}
  class NetworkOnly extends Strategy {} class NetworkFirst extends Strategy {} class StaleWhileRevalidate extends Strategy {}
  const modules={
    'workbox-precaching':{cleanupOutdatedCaches(){},matchPrecache:async()=>undefined,precacheAndRoute(){registered.push({precache:true});}},
    'workbox-core':{clientsClaim(){}},
    'workbox-routing':{registerRoute(match,strategy){registered.push({match,strategy});},setCatchHandler(handler){fallback=handler;}},
    'workbox-strategies':{NetworkOnly,NetworkFirst,StaleWhileRevalidate},
    'workbox-cacheable-response':{CacheableResponsePlugin:Strategy},
    'workbox-expiration':{ExpirationPlugin:Strategy},
  };
  const js=ts.transpileModule(readFileSync('src/sw.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('require','exports','self','caches',js)(name=>modules[name],{},{location:{origin:'https://www.curveapp.tech'},skipWaiting(){},addEventListener(){}},{delete:async()=>true});
  return {registered,fallback};
}
test('app navigations use the network before the precached shell',()=>{
  const {registered}=routes();
  for(const path of ['/','/c/0a79432d-6a94-4511-8a69-4500c84b6d12','/subjects']) {
    const request={mode:'navigate'},url=new URL(path,'https://www.curveapp.tech');
    const match=registered.findIndex(r=>r.match?.({request,url}));
    assert.ok(match>=0&&match<registered.findIndex(r=>r.precache));
    assert.equal(registered[match].strategy.constructor.name,'NetworkFirst');
    assert.equal(registered[match].strategy.options.fetchOptions.cache,'no-store');
  }
});
test('account requests cannot enter the navigation cache',()=>{
  const {registered}=routes();
  for(const address of ['https://www.curveapp.tech/api/private','https://yjdcshkqgzcubniinwoc.supabase.co/functions/v1/visual-lessons']) {
    const url=new URL(address);
    for(const mode of ['navigate','cors']) {
      const match=registered.find(r=>r.match?.({request:{mode},url}));
      assert.equal(match.strategy.constructor.name,'NetworkOnly');
    }
  }
});
test('offline navigations return a readable fallback when no shell is cached',async()=>{
  const {fallback}=routes();const response=await fallback({request:{mode:'navigate'}});
  assert.equal(response.status,503);assert.match(await response.text(),/offline/);
});
