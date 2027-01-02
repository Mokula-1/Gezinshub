// Elke dag tussen 17 en 18u (Vercel Cron, zie vercel.json): staat er morgen afval op de kalender (bewaard in de gezinsgegevens, anders live bij Limburg.net), dan krijgen de gsm's
// met meldingen aan "🗑️ Vanavond buitenzetten: PMD en Papier". Zonder pakketten en zonder kosten.
// Vercel stuurt bij een geplande oproep zelf "Authorization: Bearer <CRON_SECRET>". Hetzelfde geheim staat in Supabase (hub_secrets,
// zie supabase/schema.sql) en geeft via de RPC's afval_targets en cron_forget toegang tot enkel wat hiervoor nodig is.
global.window=global.window||{};require('../config.js');
const CFG=global.window.HUB_CONFIG||{};
const afval=require('./afval.js').test,push=require('./push.js').test;
const UUR=17; // melding tussen 17 en 18u: vroeg genoeg om het afval nog bij daglicht buiten te zetten

async function rpc(naam,body){const r=await fetch(CFG.supabaseUrl+'/rest/v1/rpc/'+naam,{method:'POST',headers:{apikey:CFG.supabaseAnonKey,'content-type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Object.assign(new Error('supabase'),{status:r.status});const t=await r.text();return t?JSON.parse(t):null}
const morgen=()=>{const v=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Brussels'}),d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
const enLijst=l=>l.length>1?l.slice(0,-1).join(', ')+' en '+l[l.length-1]:l[0]||'';

async function ronde(geheim,dag=morgen()){
 const pub=CFG.vapidPublicKey,priv=process.env.VAPID_PRIVATE_KEY;if(!pub||!priv)return{fout:'geen-sleutel'};
 const rijen=await rpc('afval_targets',{p_secret:geheim})||[],gezinnen=new Map();
 for(const r of rijen){if(!gezinnen.has(r.household_id))gezinnen.set(r.household_id,{a:r.afval||{},subs:[]});gezinnen.get(r.household_id).subs.push(r)}
 let verstuurd=0,gezinnenMet=0;
 for(const{a,subs}of gezinnen.values()){
  if(a.meld===false||!a.gemeente||!a.straat||!a.nr)continue;
  if(/^\d{4}-\d\d-\d\d$/.test(a.vanaf||'')&&dag<a.vanaf)continue;
  // Eerst de kalender die de app in de gezinsgegevens bewaart (S.afval.kal, een jaar vooruit); enkel als die deze dag niet dekt, live bij Limburg.net.
  const k=[a.gemeente,a.straat,a.nr,a.bus].map(x=>String(x||'')).join('|').toLowerCase(),kal=a.kal&&typeof a.kal==='object'&&a.kal.k===k&&Array.isArray(a.kal.items)?a.kal:null;
  let items=kal&&kal.van<=dag&&dag<=kal.tot?kal.items:null;
  if(!items){try{items=(await afval.kalender(String(a.gemeente),String(a.straat),String(a.nr).replace(/\D/g,''),String(a.bus||''))).items}catch(e){items=kal?kal.items:null}}
  if(!items)continue;
  const wat=[...new Set(items.filter(i=>i&&i.d===dag&&typeof i.t==='string').map(i=>i.t))];if(!wat.length)continue;gezinnenMet++;
  const inhoud=JSON.stringify({titel:'🗑️ Vanavond buitenzetten',tekst:enLijst(wat),url:'/#thuis',tag:'afval'});
  for(const s of subs.slice(0,10)){try{const st=await push.stuurNaar(s,inhoud,pub,priv);if(st===404||st===410)await rpc('cron_forget',{p_secret:geheim,ep:s.endpoint}).catch(()=>{});else if(st>=200&&st<300)verstuurd++}catch(e){}}}
 return{dag,gezinnen:gezinnen.size,metOphaling:gezinnenMet,verstuurd}}

module.exports=async(req,res)=>{
 const stuur=(code,x)=>{res.statusCode=code;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.end(JSON.stringify(x))};
 const geheim=process.env.CRON_SECRET||'';
 if(geheim.length<32||(req.headers.authorization||'')!=='Bearer '+geheim)return stuur(401,{fout:'geen-toegang'});
 // Twee geplande oproepen (15 en 16u UTC, zie vercel.json): enkel die van 17u Belgische tijd stuurt iets, zomer en winter.
 const uur=+new Date().toLocaleString('en-GB',{timeZone:'Europe/Brussels',hour:'2-digit',hour12:false});
 if(uur!==UUR)return stuur(200,{overgeslagen:'uur',uur});
 try{stuur(200,await ronde(geheim))}catch(e){console.error(e);stuur(500,{fout:'fout'})}};
module.exports.test={ronde,morgen};
