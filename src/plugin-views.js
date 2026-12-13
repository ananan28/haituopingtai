'use strict';
const pluginViews = new Map();
const channelPlugins = new Map();
const pluginReady = new Set();
for (const plugin of window.haituo.plugins) {
  channelPlugins.set(plugin.id,plugin);
  for(const item of plugin.catalog) channelPlugins.set(item.id,plugin);
  if (plugin.state === 'ready') pluginReady.add(plugin.id);
  if (plugin.styles) {
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href='../plugins/'+plugin.id+'/theme.css';
    document.head.appendChild(link);
  }
  if (plugin.kind==='native') {
    const script=document.createElement('script');
    script.src='../plugins/'+plugin.id+'/view.js';
    script.async=false;
    script.onerror=()=>pluginReady.delete(plugin.id);
    document.head.appendChild(script);
  } else if (plugin.kind==='web') pluginViews.set(plugin.id,window.HaituoWebChannels);
}
const pluginFor = channel => channelPlugins.get(channel);
const viewFor = channel => pluginViews.get(pluginFor(channel)?.id);
function eachView(method) {
  for(const view of new Set(pluginViews.values())) view[method]?.();
}
