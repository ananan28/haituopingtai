'use strict';
const {ipcRenderer:ipc}=require('electron');
window.addEventListener('DOMContentLoaded',()=>{
  const canvas=document.querySelector('canvas'),editor=document.querySelector('textarea');
  const ctx=canvas.getContext('2d',{alpha:false});
  let revision=0,composition=false;
  ipc.on('surface:frame',(_e,{png,seq,revision:rev})=>{
    const img=new Image();
    img.onload=()=>{
      if(canvas.width!==img.width||canvas.height!==img.height){
        canvas.width=img.width;canvas.height=img.height;
      }
      ctx.drawImage(img,0,0);
      revision=rev;
      ipc.send('surface:painted',rev);
      ipc.send('surface:ack',seq);
    };
    img.onerror=()=>ipc.send('surface:ack',seq);
    img.src='data:image/png;base64,'+png;
  });
  const input=value=>ipc.send('surface:input',revision,value);
  const modifiers=e=>[e.shiftKey&&'shift',e.altKey&&'alt',e.ctrlKey&&'control',e.metaKey&&'meta',e.buttons&1&&'leftButtonDown'].filter(Boolean);
  for(const [name,type] of Object.entries({mousedown:'mouseDown',mouseup:'mouseUp',mousemove:'mouseMove',wheel:'mouseWheel'})){
    window.addEventListener(name,e=>{
      e.preventDefault();
      if(name==='mousedown'){
        editor.style.left=e.clientX+'px';editor.style.top=e.clientY+'px';editor.focus({preventScroll:true});
      }
      const event={type,x:Math.round(e.clientX),y:Math.round(e.clientY),modifiers:modifiers(e)};
      if(name==='wheel')Object.assign(event,{deltaX:-Math.round(e.deltaX),deltaY:-Math.round(e.deltaY),canScroll:true});
      else if(name!=='mousemove')Object.assign(event,{button:['left','middle','right'][e.button]||'left',clickCount:e.detail||1});
      input(event);
    },{passive:false});
  }
  editor.addEventListener('compositionstart',()=>{composition=true;});
  function commit(){
    if(editor.value)input({type:'text',text:editor.value});
    editor.value='';
  }
  editor.addEventListener('compositionend',()=>{composition=false;queueMicrotask(commit);});
  editor.addEventListener('input',e=>{if(!composition&&!e.isComposing)commit();});
  editor.addEventListener('keydown',e=>{
    if(composition||e.isComposing||e.keyCode===229)return;
    const keyCode=({ArrowRight:'Right',ArrowLeft:'Left',ArrowUp:'Up',ArrowDown:'Down'})[e.key]||e.key;
    if(e.metaKey&&['a','c','x','z'].includes(e.key)){
      e.preventDefault();input({type:'edit',key:e.key,shift:e.shiftKey});return;
    }
    if(!['Enter','Tab','Backspace','Escape','Delete','Right','Left','Up','Down','Home','End','PageUp','PageDown'].includes(keyCode))return;
    e.preventDefault();input({type:'key',keyCode,modifiers:modifiers(e)});
  });
});
