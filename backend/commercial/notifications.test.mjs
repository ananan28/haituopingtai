import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDraft} from './notifications.mjs';
const tg={channel:'telegram',fields:{chatId:'-1001234567890'},events:['api_failure','low_quota']};
const wa={channel:'whatsapp',fields:{phone:'+12025550123',phoneId:'1234567890',template:'ht_incident',language:'zh_CN'},events:['recovery']};
test('drafts stay disabled',()=>{for(const d of [tg,wa])assert.deepEqual(normalizeDraft(d),{...d,enabled:false})});
test('reject secrets, arbitrary targets, events and enable flags',()=>{
 for(const d of [{...tg,token:'bad'},{...tg,fields:{botToken:'bad'}},{...tg,fields:{chatId:'https://example.com'}},{...wa,events:['body']},{...wa,enabled:true},{...tg,channel:'__proto__'},{...wa,fields:{phone:'secret'}}])assert.throws(()=>normalizeDraft(d));
});
