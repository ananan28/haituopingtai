export const SCALE=100000000n;
export function decimal(value,places){if(typeof value!=='string'||!/^\d{1,12}(\.\d{1,12})?$/.test(value))throw Error('Invalid decimal string');const[a,b='']=value.split('.');if(b.length>places)throw Error('Too many decimal places');return BigInt(a)*10n**BigInt(places)+BigInt(b.padEnd(places,'0')||'0');}
export function formatted(value,places){const v=BigInt(value),s=v.toString().padStart(places+1,'0');return places?s.slice(0,-places)+'.'+s.slice(-places):s;}
export const ceil=(a,b)=>{if(a<0n||b<=0n)throw Error('Invalid division');return(a+b-1n)/b;};
export function atomicForUSD(cents,rate,places){return ceil(BigInt(cents)*10n**BigInt(places)*SCALE,100n*decimal(rate,8));}
export function cnyFen(cents,usdCny){return ceil(BigInt(cents)*decimal(usdCny,8),SCALE);}
export function safeInt(v,min=0,max=1000000000){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid integer');return v;}
