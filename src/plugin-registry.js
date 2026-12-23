'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Only application-owned packages. No paths, script names or URLs from IPC.
function discover(root, disabled = false) {
  const plugins = [], groups = new Map(), web = new Map(), reserved = new Set(['custom','all']);
  if (!disabled && fs.existsSync(root)) {
    for (const id of fs.readdirSync(root).sort()) {
      if (!/^[a-z][a-z0-9-]{0,47}$/.test(id)) continue;
      const dir = path.join(root,id);
      try {
        if (!fs.lstatSync(dir).isDirectory()) continue;
        const p = JSON.parse(fs.readFileSync(path.join(dir,'plugin.json'),'utf8'));
        if (p.api !== 1 || p.id !== id || !['catalog','web','native'].includes(p.kind) ||
            typeof p.name!=='string' || !Array.isArray(p.catalog) || !p.catalog.length) throw Error('manifest');
        const keys = new Set([id,...p.catalog.map(c=>c.id)]);
        if ([...keys].some(k=>!/^[a-z0-9-]+$/.test(k) || reserved.has(k))) throw Error('duplicate channel');
        if (p.catalog.some(c=>c.art && !/^[a-z0-9-]+\.(svg|png)$/.test(c.art))) throw Error('art');
        if (p.kind==='web') {
          const urls=[...keys].map(k=>new URL(p.urls[k]));
          if(p.loginUrl!==undefined)urls.push(new URL(p.loginUrl));
          if (urls.some(u=>u.protocol!=='https:' || u.username || u.password || u.port)) throw Error('url');
          p.hosts ??= [...new Set(urls.map(u=>u.hostname))];
          if (!Array.isArray(p.hosts) || p.hosts.some(h=>typeof h!=='string' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(h))
              || urls.some(u=>!p.hosts.includes(u.hostname))) throw Error('hosts');
        }
        if (p.kind==='native') {
          const result=require(path.join(dir,'inspect.js')).inspect(dir);
          if (result.status!=='compatible' || !fs.existsSync(path.join(dir,'view.js'))) throw Error('compatibility');
          p.version=result.version;
        }
        if (p.kind==='catalog') {
          delete p.local; delete p.demo; delete p.urls;
        } else {
          if (!Array.isArray(p.local||[]) || !Array.isArray(p.demo||[]) || (p.demo||[]).some(a=>!keys.has(a.channel)||!a.demo||!/^demo:[a-z0-9-]+$/.test(a.id))) throw Error('demo');
          if ((p.local||[]).some(a=>!keys.has(a.channel)||!/^local:[a-z0-9-]+$/.test(a.id))) throw Error('account');
          const extension=!process.argv.includes('--haituo-account-browser') && p.kind==='web' && fs.existsSync(path.join(dir,'web.js')) ? require(path.join(dir,'web.js')) : null;
          for(const key of keys) {
            groups.set(key,id);
            if(p.kind==='web')web.set(key,{id,url:p.urls[key],loginUrl:p.loginUrl,hosts:p.hosts,preview:!!p.preview,extension});
          }
        }
        for(const key of keys)reserved.add(key);
        plugins.push(p);
      } catch (error) { console.warn('Skipped plugin',id,error.message); }
    }
  }
  plugins.sort((a,b)=>a.order-b.order);
  const active=plugins.filter(p=>p.kind!=='catalog');
  return {plugins,active,groups,web,root,
    local:active.flatMap(p=>p.local||[]),demo:active.flatMap(p=>p.demo||[]).sort((a,b)=>a.order-b.order)};
}
const registry=discover(path.join(__dirname,'..','plugins'),process.argv.includes('--without-plugins'));
module.exports={...registry,discover};
