'use strict';
// Build input only. Keep all official assets outside the host source tree.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const asar=require('@electron/asar');
const version='8.38.0';
const archive=process.env.SIGNAL_ASAR || path.join(process.env.LOCALAPPDATA,'Programs/signal-desktop/resources/app.asar');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
if(digest(fs.readFileSync(archive))!=='76f27d44cc138de29274dbaef821e0d8320f8b48271e02f30526e22a66268c3f')throw Error('Expected the pinned Windows x64 Signal '+version+' archive');
const pins={
  "@indutny+simple-windows-notifications.node": "dca44a5004c42da4cffd64d6846f8a062685cc4be776af5960b8b72f963ec234",
  "@signalapp+libsignal-client.node": "d408552ab39fa6f1d8d53fad048e9277e2123e97b39241c9b3a20264b6e6f26f",
  "libringrtc-x64.node": "fb1d5f31f8a0741eb8c5d8d432fbcb4e7c16bc29577ccaf0236ac4b91fc742ce",
  "@signalapp+sqlcipher.node": "3fd7cf8b59a43e2f2f06ffa7d81e99712527f192556bb29fdd66ef678f20a970",
  "windows-ucv.node": "6ec51f8dab5fed4a3352af5b9469f8afda2af131fd3d6561906f8b471639f2f7"
};
const stage=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ht-plugin-'));
for(const raw of asar.listPackage(archive)){
  const name=raw.replaceAll('\\','/').replace(/^\//,'');
  if(!/^(?:_locales|build|config|bundles|images|fonts|stylesheets|sounds|node_modules)\/|^(?:package\.json|background\.html)$/.test(name)||name==='bundles/main.js')continue;
  const stat=asar.statFile(archive,path.normalize(name));
  if(stat.files||name==='build/icons/win/icon.ico')continue;
  const file=path.resolve(stage,name);
  if(!file.startsWith(stage+path.sep)||stat.link)throw Error(name);
  const bytes=asar.extractFile(archive,path.normalize(name));
  if(stat.unpacked&&digest(bytes)!==pins[path.basename(name)])throw Error('Unverified native file '+name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,bytes);
}
for(const file of fs.readdirSync(__dirname)){
  if(/\.(?:js|css|svg)$/.test(file)&&!file.startsWith('prepare-')||file==='plugin.json')fs.copyFileSync(path.join(__dirname,file),path.join(stage,file));
}
fs.writeFileSync(path.join(stage,'channel-manifest.json'),JSON.stringify({id:'signal',hostApi:1,version}));
if(require(path.join(stage,'inspect.js')).inspect(stage).status!=='compatible')throw Error('Plugin staging failed');
module.exports=stage;
if(require.main===module)console.log(stage);
