'use strict';
// Runs only in this local account's dedicated browser process.
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const runtime=require('./index');
const profiles=require('./profiles');
const access=require('../../runtime-access');
module.exports=async function prepare(accountId){
  const auth=await access.enterLocal();
  if(!auth.ok||!access.current().accountIds.includes(accountId))throw Error('Account unavailable');
  const entry=await runtime.prepareProfile(access.current().scope,accountId);
  runtime.mount();
  const file=path.join(__dirname,'background.html');
  return {
    url:pathToFileURL(file).href,
    webPreferences:runtime.rendererPreferences(entry.profile),
    bind(wc,quit){
      profiles.bindWebContents(wc,entry.profile);
      entry.client.exited.then(quit);
      wc.on('will-navigate',event=>event.preventDefault());
      wc.once('destroyed',()=>profiles.unbindWebContents(wc));
    },
    close:()=>runtime.closeAllProfiles()
  };
};
