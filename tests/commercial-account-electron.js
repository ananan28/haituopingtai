'use strict';
// Render commercial account pages without credentials, external requests or visible windows.
const {app,BrowserWindow}=require('electron');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-billing-')));
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  const run=code=>win.webContents.executeJavaScript(code);
  await win.loadURL('data:text/html,<main></main>');
  await run(`
    window.user={id:'fixture',role:'user',label:'商户',revision:1};
    window.HaituoAccess={get:()=>user,can:()=>true};
    window.ROLE_LABELS={user:'商户'};
    window.haituo={auth:{balance:async()=>({ok:true,remaining:15,paid:5,free:10,entries:[{date:new Date().toISOString(),chars:2,port:'<i>port</i>',language:'en'}]}),
      changePassword:async(a,b)=>({ok:a==='fixture1'&&b==='fixture2'})}};void 0;
  `);
  await run(fs.readFileSync(path.join(__dirname,'../src/platform.js'),'utf8'));
  for(const page of ['home([])','usage()','personalCenter()','recharge()']){
    await run('document.body.replaceChildren(HaituoPlatform.'+page+')');
    assert.equal(await run("document.querySelector('[data-funds=remaining]').textContent"),'15');
    if(page==='usage()'){
      assert.match(await run("document.querySelector('[data-ledger]').textContent"),/扣除 2 字符/);
      assert.equal(await run("document.querySelector('[data-ledger] i')===null"),true);
      await run("haituo.auth.balance=()=>new Promise(r=>window.finish=r);document.querySelector('[data-refresh-funds]').click();user.revision++;finish({ok:true,remaining:999,entries:[]});");
      assert.equal(await run("document.querySelector('[data-funds=remaining]').textContent"),'15');
      await run("haituo.auth.balance=async()=>({ok:true,remaining:15,entries:[]});void 0");
    }
    if(page==='personalCenter()'){
      await run("document.querySelectorAll('input').forEach((el,i)=>el.value=i?'fixture2':'fixture1');document.querySelector('form').requestSubmit()");
      assert.match(await run("document.querySelector('.personal-pwd-msg').textContent"),/已修改/);
      assert.equal(await run("Array.from(document.querySelectorAll('input')).every(i=>!i.value)"),true);
    }
  }
  console.log('PASS hidden home, usage, recharge, profile, self password, stale ledger response');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1);});
setTimeout(()=>app.exit(1),20000).unref();
