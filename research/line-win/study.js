'use strict';
const { app, BrowserWindow, dialog } = require('electron');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { setTimeout: wait } = require('node:timers/promises');

const live = process.argv.includes('--official-line');
const probe = !live && process.argv.includes('--probe-line');
const helper = path.join(__dirname, 'WindowHost.exe');
const options = { windowsHide:true, cwd:__dirname };
const windows = process.env.SystemRoot;
let fixture, bridge, win, timer, finished = false;
app.setPath('userData', fs.mkdtempSync(path.join(require('node:os').tmpdir(),'haituo-line-study-')));
app.disableHardwareAcceleration();

const findClient = String.raw`$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'LINE\bin')) + '\'
$items = @(Get-Process -Name LINE -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
if ($items.Count -ne 1) { throw 'Open exactly one official LINE window first.' }
$client = $items[0]
$exe = [IO.Path]::GetFullPath($client.Path)
if (-not $exe.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($exe) -ine 'LINE.exe') { throw 'Unexpected LINE path.' }
$sig = Get-AuthenticodeSignature -LiteralPath $exe
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=LY Corporation,') { throw 'Unverified LINE publisher.' }
$client.Refresh()
if ($client.HasExited -or $client.MainWindowHandle -eq 0) { throw 'LINE window changed.' }
[PSCustomObject]@{ pid=$client.Id; handle=$client.MainWindowHandle.ToInt64().ToString() } | ConvertTo-Json -Compress`;

async function startGuest() {
  if (live || probe) {
    if (live) {
      const answer = await dialog.showMessageBox(win, {
        type:'question', buttons:['取消','临时嵌入'], defaultId:0, cancelId:0,
        message:'将已打开的官方 LINE 窗口临时放入海拓？',
        detail:'仅用于 Windows 单账号测试。请先打开普通大小的 LINE 窗口。扫码及验证只在官方客户端中进行。窗口异常时可能需要手动重启 LINE。'
      });
      if (answer.response !== 1) return null;
    }
    return JSON.parse(execFileSync(path.join(windows,'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',findClient],{...options,encoding:'utf8'}));
  }
  fixture = spawn(helper,['fixture'], options);
  const [handle] = await once(createInterface({input:fixture.stdout}), 'line');
  return {handle,pid:fixture.pid};
}

function connect(guest) {
  const handle = win.getNativeWindowHandle().readBigUInt64LE().toString();
  const child = spawn(helper,[handle,String(process.pid),guest.handle,String(guest.pid)],options);
  let reason = '', pending;
  child.stderr.on('data', b => { reason += b.toString().slice(0,120); });
  const read = createInterface({ input:child.stdout });
  function reply(value) { const done = pending; pending = null; done?.(value); }
  read.on('line',reply);
  child.once('exit', () => reply('exit'));
  child.on('error', () => reply('error'));
  child.stdin.on('error', () => reply('error'));
  async function exchange(command, expected) {
    if (child.exitCode !== null || pending) throw Error(reason || 'bridge unavailable');
    const response = await new Promise(resolve => {
      pending = resolve;
      if (command) child.stdin.write(command+'\n');
    });
    if (response !== expected) throw Error(reason || 'window changed');
  }
  return { child, exchange };
}

const js = code => win.webContents.executeJavaScript(code);
let last = '', busy = false, checkedAt = 0;
async function sync() {
  if (busy || finished) return;
  busy = true;
  try {
    const rect = await js(`(() => {
      const node = document.querySelector('#line-study-slot');
      if (!node || !HaituoAccess.get()?.local || document.querySelector('.modal-backdrop:not([hidden]),#user-menu:not([hidden]),#fx-manager:not([hidden]),#context-menu:not([hidden])')) return null;
      const r = node.getBoundingClientRect();
      return [r.left,r.top,r.width,r.height,innerWidth,innerHeight].map(Math.round);
    })()`);
    if (finished) return;
    const command = !rect || rect[2]<240 || rect[3]<200 ? 'hide' : rect.join(' ');
    if (command !== last) {
      await bridge.exchange(command,'ok');
      last = command;
      checkedAt = Date.now();
    } else if (Date.now() - checkedAt >= 1000) {
      await bridge.exchange('check','ok');
      checkedAt = Date.now();
    }
  } finally { busy = false; }
}

