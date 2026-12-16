'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {modeFor,instanceRoot}=require('../src/browser-mode');
for(const platform of ['win32','darwin']){
  test(platform+' keeps original partition and native profile',()=>{
    const pick=(paths,overrides={})=>modeFor({requested:true,local:true,platform,instance:'dedicated',
      profiles:['partition','database'],exists:file=>paths.includes(file),...overrides});
    for(const path of ['partition','database'])assert.equal(pick([path]),'embedded');
    for(const files of [[],['dedicated'],['partition','dedicated']]){
      assert.equal(pick(files),platform==='win32'?'instance':'embedded');
      assert.equal(pick(files,{requested:false}),'embedded');
      assert.equal(pick(files,{local:false}),'embedded');
    }
    assert.equal(new Set([['owner','a','1'],['other','a','1'],['owner','b','1'],['owner','a','2']]
      .map(args=>instanceRoot('temporary',...args))).size,4);
  });
}
