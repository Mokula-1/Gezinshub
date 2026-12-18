// Meldingen sturen naar de andere gezinsleden (web push). Zonder pakketten en zonder kosten.
//   POST /api/push  {to:'Saartje', titel:'…', tekst:'…', url:'/#thuis/liefjes'}   ({zelf:true} = testmelding naar je eigen gsm)  met de login van het gezinslid (Bearer).
// De melding gaat naar de gsm's van wie "to" is (S.who in hub_docs), of naar alle andere gezinsleden als dat niet bekend is.
// De geheime VAPID-sleutel staat alleen in Vercel als VAPID_PRIVATE_KEY, nooit in de code. De publieke helft staat in config.js.
const crypto=require('crypto');
global.window=global.window||{};require('../config.js');
const CFG=global.window.HUB_CONFIG||{};
const SUBJECT=process.env.VAPID_SUBJECT||'https://gezinshub-blond.vercel.app';
// Alleen naar de echte pushdiensten van Google, Mozilla, Microsoft en Apple.
const HOSTS=/^(?:fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com)$/i;

const b64u=b=>Buffer.from(b).toString('base64url');
const hkdf=(salt,ikm,info,len)=>Buffer.from(crypto.hkdfSync('sha256',ikm,salt,info,len));

// RFC 8291 (aes128gcm): de inhoud is versleuteld zodat alleen die ene gsm ze kan lezen.
function versleutel(sub,tekst){
 const ua=Buffer.from(sub.p256dh,'base64url'),geheim=Buffer.from(sub.auth,'base64url');
 const e=crypto.createECDH('prime256v1');e.generateKeys();const as=e.getPublicKey(),gedeeld=e.computeSecret(ua),zout=crypto.randomBytes(16);
 const ikm=hkdf(geheim,gedeeld,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);
 const cek=hkdf(zout,ikm,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hkdf(zout,ikm,Buffer.from('Content-Encoding: nonce\0'),12);
 const c=crypto.createCipheriv('aes-128-gcm',cek,nonce),ct=Buffer.concat([c.update(Buffer.concat([Buffer.from(tekst,'utf8'),Buffer.from([2])])),c.final(),c.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
 return Buffer.concat([zout,rs,Buffer.from([as.length]),as,ct])}

// RFC 8292 (VAPID): een korte handtekening die zegt dat de melding van de gezinshub komt.
function vapid(endpoint,pub,priv){
 const p=Buffer.from(pub,'base64url'),key=crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',d:priv,x:b64u(p.subarray(1,33)),y:b64u(p.subarray(33,65))},format:'jwk'});
 const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),c=b64u(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:SUBJECT}));
 const sig=crypto.sign('sha256',Buffer.from(h+'.'+c),{key,dsaEncoding:'ieee-p1363'});
 return`vapid t=${h}.${c}.${b64u(sig)}, k=${pub}`}

async function sb(pad,token,opt={}){const r=await fetch(CFG.supabaseUrl+pad,{...opt,headers:{apikey:CFG.supabaseAnonKey,authorization:'Bearer '+token,'content-type':'application/json',...(opt.headers||{})}});if(!r.ok)throw Object.assign(new Error('supabase'),{code:r.status});return r.status===204?null:r.json()}

async function stuurNaar(sub,inhoud,pub,priv){
 const u=new URL(sub.endpoint);if(u.protocol!=='https:'||!HOSTS.test(u.hostname))return'overgeslagen';
 const r=await fetch(sub.endpoint,{method:'POST',headers:{authorization:vapid(sub.endpoint,pub,priv),ttl:'86400',urgency:'normal','content-encoding':'aes128gcm','content-type':'application/octet-stream'},body:versleutel(sub,inhoud)});
 return r.status}

module.exports=async(req,res)=>{
 const stuur=(code,x)=>{res.statusCode=code;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','private, no-store');res.end(JSON.stringify(x))};
 try{
  if(req.method!=='POST')return stuur(405,{fout:'methode'});
  const pub=CFG.vapidPublicKey,priv=process.env.VAPID_PRIVATE_KEY;if(!pub||!priv)return stuur(503,{fout:'geen-sleutel'});
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!token)return stuur(401,{fout:'login'});
  let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b)}catch(e){b={}}}if(!b||typeof b!=='object'){const raw=await new Promise(ok=>{let d='';req.on('data',x=>{d+=x;if(d.length>4000)req.destroy()});req.on('end',()=>ok(d))});try{b=JSON.parse(raw)}catch(e){b={}}}
  const titel=String(b.titel||'Hartjesheuvel').slice(0,60),tekst=String(b.tekst||'').slice(0,160),url=/^\/#[a-z0-9/_-]{0,40}$/i.test(b.url||'')?b.url:'/',to=b.to==='Koen'||b.to==='Saartje'?b.to:'';
  const ik=await sb('/auth/v1/user',token);const lid=await sb(`/rest/v1/household_members?select=household_id&user_id=eq.${encodeURIComponent(ik.id)}&limit=1`,token);if(!lid?.length)return stuur(403,{fout:'geen-gezin'});
  const hh=lid[0].household_id;
  // Testmelding: naar je eigen gsm('s). Zelf lezen mag (RLS: eigen rijen).
  let subs=b.zelf===true?await sb('/rest/v1/push_subs?select=endpoint,p256dh,auth,user_id',token):await sb('/rest/v1/rpc/push_targets',token,{method:'POST',body:JSON.stringify({hh})});
  if(to&&b.zelf!==true){const who=(await sb(`/rest/v1/hub_docs?select=value&household_id=eq.${hh}&key=eq.who`,token))?.[0]?.value||{};const ids=Object.keys(who).filter(k=>who[k]===to);if(ids.length)subs=subs.filter(s=>ids.includes(s.user_id))}
  const inhoud=JSON.stringify({titel,tekst,url,tag:b.tag?String(b.tag).slice(0,30):undefined});
  let n=0;for(const s of subs.slice(0,10)){try{const st=await stuurNaar(s,inhoud,pub,priv);if(st===404||st===410)await sb('/rest/v1/rpc/push_forget',token,{method:'POST',body:JSON.stringify({ep:s.endpoint})}).catch(()=>{});else if(st>=200&&st<300)n++}catch(e){}}
  return stuur(200,{verstuurd:n,adressen:subs.length})}
 catch(e){return stuur(e.code===401?401:500,{fout:e.code===401?'login':'fout'})}};
module.exports.test={versleutel,vapid,stuurNaar};
