// Server-only configuration. Never pass a provider descriptor back to the client.
export function plan(config){
  const groups=Array.isArray(config)?{primary:config}:config;
  const entries=[],keys=new Set();
  for(const group of ['primary','backup']){
    const list=groups?.[group]??[];
    if(!Array.isArray(list)||list.length>64)throw Error('Invalid provider list');
    for(const item of list){
      if(!item||item.enabled===false)continue;
      const fields=['id','url','model','key'];
      if(fields.some(k=>typeof item[k]!=='string'||!item[k].trim()||item[k].includes('\0')))continue;
      const p=Object.fromEntries(fields.map(k=>[k,item[k].trim()]));
      if(p.id.length>128||p.key.length>4096||p.model.length>128)continue;
      let url;
      try{url=new URL(p.url);}catch{continue;}
      if(url.protocol!=='https:'||url.username||url.password||url.hash)continue;
      const model=p.model.toLowerCase();
      const key=JSON.stringify([url.href.replace(/\/+$/,''),model,p.key]);
      if(keys.has(key))continue;
      keys.add(key);
      entries.push({p,group,model,key,used:0,last:0,until:0});
    }
  }
  if(!entries.length)throw Error('Server provider configuration required');
  const preferred=entries.find(e=>e.group==='primary')?.model;
  for(const e of entries)e.limit=e.model===preferred?2:1;
  return entries;
}

export function dispatcher(entries,slots){
  let running=0,sequence=0;
  const waiting=new Set();
  const wake=()=>{for(const done of waiting)done();waiting.clear();};
  async function take(left,deadline){
    while(Date.now()<deadline){
      const ready=[...left].filter(e=>e.until<=Date.now());
      if(!ready.length)return null;
      const options=ready.filter(e=>e.used<e.limit)
        .sort((a,b)=>a.used-b.used||b.limit-a.limit||a.last-b.last);
      if(running<12&&options.length){
        let e=options[0],lease;
        if(slots){
          lease=await slots.take(options);
          if(lease?.exhausted)return null;
          if(!lease){await new Promise(r=>setTimeout(r,100+Math.random()*100));continue;}
          e=options[lease.index];
          if(!e)throw Error('Invalid slot');
        }
        running++;e.used++;e.last=++sequence;
        return {entry:e,release:async cooldown=>{
          e.until=Math.max(e.until,Date.now()+cooldown);
          try{if(lease)await slots.release(lease,cooldown);}
          finally{e.used--;running--;wake();}
        }};
      }
      await new Promise(done=>waiting.add(done));
    }
    return null;
  }
  return async function dispatch(job,send){
    const deadline=Date.now()+195000;
    const history=job.purpose==='history';
    const primary=entries.filter(e=>e.group==='primary');
    const offset=job.purpose==='manual'&&primary.length?(job.rotation||0)%primary.length:0;
    const order=[...primary.slice(offset),...primary.slice(0,offset),...entries.filter(e=>e.group==='backup')];
    const left=new Set(order);
    while(left.size&&Date.now()<deadline){
      const ticket=history?await take(left,deadline):null;
      const e=history?ticket?.entry:[...left].find(p=>p.until<=Date.now());
      if(!e)break;
      left.delete(e);
      let cooldown=0;
      try{
        const result=await send(e.p,job);
        if(result?.text?.trim())return result;
      }catch(error){
        if(error.status===429)cooldown=Math.min(300000,Math.max(1000,error.retryAfter||5000));
        if([401,402,403].includes(error.status))cooldown=30000;
      }finally{
        if(ticket)await ticket.release(cooldown);
        else if(cooldown)e.until=Date.now()+cooldown;
      }
    }
    throw Error('All platform providers failed');
  };
}
