alter table public.ht_ports drop constraint ht_ports_channel_check, add constraint ht_ports_channel_check check (channel in ('whatsapp','telegram-k','telegram-a','signal','discord','teams','zalo'));
