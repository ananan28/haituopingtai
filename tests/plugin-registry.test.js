'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const registry=require('../src/plugin-registry');

test('host works with missing plugin directory and ignores all packages in core mode',()=>{
  for(const state of [registry.discover(path.join(registry.root,'not-present')),registry.discover(registry.root,true)]) {
    assert.equal(state.groups.size,0);
    assert.equal(state.web.size,0);
    assert.deepEqual(state.local,[]);
    assert.deepEqual(state.demo,[]);
  }
});
test('catalog entries never grant channel access or reserve local sessions',()=>{
  for(const p of registry.plugins) {
    for(const c of p.catalog){
      if(c.art)assert.ok(fs.existsSync(path.join(registry.root,p.id,c.art)));
      if(p.kind==='catalog')assert.ok(!registry.groups.has(c.id) && !registry.web.has(c.id));
      else assert.equal(registry.groups.get(c.id),p.id);
    }
  }
  assert.equal(new Set(registry.local.map(a=>a.id)).size,registry.local.length);
});
test('new web provider loads without editing the host and malformed neighbors are isolated',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ht-plugin-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  function add(id,extra){
    fs.mkdirSync(path.join(root,id));
    fs.writeFileSync(path.join(root,id,'plugin.json'),JSON.stringify({
      api:1,id,name:id,kind:'web',catalog:[{id}],urls:{[id]:'https://chat.example.invalid/'},...extra
    }));
  }
  add('example',{local:[{id:'local:example-1',channel:'example'}]});
  add('bad-url',{urls:{'bad-url':'http://example.invalid/'}});
  add('unsupported',{api:99});
  add('missing-client',{kind:'native'});
  add('placeholder',{kind:'catalog',local:[{id:'local:placeholder-1',channel:'placeholder'}]});
  const result=registry.discover(root);
  assert.deepEqual([...result.groups],[['example','example']]);
  assert.equal(result.web.get('example').url,'https://chat.example.invalid/');
  assert.deepEqual(result.local.map(a=>a.id),['local:example-1']);
});

test('fixed login destinations reject credentials, foreign hosts and non-HTTPS schemes',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ht-login-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const [i,loginUrl] of ['http://chat.example.invalid/','https://bad.invalid/','https://fake@chat.example.invalid/','https://chat.example.invalid/login'].entries()){
    const id='login-'+i,folder=path.join(root,id);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder,'plugin.json'),JSON.stringify({api:1,id,name:id,kind:'web',
      catalog:[{id}],hosts:['chat.example.invalid'],urls:{[id]:'https://chat.example.invalid/'},loginUrl}));
  }
  assert.deepEqual([...registry.discover(root).web.keys()],['login-3']);
  const {isLoginRoute}=require('../src/login-route');
  for(const p of registry.active.filter(p=>p.loginUrl))assert.ok(isLoginRoute(p.loginUrl),p.id);
  assert.equal(isLoginRoute('https://www.facebook.com/messages/?next=/login'),false);
});
