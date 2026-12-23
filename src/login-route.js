'use strict';
// Pure URL classifier, also serialized into the guest isolated world. Never
// forward queries, fragments, login field values or account names to the UI.
function isLoginRoute(raw){
  try{
    const url=new URL(raw);
    return /^(?:accounts\.google\.com|login\.(?:live|microsoftonline)\.com|account\.line\.biz|auth\.worksmobile\.com|access\.line\.me)$/.test(url.hostname)||
      /(?:^|\/)(?:login(?:\.php)?|sign[-_]?in|checkpoint|challenge|verify|verification|captcha|two_factor|auth|oauth|register|signup|recover|password)(?:\/|$)/i.test(url.pathname);
  }catch{return true;}
}
module.exports={isLoginRoute};
