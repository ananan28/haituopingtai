'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');

// Only explicitly requested, already visible official windows. No launch, profile
// access, simulated input, title reads or renderer-supplied process identifiers.
const script=`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase
$refs=@([System.Windows.Automation.AutomationElement].Assembly.Location,[System.Windows.Automation.ControlType].Assembly.Location,[System.Windows.Rect].Assembly.Location)
Add-Type -ReferencedAssemblies $refs -Path $env:HT_LINE_SOURCE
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
function connect(win,onEnd,integrated=false){
  const mac=process.platform==='darwin';
  const proc=mac?spawn('/usr/bin/xcrun',['swift',path.join(__dirname,'LineDock.swift'),...(integrated?['--integrated']:[])],{
    stdio:['pipe','pipe','ignore']
  }):spawn(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','ignore'],
    env:{...process.env,HT_LINE_SOURCE:path.join(__dirname,'LineWindow.cs'),
      HT_OWNER:String(process.pid),HT_WINDOW:String(win.getNativeWindowHandle().readUInt32LE())}});
  let ticket=0,request,workspace;
  function complete(result={error:'unavailable'}){
    if(!workspace)return;
    clearTimeout(workspace.timer);workspace.resolve(result);workspace=null;
  }
  function clearRead(text=''){
    if(!request)return;
    clearTimeout(request.timer);request.resolve(text);request=null;
  }
  let attached=false,stopping=false,finished=false;
  let resolveReady,resolveDone;
  const ready=new Promise(r=>{resolveReady=r;});
  const done=new Promise(r=>{resolveDone=r;});
  function send(line){
    if(!finished&&!stopping&&proc.stdin.writable)proc.stdin.write(line+'\n');
  }
  function close(){
    if(!finished&&!stopping){stopping=true;clearRead();complete();proc.stdin.end('close\n');}
    return done;
  }
  const ping=setInterval(()=>{if(attached)send('ping');},2000);
  const deadline=setTimeout(()=>{if(!attached)close();},mac?60000:20000);
  function finish(code){
    if(finished)return;
    finished=true;clearRead();complete();clearInterval(ping);clearTimeout(deadline);
    resolveReady({ok:false,error:code===6?'LINE 未提供可读取的会话，请打开聊天后重试或改用窗口贴合。':mac&&code===1?'无法运行 Mac 辅助程序，请检查 Xcode 命令行工具。':code===4?'请先在 Mac 系统设置的隐私与安全性中允许辅助功能，再重新连接。':code===5?'LINE 窗口无法贴合，请放大海拓主窗口后重试。':code===3?'无法验证 LINE 官方签名。':'请只保留一个正常大小的官方 LINE 主窗口，再点击连接。'});
    resolveDone();onEnd();
  }
  proc.once('error',finish);proc.once('exit',finish);
  proc.stdin.on('error',()=>close());
  createInterface({input:proc.stdout}).on('line',line=>{
    if(workspace&&line.startsWith('workspace '+workspace.id+' ')){
      const payload=line.split(' ')[2];
      try{
        if(payload.length>1200000)return complete();
        complete(JSON.parse(Buffer.from(payload,'base64').toString('utf8')));
      }catch{complete();}
      return;
    }
    if(request&&line.startsWith('text '+request.id+' ')){
      const data=line.split(' ')[2];
      clearRead(data&&data.length<=12000?Buffer.from(data,'base64').toString('utf8'):'');
      return;
    }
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
  return {ready,close,integrated,
    workspace(command){
      if(!integrated||!attached||finished||stopping||workspace)return Promise.resolve({error:'busy'});
      return new Promise(resolve=>{
        workspace={id:++ticket,resolve,timer:setTimeout(()=>complete(),5000)};
        send('workspace '+ticket+' '+Buffer.from(JSON.stringify(command)).toString('base64'));
      });
    },
    read(){
      if(!attached||finished||stopping||request)return Promise.resolve('');
      return new Promise(resolve=>{
        request={id:++ticket,resolve,timer:setTimeout(()=>clearRead(),1600)};
        send('read '+ticket);
      });
    },
    raise(){if(mac&&attached)send('raise');},
    layout(rect,visible){
    if(!attached)return;
    if(!visible)clearRead();
    if(integrated)rect=[0,0,1,1];
    else if(mac){
      const origin=win.getContentBounds();
      rect=[origin.x+rect[0],origin.y+rect[1],rect[2],rect[3]];
    }
    const command=[...rect,Number(visible)].join(' ');
    if(command!==last){last=command;send(command);}
  }};
}
module.exports={connect};
