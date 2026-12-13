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
const config={
  ...base,extends:null,npmRebuild:false,
  appId:'com.haituo.personal.preview',
  productName:'海拓个人号测试版',
  extraMetadata:{name:'haituo-personal-preview',productName:'海拓个人号测试版',localStart:true},
  directories:{...base.directories,output:path.join(root,'dist/personal-v2')}
};
const builder=require('electron-builder');
builder.build({projectDir:project,config,targets:builder.Platform.WINDOWS.createTarget('dir',builder.Arch.x64),publish:'never'}).catch(e=>{console.error(e);process.exitCode=1});
