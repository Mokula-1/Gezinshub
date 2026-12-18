// De prijs van een product uit een geplakte link halen (Ons huis), zonder AI en zonder kosten. Alleen voor ingelogde gezinsleden.
//   ?url=https://...   geeft {prijs, naam, winkel} als de pagina haar prijs als gewone productgegevens meegeeft (schema.org of meta-tags).
// Eén pagina per keer, alleen op vraag van wie de link plakt. Weigert een winkel het ophalen, dan omzeilen we dat niet: dan vul je de prijs zelf in.
const {haal,lid}=require('./recepten.js').test;
class Fout extends Error{constructor(code,status){super(code);this.status=status}}

const getal=v=>{if(v==null)return null;if(typeof v==='number')return isFinite(v)&&v>0?v:null;
 let s=String(v).replace(/[^\d.,]/g,'');if(!s)return null;
 // 1.299,00 / 1,299.00 / 1299,00 / 1299.00 / 1299
 if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');
 const n=parseFloat(s);return isFinite(n)&&n>0&&n<100000?Math.round(n*100)/100:null};
const lijst=x=>Array.isArray(x)?x:x==null?[]:[x];

function zoekProduct(o,uit,diep=0){if(!o||typeof o!=='object'||diep>8)return;
 if(Array.isArray(o)){o.forEach(x=>zoekProduct(x,uit,diep+1));return}
 const t=lijst(o['@type']).map(String);
 if(t.includes('Product')||t.includes('ProductGroup')){
  if(!uit.naam&&typeof o.name==='string')uit.naam=o.name;
  for(const of of lijst(o.offers)){const p=getal(of?.price)??getal(of?.lowPrice)??getal(lijst(of?.priceSpecification)[0]?.price);
   if(p&&(!uit.prijs||p<uit.prijs)){uit.prijs=p;uit.munt=of.priceCurrency||lijst(of?.priceSpecification)[0]?.priceCurrency||uit.munt}}}
 if(!uit.prijs&&(t.includes('Offer')||t.includes('AggregateOffer'))){const p=getal(o.price)??getal(o.lowPrice);if(p){uit.prijs=p;uit.munt=o.priceCurrency}}
 for(const k of Object.keys(o))if(k!=='offers'&&o[k]&&typeof o[k]==='object')zoekProduct(o[k],uit,diep+1)}

function prijsUit(html){const uit={};
 for(const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{zoekProduct(JSON.parse(m[1].trim()),uit)}catch(e){}}
 const meta=n=>{const r=new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${n}["'][^>]*>`,'i'),t=html.match(r)?.[0];return t?.match(/content=["']([^"']*)["']/i)?.[1]};
 if(!uit.prijs){const p=getal(meta('product:price:amount'))??getal(meta('og:price:amount'))??getal(meta('price'));if(p){uit.prijs=p;uit.munt=meta('product:price:currency')||meta('og:price:currency')||meta('priceCurrency')}}
 if(!uit.prijs){const m=html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']/i)||html.match(/content=["']([^"']+)["'][^>]*itemprop=["']price["']/i);const p=getal(m?.[1]);if(p)uit.prijs=p}
 if(!uit.naam)uit.naam=meta('og:title')||(html.match(/<title[^>]*>([^<]{2,200})<\/title>/i)||[])[1]||'';
 return uit}

module.exports=async(req,res)=>{
 const stuur=(code,x)=>{res.statusCode=code;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','private, no-store');res.end(JSON.stringify(x))};
 try{
  if(req.method!=='GET')return stuur(405,{fout:'methode'});
  if(!await lid(req))return stuur(401,{fout:'login'});
  const u=new URL(req.url,'http://x').searchParams.get('url')||'';
  if(!/^https:\/\//i.test(u)||u.length>2000)return stuur(400,{fout:'adres'});
  const {url,t}=await haal(u,4e6),r=prijsUit(t),winkel=new URL(url).hostname.replace(/^www\./,'');
  if(!r.prijs)return stuur(200,{prijs:null,winkel,naam:String(r.naam||'').trim().slice(0,120)});
  if(r.munt&&String(r.munt).toUpperCase()!=='EUR')return stuur(200,{prijs:null,winkel,fout:'munt'});
  stuur(200,{prijs:r.prijs,winkel,naam:String(r.naam||'').replace(/\s+/g,' ').trim().slice(0,120)});
 }catch(e){if(!(e instanceof Error&&e.status))console.error(e);stuur(e.status||502,{fout:e.status?e.message:'bron'})}};
module.exports.test={prijsUit,getal};
