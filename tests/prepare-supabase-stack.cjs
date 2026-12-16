'use strict';
// Build a separate throwaway local stack only in a fresh runner directory.
// The normal deployment files never import this model fixture.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'../supabase');
const dst=path.resolve(process.cwd(),'supabase');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.ok(dst.startsWith(path.resolve(process.env.RUNNER_TEMP)+path.sep));
assert.notEqual(src,dst);
fs.cpSync(path.join(src,'migrations'),path.join(dst,'migrations'),{recursive:true});
const dir=path.join(dst,'functions/platform-translate');
fs.cpSync(path.join(src,'functions/platform-translate'),dir,{recursive:true});
const file=path.join(dir,'index.ts');
const original=fs.readFileSync(file,'utf8');
const fixture=original.replace("Deno.env.get('HAITUO_TRANSLATION_PROVIDERS') || '[]'",'JSON.stringify([{id:"fixture",model:"fixture",url:"https://fixture.invalid/v1",key:"test-only"}])')
  .replace('createProviderChain(providers,fetch,slots)',`createProviderChain(providers,async (_url,init)=>{
    const messages=JSON.parse(String(init?.body)).messages;
    if(messages.at(-1)?.content!=='Hello')return new Response(null,{status:503});
    return Response.json({choices:[{finish_reason:'stop',message:{content:'你好'}}]});
  },slots)`);
assert.ok(fixture.includes('fixture.invalid')&&fixture.includes("content:'你好'"));
fs.writeFileSync(file,fixture);
fs.writeFileSync(path.join(dst,'config.toml'),'project_id = "ht-stack"\n[auth.email]\nenable_confirmations = false\n[functions.platform-translate]\nverify_jwt = false\n');
