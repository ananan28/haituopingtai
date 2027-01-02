'use strict';
if(process.isMainFrame){
 const adapter=require('./chat-adapter').adapterFor(window.location);
 if(adapter)require('./channel-translation-preload').install({window,document,ipc:require('electron').ipcRenderer,adapter});
}
