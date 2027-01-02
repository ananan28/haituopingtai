const test=require('node:test');
const assert=require('node:assert/strict');
const {exchange}=require('../src/google-auth');
const cfg=require('../commercial-config');
test('Google uses external browser PKCE and consumes only bound loopback callback',async()=>{
 let count=0,callback;
 const auth={signInWithOAuth:async({options})=>{
   callback=options.redirectTo;
   return {data:{url:cfg.url+'/auth/v1/authorize?provider=google&code_challenge=example'}};
 },exchangeCodeForSession:async code=>{count++;assert.equal(code,'test-code');return 'ok'}};
 assert.equal(await exchange({auth},async url=>{
    assert.equal(new URL(url).origin,cfg.url);
    assert.equal((await fetch(callback+'x?code=wrong')).status,404);
    assert.equal((await fetch(callback+'?code=test-code')).status,200);
 }),'ok');
 assert.equal(count,1);
});
test('Google rejects other origins before opening browser',async()=>{
 const auth={signInWithOAuth:async()=>({data:{url:'https://example.invalid/auth/v1/authorize?provider=google&code_challenge=x'}})};
 await assert.rejects(exchange({auth},()=>assert.fail()),/OAuth URL/);
});
