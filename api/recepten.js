// Recepten van het web, zonder AI en zonder kosten. Alleen voor ingelogde gezinsleden.
//   ?lijst=1                  alle recepten van Leuke Recepten (alleen de namen uit het webadres)
//   ?lijst=2                  hetzelfde voor alle bronnen samen, om in te zoeken
//   ?week=2026-12-14&ronde=0  acht hoofdgerechten voor die week, altijd dezelfde voor dezelfde week en ronde
//   ?zoek=vol-au-vent&zoek=frietjes  zoeken bij Lekker van bij ons en Eef Kookt Zo (één vraag per zoekterm)
//   ?url=https://...          één recept ophalen
// Bronnen: Leuke Recepten laat kopiëren voor eigen gebruik toe. Kokerellen en Voedzaam & Snel verbieden het nergens (nagekeken op 17 december 2026). Toon daarom altijd een link naar het recept, geen bereidingstekst.
const https=require('https'),net=require('net'),dns=require('dns'),zlib=require('zlib'),crypto=require('crypto');
global.window=global.window||{};require('../config.js');
const CFG=global.window.HUB_CONFIG;

const BRON='https://www.leukerecepten.nl',KAART=/\/leu_recipe-sitemap\d*\.xml$/,RECEPT=/^https:\/\/www\.leukerecepten\.nl\/recepten\/([a-z0-9%-]+)\/?$/i;
// Deze sites verbieden automatisch uitlezen in hun voorwaarden, of weigeren het.
const NIET=['lekkerensimpel.com','njam.tv','vrt.be','15gram.be','solo.be','24kitchen.nl','ah.be','ah.nl','colruyt.be'];
class Fout extends Error{constructor(code,status){super(code);this.status=status}}

const geheim=new net.BlockList();
[['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.168.0.0',16],['198.18.0.0',15],['224.0.0.0',3]].forEach(([a,n])=>geheim.addSubnet(a,n,'ipv4'));
// Enkel gewone openbare IPv4-adressen: zo kan een geplakte link nooit naar een intern netwerk wijzen.
const zoek=(host,o,cb)=>dns.lookup(host,{family:4,all:true},(e,l)=>{
 if(e)return cb(e);if(!l.length||l.some(x=>geheim.check(x.address,'ipv4')))return cb(new Fout('adres',400));
 o.all?cb(null,l):cb(null,l[0].address,4)});

function haal(adres,max=4e6,sprong=0,acc='text/html,application/xml'){return new Promise((ok,nee)=>{
 let u;try{u=new URL(adres)}catch(e){return nee(new Fout('adres',400))}
 const h=u.hostname.toLowerCase();
 if(u.protocol!=='https:'||u.port||u.username||net.isIP(h.replace(/^\[|\]$/g,''))||!h.includes('.'))return nee(new Fout('adres',400));
 if(NIET.some(n=>h===n||h.endsWith('.'+n)))return nee(new Fout('mag-niet',403));
 const rq=https.get(u,{lookup:zoek,headers:{'user-agent':'Gezinshub/1.0','accept':acc,'accept-encoding':'gzip'}},r=>{
  if([301,302,303,307,308].includes(r.statusCode)&&r.headers.location){r.resume();if(sprong>3)return nee(new Fout('bron',502));let v;try{v=new URL(r.headers.location,u).href}catch(e){return nee(new Fout('bron',502))}return haal(v,max,sprong+1,acc).then(ok,nee)}
  if(r.statusCode!==200){r.resume();return nee(new Fout(r.statusCode===429?'traag':[401,403,456].includes(r.statusCode)?'mag-niet':'bron',502))}
  const st=r.headers['content-encoding']==='gzip'?r.pipe(zlib.createGunzip()):r,b=[];let n=0;
  r.on('error',nee);st.on('error',nee);st.on('data',c=>{n+=c.length;if(n>max){rq.destroy();nee(new Fout('te-groot',502))}else b.push(c)});st.on('end',()=>ok({url:u.href,t:Buffer.concat(b).toString('utf8')}))});
 const klok=setTimeout(()=>rq.destroy(new Fout('traag',504)),9000);rq.on('close',()=>clearTimeout(klok));rq.on('error',nee)})}

