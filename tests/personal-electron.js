'use strict';
// Explicit opt-in. Load public sign-in screens in a clean temporary profile.
if(!process.argv.includes('--public-pages'))throw Error('Pass --public-pages to load login screens');
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const wait=require('node:timers/promises').setTimeout;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'personal-smoke-')));
app.disableHardwareAcceleration();
const root=path.resolve('dist',process.argv.includes('--offline-chat')?'personal-chat':'personal-v2','win-unpacked/resources/app.asar');
async function until(fn,ms=10000){
  const deadline=Date.now()+ms;
  do{try{if(await fn())return true;}catch{}await wait(250);}while(Date.now()<deadline);
  return false;
}
async function test(win){
  const js=s=>win.webContents.executeJavaScript(s);
  assert.ok(await until(()=>js("HaituoAccess.get()?.local===true && state.view==='home' && document.querySelectorAll('.local-channel').length===5")));
  assert.equal(await js("haituo.plugins.map(p=>p.id).sort().join()"),'signal,telegram,whatsapp');
  assert.equal(await js("document.querySelectorAll('#platform-filters button:not([data-filter=all]) img').length"),3);
  console.log('PASS local startup, 3 plugins, 5 slots');
  const failed=[];
  assert.equal(await js("state.mode"),'vertical');
  assert.equal(await js("haituo.plugins.find(p=>p.id==='signal').version"),'8.38.0');
  await js(`(()=>{
    const list=document.getElementById('rail-accounts'),[a,b]=list.querySelectorAll('button'),dataTransfer=new DataTransfer();
    a.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer}));
    b.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer}));
    const size=document.getElementById('account-icon-size');
    size.value=52; size.dispatchEvent(new Event('input')); size.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await js("document.querySelector('#rail-accounts button').dataset.account"),'local:telegram-k-1');
  assert.equal(await js("document.querySelector('#rail-accounts img').offsetWidth"),52);
  assert.equal(await js("Platform.read('account-icon-size')"),52);
  await js("document.querySelector('#mode-toggle').click()");
  assert.equal(await js("document.querySelector('#acct-chips button').dataset.account"),'local:telegram-k-1');
  assert.equal(await js("document.querySelector('#acct-chips img').offsetWidth"),52);
  await js("document.querySelector('#mode-toggle').click()");
  assert.ok(await js("document.querySelector('.fx-rail').offsetWidth>0"));
  console.log('PASS drag order, shared size and right tools');
  for(const name of process.argv.includes('--native-only')?['signal']:['signal','whatsapp','telegram-k','telegram-a']){
    await js(`document.querySelector('.local-channel[data-platform-account="local:${name}-1"]').click()`);
    const current=()=>win.contentView.children.find(v=>v.getVisible())?.webContents;
    assert.ok(await until(()=>current() && current().getURL().startsWith(name==='signal'?'file:':'https:')));
    const wc=current();
    const screen=()=>wc.executeJavaScript(`(()=>{
      const t=document.body?.innerText||'';
      return {login:/scan|扫码|扫描|QR code|关联设备|link device|登录|phone number/i.test(t),
        code:!!document.querySelector('svg.module-InstallScreenQrCodeNotScannedStep__qr-code__code path'),graphic:!!document.querySelector('canvas, [class*="qr" i] svg, svg[class*="qr" i], [data-testid*="qrcode"]'),
        error:/ERR_|unsupported|not supported|update your browser|无法访问|不支持此浏览器/i.test(t)}
    })()`);
    const ok=await until(async()=>{const s=await screen();return s.login&&!s.error&&(name!=='signal'||s.code)},75000);
    console.log(name,await screen().catch(()=>({unavailable:true})));
    if(!ok)failed.push(name);
    assert.equal(BrowserWindow.getAllWindows().length,1);
    await js("document.querySelector('#account-settings').click()");
    assert.ok(await until(()=>js("state.fxOpen&&!!document.querySelector('#incoming-mode')")));
    await js("toggleFeature('basic-translate',false);selectPage('home')");
    assert.ok(await until(()=>!current()));
  }
  assert.deepEqual(failed,[]);
}
app.once('browser-window-created',(_e,w)=>{
  w.hide();w.webContents.setBackgroundThrottling(false);
  w.webContents.once('did-finish-load',()=>test(w).then(()=>app.quit(),e=>{console.error(e);app.exit(1)}));
});
setTimeout(()=>app.exit(1),380000).unref();
// Run the packaged host with its window hidden from creation, including first paint.
const Module=require('node:module'),file=path.join(root,'main.js'),host=new Module(file);
host.filename=file;host.paths=Module._nodeModulePaths(root);
const source=fs.readFileSync(file,'utf8');
assert.ok(source.includes('new BrowserWindow({'));
host._compile(source.replace('new BrowserWindow({','new BrowserWindow({show:false,'),file);
