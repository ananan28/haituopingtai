'use strict';
// Import a complete verified official core. Never change its build expiry.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const https = require('node:https');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const yaml = require('js-yaml');
const VERSION = '8.39.3';
const ADAPTERS = ['index.js','preload.js','profile-runtime.js','sql-client.js','service.js','profiles.js','channel.js','translation-policy.js','optional-resources.js','translation-preload.js'];
function get(url, destination, redirects = 0) {
  const parsed = new URL(url);
  if(parsed.protocol !== 'https:' || !(parsed.hostname === 'signal.org' || parsed.hostname.endsWith('.signal.org')) || redirects > 5) return Promise.reject(new Error('Non-official Signal download target'));
  return new Promise((resolve,reject)=>{
    const request=https.get(parsed,response=>{
      if(response.statusCode>=300 && response.statusCode<400 && response.headers.location){response.resume();resolve(get(new URL(response.headers.location,parsed).href,destination,redirects+1));return;}
      if(response.statusCode!==200){response.resume();reject(new Error('Official download HTTP '+response.statusCode));return;}
      const file=require('node:fs').createWriteStream(destination);let size=0;
      response.on('data',chunk=>{size+=chunk.length;if(size>600*1024*1024)response.destroy(new Error('Official archive exceeds limit'));});
      response.on('error',error=>{file.destroy();reject(error);});file.on('error',reject);file.on('finish',()=>file.close(resolve));response.pipe(file);
    });request.setTimeout(120000,()=>request.destroy(new Error('Official download timeout')));request.on('error',reject);
  });
}
async function digest(file,algorithm){const hash=crypto.createHash(algorithm);for await(const bytes of require('node:fs').createReadStream(file))hash.update(bytes);return hash.digest('base64');}
async function main(){
 if(process.platform!=='darwin' || process.arch!=='arm64')throw new Error('Official core import requires the Mac ARM64 validation runner');
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'haituo-official-signal-'));
 const evidence=path.resolve('artifacts/signal-core');await fs.mkdir(evidence,{recursive:true});
 try{
  const manifestPath=path.join(temp,'latest-mac.yml');await get('https://updates.signal.org/desktop/latest-mac.yml',manifestPath);
  const manifest=yaml.load(await fs.readFile(manifestPath,'utf8'));
  if(manifest.version!==VERSION)throw new Error('Official manifest is '+manifest.version+'; expected '+VERSION+'; reverify release before updating');
  const item=manifest.files?.find(item=>typeof item.url==='string' && item.url.includes('-mac-arm64-') && item.url.endsWith('.zip'));
  if(!item || !/^[A-Za-z0-9._-]+\.zip$/.test(item.url) || !item.url.includes(VERSION) || typeof item.sha512!=='string')throw new Error('Unexpected official release manifest');
  const archive=path.join(temp,item.url);await get('https://updates.signal.org/desktop/'+item.url,archive);
  const sha512=await digest(archive,'sha512');if(sha512!==item.sha512)throw new Error('Official SHA512 mismatch');
  const extracted=path.join(temp,'official');await fs.mkdir(extracted);execFileSync('ditto',['-x','-k',archive,extracted]);
  const app=path.join(extracted,'Signal.app');execFileSync('codesign',['--verify','--deep','--strict',app],{stdio:'inherit'});
  const signed=require('node:child_process').spawnSync('codesign',['-d','--verbose=4',app],{encoding:'utf8'});
  const signature=String(signed.stderr||'')+String(signed.stdout||'');
  if(signed.status!==0 || !/Authority=Developer ID Application: Signal Messenger/.test(signature))throw new Error('Unexpected official app signing identity');
  const resources=path.join(app,'Contents','Resources'),appAsar=path.join(resources,'app.asar');
  const core=path.join(temp,'core');asar.extractAll(appAsar,core);
  try{await fs.cp(appAsar+'.unpacked',core,{recursive:true,force:true});}catch(error){if(error.code!=='ENOENT')throw error;}
  const nativeFiles=(await fs.readdir(path.join(core,'node_modules/@signalapp/libsignal-client-darwin'),{recursive:true,withFileTypes:true})).filter(item=>item.isFile()&&item.name.endsWith('.node')).map(item=>path.join(item.parentPath,item.name));
  if(!nativeFiles.length || !nativeFiles.some(file=>execFileSync('file',[file],{encoding:'utf8'}).includes('arm64')))throw new Error('Official core has no ARM64 libsignal native binary');
  const pkg=JSON.parse(await fs.readFile(path.join(core,'package.json'),'utf8'));if(pkg.version!==VERSION)throw new Error('Official package version mismatch');
  const config=JSON.parse(await fs.readFile(path.join(core,'config/local-production.json'),'utf8'));
  if(!(config.buildCreation>0 && config.buildExpiration>Date.now() && config.buildExpiration>config.buildCreation))throw new Error('Official release itself is expired or has invalid build metadata');
  for(const file of ['background.html','bundles/preload/wrapper.js','bundles/preload/main.js','bundles/workers/sql.js'])await fs.access(path.join(core,file));
  await fs.writeFile(path.join(evidence,'layout.json'),JSON.stringify({build:await fs.readdir(path.join(core,'build')),workers:await fs.readdir(path.join(core,'bundles/workers'))},null,2));
  const root=path.resolve('signal');const adapters=new Map();for(const file of ADAPTERS)adapters.set(file,await fs.readFile(path.join(root,file)));
  // Generate only locale expansion expected by the existing host IPC, from official compact locale data.
  const keys=JSON.parse(await fs.readFile(path.join(core,'_locales/keys.json'),'utf8'));
  const values=JSON.parse(await fs.readFile(path.join(core,'_locales/en/values.json'),'utf8'));
  if(keys.length!==values.length)throw new Error('Official locale keys and values differ');
  await fs.writeFile(path.join(core,'_locales/en/messages.json'),JSON.stringify(Object.fromEntries(keys.map((key,i)=>[key,{messageformat:values[i]}]))));
  await fs.writeFile(path.join(evidence,'sql-worker-header.txt'),(await fs.readFile(path.join(core,'bundles/workers/sql.js'),'utf8')).slice(0,8000));
  await fs.rm(path.join(core,'bundles/main.js'),{force:true}); // no independent official desktop main/window manager
  await fs.rm(root,{recursive:true,force:true});await fs.rename(core,root);
  for(const [file,bytes] of adapters)await fs.writeFile(path.join(root,file),bytes);
  const report={version:VERSION,source:'https://updates.signal.org/desktop/'+item.url,officialManifestSha512:sha512,
   packageSha256:(await digest(appAsar,'sha256')),buildCreation:config.buildCreation,buildExpiration:config.buildExpiration,
   importedAt:new Date().toISOString(),signatureVerified:true,mainEntrypointImported:false,adapterFiles:ADAPTERS,
   realAccounts:'UNTESTED',signature:signature.trim()};
  await fs.writeFile(path.join(root,'official-core.json'),JSON.stringify(report,null,2));
  await fs.writeFile(path.join(evidence,'provenance.json'),JSON.stringify(report,null,2));
  console.log('IMPORTED verified official Signal '+VERSION+'; expiry unchanged: '+new Date(config.buildExpiration).toISOString());
  console.log('Core directories: '+(await fs.readdir(root)).join(', '));
 }finally{await fs.rm(temp,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