async function finish(error) {
  if (finished) return;
  finished = true;
  clearInterval(timer);
  try {
    if (bridge && bridge.child.exitCode === null) {
      while (busy) await wait(20);
      await bridge.exchange('detach','detached');
      console.log('PASS restore original window style and parent');
    }
  } catch (e) { error ||= e; }
  if (fixture) fixture.kill();
  if (error) {
    console.error(error.message);
    if (live) dialog.showErrorBox('LINE 窗口实验已停止', '请确认已打开一个普通大小的官方 LINE 窗口，且缩放模式兼容。请检查 LINE 是否已还原。');
  }
  app.exit(error ? 1 : 0);
}

async function run() {
  await js(`(async()=>{
    const result=await HaituoAccess.enterLocal();
    if(!result.ok)throw Error('local workspace unavailable');
    showApp();
    const button=document.createElement('button');
    button.className='acct-chip';
    button.id='line-study';
    button.textContent='LINE · 窗口实验';
    document.querySelector('#acct-bar').insertBefore(button,document.querySelector('#tabs-prev'));
    button.onclick=()=>{
      if(!HaituoAccess.get()?.local)return;
      selectPage('home');
      const slot=document.createElement('div');
      slot.id='line-study-slot';
      slot.style.cssText='position:absolute;inset:0';
      const body=document.querySelector('#content');
      body.style.position='relative';
      body.replaceChildren(slot);
    };
    button.click();
  })()`);
  const guest = await startGuest();
  if (!guest || finished) return finish();
  if (probe) {
    const host = win.getNativeWindowHandle().readBigUInt64LE().toString();
    const result = execFileSync(helper,[host,String(process.pid),guest.handle,String(guest.pid),'probe'],{...options,encoding:'utf8'});
    console.log(result.trim());
    return finish();
  }
  bridge = connect(guest);
  await bridge.exchange(null,'attached');
  await sync();
  assert.notEqual(last,'hide');
  if (live) {
    timer=setInterval(()=>sync().catch(finish),120);
    return;
  }
  const initial = last;
  await bridge.exchange('check','ok');
  await js("document.querySelector('#fx-rail-top [data-feature=other]').click()");
  await wait(180); await sync();
  assert.ok(Number(last.split(' ')[2]) < Number(initial.split(' ')[2]));
  await js("selectPage('home')");
  await sync(); assert.equal(last,'hide');
  await js("document.getElementById('line-study').click()");
  await wait(180); await sync();
  assert.equal(last,initial);
  assert.equal(BrowserWindow.getAllWindows().length,1);
  console.log('PASS separate fixture: attach, resize with right panel, hide, resume in one host');
  await finish();
}

if (process.platform!=='win32' || process.arch!=='x64') throw Error('Windows x64 only');
execFileSync(path.join(windows,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
  ['/nologo','/target:exe','/out:'+helper,path.join(__dirname,'WindowHost.cs')],options);
app.once('browser-window-created', (_e, window) => {
  win=window;
  if (!live) win.hide();
  win.webContents.setBackgroundThrottling(false);
  win.on('close', event => { event.preventDefault(); finish(); });
  win.webContents.once('render-process-gone',()=>finish(Error('host renderer closed')));
  win.webContents.once('did-finish-load',()=>run().catch(finish));
});
if (!live) setTimeout(()=>finish(Error('fixture timeout')),30000).unref();
// Only adjust this experiment's own UI thread before the workspace is created.
app.once('ready', () => {
  const user32 = require('koffi').load('user32.dll');
  const setContext = user32.func('intptr_t SetThreadDpiAwarenessContext(intptr_t)');
  if (!setContext(-4)) throw Error('Cannot enable per-monitor V2 on host');
});
require('../../main.js');
