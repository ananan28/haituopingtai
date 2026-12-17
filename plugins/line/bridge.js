'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');

// Only explicitly requested, already visible official windows. No launch, profile
// access, simulated input, title reads or renderer-supplied process identifiers.
const script=`
$ErrorActionPreference='Stop'
Add-Type -Path $env:HT_LINE_SOURCE
$root=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'LINE\\bin'
$clients=@(Get-Process -Name LINE -ErrorAction SilentlyContinue | Where-Object {
  $_.MainWindowHandle -ne 0 -and $_.Path -and
  (Split-Path (Split-Path $_.Path)) -eq $root -and
  (Split-Path $_.Path -Leaf) -eq 'LINE.exe'
})
if($clients.Count -ne 1){exit 2}
$client=$clients[0]
$sig=Get-AuthenticodeSignature -LiteralPath $client.Path
if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=LY Corporation,'){exit 3}
if($client.HasExited){exit 2}
[LineWindow]::Run([long]$env:HT_WINDOW,[uint32]$env:HT_OWNER,$client.MainWindowHandle.ToInt64(),$client.Id)
`;
function connect(win,onEnd){
  const proc=spawn(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','ignore'],
    env:{...process.env,HT_LINE_SOURCE:path.join(__dirname,'LineWindow.cs'),
      HT_OWNER:String(process.pid),HT_WINDOW:String(win.getNativeWindowHandle().readUInt32LE())}});
  let attached=false,stopping=false,finished=false;
  let resolveReady,resolveDone;
  const ready=new Promise(r=>{resolveReady=r;});
  const done=new Promise(r=>{resolveDone=r;});
  function send(line){
    if(!finished&&!stopping&&proc.stdin.writable)proc.stdin.write(line+'\n');
  }
  function close(){
    if(!finished&&!stopping){stopping=true;proc.stdin.end('close\n');}
    return done;
  }
  const ping=setInterval(()=>{if(attached)send('ping');},2000);
  const deadline=setTimeout(()=>{if(!attached)close();},20000);
  function finish(code){
    if(finished)return;
    finished=true;clearInterval(ping);clearTimeout(deadline);
    resolveReady({ok:false,error:code===3?'无法验证 LINE 官方签名。':'请只保留一个正常大小的官方 LINE 主窗口，再点击连接。'});
    resolveDone();onEnd();
  }
  proc.once('error',finish);proc.once('exit',finish);
  proc.stdin.on('error',()=>close());
  createInterface({input:proc.stdout}).on('line',line=>{
    if(line==='ready'&&!attached){
      if(win.isDestroyed()||!win.isVisible()||win.isMinimized())close();
      else send('attach');
      return;
    }
    if(line==='attached'&&!stopping&&!finished){
      attached=true;resolveReady({ok:true});
    }
  });
  let last;
  return {ready,close,layout(rect,visible){
    if(!attached)return;
    const command=[...rect,Number(visible)].join(' ');
    if(command!==last){last=command;send(command);}
  }};
}
module.exports={connect};
