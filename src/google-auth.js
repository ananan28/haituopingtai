'use strict';
// The system browser handles Google. No web content receives the PKCE verifier or session.
const http = require('node:http');
const {randomBytes} = require('node:crypto');
const cfg = require('../commercial-config');
const callbackOrigin = 'http://127.0.0.1:43172';
async function enabled(){
  const response = await fetch(cfg.url+'/auth/v1/settings',{
    headers:{apikey:cfg.publishableKey},redirect:'error',signal:AbortSignal.timeout(6500)
  });
  if(!response.ok) throw Error('settings');
  return (await response.json()).external?.google === true;
}
async function exchange(c,open){
  const path = '/callback/'+randomBytes(24).toString('hex');
  const {data,error} = await c.auth.signInWithOAuth({
    provider:'google',options:{redirectTo:callbackOrigin+path,skipBrowserRedirect:true}
  });
  if(error)throw error;
  const target = new URL(data.url);
  if(target.origin!==cfg.url || target.pathname!=='/auth/v1/authorize' ||
     !target.searchParams.get('code_challenge') || target.searchParams.get('provider')!=='google')throw Error('OAuth URL');
  return new Promise((resolve,reject)=>{
    let finished=false;
    const server=http.createServer({requestTimeout:5000,headersTimeout:5000},(req,res)=>{
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Type','text/plain;charset=utf-8');
      res.setHeader('Referrer-Policy','no-referrer');
      const url=new URL(callbackOrigin+req.url);
      if(finished || req.method!=='GET' || req.headers.host!=='127.0.0.1:43172' || url.pathname!==path){
        res.writeHead(404);res.end();return;
      }
      const code=url.searchParams.get('code');
      res.end('请返回海拓客户端查看登录结果。');
      finish(!code || code.length>2048 ? Error('cancelled') : null,code);
    });
    const timer=setTimeout(()=>finish(Error('timeout')),120000);
    function finish(err,code){
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      server.close();
      if(err)reject(err);
      else resolve(c.auth.exchangeCodeForSession(code));
    }
    server.on('error',finish);
    server.listen(43172,'127.0.0.1',async()=>{
      try{await open(target.href)}catch(err){finish(err)}
    });
  });
}
module.exports={enabled,exchange};
