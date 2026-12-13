'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root=path.resolve(__dirname,'../plugins');
for(const id of fs.existsSync(root)?fs.readdirSync(root):[]){
  const directory=path.join(root,id);
  if(!/^[a-z][a-z0-9-]+$/.test(id)||!fs.lstatSync(directory).isDirectory())continue;
  for (const suffix of process.argv.includes('--mac')?['native','macos']:['native']){
    const file=path.join(directory,'prepare-'+suffix+'.js');
    if(fs.existsSync(file))execFileSync(process.execPath,[file],{stdio:'inherit'});
  }
}
