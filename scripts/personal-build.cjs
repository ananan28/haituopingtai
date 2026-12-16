'use strict';
const fs=require('node:fs'),path=require('node:path');
const base=require('../package.json').build;
const staged=require('../plugins/signal/stage-win.cjs');
const root=path.resolve(__dirname,'..');
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
const project=fs.mkdtempSync(path.join(root,'dist/personal-src-'));
for(const item of [...base.files.filter(f=>!f.startsWith('!')&&!f.includes('*')),'src','plugins/telegram','plugins/whatsapp']){
  fs.cpSync(path.join(root,item),path.join(project,item),{recursive:true});
}
fs.cpSync(staged,path.join(project,'plugins/signal'),{recursive:true});
fs.copyFileSync(path.join(root,'package-lock.json'),path.join(project,'package-lock.json'));
for(const [name,item] of Object.entries(require('../package-lock.json').packages)){
  if(!/^node_modules\/(?:@[^/]+\/)?[^/]+$/.test(name)||item.dev)continue;
  if(item.optional&&!fs.existsSync(path.join(root,name)))continue;
  fs.cpSync(path.join(root,name),path.join(project,name),{recursive:true});
}
const engine=process.env.HAITUO_CHAT_ENGINE && path.resolve(process.env.HAITUO_CHAT_ENGINE);
if(engine){
  for(const f of ['HaituoTranslate.exe',...['zh_en','en_zh'].flatMap(dir=>['sentencepiece.model','model/model.bin','model/config.json','model/shared_vocabulary.json'].map(name=>dir+'/'+name))]){
    if(!fs.statSync(path.join(engine,f)).isFile())throw Error('Missing translation resource '+f);
  }
}
const helper=path.join(root,'dist','AccountWindow.exe');
require('node:child_process').execFileSync(path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),
  ['/nologo','/out:'+helper,path.join(__dirname,'AccountWindow.cs')],{windowsHide:true});
const config={
  extraResources:[{from:helper,to:'AccountWindow.exe'},...(engine?[{from:engine,to:'translation-engine',filter:['**/*','!**/*.log']}]:[])],
  ...base,extends:null,npmRebuild:false,
  appId:'com.haituo.personal.preview',
  productName:'海拓个人号测试版',
  extraMetadata:{name:'haituo-personal-preview',productName:'海拓个人号测试版',localStart:true,offlineChat:!!engine},
  directories:{...base.directories,output:path.join(root,engine?'dist/isolated-chat':'dist/personal-v2')}
};
const builder=require('electron-builder');
builder.build({projectDir:project,config,targets:builder.Platform.WINDOWS.createTarget('dir',builder.Arch.x64),publish:'never'}).catch(e=>{console.error(e);process.exitCode=1});