const TEKEN={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:"'",lsquo:"'",eacute:'é',egrave:'è',euml:'ë',iuml:'ï',ccedil:'ç',agrave:'à',ecirc:'ê',frac12:'½',frac14:'¼',frac34:'¾'};
const tekst=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,k)=>{
 if(k[0]!=='#')return TEKEN[k]??m;const n=/^#x/i.test(k)?parseInt(k.slice(2),16):+k.slice(1);return n>31&&n<0x110000?String.fromCodePoint(n):' '}).replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const minuten=s=>{const m=String(s??'').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/);return m?(+m[1]||0)*1440+(+m[2]||0)*60+(+m[3]||0):0};
const lijst=x=>Array.isArray(x)?x:x==null?[]:[x];

// Een ingrediëntenregel van een website omzetten naar wat de hub begrijpt: "3 eetlepels olie (om te bakken)" wordt "3 el olie".
const GEREI=/^(?:(?:een|\d+)\s+)?(?:\w+\s+)?(?:ovenschotel$|(?:staaf|hand)?mixer|blender|keukenmachine|foodprocessor|garde|spatel|schuimspaan|deegklopper|deegroller|bakpapier|aluminiumfolie|vershoudfolie|keukenpapier|plastic\s*folie|plasticfolie|theedoek|prikkertjes|cocktailprikkers|satéprikkers|satestokjes|\w*(?:vorm|schaal|pan|vormpjes|schaaltjes|mandje|stokjes|prikkers)|rek|bbq|barbecue|airfryer|oven|wok)\b/i;
const BREUK={'½':.5,'¼':.25,'¾':.75,'⅓':.33,'⅔':.67,'⅛':.125};
function regel(r){
 let s=tekst(r).replace(/[\u2028\u2029]/g,' ').replace(/\([^)]*\)?/g,' ').replace(/^[\s\-•*]+/,'').replace(/^optioneel:?\s*/i,'');
 s=s.replace(/(\d+)?\s*([½¼¾⅓⅔⅛])/g,(m,a,b)=>String((+a||0)+BREUK[b])+' ').replace(/^(\d+)\s+(\d)\/(\d)(?=\s)/,(m,a,b,c)=>String(+a+b/c)).replace(/\s+/g,' ').trim();
 if(GEREI.test(s))return'';
 s=s.replace(/^(?:ca\.?|circa|ongeveer|\+-|±)\s*/i,'').replace(/^\d+(?:[.,]\d+)?\s*(?:à|a|-|–|tot|of)\s*(?=\d)/i,'');
 s=s.replace(/^(\d+(?:[.,]\d+)?)(?=[a-z])/i,'$1 ').split(/,\s+(?=\D)|\s+(?:om te|naar smaak|of naar|bijv\.?|bv\.?)(?=\s|$)/i)[0];
 s=s.split(/(?<=[a-z])\/(?=\d)|\s+of\s*(?=\d)|\s+of\s+|\s+\+\s+/)[0].replace(/^(\d+(?:[.,]\d+)?\s+)eetl\b/i,'$1el');
 s=s.replace(/^(?:een |1 |\d+ )?(?:flinke |kleine )?(?:snuf|snufje|handje|handjes|handvol|paar|scheut|scheutje|beetje|klontje|takjes?|blaadjes|enkele|wat|bordje|peper uit)(?:s)?\s+(?:vers gemalen\s+)?(?:(?:takjes?|blaadjes|druppels)\s+)?/i,'');
 s=s.replace(/^(\d+(?:[.,]\d+)?\s+(?:(?:gr|g|gram|kg|ml|dl|cl|l|liter|eetlepels?|theelepels?|el|tl)\.?\s+)?)?(?:(?:verse?|(?:fijn|grof)?gehakte|(?:fijn)?gesneden|gesnipperde?|geperste|grote|kleine?|middelgrote|flinke|rijpe)\s+)+/i,'$1');
 s=s.replace(/[\s.;:]+$/,'');
 // Bleef er enkel een hoeveelheid over ("2 zakken"), dan stond de naam tussen haakjes of na een komma: "2 zakken (Bugles)".
 if(/^[\d.,]+\s*(?:[a-z]+)?$/i.test(s)){const raw=tekst(r),x=(raw.match(/\(([^)]{2,60})\)/)||[])[1]||raw.split(/,\s*/).slice(1).join(' ');if(x&&/[a-z]{3}/i.test(x))s=(s+' '+x.replace(/^(?:bv\.?|bijv\.?|bijvoorbeeld|zoals)\s+/i,'')).replace(/\s+/g,' ').trim().replace(/[\s.;:]+$/,'')}
 // Water, peper en zout hoeven niet op de boodschappenlijst.
 if(/^(?:[\d.,]+\s*)?(?:(?:ml|dl|cl|l|liter|gr?|tl|el|eetlepels?|theelepels?)\s+)?(?:(?:ijskoud|lauw|warm|heet|kokend|koud|zwarte|zee|grof)\s*)*(?:water|zout|peper|(?:peper|zout) en (?:peper|zout))$/i.test(s))return'';
 return s.slice(0,90)}

