'use strict';
// The test owns both hidden windows. Never invokes the official-client finder.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {once}=require('node:events');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'ht-line-test-')));
app.whenReady().then(async()=>{
  const host=new BrowserWindow({show:false});
  const script=`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$src=[IO.File]::ReadAllText($env:HT_SRC)
# Exercise the real parenting and geometry code without showing the test form.
$src=$src.Replace('!IsWindowVisible(child)','IsWindowVisible(child)').Replace('r.bottom-r.y,0x74','r.bottom-r.y,0xB4')
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase
$refs=@([System.Windows.Automation.AutomationElement].Assembly.Location,[System.Windows.Automation.ControlType].Assembly.Location,[System.Windows.Rect].Assembly.Location)
Add-Type -ReferencedAssemblies $refs -TypeDefinition $src
$bounds=[System.Windows.Rect]::new(0,0,1000,700)
if(![LineWindow]::Incoming([System.Windows.Rect]::new(370,200,150,30),$bounds)){throw 'missing incoming'}
if([LineWindow]::Incoming([System.Windows.Rect]::new(755,300,150,30),$bounds)){throw 'outgoing included'}
$f=New-Object System.Windows.Forms.Form
$f.ShowInTaskbar=$false
$h=$f.Handle
$before=$f.Bounds
[LineWindow]::Run([long]$env:HT_WINDOW,[uint32]$env:HT_OWNER,$h.ToInt64(),$PID)
if(!$f.Bounds.Equals($before)){throw 'cancelled attach changed geometry'}
[LineWindow]::Run([long]$env:HT_WINDOW,[uint32]$env:HT_OWNER,$h.ToInt64(),$PID)
if($f.Visible -or $f.IsDisposed -or !$f.Bounds.Equals($before)){throw 'unexpected form state'}
[LineWindow]::Run([long]$env:HT_WINDOW,[uint32]$env:HT_OWNER,$h.ToInt64(),$PID)
$f.Dispose()
`;
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
    windowsHide:true,env:{...process.env,HT_SRC:path.resolve(__dirname,'../plugins/line/LineWindow.cs'),
      HT_WINDOW:String(host.getNativeWindowHandle().readUInt32LE()),HT_OWNER:String(process.pid)}});
  let log='';
  child.stdout.on('data',data=>{log+=data;});
  child.stderr.pipe(process.stderr);
  child.stdin.end('close\nattach\n20 20 500 400 0\nping\nread 9\nclose\nattach\n');
  const [code]=await once(child,'close');
  assert.equal(code,0);
  assert.match(log,/text 9 \r?\n/);
  assert.equal(log.match(/ready/g)?.length,3);
  assert.equal(log.match(/attached/g)?.length,2);
  assert.equal(host.isVisible(),false);
  console.log('PASS hidden window docking, resizing, detach and reattach');
}).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
setTimeout(()=>app.exit(2),45000).unref();
