// Ophaaldagen van het afval bij Limburg.net, voor één adres. Alleen voor ingelogde gezinsleden. Geen AI, geen kosten.
//   ?gemeente=Heusden-Zolder&straat=Heuvelstraat&nr=18[&bus=A][&maanden=12]   geeft {items:[{d:'2027-08-02',t:'PMD'}…], gemeente, straat, van, tot}
// Bron: de openbare afvalkalender van Limburg.net (dezelfde gegevens als limburg.net/afvalkalender; robots.txt verbiedt /api-proxy niet, nagekeken 18 december 2026).
// Eén adres, standaard drie maanden, of tot twaalf (maanden=12): de app bewaart sinds 2 januari 2027 een jaar in de gezinsgegevens
// (S.afval.kal) en vraagt hooguit één keer per week opnieuw, zodat een storing bij Limburg.net de kalender niet meer leeg maakt.
const {haal,lid}=require('./recepten.js').test;
class Fout extends Error{constructor(code,status){super(code);this.status=status}}
const BASIS='https://limburg.net/api-proxy/public';
const json=async u=>{const {t}=await haal(u,2e6,0,'application/json');try{return JSON.parse(t)}catch(e){throw new Fout('bron',502)}};
const plat=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const kies=(l,q,veld)=>{if(!Array.isArray(l)||!l.length)return null;const p=plat(q);return l.find(x=>plat(x[veld]||x.naam||x.name)===p)||l[0]};
const geheugen={};

async function kalender(gem,str,nr,bus,maanden=3){
 maanden=Math.max(1,Math.min(12,Math.round(+maanden)||3));
 const sleutel=[gem,str,nr,bus,maanden].map(plat).join('|'),c=geheugen[sleutel];if(c&&Date.now()-c.t<6*36e5)return c.x;
 const g=kies(await json(`${BASIS}/afval-kalender/gemeenten/search?query=${encodeURIComponent(gem)}`),gem,'naam');
 if(!g?.nisCode)throw new Fout('gemeente',404);
 const s=kies(await json(`${BASIS}/afval-kalender/gemeente/${encodeURIComponent(g.nisCode)}/straten/search?query=${encodeURIComponent(str)}`),str,'naam');
 if(!s?.nummer)throw new Fout('straat',404);
 const nu=new Date(),items=[],gezien=new Set(),maand=k=>new Date(nu.getFullYear(),nu.getMonth()+k,1);
 // Drie maanden tegelijk vragen: twaalf na elkaar kan te lang duren. Faalt een latere maand, dan houden we wat er al is (de eerste maand moet lukken).
 const antw=[];for(let k=0;k<maanden;k+=3){const stuk=await Promise.all([k,k+1,k+2].filter(i=>i<maanden).map(i=>{const d=maand(i);
   return json(`${BASIS}/kalender/${encodeURIComponent(g.nisCode)}/${d.getFullYear()}-${d.getMonth()+1}?straatNummer=${encodeURIComponent(s.nummer)}&huisNummer=${encodeURIComponent(nr)}&toevoeging=${encodeURIComponent(bus||'')}`).catch(e=>{if(i===0)throw e;return null})}));
  antw.push(...stuk);if(stuk.includes(null))break}
 let tot=0;for(const r of antw){if(!r)break;tot++;
  for(const e of Array.isArray(r?.events)?r.events:[]){const ds=String(e?.date||''),dt=/T/.test(ds)?new Date(ds):null,dag=dt&&!isNaN(dt)?dt.toLocaleDateString('sv-SE',{timeZone:'Europe/Brussels'}):ds.slice(0,10),t=String(e?.title||'').replace(/\s+/g,' ').trim().slice(0,40);
   if(/^\d{4}-\d\d-\d\d$/.test(dag)&&t&&!gezien.has(dag+t)){gezien.add(dag+t);items.push({d:dag,t})}}}
 items.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:a.t.localeCompare(b.t));
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,eind=maand(tot);eind.setDate(0);
 const x={items,gemeente:String(g.naam||g.name||gem).slice(0,60),straat:String(s.naam||s.name||str).slice(0,80),van:iso(maand(0)),tot:iso(eind)};geheugen[sleutel]={t:Date.now(),x};return x}

module.exports=async(req,res)=>{
 const stuur=(code,x)=>{res.statusCode=code;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','private, no-store');res.end(JSON.stringify(x))};
 try{
  if(req.method!=='GET')return stuur(405,{fout:'methode'});
  if(!await lid(req))return stuur(401,{fout:'login'});
  const q=new URL(req.url,'http://x').searchParams,v=k=>(q.get(k)||'').replace(/[^\p{L}\p{N} .'\/-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,60);
  const gem=v('gemeente'),str=v('straat'),nr=v('nr').replace(/\D/g,'').slice(0,5),bus=v('bus').slice(0,5),maanden=+(q.get('maanden')||3);
  if(!gem||!str||!nr)return stuur(400,{fout:'adres'});
  stuur(200,await kalender(gem,str,nr,bus,maanden));
 }catch(e){if(!(e instanceof Error&&e.status))console.error(e);stuur(e.status||502,{fout:e.status?e.message:'bron'})}};
module.exports.test={kalender};
