// Only destinations and event subscriptions. Sending is intentionally unavailable.
const channelFields={
 telegram:{chatId:/^(?:-?[1-9][0-9]{0,18}|@[A-Za-z][A-Za-z0-9_]{4,31})$/},
 whatsapp:{phone:/^\+[1-9][0-9]{7,14}$/,phoneId:/^[1-9][0-9]{4,23}$/,template:/^[a-z0-9_]{1,128}$/,language:/^[a-z]{2,3}(?:_[A-Z]{2})?$/}
};
const events=new Set(['api_failure','model_failure','recovery','low_quota','order_paid','support_message']);
export function normalizeDraft(input){
 if(!input||!Object.hasOwn(channelFields,input.channel)||Object.keys(input).some(k=>!['channel','fields','events'].includes(k)))throw Error('Invalid channel');
 const schema=channelFields[input.channel],fields={};
 if(!input.fields||Object.keys(input.fields).some(k=>!Object.hasOwn(schema,k)))throw Error('Invalid field');
 for(const [k,re] of Object.entries(schema)){
  const value=input.fields[k]??'';
  if(typeof value!=='string'||value&&!re.test(value))throw Error('Invalid value');
  fields[k]=value;
 }
 if(!Array.isArray(input.events)||input.events.length>events.size||input.events.some(k=>!events.has(k)))throw Error('Invalid event');
 return {channel:input.channel,fields,events:[...new Set(input.events)],enabled:false};
}