function receptUit(html){
 for(const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
  let d;try{d=JSON.parse(m[1].trim().replace(/[\u0000-\u001f]/g,' '))}catch(e){continue}
  const st=[d];while(st.length){const x=st.pop();if(Array.isArray(x))st.push(...x);else if(x&&typeof x==='object'){if(lijst(x['@type']).includes('Recipe'))return x;st.push(...Object.values(x).filter(v=>v&&typeof v==='object'))}}}
 return null}
const sleutel=url=>{const m=url.match(RECEPT);return m?'lr-'+decodeURIComponent(m[1]).toLowerCase():'web-'+crypto.createHash('sha1').update(url).digest('hex').slice(0,14)};
// Sommige sites (zoals Lekker van bij ons) hebben geen schema.org Recipe: lees dan de zichtbare lijst onder "Ingrediënten".
function receptHtml(html){
 const meta=p=>tekst((html.match(new RegExp(`<meta[^>]+property=["']og:${p}["'][^>]*content=["']([^"']*)`,'i'))||[])[1]);
 const h1=html.search(/<h1[\s>]/i),n=tekst((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)||[])[1])||meta('title');
 const na=html.slice(Math.max(0,h1)),i=na.search(/>\s*Ingredi(?:ë|&euml;|&#235;|e)nten\b/i);if(!n||i<0)return null;
 let stuk=na.slice(i,i+80000);const eind=stuk.search(/>\s*(?:Bereiding|Werkwijze|Zo maak je)/i);if(eind>0)stuk=stuk.slice(0,eind);
 const ing=[...stuk.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map(m=>tekst(m[1])).filter(s=>s&&s.length<120);if(!ing.length)return null;
 const kop=tekst(na.slice(0,i)),pers=(kop.match(/(\d+)\s*(?:personen|pers\.?|porties)/i)||[])[1],min=(kop.match(/(\d+)\s*min/i)||[])[1];
 return{name:n,recipeIngredient:ing,image:meta('image'),recipeYield:pers||'4',totalTime:min?`PT${min}M`:''}}
// Bereiding overnemen mag enkel bij sites die bewaren voor eigen gebruik uitdrukkelijk toelaten (Leuke Recepten, Eef Kookt Zo; op vraag van Koen,
// 26 december 2026). Voor alle andere sites blijft het bij de link naar de bron.
const BEREIDING_MAG=/(^|\.)(leukerecepten\.nl|eefkooktzo\.nl)$/i;
function stappen(x){const uit=[],st=[x];let n=0;while(st.length&&n++<500){const v=st.shift();if(!v)continue;if(typeof v==='string'){const t=tekst(v).trim();if(t)uit.push(t);continue}
 if(Array.isArray(v)){st.unshift(...v);continue}if(typeof v==='object'){if(v.itemListElement){if(v.name&&lijst(v['@type']).includes('HowToSection'))uit.push(tekst(v.name).trim()+':');st.unshift(...lijst(v.itemListElement))}else if(v.text)uit.push(tekst(v.text).trim());else if(v.name)uit.push(tekst(v.name).trim())}}
 return uit.filter(Boolean).map((t,i)=>t.replace(/\s+/g,' ')).join('\n').slice(0,6000)}
async function recept(adres){
 let h='';try{h=new URL(adres).hostname}catch(e){}if(!await beurt(h,25000))throw new Fout('traag',503);
 const {url,t}=await haal(adres),x=receptUit(t)||receptHtml(t);if(!x)throw new Fout('geen-recept',422);
 const i=lijst(x.recipeIngredient).map(regel).filter(Boolean).slice(0,40),n=tekst(x.name).slice(0,90);if(!n||!i.length)throw new Fout('geen-recept',422);
 const foto=lijst(x.image).map(f=>typeof f==='string'?f:f?.url).find(f=>/^https:\/\//.test(f||''))||'';
 const aantal=(lijst(x.recipeYield).map(String).join(' ').match(/\d+/g)||[]).map(Number).find(q=>q>0&&q<=20)||4;
 let a=minuten(x.prepTime),w=minuten(x.cookTime);const tot=minuten(x.totalTime);if(!a&&!w)a=tot;else if(!a){a=w;w=0}
 const schoon=url.split(/[?#]/)[0];let p='';try{if(BEREIDING_MAG.test(new URL(schoon).hostname))p=stappen(x.recipeInstructions)}catch(e){}
 return{id:sleutel(schoon),n,url:schoon,img:foto,p,s:aantal,a:Math.min(240,a)||20,w:Math.min(600,w),i,soort:lijst(x.recipeCategory).map(tekst).join(', '),kw:tekst(lijst(x.keywords).join(', '))}}

let namen=null,namenOp=0;
async function alle(){
 if(namen&&Date.now()-namenOp<432e5)return namen;
 const kaarten=[...(await haal(BRON+'/sitemap_index.xml')).t.matchAll(/<loc>\s*([^<\s]+)/g)].map(m=>m[1]).filter(u=>KAART.test(u)&&u.startsWith(BRON)).slice(0,8),uit=new Set();
 for(const k of kaarten)for(const m of (await haal(k,12e6)).t.matchAll(/<loc>\s*([^<\s]+)/g)){const r=m[1].match(RECEPT);if(r)uit.add(r[1])}
 if(!uit.size)throw new Fout('bron',502);namen=[...uit];namenOp=Date.now();return namen}

// Extra bronnen om in te zoeken. Hun lijst bevat ook gewone artikels: die vallen er zo goed mogelijk uit.
const EXTRA=[{naam:'Kokerellen',basis:'https://www.kokerellen.be/'},{naam:'Voedzaam & Snel',basis:'https://www.voedzaamensnel.nl/'}];
const ARTIKEL=/^\d+x?-(?!minuten)|recepten|video|winactie|^win-|kookboek|e-?book|introductie|challenge|review|weekmenu|giveaway|nieuwsbrief|-tips|^tips/;
const extraOp={};
async function extra({naam,basis}){
 const c=extraOp[naam];if(c&&Date.now()-c.t<432e5)return c.x;
 const uit=new Set(),kaarten=[...(await haal(basis+'sitemap_index.xml')).t.matchAll(/<loc>\s*([^<\s]+)/g)].map(m=>m[1]).filter(u=>u.startsWith(basis)&&/\/post-sitemap\d*\.xml$/.test(u)).slice(0,6);
 for(const k of await Promise.all(kaarten.map(k=>haal(k,12e6))))for(const m of k.t.matchAll(/<loc>\s*([^<\s]+)/g)){const s=m[1].startsWith(basis)?m[1].slice(basis.length).replace(/\/$/,''):'';if(/^[a-z0-9%-]+$/i.test(s)&&!ARTIKEL.test(s))uit.add(s)}
 if(!uit.size)throw new Fout('bron',502);const x={naam,basis,items:[...uit]};extraOp[naam]={t:Date.now(),x};return x}
// Zoeken op de site zelf, één vraag per zoekopdracht: deze sites zijn te groot of te traag om hun hele lijst op te halen.
// Lekker van bij ons (VLAM): robots.txt laat /recepten?search= toe met 3 seconden tussen verzoeken; linken mag (gebruiksvoorwaarden, nagekeken 18 december 2026).
// Eef Kookt Zo: opslaan voor privégebruik mag; robots.txt vraagt 20 seconden tussen verzoeken. We houden ons aan die wachttijd.
const WACHT={'www.lekkervanbijons.be':3100,'www.eefkooktzo.nl':20500},laatst={};
async function beurt(host,max=4000){const w=WACHT[host];if(!w)return true;const nu=Date.now(),vrij=(laatst[host]||0)+w;
 if(vrij-nu>max)return false;laatst[host]=Math.max(nu,vrij);if(vrij>nu)await new Promise(r=>setTimeout(r,vrij-nu));return true}
const LVBO='https://www.lekkervanbijons.be/recepten/',EEF='https://www.eefkooktzo.nl/';
async function lvbo(q){if(!await beurt('www.lekkervanbijons.be',7000))return[];
 const {t}=await haal(LVBO.slice(0,-1)+'?search='+encodeURIComponent(q),3e6),uit=new Set();
 for(const m of t.matchAll(/href=["'](?:https:\/\/www\.lekkervanbijons\.be)?\/recepten\/([a-z0-9][a-z0-9-]*)["'?#]/gi))uit.add(m[1].toLowerCase());
 return[...uit].filter(s=>!/^(?:thema|seizoen|categorie|zoeken|alle)/.test(s)).slice(0,30)}
async function eef(q){if(!await beurt('www.eefkooktzo.nl',0))return null;
 const {t}=await haal(EEF+'wp-json/wp/v2/posts?per_page=20&_fields=link&search='+encodeURIComponent(q),2e6);let l;try{l=JSON.parse(t)}catch(e){return[]}
 return lijst(l).map(x=>String(x?.link||'')).filter(u=>u.startsWith(EEF)).map(u=>u.slice(EEF.length).replace(/\/$/,'')).filter(s=>/^[a-z0-9%-]+$/i.test(s)&&!ARTIKEL.test(s))}
async function zoekSites(qs){
 const lv=new Set();let deel=false;
 for(const q of qs){try{(await lvbo(q)).forEach(s=>lv.add(s))}catch(e){deel=true}}
 let e=null;try{e=await eef(qs[0])}catch(x){}if(e===null)deel=true;
 return{bronnen:[{naam:'Lekker van bij ons',basis:LVBO,kaal:true,items:[...lv]},{naam:'Eef Kookt Zo',basis:EEF,items:e||[]}].filter(b=>b.items.length),deel}}
// Valt één site uit, dan blijft zoeken in de andere werken; 'deel' zegt dat de lijst niet volledig is.
async function bronnen(){
 const l=await Promise.allSettled([alle().then(items=>({naam:'Leuke Recepten',basis:BRON+'/recepten/',items})),...EXTRA.map(extra)]),ok=l.filter(x=>x.status==='fulfilled').map(x=>x.value);
 if(!ok.length)throw new Fout('bron',502);return{bronnen:ok,deel:ok.length<l.length}}

const ZOET=/taart|cake|koek|muffin|brownie|ijs(?!berg)|dessert|toetje|pannenkoek|wafel|smoothie|cocktail|mocktail|chocola|bonbon|pudding|mousse|tiramisu|cheesecake|jam|limonade|thee|koffie|brood|bolletjes|dip|dressing|saus-maken|zelf-maken|hapje|tapas|borrel|granola|ontbijt|havermout|smeersel|kruidenmix|crumble|clafoutis|likeur|punch|sangria|koken|bakken$/;
async function week(ma,ronde){
 const mnd=+ma.slice(5,7),winter=mnd<4||mnd>9,top=(await alle()).filter(s=>!ZOET.test(s)&&!(winter&&/bbq|barbecue|zomers|asperge/.test(s))&&!(mnd<11&&/kerst/.test(s)))
  .map(s=>[crypto.createHash('sha1').update(`${ma}|${ronde}|${s}`).digest('hex'),s]).sort((a,b)=>a[0]<b[0]?-1:1).slice(0,30).map(x=>x[1]);
 const uit=[],tel={};
 for(let j=0;j<top.length&&uit.length<8;j+=6){
  const l=await Promise.allSettled(top.slice(j,j+6).map(s=>recept(`${BRON}/recepten/${s}/`)));
  for(const{value:r}of l){if(!r||uit.length>7||!/hoofdgerecht/i.test(r.soort)||r.a+r.w>75||r.i.length<4)continue;
   const g=(r.kw.match(/\b(Kip|Gehakt|Rundvlees|Varkensvlees|Vis|Pasta|Salade|Soep)\b/i)||['overig'])[0].toLowerCase();if(g!=='overig'&&(tel[g]=(tel[g]||0)+1)>2)continue;uit.push(r)}}
 if(!uit.length)throw new Fout('bron',502);return uit}

async function lid(req){const t=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!t)return false;
 const r=await fetch(CFG.supabaseUrl+'/rest/v1/household_members?select=household_id&limit=1',{headers:{apikey:CFG.supabaseAnonKey,authorization:'Bearer '+t}});
 return r.ok&&(await r.json()).length>0}

module.exports=async(req,res)=>{
 const stuur=(code,x)=>{res.statusCode=code;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','private, no-store');res.end(JSON.stringify(x))};
 try{
  if(req.method!=='GET')return stuur(405,{fout:'methode'});
  if(!await lid(req))return stuur(401,{fout:'login'});
  const q=new URL(req.url,'http://x').searchParams;
  if(q.get('lijst')==='2')return stuur(200,await bronnen());
  if(q.has('zoek')){const qs=q.getAll('zoek').map(x=>x.replace(/[^\p{L}\p{N} '-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,60)).filter(Boolean).slice(0,3);if(!qs.length)return stuur(400,{fout:'vraag'});return stuur(200,await zoekSites(qs))}
  if(q.has('lijst'))return stuur(200,{items:await alle()});
  if(q.has('week')){const w=q.get('week'),r=Math.min(20,Math.max(0,parseInt(q.get('ronde'))||0));if(!/^\d{4}-\d\d-\d\d$/.test(w))return stuur(400,{fout:'week'});return stuur(200,{items:await week(w,r)})}
  if(q.has('url'))return stuur(200,{item:await recept(q.get('url'))});
  stuur(400,{fout:'vraag'});
 }catch(e){if(!(e instanceof Fout))console.error(e);stuur(e.status||502,{fout:e instanceof Fout?e.message:'bron'})}};
module.exports.test={stappen,BEREIDING_MAG,zoekSites,receptHtml,beurt,bronnen,regel,recept,week,alle,haal,lid};
