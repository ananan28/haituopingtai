'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {providers,navigationAllowed}=require('../src/webchannel-providers');
test('additional providers permit official HTTPS entry and explicit login redirects only',()=>{
 for(const id of ['discord','teams','zalo']){
  assert.ok(navigationAllowed(id,providers[id].url));
  for(const value of ['http://'+new URL(providers[id].url).host,'https://evil.invalid','https://'+new URL(providers[id].url).host+'.evil.invalid','javascript:alert(1)','https://user:pass@'+new URL(providers[id].url).host])assert.equal(navigationAllowed(id,value),false);
  assert.equal(providers[id].adapter,null,'No unverified translation adapter is advertised');
 }
 assert.ok(navigationAllowed('teams','https://login.microsoftonline.com/common/oauth2/authorize'));
 assert.equal(navigationAllowed('teams','https://other.microsoft.com/'),false);
 assert.equal(navigationAllowed('zalo','https://other.zalo.me'),false);
});
