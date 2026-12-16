'use strict';
const raw=require('node:fs').readFileSync(process.argv[2],'utf8').replace(/\x1b\[[0-9;]*m/g,'');
const allowed=raw.match(/(?:^|[\s"{])(?:SUPABASE_)?(?:PUBLISHABLE_KEY|ANON_KEY|publishable_key|anon_key)["']?\s*[:=]\s*["']?([a-zA-Z0-9_.-]+)/m);
if(!allowed||!allowed[1].match(/^(sb_publishable_|eyJ)/))throw Error('Missing local public client configuration');
process.stdout.write(allowed[1]);
