(() => {
  'use strict';

  // Paths are fixed relative to src/index.html; no user input becomes a URL.
  // "verified" means source/bytes verified, not trademark permission or integration.
  // Two tiers: entries in `assets` are verified official/brand artwork; channels listed in
  // `pendingNotes` stay on the neutral placeholder until first-party artwork is confirmed.
  const assets={}, aliases={}, sources={}, pendingNotes={}, marks=new Set(), retired=new Set();
  for(const plugin of window.haituo.plugins){
    aliases[plugin.id]=plugin.catalog[0].id;
    for(const item of plugin.catalog){
      if(item.art) assets[item.id]='../plugins/'+plugin.id+'/'+item.art;
      if(item.source)sources[item.id]=item.source;
      if(item.note)pendingNotes[item.id]=item.note;
      if(item.wordmark)marks.add(item.id);
      if(item.retired)retired.add(item.id);
    }
  }
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const canonicalId = (channelId) => {
    if (typeof channelId !== 'string') return '';
    return owns(aliases, channelId) ? aliases[channelId] : channelId;
  };
  const escapes = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });
  const escapeText = (value) => value.replace(/[&<>"']/g, (character) => escapes[character]);
  const genericIcon = '<svg class="channel-generic-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#7c8491" stroke-width="1.6" aria-hidden="true" focusable="false"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';

  function html(channelId, customAvatar = '') {
    const avatar = String(customAvatar ?? '');
    if (avatar) {
      return `<span class="channel-custom-avatar" aria-hidden="true">${escapeText(avatar)}</span>`;
    }

    const id = canonicalId(channelId);
    if (!owns(assets, id)) return genericIcon;

    const wordmark = marks.has(id);
    return `<img class="channel-official-icon${wordmark ? ' channel-wordmark-icon' : ''}" src="${assets[id]}" alt="" aria-hidden="true" width="28" height="28">`;
  }

  function status(channelId) {
    const id = canonicalId(channelId);
    if (id === 'custom') return 'custom';
    if (retired.has(id)) return 'retired';
    return owns(assets, id) ? 'verified' : 'pending';
  }

  window.HaituoChannelIcons = Object.freeze({ html, status, sources, pendingNotes });
})();
