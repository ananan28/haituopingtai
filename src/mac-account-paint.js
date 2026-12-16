'use strict';
// One outstanding frame. On a slow compositor, keep only the latest paint.
function painter(win,send){
  const wc=win.webContents;
  let revision=0,show=false,busy=0,seq=0,dirty=false;
  wc.setFrameRate(18);
  wc.stopPainting();
  wc.on('paint',(_event,_dirty,image)=>{
    if(!show||image.isEmpty())return;
    if(busy){dirty=true;return;}
    busy=++seq;
    send({type:'frame',revision,seq,png:image.toPNG().toString('base64')});
  });
  return function handle(msg){
    if(msg.op==='ack'){
      if(msg.seq===busy){
        busy=0;
        if(show&&dirty){dirty=false;wc.invalidate();}
      }
      return;
    }
    if(msg.op==='viewport'){
      revision=msg.revision;show=msg.show;dirty=false;
      if(!show){wc.stopPainting();return;}
      win.setContentSize(msg.width,msg.height);
      wc.startPainting();wc.invalidate();return;
    }
    if(msg.op!=='input'||!show||msg.revision!==revision)return;
    const e=msg.input;
    if(e.type==='text'){
      if(typeof e.text==='string'&&e.text.length<=20000)return wc.insertText(e.text);
    }else if(e.type==='edit'){
      if(e.key==='a')wc.selectAll();
      if(e.key==='c')wc.copy();
      if(e.key==='x')wc.cut();
      if(e.key==='z')e.shift?wc.redo():wc.undo();
    }else if(e.type==='key'){
      const key={keyCode:e.keyCode,modifiers:e.modifiers};
      wc.sendInputEvent({...key,type:'keyDown'});
      if(e.keyCode==='Enter')wc.sendInputEvent({...key,type:'char',keyCode:'\r'});
      wc.sendInputEvent({...key,type:'keyUp'});
    }else if(['mouseDown','mouseUp','mouseMove','mouseWheel'].includes(e.type)){
      if(e.type==='mouseDown')wc.focus();
      wc.sendInputEvent(e);
    }
  };
}
module.exports={painter};
