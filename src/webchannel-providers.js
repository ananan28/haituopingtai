'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HaituoWebProviders=api;})(typeof window==='object'?window:globalThis,()=>{
 const providers=Object.freeze({
  whatsapp:{url:'https://web.whatsapp.com/',hosts:['whatsapp.com'],subdomains:true,adapter:'whatsapp'},
  'whatsapp-pure':{url:'https://web.whatsapp.com/',hosts:['whatsapp.com'],subdomains:true,adapter:'whatsapp'},
  'whatsapp-business':{url:'https://web.whatsapp.com/',hosts:['whatsapp.com'],subdomains:true,adapter:'whatsapp'},
  telegram:{url:'https://web.telegram.org/k/',hosts:['telegram.org'],subdomains:true,adapter:'telegram'},
  'telegram-k':{url:'https://web.telegram.org/k/',hosts:['telegram.org'],subdomains:true,adapter:'telegram'},
  'telegram-a':{url:'https://web.telegram.org/a/',hosts:['telegram.org'],subdomains:true,adapter:'telegram'},
  discord:{url:'https://discord.com/login',hosts:['discord.com'],adapter:null},
  teams:{url:'https://teams.microsoft.com/',hosts:['teams.microsoft.com','teams.cloud.microsoft','login.microsoftonline.com','login.live.com','account.live.com'],adapter:null},
  zalo:{url:'https://chat.zalo.me/',hosts:['chat.zalo.me','id.zalo.me'],adapter:null}
 });
 for(const p of Object.values(providers)){Object.freeze(p.hosts);Object.freeze(p);}
 function hostAllowed(channel,host){const p=providers[channel];return !!p&&typeof host==='string'&&p.hosts.some(base=>host===base||(p.subdomains&&host.endsWith('.'+base)));}
 function navigationAllowed(channel,value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&hostAllowed(channel,u.hostname);}catch{return false;}}
 return Object.freeze({providers,hostAllowed,navigationAllowed});
});
