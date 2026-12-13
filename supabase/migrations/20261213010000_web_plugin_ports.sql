-- Only service-capable plugin IDs. This migration grants no new database privileges.
begin;
alter table public.channel_ports drop constraint channel_ports_channel_check;
alter table public.channel_ports add constraint channel_ports_channel_check
  check(channel in ('band', 'discord', 'facebook', 'google-voice', 'google-voice-biz', 'instagram', 'line-biz', 'line-works', 'livechat', 'meiqia', 'messenger', 'meta-business', 'pingme', 'salesmartly', 'signal', 'snapchat', 'telegram', 'telegram-a', 'telegram-k', 'textfree', 'textnow', 'textr-team', 'threads', 'tiktok', 'twitter', 'whatsapp', 'whatsapp-business', 'whatsapp-pure', 'xchat', 'zalo', 'zoom'));
commit;
