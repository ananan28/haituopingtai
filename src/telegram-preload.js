'use strict';
const {ipcRenderer}=require('electron');
const {install}=require('./channel-translation-preload');
const {describe}=require('./telegram-message-adapter');

install({window,document,ipc:ipcRenderer,adapter:{
 rootSelector:'.bubble[data-mid], .Message[data-message-id], .Message[id^="message-"]',
 sourceSelector:'.message, .text-content',slotAttribute:'data-ht-telegram-translation',describe:(root,source,config)=>describe(root,source,config,{document,window}),
 configRoute:'telegram:translation:config',requestRoute:'telegram:translation:request',attributeFilter:['data-mid','data-message-id','data-peer-id','data-chat-id','id']
}});
