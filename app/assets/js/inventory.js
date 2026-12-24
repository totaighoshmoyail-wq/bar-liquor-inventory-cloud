/* ============================================================
   Traffic Gastropub — Module 2: Liquor Inventory (File 2)
   Own master = RAW DATA (group + full item name, from REAL_ITEMS).
   Liquor Room / MR Detail / Received Stock all match Raw Data by name;
   a name missing from Raw Data shows the SAME red signal in all three.
   Reuses bartie globals: norm, tallyItems, calcGrandTotals,
   getEffectiveCocktailMl/StraightMl, modal, toast, route, fmt, esc,
   bls, bsv, $, $$, XLSX, period, VIEWS.
   ============================================================ */

/* ---------------- master + state ---------------- */
const _seedRaw = ((typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN && typeof CANTEEN_RAW!=='undefined') ? CANTEEN_RAW
  : (typeof REAL_ITEMS!=='undefined' ? REAL_ITEMS : [])).map(i=>({item:i.f, group:i.g}));
const _seedRawKeys = new Set(_seedRaw.map(r=>norm(r.item)));   // the seed names as loaded — rawData IS _seedRaw on a pure-seed company, so read this, never the array later (v2.47.0)
let rawData       = bls('rawdata2', _seedRaw);      // [{item, group}]  ← Raw Data master
let receivedStock = bls('recv', []);                // [{date, item, qty, group}]
let mrDetail      = bls('mr',   []);                // [{date, group, item, qty}]
// Traffic's opening/closing seed (v2.42.0, both columns since v2.82.0) = the September-2026 workbook: main-sheet
// OPENING BAL + CLOSING BAL per brand (openBL/closeBL, the TRAFFIC_BAR
// rows that carry `o`) + the Liquor Room sheet's OPENING QTY per item (lrOpen), both from invseed.js. Same shape as CANTEEN_INV.
function _trafficInv(){ const o={};
  if(typeof TRAFFIC_BAR!=='undefined') TRAFFIC_BAR.forEach(x=>{ if(x.o==null&&x.cl==null) return; const k=norm(x.b); const e=(o[k]=o[k]||{});
    if(x.o!=null) e.openBL=x.o;
    if(x.cl!=null) e.closeBL=x.cl; });                 // the September sheet carries both columns (v2.82.0)
  if(typeof TRAFFIC_LR_OPEN!=='undefined')  TRAFFIC_LR_OPEN.forEach(x=>{ if(x.o==null) return; const k=norm(x.f); (o[k]=o[k]||{}).lrOpen=x.o; });
  return o; }
// Canteen's opening/closing seed (v2.73.0) = the September-2026 main sheet (CANTEEN_BAR rows carrying o / cl),
// laid over the older CANTEEN_INV (main-sheet col D + Liquor-Room col C) so nothing the July seed held is lost.
function _canteenInv(){ const o=JSON.parse(JSON.stringify(typeof CANTEEN_INV!=='undefined'?CANTEEN_INV:{}));
  if(typeof CANTEEN_BAR!=='undefined') CANTEEN_BAR.forEach(x=>{ const k=norm(x.b); const e=(o[k]=o[k]||{});
    if(x.o!=null) e.openBL=x.o;                      // the September sheet is newer than CANTEEN_INV (July)
    if(x.cl!=null) e.closeBL=x.cl; });
  return o; }
const _seedInv = (typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN) ? _canteenInv()
  : ((typeof CO_IS_TRAFFIC!=='undefined' && CO_IS_TRAFFIC) ? _trafficInv() : {});
let invData       = bls('inv',  JSON.parse(JSON.stringify(_seedInv)));   // { norm(item): {sizeL, openBL, closeBL, lrOpen, saleOverride} }
// heal: an existing-but-empty store must not mask the company's opening-balance seed
// ...unless the company was deliberately started fresh (Settings -> Start Fresh sets the flag)
if(Object.keys(_seedInv).length && !Object.keys(invData).length && !localStorage.getItem(CO_PREFIX+'fresh')){ invData=JSON.parse(JSON.stringify(_seedInv)); bsv('inv',invData); }
let bevPages      = bls('bevpages', []);            // Beverage Control clone PAGES [{id,name}] — each its own sheet in the nav
const bevStores   = {};                             // lazy-loaded per-clone data stores (storage key inv2_<id>)
// A clone page (#bev_<id>) reads/writes its OWN store; every other page uses the main one.
function bevPageId(){ const h=location.hash.slice(1); return h.indexOf('bev_')===0 ? h.slice(4) : null; }
function activeInv(){ const id=bevPageId(); if(!id) return invData;
  if(!bevStores[id]) bevStores[id]=bls('inv2_'+id, {}); return bevStores[id]; }
function activeInvSave(){ const id=bevPageId(); bsv(id?('inv2_'+id):'inv', activeInv()); }
/* A CLONE PAGE KEEPS ITS OWN PERIOD (v2.99.0). Client: "beverage control er clone page … tar period
   jodi different kori original er theke, tahole seta jano alada na hoi — original a 1/10 → 25/10 &
   clone a 5/10 → 15/10, tai thakbe". It is stored on the page itself (bevPages[].per), so a clone
   that has never been given one simply follows the global period until it is. Everything else — the
   Tally Sheet, the reports, every date box's default — still reads the global `period`; only the
   Beverage Control sheet's own receipt window moves with the page you are on. */
function bevPagePeriod(id){ const p=bevPages.find(x=>x.id===id);
  return (p && p.per && p.per.from && p.per.to) ? p.per : null; }
function activePeriod(){ const id=bevPageId(); return (id && bevPagePeriod(id)) || period; }
function periodIsOwn(){ const id=bevPageId(); return !!(id && bevPagePeriod(id)); }
function setActivePeriod(f, t){
  const id=bevPageId(), cur=activePeriod();
  const np={from:f||cur.from, to:t||cur.to};
  if(id){ const p=bevPages.find(x=>x.id===id); if(p){ p.per=np; bsv('bevpages',bevPages); return np; } }
  period={from:np.from, to:np.to}; bsv('period',period); return np;
}
function periodOwnPill(){
  const id=bevPageId();
  if(!id) return bevPages.length ? `<span class="pill gray" title="Each clone page keeps its own period — set one there and it stays there. This one is the company's period, which the Tally Sheet and the reports read too.">main period</span>` : '';
  return periodIsOwn()
    ? `<span class="pill am" title="This clone page has a period of its own. The main Beverage Control page and the other clones are not moved by it.">this page only</span>
       <button class="btn btn-ghost btn-sm" onclick="clearPagePeriod()" title="Drop this page's own period and follow the company's period again">✕</button>`
    : `<span class="pill gray" title="This clone has no period of its own yet, so it follows the company's. Change the dates here and it keeps them.">following the main period</span>`;
}
function clearPagePeriod(){
  const id=bevPageId(); if(!id) return;
  const p=bevPages.find(x=>x.id===id); if(!p) return;
  delete p.per; bsv('bevpages',bevPages); _fiVer++; invalidateCalcCache(); route();
  toast('Back on the main period', period.from+' → '+period.to,'ok');
}

/* ---------------- master matching ---------------- */
let _rawIdx=null, _rawIdxVer=0;
function rebuildRawIdx(){ _rawIdx=new Map(); rawData.forEach(r=>_rawIdx.set(norm(r.item), r)); _rawIdxVer++; }
rebuildRawIdx();
// EXACT Item Master lookup (norm-equal only) — findRaw() below also has a contains-fallback, which is
// right for matching receipts but wrong when deciding whether a BEVCO name is a NEW item (v2.33.0)
function findRawExact(name){ if(!_rawIdx) rebuildRawIdx(); return _rawIdx.get(norm(name))||null; }
function findRaw(name){ if(!_rawIdx) rebuildRawIdx(); const n=norm(name); if(_rawIdx.has(n)) return _rawIdx.get(n);
  // fallback: contains match (handles minor naming differences)
  return rawData.find(r=>{ const rn=norm(r.item); return rn.includes(n)||(n.length>5&&n.includes(rn)); }) || null; }
function inRaw(name){ return !!findRaw(name); }
function redBadge(){ return '<span class="pill red" title="This name is not in Item Master — add it to Item Master to match"><span class="dotpulse"></span> not in Item Master</span>'; }
function rawGroups(){ return [...new Set(rawData.map(r=>r.group))].sort((a,b)=>a.localeCompare(b)); }
function rawNamesDatalist(){ return `<datalist id="rawItems">${rawData.map(r=>`<option value="${esc(r.item)}">`).join('')}</datalist>`; }
function groupRaw(filterFn){
  const g={}; rawData.forEach(r=>{ if(filterFn&&!filterFn(r)) return; (g[r.group]=g[r.group]||[]).push(r); });
  return Object.keys(g).sort().map(k=>({group:k, items:g[k]}));
}
function saveRaw(){ bsv('rawdata2',rawData); rebuildRawIdx(); }

/* Column B — short brand code (matches the Bar Tie file). Seeded from File 2 main sheet, editable. */
const _brandMap={}; ((typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN && typeof CANTEEN_BRAND!=='undefined') ? CANTEEN_BRAND
  : (typeof REAL_BRAND!=='undefined'?REAL_BRAND:[])).forEach(p=>{ _brandMap[norm(p.f)]=p.b; });
function brandOf(itemName){ const iv=invGet(itemName); if(iv.brand!=null&&iv.brand!=='') return iv.brand; return _brandMap[norm(itemName)]||''; }

/* ---- File-2 inventory map: Tally brand (col B) -> Raw Data full receive name (col A) + bottle size (L).
   This is what makes Bar Inventory's RECEIPT match MR Detail / Received Stock / Liquor Room,
   which all carry the A full name (e.g. "BLENDERS PRIDE WHISKY 750 ML"). Mirrors the Excel:
   RECEIPT = SUMIFS('MR DETAIL'!Qty, 'MR DETAIL'!Item, <A name>, within period).  */
const _invMapIdx=new Map();
((typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN && typeof CANTEEN_INVMAP!=='undefined') ? CANTEEN_INVMAP
  : (typeof INV_MAP!=='undefined'?INV_MAP:[])).forEach(m=>{ const k=norm(m.b);
  if(k && !_invMapIdx.has(k)) _invMapIdx.set(k,m);
  if(m.raw){ const rk=norm(m.raw); if(!_invMapIdx.has(rk)) _invMapIdx.set(rk,m); } });
function invMapFor(name){ return _invMapIdx.get(norm(name))||null; }
// Raw Data full name (Excel col A) used to track receipts for a Bar Inventory item.
// Priority: per-item manual override → seeded INV_MAP → '' (caller falls back to a contains-match).
function rawNameFor(name){ const o=invGet(name).rawName; if(o!=null&&o!=='') return o; const m=invMapFor(name); return m&&m.raw?m.raw:''; }

/* ---------------- helpers ---------------- */
function invGet(name){ return activeInv()[norm(name)] || {}; }
function invSet(name,key,val){ const k=norm(name); const st=activeInv(); (st[k]=st[k]||{})[key]=val; activeInvSave(); }
function invSetRaw(idx,key,val){ const r=rawData[idx]; if(r) invSet(r.item,key,val); }
// evaluate a sum expression like "12+12" -> 24 (safe: digits + . + - * / ( ) only); plain numbers pass through
function evalNum(str){ const s=String(str==null?'':str).trim(); if(s==='') return ''; if(/^[\d.]+$/.test(s)) return s;
  if(/^[\d.+\-*/() ]+$/.test(s)){ try{ const v=Function('"use strict";return ('+s+')')(); return (typeof v==='number'&&isFinite(v))?v:s; }catch(e){ return s; } } return s; }
function invSetNum(idx,key,raw){ const r=rawData[idx]; if(r) invSet(r.item,key,evalNum(raw)); }
// Tally-master versions (Bar Inventory uses tallyItems so names/categories match Tally)
function invSetT(idx,key,val){ const t=tallyItems[idx]; if(t) invSet(t.name,key,val); }
function invSetTNum(idx,key,raw){ const t=tallyItems[idx]; if(t) invSet(t.name,key,evalNum(raw)); }
// Bar Inventory size is shown/edited in ml but stored in litres (sizeL) so the bottle.loose math stays intact.
function invSetSizeMl(idx,raw){ const t=tallyItems[idx]; if(!t) return; const v=evalNum(raw); invSet(t.name,'sizeL', v===''?'':(fnum(v)/1000)); }
const INV_PCS_CATS=['BEER','ALCOPOPS','BEVERAGE & CIGARETTE'];
function invUnit(cat){ return INV_PCS_CATS.includes(cat)?'pcs':'ml'; }
function fnum(v){ return (v===''||v==null||isNaN(+v))?0:+v; }
function deriveSizeL(name){ const m=(name||'').match(/(\d{2,5})\s*ML/i); if(m) return (+m[1])/1000; if(/\bL\b|LITRE/i.test(name||'')) return 1; return 0.75; }
function sizeOf(name){ const v=invGet(name).sizeL; if(v!=null&&v!=='') return +v;
  const m=invMapFor(name); if(m&&m.sizeL) return +m.sizeL;   // seeded bottle size from File-2 sheet (col C)
  return deriveSizeL(name); }
// bottle.loose → litres. KEGS (size ≥ 5 L, i.e. Draught Beer) are the Excel's exception: its draught rows read
// `G = D + E×50000 − F` — opening/closing typed in ML, only the receipt in kegs — so a keg value is ml, not
// bottle.loose (the bottle formula would turn "13000" into 13000 kegs). Matched here since v2.42.0.
function toLitres(x,sizeL){ x=+x||0; if(sizeL>=5) return x/1000; const b=Math.trunc(x); return b*sizeL+(x-b); }
function excelDate(v){
  if(v==null||v==='') return '';
  if(typeof v==='number'&&v>20000){ const d=new Date(Math.round((v-25569)*86400000)); return d.toISOString().slice(0,10); }
  if(v instanceof Date) return v.toISOString().slice(0,10);
  const s=String(v).trim(); const m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if(m){ let y=m[3]; if(y.length===2) y='20'+y; return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`; }
  return s;
}
// aggregation by item name (Excel "*name*" contains-match)
/* ---- the three per-item lookups, memoised (v2.68.0) --------------------------------
   receivedForItem / issuedForItem / receiptExact each walked the WHOLE purchase or issue list
   and called norm() twice per entry — for every row on the page. Measured on a client-sized
   month (298 items · 330 brands · 150 purchases · 220 issues): lrTotals() alone 112 ms, the
   Liquor Room 421 ms and the dashboard 397 ms to build, which is the lag they feel on every
   click and every keystroke. The names are grouped ONCE per change and each item's answer is
   remembered, so the arithmetic is identical and the work happens once instead of 600 times.
   The cache is dropped by invalidateCalcCache(), which bsv() already calls on every save. */
var _fiVer=0, _fiFp='', _fiRecv=null, _fiIss=null, _fiExact=null, _fiMemoR=null, _fiMemoI=null;
/* The day the Liquor Room's month was closed (v2.84.0). Everything dated before it is already
   inside the opening that count produced, so Received / Issued skip it. Blank = every date. */
function lrFrom(){ try{ return String(bls('lrfrom','')||''); }catch(e){ return ''; } }
function _fiFingerprint(){ const P=(typeof activePeriod==='function')?activePeriod():period;   // v2.99.0: the page's own window is part of the key
  return _fiVer+'|'+receivedStock.length+'|'+mrDetail.length+'|'+(bevPageId()||'')+'|'+(P.from||'')+'|'+(P.to||'')+'|'+lrFrom(); }
function _fiEnsure(){
  const fp=_fiFingerprint(); if(_fiRecv && fp===_fiFp) return;
  _fiFp=fp; _fiMemoR=Object.create(null); _fiMemoI=Object.create(null);
  const lf=lrFrom();                                   // the month-close floor (v2.84.0)
  const group=list=>{ const m=Object.create(null);
    for(let i=0;i<list.length;i++){ const r=list[i];
      if(lf && String(r.date||'')<lf) continue;        // already inside the opening that count produced
      const k=norm(r.item); m[k]=(m[k]||0)+fnum(r.qty); } return m; };
  _fiRecv=group(receivedStock); _fiIss=group(mrDetail);
  _fiExact=Object.create(null); const _P=activePeriod(), f=_P.from, t=_P.to;
  for(let i=0;i<mrDetail.length;i++){ const r=mrDetail[i], d=r.date||'';
    if((f&&d<f)||(t&&d>t)) continue; const k=norm(r.item); _fiExact[k]=(_fiExact[k]||0)+fnum(r.qty); }
}
function _fiSum(src, memo, name){                     // Σ of every entry name that contains, or is contained by, this one
  const n=norm(name); const v=memo[n]; if(v!==undefined) return v;
  let t=0; for(const k in src){ if(k.indexOf(n)>=0 || n.indexOf(k)>=0) t+=src[k]; }
  return (memo[n]=t);
}
function receivedForItem(name){ _fiEnsure(); return _fiSum(_fiRecv, _fiMemoR, name); }
function issuedForItem(name){ _fiEnsure(); return _fiSum(_fiIss, _fiMemoI, name); }
/* Liquor-Room totals in one place — bottles, ml and ₹ for Opening / Received / Issued / Closing.
   Same per-item formula the Liquor Room page uses (Opening + Received − Issued = Closing);
   ml = bottles × bottle size, ₹ = bottles × landing rate. Display only — no calculation changed. */
function lrTotals(){
  const t={n:0, op:0,rv:0,is:0,cl:0, opV:0,rvV:0,isV:0,clV:0, opMl:0,rvMl:0,isMl:0,clMl:0};
  rawData.forEach(r=>{
    const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is;
    if(!op && !rv && !is && !cl) return;
    const m=landOf(r.item), ml=(sizeOf(r.item)||0)*1000;
    t.n++; t.op+=op; t.rv+=rv; t.is+=is; t.cl+=cl;
    t.opV+=op*m; t.rvV+=rv*m; t.isV+=is*m; t.clV+=cl*m;
    t.opMl+=op*ml; t.rvMl+=rv*ml; t.isMl+=is*ml; t.clMl+=cl*ml;
  });
  return t;
}
/* Who receives an issued item? (v2.73.0 — the client: "receiving o match koro issue sheet er sange")
   A bottle must land on exactly ONE Beverage Control row, or the sheet's Receipt can never equal the
   period's Bar Stock Issue. The owner of an item name is the brand whose RECEIVE NAME is that item
   (the Excel's own col-A link); for a name nobody claims exactly, the brand whose own name
   contains-matches it — the Excel's SUMIFS("*"&B&"*") — and, when several would, the most specific
   (longest) of them, never all of them. Built once per tally / item-list / save. */
var _rcOwn=null, _rcOwnKey='';
function _receiptOwner(){
  const key=_fiVer+'|'+tallyItems.length+'|'+rawData.length+'|'+mrDetail.length;
  if(_rcOwn && _rcOwnKey===key) return _rcOwn;
  const own=Object.create(null), loose=[];
  tallyItems.forEach(t=>{ const rn=rawNameFor(t.name); const nb=norm(t.name);
    if(rn){ const k=norm(rn); if(!own[k]) own[k]=nb; }          // two brands on one receive name: the first wins
    else if(nb) loose.push(nb); });
  const names=Object.create(null);
  mrDetail.forEach(r=>{ names[norm(r.item)]=1; });
  rawData.forEach(r=>{ names[norm(r.item)]=1; });
  Object.keys(names).forEach(k=>{ if(!k || own[k]) return;
    let best=''; for(let x=0;x<loose.length;x++){ const nb=loose[x];
      if(k.indexOf(nb)<0 && nb.indexOf(k)<0) continue;
      if(nb.length>best.length) best=nb; }
    if(best) own[k]=best; });
  _rcOwnKey=key; return (_rcOwn=own);
}
function receiptInPeriod(name){ const _P=activePeriod(), nb=norm(name), f=_P.from, t=_P.to, own=_receiptOwner();
  return mrDetail.reduce((a,r)=>{ if(own[norm(r.item)]!==nb) return a;
    const d=r.date||''; return a+(((!f||d>=f)&&(!t||d<=t))?fnum(r.qty):0); },0); }
// Excel-faithful receipt: EXACT name match on the Raw Data full name within the period (SUMIFS on col A).
function receiptExact(rawName){ if(!rawName) return 0; _fiEnsure(); return _fiExact[norm(rawName)]||0; }   // the period's issues, grouped once (v2.68.0)
// best-effort SALE link to a bar-tie brand (from the Linking engine)
function brandSaleList(){ const {cmlMap,smlMap}=calcGrandTotals();
  return tallyItems.map(t=>({n:norm(t.name), ml:getEffectiveCocktailMl(t,cmlMap)+getEffectiveStraightMl(t,smlMap)})).filter(x=>x.ml>0); }
// match by column-B brand code against the Bar Tie brands
function saleForItem(brandName, bsl){ if(!brandName) return 0; const n=norm(brandName); let best=null;
  bsl.forEach(b=>{ if(b.n.length>=4 && (n.includes(b.n)||b.n.includes(n))){ if(!best||b.n.length>best.n.length) best=b; } });
  return best?best.ml:0; }
// names used in received/MR that are NOT in Raw Data (the red items)
function unmatchedNames(){ const set=new Map();
  receivedStock.concat(mrDetail).forEach(r=>{ if(r.item && !inRaw(r.item)) set.set(norm(r.item), r.item); });
  return [...set.values()]; }

let iq={ rd:'', bi:'', lr:'', rv:'' };
function isearch(kind,val){ iq[kind]=val; routeQuiet(); const i=$('#searchBox'); if(i){ i.focus(); try{ i.setSelectionRange(val.length,val.length); }catch(e){} } }
// Bar Inventory filters (UI state only, not persisted)
let biCat='', biConsF='all', biVarF='all', biSaleF='all', biFind='';
function setBiCat(c){ biCat=(biCat===c?'':c); route(); }
function setBiConsF(v){ biConsF=v; route(); }
function setBiVarF(v){ biVarF=v; route(); }
function setBiSaleF(v){ biSaleF=v; route(); }
function biClearFilters(){ biConsF='all'; biVarF='all'; biSaleF='all'; biCat=''; route(); toast('Filters cleared','Showing every active item','ok'); }
function passSign(val,f){ return f==='plus'?val>0 : f==='minus'?val<0 : true; }

/* ============================================================
   1) RAW DATA — master (group-wise) · item + group + size (no peg)
   ============================================================ */
let rdPriceF='all';   // Item Master price filter: all · blank · set (v2.36.0)
/* ---- ONE set of category names, everywhere (v2.115.0) ----
   Client: "item master a giya sob item catagory gulo changes gulo koro sudu ai rokom koro,
   whisky, gin rum, beer, draught beer" and then, asked which of the two columns they meant:
   "sob jaigai tai catagory changes hobe". So: both.
   Two columns carried two vocabularies — the Item Master's GROUP ("IMFL WHISKY 750 ML",
   "OS GIN &LIQ 700 ML", 37 of them on Traffic) and Beverage Control's CATEGORY (19 workbook
   names on Canteen: BLENDED WHISKY · SINGLE MALT WHISKY · WHITE WINE · LAB …). Both now read
   the app's own twelve, so one list of names is in force on every page.
   MEASURED BEFORE BUILDING: all 23 distinct category names and all 37 groups land cleanly
   (nothing unmapped once BREEEZER's misspelling was allowed for), and on BOTH seeds not one
   brand changes what it is COUNTED in. Their own store is not the seed, so catTidyPlan() works
   that out LIVE and the dialog names every unit change before anything is touched.
   The order of these rules is load-bearing and is the order that was measured: DRAUGHT before
   BEER, WINE before WHISKY (SPARKLING WHITE WINE), BEER before WHISKY (MALT). */
const CAT_TIDY=[
  [/DRAUGHT|DRAFT/,                                        'DRAUGHT BEER'],
  [/CIGARETTE|BEVERAGE|SOFT|WATER|COKE|TONIC|ENERGY|JUICE|SODA|GINGER ALE/, 'BEVERAGE & CIGARETTE'],
  [/ALCOPOP|BRE+ZER|\bLAB\b/,                              'ALCOPOPS'],
  [/WHISKY|WHISKEY|BOURBON|SCOTCH/,                        'WHISKY'],
  [/BEER|LAGER|PILSNER|\bALE\b|STOUT|CIDER/,               'BEER'],
  [/WINE|CHAMPAGNE|SPARKLING|PROSECCO|SANGRIA|VERMOUTH/,   'WINE'],
  [/WHISK|MALT|\bRYE\b/,                                   'WHISKY'],
  [/VODKA/,                                                'VODKA'],
  [/TEQUILA|MEZCAL/,                                       'TEQUILA'],
  [/BRANDY|COGNAC|ARMAGNAC/,                               'BRANDY'],
  [/RUM\b|\bRUM/,                                          'RUM'],
  [/LIQUEUR|\bLIQ\b/,                                      'LIQUEUR'],
  [/\bGIN\b|GIN\b/,                                        'GIN']
];
function catSimplify(s){ const u=String(s||'').toUpperCase();
  for(let i=0;i<CAT_TIDY.length;i++) if(CAT_TIDY[i][0].test(u)) return CAT_TIDY[i][1];
  return ''; }
/* A COMBINED SHELF IS DECIDED PER ITEM (v2.116.0). A group whose name joins two DIFFERENT kinds
   with & or / — "OS GIN &LIQ 750 ML" — is not one category: on Traffic those five groups hold 53
   items, and taking the group's word for it filed 12 real gins and 10 tequilas under LIQUEUR,
   leaving GIN with 8 of the 25 bottles that belong to it. There the ITEM's own name decides and
   the group is only the fallback (APEROL, BAILEYS, CAMPARI, JAGERMEISTER say nothing, so they stay
   LIQUEUR, which is right). EVERYWHERE ELSE THE GROUP STILL WINS, and that is not timidity: an
   item name is not always the better word — "KINGFISHER ULTRA GOLD BEER - 30000 ML" sits in
   DRAUGHT BEER 30 and IS a keg, and BEER is counted in pieces while DRAUGHT BEER is counted in ml.
   "BRANDY / COGNAC" and "BOURBON / TENNESSEE WHISKY" name ONE kind twice, so they are not mixed
   and nothing about them changes. */
function catParts(s){ return [...new Set(String(s||'').split(/[&\/]+/).map(x=>catSimplify(x)).filter(Boolean))]; }
function catIsMixed(s){ return catParts(s).length>1; }
function catPick(own, group){
  if(catIsMixed(group)){ const o=catSimplify(own); if(o) return o; }
  return catSimplify(group)||catSimplify(own); }
/* every change this would make, counted on the LIVE data before anything is written */
function catTidyPlan(){
  const cats={}, grps={}, units=[], unmapped=[];
  tallyItems.forEach(t=>{ const from=String(t.category||'').trim(), to=catPick(t.name, from);
    if(!to){ if(from) unmapped.push('category '+from); return; }
    // A RENAME MUST NOT MOVE A FIGURE (v2.116.0, now that this runs by itself). Ask tallyUnit
    // ITSELF, with the category set to where it is going — do not model the unit a second time. A
    // first version compared catIsPcs(from) with catIsPcs(to) and treated only the exact strings
    // 'pcs'/'ml' as the brand's own word, while tallyUnit counts ANY non-'ml' unit as pieces; the
    // plan then promised "not one brand changes" while some did (caught by the harness).
    // WHERE THE UNIT WOULD CHANGE, THE BRAND IS HELD BACK and keeps its present category. Writing
    // the old unit onto the brand instead CANNOT work and the harness proved it: tallyUnit is a
    // UNION by design (v2.97.0) — "u && u!=='ml'" — so an explicit 'ml' never beats a pcs category
    // and setBrandUnit answers 'locked'. Moving LAB→ALCOPOPS therefore MUST count those bottles in
    // pieces. That is very likely the right arithmetic (v2.92.0 found breezers counted in ml), but
    // it is a different act from renaming, so it is listed and offered, never done unasked.
    const cf=tallyUnit(t), keep=t.category; t.category=to; const ct=tallyUnit(t); t.category=keep;
    if(cf!==ct){ units.push({name:t.name, from:from, to:to, cf:cf, ct:ct}); return; }
    if(to!==from){ const k=from+'\u0000'+to; (cats[k]=cats[k]||{from:from||'(blank)',to:to,n:0}).n++; } });
  rawData.forEach(r=>{ const from=String(r.group||'').trim(), to=catPick(r.item, from);
    if(!to){ if(from) unmapped.push('group '+from); return; }
    if(to!==from){ const k=from+'\u0000'+to; (grps[k]=grps[k]||{from:from||'(blank)',to:to,n:0}).n++; } });
  // an item whose bottle size lives ONLY in the group name — the matcher reads it, so it is
  // written onto the item itself before the group loses its "750 ML"
  const sizeOnly=rawData.filter(r=>!bevSize(r.item) && bevSize(r.group)).map(r=>({item:r.item, ml:bevSize(r.group)}));
  const srt=o=>Object.keys(o).map(k=>o[k]).sort((a,b)=>b.n-a.n);
  const C=srt(cats), G=srt(grps);
  const held=new Set(units.map(u=>norm(u.name)));              // a held brand keeps the name it has
  return {cats:C, grps:G, units:units, held:held, sizeOnly:sizeOnly, unmapped:[...new Set(unmapped)],
          nCat:C.reduce((a,x)=>a+x.n,0), nGrp:G.reduce((a,x)=>a+x.n,0),
          names:[...new Set(tallyItems.map(t=>held.has(norm(t.name))?t.category:(catPick(t.name,t.category)||t.category)).filter(Boolean))].length,
          grpNames:[...new Set(rawData.map(r=>catPick(r.item,r.group)||r.group).filter(Boolean))].length,
          wasGrp:[...new Set(rawData.map(r=>String(r.group||'').trim()).filter(Boolean))].length,
          mixed:[...new Set(rawData.map(r=>String(r.group||'').trim()).concat(tallyItems.map(t=>String(t.category||'').trim())).filter(g=>g&&catIsMixed(g)))]};
}
function catTidyRows(list){
  return list.map(x=>`<tr><td>${esc(x.from)}</td><td style="color:var(--gold)">→ ${esc(x.to)}</td><td class="num">${fmt(x.n)}</td></tr>`).join('');
}
function catTidyModal(){
  const P=catTidyPlan();
  if(!P.nCat && !P.nGrp && !P.unmapped.length)
    return modal('🏷 Category names', `<div class="bevxl"><p>Every category and every Item Master group already reads one of the twelve names — there is nothing to tidy.</p>
      <p class="muted" style="font-size:12px">${CATEGORIES.map(esc).join(' · ')}</p></div>`,
      `<button class="btn" onclick="closeModal()">Close</button>`);
  const warn = P.units.length
    ? `<p style="color:var(--green);font-size:12px">✔ <strong>Not one figure moves.</strong> ${fmt(P.units.length)} brand${P.units.length===1?'':'s'} would change from ${esc([...new Set(P.units.map(u=>u.cf))].join(' / '))} to ${esc([...new Set(P.units.map(u=>u.ct))].join(' / '))} — ${esc(P.units.slice(0,6).map(u=>u.name).join(' · '))}${P.units.length>6?' …':''} — so ${P.units.length===1?'it is':'they are'} <strong>left exactly where ${P.units.length===1?'it is':'they are'}</strong>: a rename must not change Consumption and Variance. A <strong>🍺 ${fmt(P.units.length)} held back</strong> button then sits here to move ${P.units.length===1?'it':'them'} on purpose.</p>`
    : `<p style="color:var(--green);font-size:12px">✔ <strong>Not one brand changes what it is counted in</strong> — every ml stays ml and every pcs stays pcs, so no figure on Beverage Control moves.</p>`;
  confirmAsk(
    `<div class="bevxl"><div class="k k3">`
     +`<div class="c"><div class="l">Brands re-filed</div><div class="v">${fmt(P.nCat)}</div><div class="s">Tally Sheet · Beverage Control</div></div>`
     +`<div class="c"><div class="l">Item Master rows</div><div class="v">${fmt(P.nGrp)}</div><div class="s">regrouped · Liquor Room too</div></div>`
     +`<div class="c"><div class="l">Names in use after</div><div class="v">${fmt(P.names)}</div><div class="s">of the twelve</div></div>`
     +`</div>`
     +`<p><strong>One set of names everywhere</strong> — the Item Master's group column and Beverage Control's category become the same twelve: <span class="muted">${CATEGORIES.map(esc).join(' · ')}</span></p>`
     +warn
     +(P.sizeOnly.length?`<p class="muted" style="font-size:12px">${fmt(P.sizeOnly.length)} item${P.sizeOnly.length===1?' takes its':'s take their'} bottle size from the group name (it has none of its own). The size is written onto the item first, so nothing is lost.</p>`:'')
     +(P.unmapped.length?`<p class="muted" style="font-size:12px">Left exactly as ${P.unmapped.length===1?'it is':'they are'} — nothing fits: ${esc(P.unmapped.slice(0,6).join(' · '))}</p>`:'')
     +`<p class="muted" style="font-size:12px">Not touched: every item and brand <strong>name</strong>, your purchases and issues, openings, closings, landing rates, receive names, aliases and cocktails. Only these two name columns change.</p>`
     +`<p style="color:var(--green);font-size:12px">↩ <strong>Put the old names back</strong> appears on the Item Master afterwards, so this can be undone.</p>`
     +`<div class="table-wrap" style="max-height:200px;overflow:auto;margin-top:6px"><table class="tbl"><thead><tr><th>Now</th><th>Becomes</th><th class="num">Items</th></tr></thead><tbody>`
     +(P.cats.length?`<tr class="grp-row"><td colspan="3">Beverage Control · category</td></tr>`+catTidyRows(P.cats):'')
     +(P.grps.length?`<tr class="grp-row"><td colspan="3">Item Master · group</td></tr>`+catTidyRows(P.grps):'')
     +`</tbody></table></div></div>`,
    catTidyDo, {title:'🏷 Tidy the category names', ok:'🏷 Tidy '+fmt(P.nCat+P.nGrp)+' row'+((P.nCat+P.nGrp)===1?'':'s')});
}
function catTidyDo(auto){
  const P=catTidyPlan();
  // the OLDEST backup wins: a second pass must not bury the state ↩ would return to
  const had=bls('catbak',''); if(!(had&&had.tally))
    bsv('catbak', {t:new Date().toISOString(), nCat:P.nCat, nGrp:P.nGrp,
      tally:tallyItems.map(t=>({name:t.name, category:t.category||'', unit:t.unit||''})),
      raw:rawData.map(r=>({item:r.item, group:r.group||''})),
      sizes:P.sizeOnly.map(s=>({item:s.item, had:(invData[norm(s.item)]||{}).sizeL}))});
  P.sizeOnly.forEach(s=>{ const k=norm(s.item), iv=invData[k]||(invData[k]={});
    if(iv.sizeL==null||iv.sizeL==='') iv.sizeL=Math.round(s.ml)/1000; });
  // a brand whose unit the move would change is left exactly where it is — see catTidyPlan
  tallyItems.forEach(t=>{ if(P.held.has(norm(t.name))) return;
    const to=catPick(t.name, t.category); if(to) t.category=to; });
  rawData.forEach(r=>{ const to=catPick(r.item, r.group); if(to) r.group=to; });
  bsv('tally',tallyItems); saveRaw(); bsv('inv',invData);
  try{ rebuildRawIdx(); }catch(e){} try{ rebuildIndexes(); }catch(e){} try{ invalidateCalcCache(); }catch(e){}
  try{ _bevIdxKey=''; }catch(e){}
  if(auto){ try{ if(document.readyState!=='loading') route(); }catch(e){} return P; }
  closeModal(); route();
  toast('Tidied', fmt(P.nCat)+' brand'+(P.nCat===1?'':'s')+' re-filed · '+fmt(P.nGrp)+' Item Master row'+(P.nGrp===1?'':'s')+' regrouped — ↩ Put the old names back is on this page','ok');
  return P;
}
/* ---- it runs ITSELF, once per device (v2.116.0) ----
   The client asked for these names three times in three wordings: the v2.115.0 ask, then "sob
   jaigai tai catagory changes hobe", then — with a screenshot of the Purchase page's group ledger
   still reading IMFL BEER 330 ML · OS WHISKY 750 ML · OSBI WHISKY 750 ML · BREEEZER 275 ML —
   "ato catagory raho na sudhu rakho whisky, gin, beer, draught beer, vodka, rum, baki OS, IMFL ai
   sob ja ache remove kro". A button they have to go and find is not an answer to a thing asked
   three times, so the tidy does itself once, in the shape invSeedCatchUp already uses: catbak is
   written first, it opens its own report, and ↩ Put the old names back is on the Item Master
   afterwards. It moves NO figure — every unit that would have changed is pinned onto its brand.
   It is gated by _rawCatchDue()/_rawCatchRun() along with the other load-time passes, so a device
   that has been away does not migrate its stale copy over what the other one typed (v2.51.0). */
const CAT_TIDY_V=1;
function catTidyDue(){ try{ return localStorage.getItem(CO_PREFIX+'cattidyv')!==String(CAT_TIDY_V); }catch(e){ return false; } }
function catTidyAuto(){
  if(!catTidyDue()) return null;
  let P=null; try{ P=catTidyPlan(); }catch(e){ return null; }
  try{ bsv('cattidyv', CAT_TIDY_V); }catch(e){}            // marked even when there is nothing to do, so it is asked once
  if(!P || (!P.nCat && !P.nGrp)) return null;
  try{ return catTidyDo(true); }catch(e){ return null; }
}
function catTidyReport(P){
  if(!P) return;
  modal('🏷 One set of category names', `<div class="bevxl"><div class="k k3">`
    +`<div class="c"><div class="l">Brands re-filed</div><div class="v">${fmt(P.nCat)}</div><div class="s">Tally Sheet · Beverage Control</div></div>`
    +`<div class="c"><div class="l">Item Master rows</div><div class="v">${fmt(P.nGrp)}</div><div class="s">regrouped · Liquor Room too</div></div>`
    +`<div class="c"><div class="l">Names in use</div><div class="v">${fmt(P.grpNames)}</div><div class="s">of the twelve · was ${fmt(P.wasGrp||0)}</div></div>`
    +`</div>`
    +`<p>You asked for one set of category names, so the old ones — <span class="muted">IMFL WHISKY 750 ML · OS GIN &amp;LIQ 700 ML · BREEEZER 275 ML …</span> — have been replaced by the app's twelve, on the Item Master's group column <strong>and</strong> on Beverage Control's category. Every page now reads the same names.</p>`
    +`<p style="color:var(--green);font-size:12px">✔ <strong>Not one figure moved.</strong> Your items and brands keep their names, and your purchases and issues, openings, closings, landing rates, receive names, aliases and cocktails are all untouched.</p>`
    +(P.units.length?`<p style="color:var(--amber);font-size:12px">🍺 <strong>${fmt(P.units.length)} brand${P.units.length===1?' was':'s were'} left alone</strong> — ${esc(P.units.slice(0,6).map(u=>u.name).join(' · '))}${P.units.length>6?' …':''}. Moving ${P.units.length===1?'it':'them'} out of ${esc([...new Set(P.units.map(u=>u.from||'(blank)'))].join(' · '))} would count ${P.units.length===1?'it':'them'} in ${esc([...new Set(P.units.map(u=>u.ct))].join(' / '))} instead of ${esc([...new Set(P.units.map(u=>u.cf))].join(' / '))}, which changes Consumption and Variance — your call, on the <strong>🍺 ${fmt(P.units.length)} held back</strong> button on the Item Master.</p>`:'')
    +(P.mixed&&P.mixed.length?`<p class="muted" style="font-size:12px">${fmt(P.mixed.length)} group${P.mixed.length===1?'':'s'} held more than one kind (${esc(P.mixed.slice(0,3).join(' · '))}${P.mixed.length>3?' …':''}), so each bottle in ${P.mixed.length===1?'it':'them'} went by its own name — the gins to GIN, the tequilas to TEQUILA, the rest to LIQUEUR.</p>`:'')
    +`<div class="table-wrap" style="max-height:220px;overflow:auto;margin-top:6px"><table class="tbl"><thead><tr><th>Was</th><th>Now</th><th class="num">Items</th></tr></thead><tbody>`
    +(P.cats.length?`<tr class="grp-row"><td colspan="3">Beverage Control · category</td></tr>`+catTidyRows(P.cats):'')
    +(P.grps.length?`<tr class="grp-row"><td colspan="3">Item Master · group</td></tr>`+catTidyRows(P.grps):'')
    +`</tbody></table></div></div>`,
    `<button class="btn" style="border-color:var(--green);color:var(--green)" onclick="catTidyUndo()">↩ Put the old names back</button><button class="btn btn-gold" onclick="closeModal()">Good</button>`);
}
function catTidyUndo(){
  const bak=bls('catbak',''); if(!bak||!bak.tally) return toast('Nothing to put back','','err');
  const cm={}; bak.tally.forEach(x=>cm[norm(x.name)]=x);
  tallyItems.forEach(t=>{ const x=cm[norm(t.name)]; if(!x) return;
    t.category=x.category; if(x.unit) t.unit=x.unit; else delete t.unit; });
  const gm={}; (bak.raw||[]).forEach(x=>gm[norm(x.item)]=x.group);
  rawData.forEach(r=>{ const g=gm[norm(r.item)]; if(g!=null) r.group=g; });
  (bak.sizes||[]).forEach(x=>{ const iv=invData[norm(x.item)]; if(!iv) return;
    if(x.had==null||x.had==='') delete iv.sizeL; else iv.sizeL=x.had; });
  bsv('tally',tallyItems); saveRaw(); bsv('inv',invData); bsv('catbak','');
  try{ rebuildRawIdx(); }catch(e){} try{ rebuildIndexes(); }catch(e){} try{ invalidateCalcCache(); }catch(e){}
  try{ _bevIdxKey=''; }catch(e){}
  closeModal(); route(); toast('Put back','Every category and group name is as it was','ok');
}
/* ---- the brands the tidy HELD BACK ----
   Moving these really does change Consumption and Variance (a breezer counted in ml becomes a
   breezer counted in pieces), so the tidy never does it on its own — it is offered here, with the
   consequence in the question. The category keeps its name; only the counting changes. */
function catTidyHeldModal(){
  const U=catTidyPlan().units;
  if(!U.length) return toast('Nothing is held back','Every brand already reads one of the twelve','ok');
  const names=[...new Set(U.map(u=>u.from||'(blank)'))].join(' · ');
  confirmAsk(`<div class="bevxl">`
    +`<p><strong>${fmt(U.length)} brand${U.length===1?'':'s'}</strong> ${U.length===1?'is':'are'} still filed under <strong>${esc(names)}</strong>. The tidy left ${U.length===1?'it':'them'} alone because moving ${U.length===1?'it':'them'} changes what ${U.length===1?'it is':'they are'} <strong>counted in</strong>, and a rename should not move a figure by itself.</p>`
    +`<p style="color:var(--amber);font-size:12px">⚠ After this ${U.length===1?'it is':'they are'} counted in <strong>${esc([...new Set(U.map(u=>u.ct))].join(' / '))}</strong> instead of ${esc([...new Set(U.map(u=>u.cf))].join(' / '))}, so <strong>Consumption and Variance on Beverage Control change for ${U.length===1?'it':'them'}</strong>. For a breezer or a can that is usually the right arithmetic — a can is sold by the piece — but it is your call.</p>`
    +`<div class="table-wrap" style="max-height:200px;overflow:auto;margin-top:6px"><table class="tbl"><thead><tr><th>Brand</th><th>Now</th><th>Becomes</th><th>Counted in</th></tr></thead><tbody>`
    +U.map(u=>`<tr><td>${esc(u.name)}</td><td class="muted">${esc(u.from||'(blank)')}</td><td style="color:var(--gold)">${esc(u.to)}</td><td>${esc(u.cf)} → <strong>${esc(u.ct)}</strong></td></tr>`).join('')
    +`</tbody></table></div>`
    +`<p class="muted" style="font-size:12px">↩ Put the old names back undoes this too. To keep one brand counted as it is, set it on the brand itself first — ✎ Edit Brand → Counted in — and it will not be moved.</p></div>`,
    catTidyHeldDo, {title:'🍺 The brands the tidy held back', ok:'🍺 Move '+fmt(U.length)+' brand'+(U.length===1?'':'s')+' too'});
}
function catTidyHeldDo(){
  const P=catTidyPlan(), U=P.units; if(!U.length) return;
  const had=bls('catbak','');                       // the oldest backup wins (see catTidyDo)
  if(!(had&&had.tally)) bsv('catbak', {t:new Date().toISOString(), nCat:0, nGrp:0,
    tally:tallyItems.map(t=>({name:t.name, category:t.category||'', unit:t.unit||''})),
    raw:rawData.map(r=>({item:r.item, group:r.group||''})), sizes:[]});
  U.forEach(u=>{ const t=getTallyItem(u.name); if(!t) return; t.category=u.to;
    try{ setBrandUnit(t, u.ct); }catch(e){} });                    // the ONE writer for a unit (v2.97.0)
  bsv('tally',tallyItems);
  try{ rebuildIndexes(); }catch(e){} try{ invalidateCalcCache(); }catch(e){}
  closeModal(); route();
  toast('Moved', fmt(U.length)+' brand'+(U.length===1?'':'s')+' now read '+[...new Set(U.map(u=>u.to))].join(' · ')+' and '+(U.length===1?'is':'are')+' counted in '+[...new Set(U.map(u=>u.ct))].join(' / '),'ok');
}
/* the toolbar — Tidy, or ↩ when a backup is sitting there, plus the held brands when there are any */
/* just the count, for the toolbar: the full plan costs 1.78 ms a render (bevSize over every Item
   Master row) against an 8 ms Item Master build, and the button only needs this number */
function catHeldCount(){ let n=0;
  tallyItems.forEach(t=>{ const from=String(t.category||'').trim(), to=catPick(t.name, from);
    if(!to || to===from) return;
    const cf=tallyUnit(t), keep=t.category; t.category=to; const ct=tallyUnit(t); t.category=keep;
    if(cf!==ct) n++; });
  return n; }
function catTidyBtns(){
  const bak=bls('catbak','');
  let held=0; try{ held=catHeldCount(); }catch(e){}
  const main=(bak&&bak.tally)
    ? `<button class="btn btn-sm" style="border-color:var(--green);color:var(--green)" onclick="catTidyUndo()" title="Put every category and Item Master group name back as it was on ${esc(String(bak.t||'').slice(0,10))}">↩ Put the old names back</button>`
    : `<button class="btn btn-sm" onclick="catTidyModal()" title="Give the Item Master's group column and Beverage Control's category ONE set of names — the app's twelve (WHISKY · GIN · RUM · BEER · DRAUGHT BEER …). Counts everything first and can be undone.">🏷 Tidy categories</button>`;
  return main + (held?`<button class="btn btn-sm" style="border-color:var(--amber);color:var(--amber)" onclick="catTidyHeldModal()" title="${held} brand${held===1?'':'s'} kept ${held===1?'its':'their'} old category because moving ${held===1?'it':'them'} would change what ${held===1?'it is':'they are'} counted in — and that changes Consumption and Variance. Open to see them and decide.">🍺 ${held} held back</button>`:'');
}
/* ---- the Item Master's own item search (v2.117.0) ----
   Client, with the page on screen: "search item ta dynamic koro". It was one 210px cell of the
   toolbar calling isearch('rd',…), which rebuilds the whole page on every keystroke and answers
   nothing until the rows below redraw. This is the Liquor Room's bar (v2.88.0) and the Liquor
   Room's rule: the sheet draws EVERY row and the search only HIDES — hiding alone can only narrow
   what is drawn, where a full re-render with a query left only the matches in the page, so
   backspacing lost rows (v2.90.0). The list under the box carries each item's group and the
   landing rate, which is what this page is for. */
var _rdFindOpen = false, _rdFindSel = -1, _rdFindMine = false;
const RD_FIND_MAX = 8;
function rdFindHits(q){
  const nq = norm(q || ''); if(!nq) return [];
  const a = [], b = [], c = [];
  rawData.forEach(r => { const n = norm(r.item);
    if(n.startsWith(nq)) a.push(r);                        // the name begins with it — first
    else if(n.includes(nq)) b.push(r);                     // the name carries it
    else if(norm(r.group || '').includes(nq)) c.push(r);   // only the group matches — last
  });
  return a.concat(b, c).slice(0, RD_FIND_MAX).map(r => ({
    item:r.item, grp:r.group || '', land:landOf(r.item), own:landSetOf(r.item)!=null }));
}
function rdFindDD(q){
  if(!_rdFindOpen || !q) return '';
  const H = rdFindHits(q);
  if(!H.length) return `<div class="msdd lrdd open"><div class="none">No item or group of that name — the sheet below is empty too.</div></div>`;
  return `<div class="msdd lrdd open">${H.map((h,i)=>`<div class="o${i===_rdFindSel?' on':''}" data-n="${esc(h.item)}" title="Show only this item" onmousedown="event.preventDefault();rdFindPick(this.getAttribute('data-n'))">
      <span class="nm">${esc(h.item)}</span><span class="gp">${esc(h.grp)}</span><span class="st${h.land?'':' z'}">${h.land?('₹ '+fmt(Math.round(h.land))):'no rate'}${h.own?'<small>yours</small>':''}</span></div>`).join('')}</div>`;
}
function _rdFindPut(){ _rdFindMine=true; const b=document.getElementById('searchBox');
  if(b){ b.focus(); try{ b.setSelectionRange(b.value.length,b.value.length); }catch(e){} } _rdFindMine=false; }
/* Show or hide the rows that are already there. Returns the number of item rows left on the sheet,
   or -1 when this layout has no sheet (cards / accordion / two-pane), where the whole-page road is
   still the only one. SL is renumbered as it goes, or a filtered sheet reads 1 · 4 · 9. */
function rdSheetFilter(){
  const tb=document.querySelector('#view .rdroyal .tbl.rawhead tbody'); if(!tb) return -1;
  const nq=iq.rd?norm(iq.rd):'';
  const rows=tb.children; let shown=0, gi=-1; const groups=[];
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(r.classList.contains('grp-row')){ groups.push({row:r, n:0, sel:0}); gi=groups.length-1; continue; }
    const cb=r.querySelector('.rdsel'); if(!cb) continue;
    const name=cb.getAttribute('data-n')||'', grp=cb.getAttribute('data-g')||'';
    const hit = !nq || name.includes(nq) || norm(grp).includes(nq);   // the sheet's own rule (groupRaw)
    r.style.display = hit?'':'none';
    if(hit){ shown++; const sl=r.querySelector('.rdsl'); if(sl) sl.textContent=shown;
      if(gi>=0){ groups[gi].n++; if(cb.checked) groups[gi].sel++; } }
  }
  groups.forEach(g=>{ g.row.style.display = g.n?'':'none';
    const c=g.row.querySelector('.rdcnt'); if(c) c.textContent='· '+fmt(g.n);
    const b=g.row.querySelector('.rdselg'); if(b) b.checked = g.n>0 && g.sel===g.n; });
  const all=document.getElementById('rdSelAll'); if(all) all.checked = shown>0 && _rdSelShownAll();
  return shown;
}
function _rdSelShown(){ return [...document.querySelectorAll('#view .rdsel')].filter(x=>{ const tr=x.closest('tr'); return !tr || tr.style.display!=='none'; }); }
function _rdSelShownAll(){ const s=_rdSelShown(); return s.length>0 && s.every(x=>x.checked); }
function rdFindCntPaint(shown){
  const c=document.querySelector('#view .rdfind .cnt'); if(!c) return;
  const has=!!iq.rd;
  c.className='cnt'+(has&&!shown?' no':'');
  c.innerHTML = has ? (shown ? '<strong>'+fmt(shown)+'</strong> of '+fmt(rawData.length)+' items' : 'nothing matches that name')
                    : '<strong>'+fmt(shown)+'</strong> items';
}
function rdFindDDPaint(){ const h=document.getElementById('rdddHost'); if(h) h.innerHTML=rdFindDD(iq.rd); }
/* The ✕ is drawn with the bar, and the bar is not rebuilt while they type — so it has to be put
   in and taken out here, or a live search has no way to clear itself but Esc. Found in the real
   browser, not the harness: the markup was right and the button simply was never created. */
function rdFindClrPaint(){
  const bar=document.querySelector('#view .rdfind'); if(!bar) return;
  const has=!!iq.rd, btn=bar.querySelector('.clr');
  bar.classList.toggle('on', has);
  if(has && !btn){ const b=document.createElement('button');
    b.className='clr'; b.title='Clear the search (Esc)'; b.textContent='✕';
    b.onclick=function(){ rdFindClear(); };
    bar.insertBefore(b, bar.querySelector('.cnt'));
  } else if(!has && btn) btn.remove();
}
function rdFindType(v){
  _rdFindOpen=true; _rdFindSel=-1; iq.rd=v;
  const shown=rdSheetFilter();
  if(shown<0){ isearch('rd', v); return; }      // no sheet on this layout — the whole page it is
  rdFindDDPaint(); rdFindCntPaint(shown); rdFindClrPaint();
}
function rdFindFocus(){ if(_rdFindMine) return; if(iq.rd && !_rdFindOpen){ _rdFindOpen=true; routeQuiet(); _rdFindPut(); } }
function rdFindHide(){ _rdFindOpen=false; _rdFindSel=-1; const d=document.querySelector('.rdfind .lrdd'); if(d) d.classList.remove('open'); }
/* a re-render removes the focused input, which Chrome reports as a blur — ask where the cursor
   actually ended up rather than trust the event (v2.88.0) */
function rdFindBlur(){ setTimeout(function(){
  const b=document.getElementById('searchBox');
  if(b && document.activeElement===b) return;
  rdFindHide();
}, 170); }
function rdFindGo(q){                            // one road for pick / clear / Esc
  iq.rd=String(q||'');
  const b=document.getElementById('searchBox'); if(b) b.value=iq.rd;
  const shown=rdSheetFilter();
  if(shown<0){ routeQuiet(); _rdFindPut(); return; }
  rdFindDDPaint(); rdFindCntPaint(shown); rdFindClrPaint();
  _rdFindPut();
}
function rdFindPick(name){ _rdFindOpen=false; _rdFindSel=-1; rdFindGo(name); }
function rdFindClear(){ _rdFindOpen=false; _rdFindSel=-1; rdFindGo(''); routeQuiet(); }
function rdFindKey(e){
  const dd = document.querySelector('.rdfind .lrdd.open');
  const opts = dd ? [].slice.call(dd.querySelectorAll('.o')) : [];
  if(e.key==='ArrowDown' || e.key==='ArrowUp'){
    if(!opts.length) return;
    e.preventDefault(); e.stopPropagation();
    _rdFindSel = e.key==='ArrowDown' ? Math.min(_rdFindSel+1, opts.length-1) : Math.max(_rdFindSel-1, 0);
    opts.forEach((o,i)=>o.classList.toggle('on', i===_rdFindSel));
    try{ opts[_rdFindSel].scrollIntoView({block:'nearest'}); }catch(err){}
    return;
  }
  if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation();
    if(_rdFindSel>=0 && opts[_rdFindSel]) rdFindPick(opts[_rdFindSel].getAttribute('data-n')); else rdFindHide();
    return; }
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation();
    if(dd) rdFindHide(); else rdFindClear(); }
}
function rdFindBar(q, shown){
  const has = !!q;
  return `<div class="lrfind rdfind noprint${has?' on':''}">
    <span class="ic">🔎</span>
    <div class="bx">
      <input id="searchBox" autocomplete="off" spellcheck="false" value="${esc(q)}"
        placeholder="Search your items — type a name or a group, the list filters as you type…"
        oninput="rdFindType(this.value)" onkeydown="rdFindKey(event)" onfocus="rdFindFocus()" onblur="rdFindBlur()">
      <span id="rdddHost">${rdFindDD(q)}</span>
    </div>
    ${has?`<button class="clr" onclick="rdFindClear()" title="Clear the search (Esc)">✕</button>`:''}
    <span class="cnt${has&&!shown?' no':''}" title="${has?'rows on the sheet below that match what you typed':'items on the sheet below'}">${
      has ? (shown ? `<strong>${fmt(shown)}</strong> of ${fmt(rawData.length)} items` : `nothing matches that name`)
          : `<strong>${fmt(shown)}</strong> items`}</span>
  </div>`;
}
VIEWS.rawdata = () => {
  const q=iq.rd;
  // "blank" = the box shows NOTHING — no rate of its own, no invoice rate, no MRP (client, 2026-09-18 19:50: an item whose box shows a grey 4470 is not blank)
  const hasPrice=r=> landOf(r.item)>0;
  const nBlankP=rawData.filter(r=>!hasPrice(r)).length;
  // THE SHEET DRAWS EVERY ROW and rdSheetFilter() hides — hiding alone can only narrow what is
  // drawn (v2.90.0). The card / accordion / two-pane layouts have no sheet, so there the query is
  // still applied at build; _rdHasSheet says which road this render is on.
  const _rdLay=pageLay('rawdata'), _rdHasSheet=(_rdLay==='def'||_rdLay==='dense');
  const groups=groupRaw(r=> ((_rdHasSheet || !q) || norm(r.item).includes(norm(q)) || norm(r.group).includes(norm(q))) && (rdPriceF==='all' || (rdPriceF==='blank'?!hasPrice(r):hasPrice(r))));
  let sl=0, shownN=0, shownSel=0;
  const body=groups.map(g=>`
    <tr class="grp-row"><td colspan="8"><input type="checkbox" class="rdselg selcb" data-g="${esc(g.group)}" ${g.items.every(r=>_rdSel.has(norm(r.item)))?'checked':''} title="Select this group" onchange="rdSelGroup(this)"> ${g.group} <span class="muted rdcnt">· ${g.items.length}</span></td></tr>
    ${g.items.map(r=>{ const i=rawData.indexOf(r); sl++; shownN++; if(_rdSel.has(norm(r.item))) shownSel++;
      return `<tr>
        <td style="width:34px"><input type="checkbox" class="rdsel selcb" data-n="${esc(norm(r.item))}" data-g="${esc(g.group)}" ${_rdSel.has(norm(r.item))?'checked':''} title="Select" onchange="rdSelToggle(this)"></td>
        <td class="muted num rdsl" style="width:44px">${sl}</td>
        <td><strong>${r.item}</strong></td>
        <td><span class="pill gray">${r.group}</span></td>
        <td class="num"><input class="cell-input" style="width:70px" value="${sizeOf(r.item).toFixed(2)}" onchange="invSetRaw(${i},'sizeL',this.value);route()" title="bottle size (litres)"></td>
        <td class="num"><input class="cell-input" style="width:70px" value="${invGet(r.item).mrp!=null?invGet(r.item).mrp:''}" placeholder="₹" onchange="invSetRaw(${i},'mrp',this.value)" title="MRP (₹) — printed price"></td>
        <td class="num"><input class="cell-input" style="width:74px;color:var(--gold)" value="${invGet(r.item).land!=null?invGet(r.item).land:''}" placeholder="${landOf(r.item)?Math.round(landOf(r.item)*100)/100:'₹'}" onchange="invSetRaw(${i},'land',this.value)" title="${landSetOf(r.item)!=null?'Your rate — values this item on every stock page':'Automatic (grey): the latest BEVCO invoice rate, or MRP — type a rate to make it yours'}"></td>
        <td class="right" style="width:52px"><button class="btn btn-danger btn-sm" onclick="delRaw(${i})">✕</button></td>
      </tr>`; }).join('')}`).join('');
  const lay=_rdLay;
  const defCard=`<div class="card rdroyal"><div class="table-wrap" style="max-height:640px;overflow-y:auto"><table class="tbl rawhead">
      <thead><tr><th style="width:34px"><input type="checkbox" id="rdSelAll" class="selcb" ${shownN&&shownSel===shownN?'checked':''} title="Select all shown" onchange="rdSelAll(this.checked)"></th><th style="width:44px" class="right">SL</th><th>Item</th><th style="width:200px">Group</th><th class="right" style="width:90px">Bottle (L)</th><th class="right" style="width:86px">MRP ₹</th><th class="right" style="width:96px">Landing ₹/bot</th><th style="width:52px"></th></tr></thead>
      <tbody>${body}</tbody></table></div></div>`;
  let bodyHtml;
  if(lay==='def') bodyHtml=defCard;
  else if(lay==='dense') bodyHtml=`<div class="laydense">${defCard}</div>`;
  else {
    const grp=groups.map(g=>({ id:g.group, title:g.group, sub:`${g.items.length} items`,
      right:`<span class="pill gray">${g.items.length}</span>`,
      detail: g.items.map(r=>{ const i=rawData.indexOf(r);
        return `<div class="flex between items-center" style="padding:4px 0;border-bottom:1px solid var(--border-soft);font-size:12px;gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${r.item}</span><span class="nowrap"><input class="cell-input" style="width:56px" value="${sizeOf(r.item).toFixed(2)}" title="bottle (L)" onchange="invSetRaw(${i},'sizeL',this.value)"> <input class="cell-input" style="width:60px" value="${invGet(r.item).mrp!=null?invGet(r.item).mrp:''}" placeholder="₹" title="MRP (₹)" onchange="invSetRaw(${i},'mrp',this.value)"> <button class="btn btn-danger btn-sm" onclick="delRaw(${i})">✕</button></span></div>`; }).join('') }));
    bodyHtml=renderLay('rawdata',lay,grp,{listTitle:'Groups'});
  }
  const nSet=rawData.length-nBlankP, nGrp=rawGroups().length;
  const card=(cls,label,val,note,tab)=>`<div class="sc ${cls}${tab?' tap':''}"${tab?` onclick="rdPriceTab('${tab}')" title="Show only these"`:''}>
      <div class="l">${label}</div><div class="v">${fmt(val)}</div><div class="n">${note}</div></div>`;
  return `
    <div class="page-head"><div><h1>Item Master</h1><p>Liquor Room, Bar Stock Issue &amp; Purchase all match against these names. <strong>Landing ₹/bot set here is the rate every page values with.</strong></p></div>
      <div class="page-actions">${layDrop('rawdata')}
      <label class="btn btn-sm btn-gold" style="cursor:pointer" title="Your Liquor Inventory workbook (RAW DATA sheet: GROUP · ITEM DESCRIPTION) — the Item Master becomes exactly that list; names with data are renamed, not lost">📄 Sync from sheet<input type="file" accept=".xlsx,.xlsm,.xls,.csv" style="display:none" onchange="rawSheetUpload(this)"></label>
      <label class="btn btn-sm" style="cursor:pointer" title="Excel/CSV — item name + MRP columns; names auto-match">₹ MRP Import<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="uploadMrp(this)"></label>
      <button class="btn btn-gold btn-sm" onclick="openRawAdd()">＋ New Item</button></div></div>
    <div class="card lrseal rdseal noprint"><i class="cd tl"></i><i class="cd tr"></i><i class="cd bl"></i><i class="cd br"></i>
      <div class="rib"><span class="ln"></span><span class="tt">Item Master</span><span class="ln r"></span></div>
      <div class="sg4">
        ${card('cl','Items',rawData.length,'names every page matches against','all')}
        ${card('','Groups',nGrp,nGrp?esc(rawGroups().slice(0,3).join(' · '))+(nGrp>3?' …':''):'no groups yet','')}
        ${card('rv','Landing ₹ set',nSet,nSet?'valued at your own rate':'none set yet','set')}
        ${card('is','Landing ₹ blank',nBlankP,nBlankP?'<strong>type a rate →</strong>':'every item has a rate','blank')}
      </div>
    </div>
    ${bevDupNotice()}
    <div class="tabs noprint">${[['all','All ('+rawData.length+')'],['blank','⚠ Landing ₹ blank ('+nBlankP+')'],['set','✅ Landing ₹ set ('+nSet+')']].map(o=>`<div class="tab ${rdPriceF===o[0]?'active':''}" onclick="rdPriceTab('${o[0]}')">${o[1]}</div>`).join('')}${rdSelBarHtml()}</div>
    ${_rdHasSheet?rdFindBar(q, shownN):`<div class="page-actions" style="justify-content:flex-end;margin-bottom:10px"><div class="search" style="width:260px">🔎<input id="searchBox" placeholder="Search item / group…" value="${esc(q)}" oninput="isearch('rd',this.value)"></div></div>`}
    ${bodyHtml}`;
};
// the price tabs: ⚠ blank selects every item without a rate of its own (client, 2026-09-18 19:30: "landing blank-e click korle blank all item
// jeno select hoy, jei gulo already ache sei gulo jeno na hoy" — and 19:50: a grey automatic rate counts as "already ache"); the other two tabs clear the selection so nothing hidden stays ticked
function rdPriceTab(k){
  rdPriceF=k; _rdSel.clear();
  if(k==='blank') rawData.forEach(r=>{ if(!(landOf(r.item)>0)) _rdSel.add(norm(r.item)); });   // same test as the tab's own list: nothing shown in the box at all
  route();
}
function openRawAdd(){
  const opts=rawGroups().map(g=>`<option>${esc(g)}</option>`).join('');
  modal('New Item Master Entry', `
    <div class="field"><label>Item (full name with size)</label><input class="input" id="raItem" placeholder="e.g. BLENDERS PRIDE WHISKY 750 ML"></div>
    <div class="field"><label>Group</label><input class="input" list="raGroups" id="raGroup" placeholder="e.g. IMFL WHISKY 750 ML"><datalist id="raGroups">${opts}</datalist></div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="saveRawAdd()">Add</button>`);
}
function saveRawAdd(){ const item=$('#raItem').value.trim(); const group=$('#raGroup').value.trim()||'(ungrouped)';
  if(!item){ toast('Item?','Enter item name','err'); return; }
  if(inRaw(item)){ toast('Exists','Already in Item Master','err'); return; }
  rawData.push({item, group}); saveRaw(); closeModal(); route(); toast('Added',`${item} added to Item Master`,'ok'); }
/* ---- removing names (v2.38.0, reshaped v2.38.1) ----
   Item Master and Liquor Room share `rawData`, so a name removed on either page is gone on both.
   Beverage Control is the Tally-brand list and is NOT touched by an Item Master removal — the client's
   rule (2026-09-18 14:50: "item master name remove korle liquor room name delete hoy & beverage control-e
   jeno kichu na hoy"); it has its own ✕ and its own mark-and-delete. On both pages a row can be ticked
   (or a whole group / every row shown) and the ticked ones deleted together after one confirm. */
function brandActive(t){ try{ const R=barRow(t); return !!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null); }catch(e){ return true; } }
function brandAliasCount(name){ const bn=norm(name); return aliasTable.filter(a=>norm(a.tallyItem)===bn).length; }
// the removeBrand cascade without the question: brand + its POS aliases + its bar record; caller saves
function brandDrop(name){
  const bn=norm(name); const ti=tallyItems.findIndex(t=>norm(t.name)===bn); if(ti<0) return 0;
  tallyItems.splice(ti,1);
  for(let i=aliasTable.length-1;i>=0;i--){ if(norm(aliasTable[i].tallyItem)===bn) aliasTable.splice(i,1); }
  if(invData[bn]) delete invData[bn];
  return 1;
}
// Item Master names → gone from Item Master + Liquor Room (purchase / issue lines keep the name); returns the count
function rawRemoveNames(names){
  const set=new Set(names.map(norm)); let raw=0;
  for(let i=rawData.length-1;i>=0;i--){ if(set.has(norm(rawData[i].item))){ rawData.splice(i,1); raw++; } }
  saveRaw(); invalidateCalcCache(); _bevIdx=null; _bevDupCache={ver:-1,list:null};
  return raw;
}
function _rawHoldsNote(names){
  const withData=names.filter(n=>_rawRefs(n).any); if(!withData.length) return '';
  return `<br><span style="color:var(--amber)">⚠ ${names.length>1?withData.length+' of them hold':'It holds '+esc(_rawRefs(names[0]).txt)}${names.length>1?' purchases / issues / stock / a rate':''} — those lines keep the name and show as “not in Item Master”.</span>`;
}
function rawRemoveAsk(i){
  const r=rawData[i]; if(!r) return; const name=r.item;
  confirmAsk(`Remove <strong>${esc(name)}</strong> from the Item Master? It disappears from the Liquor Room too; Beverage Control is not touched.`+_rawHoldsNote([name]), ()=>{
    rawRemoveNames([name]); _rdSel.delete(norm(name)); route(); toast('Removed', name+' — gone from Item Master & Liquor Room', 'err'); });
}
function delRaw(i){ rawRemoveAsk(i); }
/* Item Master: tick rows → Delete selected. Ticking never re-renders the page (the bar updates in place). */
var _rdSel=new Set();
function _selMany(set, list, on){ list.forEach(cb=>{ cb.checked=on; const k=cb.getAttribute('data-n'); if(on) set.add(k); else set.delete(k); }); }
function rdSelToggle(cb){ _selMany(_rdSel,[cb],cb.checked); rdSelSync(); }
/* SHOWN means SHOWN. The sheet draws every row and the search only hides (v2.117.0), so a tick
   that said "all" over a filtered sheet would quietly take the hidden ones too — and this is the
   road to 🗑 Delete selected. _rdSelShown() is the visible rows, and only those are touched. */
function rdSelAll(on){ _selMany(_rdSel,_rdSelShown(),on);
  document.querySelectorAll('#view .rdselg').forEach(x=>{ const tr=x.closest('tr'); if(!tr || tr.style.display!=='none') x.checked=on; }); rdSelSync(); }
function rdSelGroup(cb){ const g=cb.getAttribute('data-g'); _selMany(_rdSel,_rdSelShown().filter(x=>x.getAttribute('data-g')===g),cb.checked); rdSelSync(); }
function rdSelClear(){ _rdSel.clear(); document.querySelectorAll('#view .rdsel, #view .rdselg, #rdSelAll').forEach(x=>{ x.checked=false; }); rdSelSync(); }
function rdSelBarHtml(){ const n=_rdSel.size; return `<span class="selbar" id="rdSelBar" style="${n?'':'display:none'}"><strong id="rdSelN">${n}</strong> selected<button class="btn btn-sm seldel" onclick="rdSelDelete()">🗑 Delete selected</button><button class="btn btn-sm" onclick="rdSelClear()">Clear</button></span>`; }
function rdSelSync(){ const b=$('#rdSelBar'); if(!b) return; b.style.display=_rdSel.size?'':'none'; const n=$('#rdSelN'); if(n) n.textContent=_rdSel.size; }
function rdSelDelete(){
  const names=rawData.filter(r=>_rdSel.has(norm(r.item))).map(r=>r.item);
  if(!names.length){ toast('Nothing selected','Tick the items to remove first','err'); return; }
  confirmAsk(`Remove <strong>${names.length}</strong> item${names.length>1?'s':''} from the Item Master? They disappear from the Liquor Room too; Beverage Control is not touched.`+_rawHoldsNote(names)
    +`<span class="muted" style="display:block;font-size:11px;max-height:120px;overflow:auto;margin-top:6px">${names.map(esc).join('<br>')}</span>`, ()=>{
    const n=rawRemoveNames(names); _rdSel.clear(); route(); toast('Removed', n+' item'+(n===1?'':'s')+' removed from Item Master & Liquor Room', 'err'); });
}
/* Beverage Control: ✕ per row, or tick rows (a category / all shown) → Delete marked. Brands only —
   the Item Master / Liquor Room are not touched. */
function biRemove(i){
  const t=tallyItems[i]; if(!t) return; const active=brandActive(t), n=brandAliasCount(t.name);
  confirmAsk(`Remove brand <strong>${esc(t.name)}</strong> from Beverage Control & the Tally Sheet${n?' with its '+n+' POS alias'+(n>1?'es':''):''}? The Item Master / Liquor Room are not touched.`
    +(active?`<br><span style="color:var(--amber)">⚠ It has figures this period (sales, receipts or typed stock) — they go with it.</span>`:''), ()=>{
    brandDrop(t.name); _biSel.delete(norm(t.name)); bsv('tally',tallyItems); bsv('alias',aliasTable); bsv('inv',invData); rebuildIndexes(); invalidateCalcCache(); route();
    toast('Removed', t.name+' removed from Beverage Control & Tally Sheet', 'err'); });
}
var _biSel=new Set();
function biSelToggle(cb){ _selMany(_biSel,[cb],cb.checked); biSelSync(); }
function biSelAll(on){ _selMany(_biSel,[...document.querySelectorAll('#view .bisel')],on); document.querySelectorAll('#view .biselc').forEach(x=>{ x.checked=on; }); biSelSync(); }
function biSelCat(cb){ const c=cb.getAttribute('data-c'); _selMany(_biSel,[...document.querySelectorAll('#view .bisel')].filter(x=>x.getAttribute('data-c')===c),cb.checked); biSelSync(); }
function biSelClear(){ _biSel.clear(); document.querySelectorAll('#view .bisel, #view .biselc, #biSelAll').forEach(x=>{ x.checked=false; }); biSelSync(); }
function biSelBarHtml(){ const n=_biSel.size; return `<span class="selbar" id="biSelBar" style="${n?'':'display:none'}"><strong id="biSelN">${n}</strong> marked<button class="btn btn-sm seldel" onclick="biSelDelete()">🗑 Delete marked</button><button class="btn btn-sm" onclick="biSelClear()">Clear</button></span>`; }
function biSelSync(){ const b=$('#biSelBar'); if(!b) return; b.style.display=_biSel.size?'':'none'; const n=$('#biSelN'); if(n) n.textContent=_biSel.size; }
function biSelDelete(){
  const brands=tallyItems.filter(t=>_biSel.has(norm(t.name)));
  if(!brands.length){ toast('Nothing marked','Tick the brands to remove first','err'); return; }
  const active=brands.filter(brandActive).length, aliases=brands.reduce((a,t)=>a+brandAliasCount(t.name),0);
  confirmAsk(`Remove <strong>${brands.length}</strong> brand${brands.length>1?'s':''} from Beverage Control & the Tally Sheet${aliases?' with '+aliases+' POS alias'+(aliases>1?'es':''):''}? The Item Master / Liquor Room are not touched.`
    +(active?`<br><span style="color:var(--amber)">⚠ ${active} of them ha${active>1?'ve':'s'} figures this period (sales, receipts or typed stock) — they go with them.</span>`:'')
    +`<span class="muted" style="display:block;font-size:11px;max-height:120px;overflow:auto;margin-top:6px">${brands.map(t=>esc(t.name)).join('<br>')}</span>`, ()=>{
    let n=0; brands.forEach(t=>{ n+=brandDrop(t.name); }); _biSel.clear();
    bsv('tally',tallyItems); bsv('alias',aliasTable); bsv('inv',invData); rebuildIndexes(); invalidateCalcCache(); route();
    toast('Removed', n+' brand'+(n===1?'':'s')+' removed from Beverage Control & Tally Sheet', 'err'); });
}
/* ---- Item Master ⇄ the client's Liquor Inventory workbook (v2.35.0) ----
   The client keeps the master list of liquor-room items in the RAW DATA sheet of their monthly
   "Liquor Inventory Sheet" workbook (GROUP · ITEM DESCRIPTION). "Sync from sheet" makes the app's
   Item Master equal to that sheet: names in the sheet stay/are added, names no longer in the sheet
   are removed — unless they carry data (purchases, stock issues, opening stock, prices, a learned
   BEVCO mapping), in which case they are RENAMED to the sheet's spelling (best match suggested,
   any sheet name selectable) and every reference follows, or kept if the person says so.
   Nothing is deleted silently: the plan is shown first. */
var _rsPlan=null;
function rawSheetUpload(inp){
  const f=inp.files[0]; inp.value=''; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
  const reader=new FileReader();
  reader.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    /* the sheet with GROUP + ITEM headers — "RAW DATA" first, else the first one that has both */
    const cands=wb.SheetNames.slice().sort((a,b)=>(/RAW/i.test(b)?1:0)-(/RAW/i.test(a)?1:0));
    let found=null;
    for(const sn of cands){ const grid=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,blankrows:false});
      for(let r=0;r<Math.min(grid.length,15);r++){ const row=(grid[r]||[]).map(x=>norm(x));
        const g=row.findIndex(x=>/^GROUP/.test(x)); const it=row.findIndex(x=>/(ITEM|DESCRIPTION)/.test(x));
        if(g>=0&&it>=0){ found={sn,grid,hr:r,cg:g,ci:it}; break; } }
      if(found) break; }
    if(!found){ toast('No GROUP / ITEM sheet','Could not find a sheet with GROUP and ITEM DESCRIPTION columns','err'); return; }
    const list=[], seen={};
    for(let r=found.hr+1;r<found.grid.length;r++){ const row=found.grid[r]||[];
      const item=String(row[found.ci]==null?'':row[found.ci]).replace(/\s+/g,' ').trim().toUpperCase();
      const group=String(row[found.cg]==null?'':row[found.cg]).replace(/\s+/g,' ').trim().toUpperCase();
      if(!item||/^(TOTAL|GRAND TOTAL)$/.test(item)) continue; const k=norm(item); if(seen[k]) continue; seen[k]=1;
      list.push({item, group:group||'(ungrouped)'}); }
    if(!list.length){ toast('Empty sheet','No item rows under the header','err'); return; }
    rawSheetPlan(list, f.name, found.sn);
  }catch(err){ toast('Failed','Could not read the file','err'); } };
  reader.readAsArrayBuffer(f);
}
/* what each current Item Master name is holding */
function _rawRefs(name){
  const k=norm(name); const iv=invData[k]||{};
  const recv=receivedStock.filter(r=>norm(r.item)===k).length, mr=mrDetail.filter(r=>norm(r.item)===k).length;
  const stock=(iv.lrOpen!=null&&iv.lrOpen!=='')||(iv.openBL!=null&&iv.openBL!=='')||(iv.closeBL!=null&&iv.closeBL!=='');
  const price=(iv.land!=null&&iv.land!=='')||(iv.mrp!=null&&iv.mrp!=='');
  const bev=Object.keys(bevMap).filter(b=>norm(bevMap[b])===k).length;
  const parts=[]; if(recv) parts.push(recv+' purchase'+(recv>1?'s':'')); if(mr) parts.push(mr+' issue'+(mr>1?'s':'')); if(stock) parts.push('stock'); if(price) parts.push('price'); if(bev) parts.push('BEVCO map');
  return {recv,mr,stock,price,bev, any:!!(recv||mr||stock||price||bev), txt:parts.join(' · ')};
}
function rawSheetPlan(list, fname, sname){
  const sheetIdx=new Map(list.map(x=>[norm(x.item),x]));
  const keep=[], gone=[];
  rawData.forEach(r=>{ if(sheetIdx.has(norm(r.item))) keep.push(r); else gone.push(r); });
  const add=list.filter(x=>!findRawExact(x.item));
  const rows=gone.map(r=>{ const refs=_rawRefs(r.item); const m=bevcoMatch(r.item,{list:list, ignoreSize:false});
    const sug=m.name||''; return {old:r.item, group:r.group||'', refs, sug, sure:m.sure, act: refs.any ? (sug?'rename':'keep') : 'remove', to:sug}; });
  _rsPlan={list, fname, sname, keep:keep.length, add, rows};
  const dl=`<datalist id="rsNames">${list.map(x=>`<option value="${esc(x.item)}">`).join('')}</datalist>`;
  const tr=rows.map((x,i)=>`<tr><td style="font-size:11.5px"><strong>${esc(x.old)}</strong><div class="muted" style="font-size:10px">${esc(x.group)}${x.refs.txt?' · <span style="color:var(--amber)">'+esc(x.refs.txt)+'</span>':' · no data'}</div></td>
      <td><select class="input" id="rsAct${i}" style="width:auto;padding:3px 6px;font-size:11.5px" onchange="rawSheetAct(${i})">
        <option value="rename" ${x.act==='rename'?'selected':''}>Rename to →</option><option value="keep" ${x.act==='keep'?'selected':''}>Keep as is</option><option value="remove" ${x.act==='remove'?'selected':''}>Remove</option></select></td>
      <td><input class="cell-input" id="rsTo${i}" list="rsNames" style="width:100%;text-align:left;${x.act==='rename'?'':'display:none'};${x.sure?'':'border-color:var(--amber)'}" value="${esc(x.to)}" placeholder="sheet name…" title="${x.sure?'Sure match':'Best guess — check'}"></td></tr>`).join('');
  const nRen=rows.filter(x=>x.act==='rename').length, nKeep=rows.filter(x=>x.act==='keep').length, nRem=rows.filter(x=>x.act==='remove').length;
  modal('📄 Item Master from your sheet — '+esc(sname),
    `<div class="muted" style="font-size:11.5px;margin-bottom:8px"><strong>${esc(fname)}</strong> · ${list.length} items in the sheet ·
      <span style="color:var(--green)">${keep.length} already here</span> · <span style="color:var(--green)">＋${add.length} new</span> ·
      <span style="color:var(--amber)">${nRen} renamed</span> · ${nKeep} kept · <span style="color:var(--red)">${nRem} removed</span><br>
      After this the Item Master, the Liquor Room and BEVCO matching all use the sheet's names. Names below are in the app but not in the sheet — say what happens to each.</div>
     ${rows.length?`<div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead><tr><th>In the app, not in the sheet</th><th style="width:130px">Action</th><th style="width:260px">Sheet name</th></tr></thead><tbody>${tr}</tbody></table></div>${dl}`:'<div class="muted" style="font-size:12px">Every app name is in the sheet — nothing to rename or remove.</div>'}
     ${add.length?`<details style="margin-top:8px"><summary class="muted" style="font-size:11.5px;cursor:pointer">＋ ${add.length} new from the sheet</summary><div class="muted" style="font-size:11px;line-height:1.7;max-height:120px;overflow:auto">${add.map(x=>esc(x.item)+' <span style="opacity:.6">· '+esc(x.group)+'</span>').join('<br>')}</div></details>`:''}`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="rawSheetApply()">✅ Make the Item Master match the sheet</button>`);
}
function rawSheetAct(i){ const s=$('#rsAct'+i), t=$('#rsTo'+i); if(!s||!t) return; t.style.display=s.value==='rename'?'':'none'; }
/* move every reference of one Item Master name onto another: purchase + issue lines, learned BEVCO mappings,
   stock/prices (the target's own values win, blanks are filled from the source), receive-name overrides */
function rawMoveRefs(oldName, newName){
  const ko=norm(oldName), kn=norm(newName); if(!ko||ko===kn) return; _recvRateDrop();
  receivedStock.forEach(r=>{ if(norm(r.item)===ko) r.item=newName; });
  mrDetail.forEach(r=>{ if(norm(r.item)===ko) r.item=newName; });
  Object.keys(bevMap).forEach(b=>{ if(norm(bevMap[b])===ko) bevMap[b]=newName; });
  if(invData[ko]){ const src=invData[ko], dst=invData[kn]||{}; Object.keys(src).forEach(f=>{ if(dst[f]==null||dst[f]==='') dst[f]=src[f]; }); invData[kn]=dst; delete invData[ko]; }
  Object.keys(invData).forEach(k=>{ const iv=invData[k]; if(iv&&iv.rawName&&norm(iv.rawName)===ko) iv.rawName=newName; });
}
/* ---- BEVCO-worded Item Master entries (v2.35.3, widened v2.37.0) ----
   Before the smart matcher, a blank mapping made the invoice's own wording an Item Master entry under
   "BEVCO IMPORT" ("CORONA EXTRA PREMIUM LAGER BEER, 330 ML.") and the learned map kept pointing at it —
   so every later invoice fed THAT name, and the client's real item ("CORONA 330 ML") never got its
   received bottles or its landing rate. Every such entry is listed here — with the client's own item it
   surely/probably belongs to when the matcher finds one, WITHOUT one otherwise (v2.35.3 hid those, so a
   page full of BEVCO names offered no button at all). Per row the person merges it into their item, or
   gives it their own name + group, or keeps it. Purchases, issues, prices and mappings follow either way. */
var _bevDupCache={ver:-1, list:null};
function _bevWorded(r){ return r.group==='BEVCO IMPORT' || /,\s*\d{2,5}\s*ML\.?$/i.test(r.item||''); }
var _bevCleanSet=null, _bevCleanKey='';
function _importedNames(){   // names an invoice import CREATED (the clean BEVCO wording, not in the seed list) — v2.47.0
  const key=invoices.length+':'+((invoices[0]&&invoices[0].no)||''); if(_bevCleanSet && _bevCleanKey===key) return _bevCleanSet;
  const st=new Set();
  invoices.forEach(v=>(v.items||[]).forEach(x=>{ const c=norm(bevcoCleanName(x.name)); if(c && !_seedRawKeys.has(c)) st.add(c); }));
  _bevCleanSet=st; _bevCleanKey=key; return st; }
function _looksBevco(r){ return _bevWorded(r) || _importedNames().has(norm(r.item)); }
function bevDupCandidates(){
  if(_bevDupCache.ver===_rawIdxVer && _bevDupCache.list) return _bevDupCache.list;
  const own=rawData.filter(r=>!_looksBevco(r));
  const out=[];
  rawData.forEach(r=>{ if(!_looksBevco(r)) return;
    const m=bevcoMatch(r.item,{list:own}); const to=(m.name && norm(m.name)!==norm(r.item)) ? m.name : '';
    if(!_bevWorded(r) && !to) return;                                                          // an import-created name that matches none of your items is simply a new product — nothing to fix (v2.47.0)
    const top=(m.top && m.top.name && norm(m.top.name)!==norm(r.item) && m.top.score>=0.45) ? m.top.name : '';
    let grp=(top && m.top.group && m.top.group!=='BEVCO IMPORT') ? m.top.group : '';           // the closest own item's shelf is the best guess for its group
    if(!grp){ try{ grp=bevcoGuessGroup(r.item); }catch(e){} } if(grp==='BEVCO IMPORT') grp='';
    out.push({dup:r.item, group:r.group||'', to, sure:!!(to&&m.sure), top, clean:bevcoCleanName(r.item), grp, refs:_rawRefs(r.item)}); });
  _bevDupCache={ver:_rawIdxVer, list:out}; return out;
}
function bevDupNotice(){
  const c=bevDupCandidates(); if(!c.length) return '';
  try{ if(sessionStorage.getItem('tg2_bevDupHide')===String(c.length)) return ''; }catch(e){}
  const ex=c.find(x=>x.to)||c[0]; const nTo=c.filter(x=>x.to).length;
  const eg=ex.to ? `e.g. <strong style="color:var(--text)">${esc(ex.dup)}</strong> → <strong style="color:var(--text)">${esc(ex.to)}</strong>`
                 : `e.g. <strong style="color:var(--text)">${esc(ex.dup)}</strong> — none of your items matches it; give it your own name & group`;
  return `<div class="card noprint" style="margin-bottom:10px;border-color:var(--amber)"><div class="card-body" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:9px 14px;font-size:12px">
    <span style="color:var(--amber);font-weight:700">⚠ ${c.length} item${c.length>1?'s':''} came in with BEVCO's wording</span><span class="muted">${nTo?nTo+' look'+(nTo>1?'':'s')+' like your own item'+(nTo>1?'s':'')+' · ':''}${eg}. Merging moves the received bottles, landing rate and BEVCO mapping onto your item; renaming keeps it as a separate item under your name and group.</span>
    <button class="btn btn-gold btn-sm" onclick="bevDupPlan()">🧹 Fix BEVCO names</button><button class="btn btn-sm" title="Hide this notice for now" onclick="try{sessionStorage.setItem('tg2_bevDupHide','${c.length}')}catch(e){};route()">✕</button></div></div>`;
}
var _bdPlan=null;
function bevDupPlan(){
  const rows=bevDupCandidates(); if(!rows.length){ toast('Nothing to fix','No BEVCO-worded names in the Item Master','ok'); return; }
  _bdPlan=rows;
  const own=rawData.filter(r=>!_looksBevco(r));
  const dl=`<datalist id="bdNames">${own.map(x=>`<option value="${esc(x.item)}">`).join('')}</datalist>`
          +`<datalist id="bdGroups">${rawGroups().filter(g=>g!=='BEVCO IMPORT').map(g=>`<option value="${esc(g)}">`).join('')}</datalist>`;
  const tr=rows.map((x,i)=>{ const act=x.to?'merge':'rename';
    return `<tr><td style="font-size:11.5px"><strong>${esc(x.dup)}</strong><div class="muted" style="font-size:10px">${esc(x.group)}${x.refs.txt?' · <span style="color:var(--amber)">'+esc(x.refs.txt)+'</span>':' · no data'}${(!x.to&&x.top)?'<br>closest of yours: <span style="color:var(--text)">'+esc(x.top)+'</span> — choose Merge if it is the same product':''}</div></td>
      <td><select class="input" id="bdAct${i}" style="width:auto;padding:3px 6px;font-size:11.5px" onchange="bevDupAct(${i})">
        <option value="merge" ${act==='merge'?'selected':''}>Merge into →</option><option value="rename" ${act==='rename'?'selected':''}>Rename to →</option><option value="keep">Keep as is</option></select></td>
      <td><input class="cell-input" id="bdTo${i}" list="bdNames" style="width:100%;text-align:left;${act==='merge'?'':'display:none;'}${x.sure?'':'border-color:var(--amber)'}" value="${esc(x.to||x.top)}" placeholder="your item…" title="${x.sure?'Sure match':'Best guess — check'}">
          <div id="bdRn${i}" style="${act==='rename'?'':'display:none'}"><input class="cell-input" id="bdNm${i}" style="width:100%;text-align:left" value="${esc(x.clean)}" placeholder="your name for it…" title="Your own name for this item">
          <input class="cell-input" id="bdGr${i}" list="bdGroups" style="width:100%;text-align:left;margin-top:3px;border-color:var(--amber)" value="${esc(x.grp)}" placeholder="group / category…" title="Best guess — check"></div></td></tr>`; }).join('');
  modal('🧹 BEVCO-worded names → your names', `<div class="muted" style="font-size:11.5px;margin-bottom:8px">These entries were created from BEVCO's own wording. <strong>Merge</strong> moves their purchases, issues, landing rate, MRP, stock and the learned BEVCO mapping onto <strong>your</strong> item and removes the duplicate. <strong>Rename</strong> keeps it as its own item under your name and group (the next invoice then lands on that name). Amber = best guess, please check.</div>
    <div class="table-wrap" style="max-height:340px;overflow:auto"><table class="tbl"><thead><tr><th>BEVCO-worded entry</th><th style="width:120px">Action</th><th style="width:260px">Your item / name · group</th></tr></thead><tbody>${tr}</tbody></table></div>${dl}`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="bevDupApply()">✅ Apply</button>`);
}
function bevDupAct(i){ const s=$('#bdAct'+i), t=$('#bdTo'+i), r=$('#bdRn'+i); if(!s) return;
  if(t) t.style.display=s.value==='merge'?'':'none'; if(r) r.style.display=s.value==='rename'?'':'none'; }
// a rename that keeps the same norm() key ("APEROL, 750 ML." → "APEROL 750 ML") moves nothing, so rewrite the stored spelling too
function _bevRespell(oldName, newName){ const k=norm(newName); if(!k) return; _recvRateDrop();
  receivedStock.forEach(r=>{ if(norm(r.item)===k) r.item=newName; }); mrDetail.forEach(r=>{ if(norm(r.item)===k) r.item=newName; });
  Object.keys(bevMap).forEach(b=>{ if(norm(bevMap[b])===k) bevMap[b]=newName; }); }
function bevDupApply(){
  const rows=_bdPlan||[]; let merged=0, renamed=0;
  rows.forEach((x,i)=>{ const act=($('#bdAct'+i)||{}).value||(x.to?'merge':'rename'); if(act==='keep') return;
    const ix=rawData.findIndex(r=>norm(r.item)===norm(x.dup)); if(ix<0) return;
    if(act==='merge'){
      const to=(($('#bdTo'+i)||{}).value||'').trim(); const tgt=findRawExact(to); if(!tgt||norm(tgt.item)===norm(x.dup)) return;
      rawMoveRefs(x.dup, tgt.item); rawData.splice(ix,1); rebuildRawIdx(); merged++; return; }
    const nm=(($('#bdNm'+i)||{}).value||'').replace(/\s+/g,' ').trim().toUpperCase(); if(!nm) return;
    const grp=(($('#bdGr'+i)||{}).value||'').replace(/\s+/g,' ').trim().toUpperCase()||x.group||'(ungrouped)';
    const ex=findRawExact(nm);
    if(ex && norm(ex.item)!==norm(x.dup)){ rawMoveRefs(x.dup, ex.item); rawData.splice(ix,1); rebuildRawIdx(); merged++; return; }   // typed an existing name → that IS a merge
    rawMoveRefs(x.dup, nm); rawData[ix].item=nm; rawData[ix].group=grp; _bevRespell(x.dup, nm); rebuildRawIdx(); renamed++; });
  saveRaw(); bsv('recv',receivedStock); bsv('mr',mrDetail); bsv('inv',invData); bsv('bevmap',bevMap); _bevIdx=null; _bevDupCache={ver:-1,list:null};
  closeModal(); _bdPlan=null; route();
  toast('Done', (merged?merged+' merged into your items':'')+(merged&&renamed?' · ':'')+(renamed?renamed+' renamed under your name & group':'')+((merged||renamed)?' — purchases, landing ₹ and BEVCO mapping moved across':'nothing changed'), (merged||renamed)?'ok':'err');
}
function rawSheetApply(){
  const P=_rsPlan; if(!P) return;
  const renames=[], keeps=[]; let removed=0, orphan=0;
  P.rows.forEach((x,i)=>{ const act=($('#rsAct'+i)||{}).value||x.act; const to=(($('#rsTo'+i)||{}).value||'').trim().toUpperCase();
    if(act==='rename'){ const tgt=P.list.find(y=>norm(y.item)===norm(to)); if(!tgt){ keeps.push(x); return; } renames.push({old:x.old, to:tgt.item}); }
    else if(act==='keep') keeps.push(x);
    else { removed++; if(x.refs.recv||x.refs.mr) orphan++; } });
  /* every reference follows a rename */
  renames.forEach(rn=>rawMoveRefs(rn.old, rn.to));
  const newRaw=P.list.map(x=>({item:x.item, group:x.group}));
  keeps.forEach(x=>newRaw.push({item:x.old, group:x.group||'(ungrouped)'}));
  rawData.length=0; newRaw.forEach(r=>rawData.push(r));
  saveRaw(); bsv('recv',receivedStock); bsv('mr',mrDetail); bsv('inv',invData); bsv('bevmap',bevMap); _bevIdx=null;
  closeModal(); _rsPlan=null; route();
  toast('Item Master synced', rawData.length+' items · '+P.add.length+' new · '+renames.length+' renamed · '+keeps.length+' kept · '+removed+' removed'+(orphan?' ⚠ '+orphan+' removed name(s) still have entries — they show red until renamed':''), orphan?'err':'ok');
}
// MRP import: Excel/CSV with item-name + MRP columns (auto-detected) → matches Raw Data names, sets invData.mrp
function uploadMrp(inp){
  const f=inp.files[0]; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
  const reader=new FileReader();
  reader.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    const grid=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,blankrows:false});
    // pick columns: name = most-texty column, mrp = most-numeric column (headers like MRP/PRICE/RATE win)
    const cc=Math.max(...grid.map(r=>(r||[]).length),0); if(!cc){ toast('Empty','No data found','err'); return; }
    let nameC=-1, mrpC=-1;
    for(let r=0;r<Math.min(grid.length,15);r++){ const row=(grid[r]||[]).map(x=>norm(x));
      const iN=row.findIndex(x=>/(ITEM|ITMS|NAME|BRAND|DESCRIPTION)/.test(x));
      const iM=row.findIndex(x=>/(MRP|PRICE|RATE|COST|AMOUNT)/.test(x));
      if(iN>=0&&iM>=0){ nameC=iN; mrpC=iM; break; } }
    if(nameC<0){ const txt=new Array(cc).fill(0), num=new Array(cc).fill(0);
      grid.forEach(row=>{ (row||[]).forEach((v,c)=>{ if(v==null||v==='') return; if(typeof v==='number'||/^\s*[\d,.]+\s*$/.test(String(v))) num[c]++; else txt[c]++; }); });
      nameC=txt.indexOf(Math.max(...txt)); mrpC=num.indexOf(Math.max(...num));
      if(mrpC===nameC||Math.max(...num)===0) mrpC=-1;
    }
    if(mrpC<0){ toast('No MRP column','No price numbers in the file — fill MRP next to the names and upload again','err'); return; }
    const idx={}; rawData.forEach(r=>{ idx[norm(r.item)]=r.item; });
    let set=0, nf=0;
    grid.forEach(row=>{ if(!row) return;
      const name=String(row[nameC]==null?'':row[nameC]).trim(); if(!name||/^ITMS|^ITEM|^NAME/i.test(name)) return;
      const v=parseFloat(String(row[mrpC]==null?'':row[mrpC]).replace(/[^\d.]/g,'')); if(!(v>0)) return;
      const hit=idx[norm(name)];
      if(hit){ invSet(hit,'mrp',v); set++; } else nf++;
    });
    route(); toast('MRP import', `MRP set on ${set} item${set===1?'':'s'}${nf?' · '+nf+' names not in Item Master':''}`, set?'ok':'err');
  }catch(err){ toast('Failed','Could not read the file','err'); } };
  reader.readAsArrayBuffer(f); inp.value='';
}

/* ============================================================
   2) RECEIVED STOCK — Excel upload (auto Date/Item/Qty) + manual
   ============================================================ */
let recvFilter='all', rvGrpOpen='';
function rvGrpToggle(g){ rvGrpOpen=(rvGrpOpen===g?'':g); route(); }
// Landing rate per bottle (what you actually PAY — from the BEVCO invoice).
// Falls back to MRP when no landing rate is known yet, so older entries keep showing values.
/* The rate a stock page values an item at (v2.36.2):
     1. the Item Master rate the client set (`invData.land`) — theirs, an invoice never changes it;
     2. else the LATEST BEVCO invoice rate for that item (the newest purchase entry carrying its own `land`) —
        so Liquor Room / Beverage Control agree with the Purchase page until the client sets a rate;
     3. else MRP.
   The per-item "latest invoice rate" map is cached against the purchase array (identity + length) and dropped
   explicitly where an entry's rate or name changes in place. */
var _recvRateWM=new WeakMap();
function _recvRateMap(){
  const c=_recvRateWM.get(receivedStock); if(c && c.n===receivedStock.length) return c.m;
  const m={}; receivedStock.forEach((r,i)=>{ if(!r||r.land==null||r.land==='') return; const k=norm(r.item); const d=String(r.date||'');
    const cur=m[k]; if(!cur || d>cur.d || (d===cur.d && i>cur.i)) m[k]={d, i, land:+r.land||0}; });
  _recvRateWM.set(receivedStock,{n:receivedStock.length, m}); return m;
}
function _recvRateDrop(){ try{ _recvRateWM.delete(receivedStock); }catch(e){} }
function landSetOf(name){ const v=invGet(name).land; return (v!=null&&v!=='')?(+v||0):null; }           // the client's own rate, or null
function landAutoOf(name){ const e=_recvRateMap()[norm(name)]; return e?e.land:0; }                      // latest invoice rate, or 0
function landOf(name){ const v=landSetOf(name); if(v!=null) return v; const a=landAutoOf(name); if(a>0) return a; return +invGet(name).mrp||0; }
/* A purchase entry carries ITS OWN landing rate (`land`, set by the BEVCO import from that invoice's own
   fee share) — the item-level `land` is only the CURRENT rate used to value stock. Before v2.34.1 every
   entry was valued at the item's latest rate, so an item bought in several invoices at slightly different
   landed rates (SPF / round-off differ per invoice) made the Purchase total drift from the invoices'
   own totals (+₹11,240 on the client's 18 September invoices). Entries without their own rate
   (manual / Excel) still fall back to the item rate. */
/* v2.36.1 — two rates, two jobs (the client's rule, stated twice):
   · the PURCHASE page values every entry at ITS OWN invoice rate (`r.land`, fee share included) — so its total is
     the BEVCO ledger figure; an entry without one (manual / Excel) falls back to the item rate;
   · the ITEM MASTER rate (`invData.land`, set by the client) values the stock pages — Liquor Room, Bar Stock
     Issue, Beverage Control, dashboard, stock reports — and a BEVCO invoice never changes it (v2.36.0). */
/* where a purchase came from (v2.39.0): 'cash' only when the entry says so — everything else (BEVCO PDF imports, older
   manual / Excel rows) is BEVCO, the normal source; a manual row without an invoice number can be flipped by clicking its chip */
function recvSrc(r){ return (r&&r.src==='cash')?'cash':'bevco'; }
function recvSrcChip(r,i){ const cash=recvSrc(r)==='cash'; const manual=!r.inv;
  return `<span class="lrinv ${cash?'cash':'bev'}${manual?' tog':''}" title="${cash?'Cash purchase':'BEVCO purchase'}${manual?' — click to switch':''}" ${manual?`onclick="recvToggleSrc(${i})"`:''}>${cash?'💵 CASH':'🧾 BEVCO'}</span>`; }
function recvToggleSrc(i){ const r=receivedStock[i]; if(!r||r.inv) return; if(recvSrc(r)==='cash') delete r.src; else r.src='cash'; bsv('recv',receivedStock); route(); }
let recvSrcF='all';
// a line that came out of a BEVCO PDF (its invoice is in the 📜 register) keeps its date / no / qty as printed; everything else is editable
function recvImported(r){ return !!(r && r.inv && typeof invoices!=='undefined' && invoices.some(v=>String(v.no)===String(r.inv))); }
function recvSetField(i,f,v){ const r=receivedStock[i]; if(!r) return;
  if(f==='qty'){ const n=evalNum(v); r.qty=(n===''||isNaN(+n))?0:+n; }
  else if(f==='date'){ r.date=String(v||'').trim(); }
  else if(f==='inv'){ const s=String(v||'').trim(); if(s) r.inv=s; else delete r.inv; }
  else if(f==='item'){ const nm=String(v||'').replace(/\s+/g,' ').trim().toUpperCase(); if(!nm){ route(); return; } const ex=findRawExact(nm)||findRaw(nm); r.item=ex?ex.item:nm; r.group=ex?(ex.group||''):(r.group||''); }
  _recvRateDrop(); bsv('recv',receivedStock); route(); }
function recvLand(r){ return (r&&r.land!=null&&r.land!=='')?(+r.land||0):landOf(r?r.item:''); }
function recvInvLand(r){ return (r&&r.land!=null&&r.land!=='')?(+r.land||0):0; }
function recvVal(r){ return fnum(r&&r.qty)*recvLand(r); }
function recvSetLand(i,v){ const r=receivedStock[i]; if(!r) return;   // edits THIS entry's rate only — the Item Master rate stays the client's
  if(v===''||v==null){ delete r.land; } else r.land=fnum(v);
  _recvRateDrop(); bsv('recv',receivedStock); route(); }
/* ONE date rule for BOTH registers — Purchase (v2.106.0) and the Issue Register (v2.107.0). A register reads
   in DATE order, never in the order things were uploaded or typed (client: "AME AGE PORE UPLOAD KORLAU JANO
   DATE WISH MENTAIN HOY"). A blank or malformed date sorts LAST, so an entry still waiting for its date sits
   at the bottom where it can be seen, not silently first. Named for the registers, not for one of them. */
function regDateKey(r){ const d=String((r&&r.date)||'').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '9999-12-31'; }

VIEWS.received = () => {
  _rvSelGuard();   /* a selection made against a different list is dropped — see _rvSel */
  const total=receivedStock.reduce((a,r)=>a+fnum(r.qty),0);
  const totalVal=receivedStock.reduce((a,r)=>a+recvVal(r),0);   // LANDING value = the main amount (each entry at its own invoice rate)
  const unmatched=receivedStock.filter(r=>!inRaw(r.item)).length;
  const DUP=recvDupInfo();
  const rows=receivedStock.map((r,i)=>({r,i})).filter(x=>{ const ok=inRaw(x.r.item);
    if(iq.rv){ const q=norm(iq.rv); if(!(norm(x.r.item)+' '+norm(x.r.inv||'')+' '+norm(x.r.shop||'')).includes(q)) return false; }   // item, invoice / bill no, or shop
    if(recvSrcF!=='all' && recvSrc(x.r)!==recvSrcF) return false;
    return recvFilter==='all'||(recvFilter==='ok'&&ok)||(recvFilter==='un'&&!ok)||(recvFilter==='dup'&&!!DUP.info[x.i]); });
  /* DATE ORDER, AND IT IS THE DISPLAY LIST THAT IS SORTED — receivedStock is NEVER reordered, because an
     entry's identity on this page IS its index in that array (delRecv(i) / recvSetField(i,…) / _rvSel, v2.105.0);
     x.i travels with the row, so every index stays pointing at the same entry. The sort is STABLE, so two
     entries on the same date keep the order they were entered in. And because the invoice groups below are
     created in first-seen order, date-sorting the rows date-orders the INVOICES too, each one sitting at its
     earliest date — no second sort is needed. The Excel export has sorted this way since it was written
     (reportAoa 'recv'); this is the screen catching up with it. */
  rows.sort((a,b)=>regDateKey(a.r).localeCompare(regDateKey(b.r)));
  const bevVal=receivedStock.filter(r=>recvSrc(r)==='bevco').reduce((a,r)=>a+recvVal(r),0), cashVal=totalVal-bevVal;
  const nCash=receivedStock.filter(r=>recvSrc(r)==='cash').length, nBev=receivedStock.length-nCash;
  // one sheet row — same figures as before (qty, MRP, landing ₹/bot, qty × landing), royal styling only
  const rowHtml=({r,i},gk)=>{ const ok=inRaw(r.item); const mrp=invGet(r.item).mrp; const land=invGet(r.item).land;
    const q=fnum(r.qty), val=recvVal(r), qd=Number.isInteger(q)?fmt(q):String(r.qty); const eland=Math.round(recvLand(r)*100)/100;
    const imp=recvImported(r);
    const dk=DUP.info[i]; const dupPill=dk==='dup'?' <span class="lrinv dupx" title="Same bill / invoice no + same item appears more than once — a double entry; ✕ the extra one">⚠ duplicate</span>':dk==='coll'?' <span class="lrinv dupc" title="Same invoice, same name, different landed rates — two different BEVCO products were mapped onto one Item Master name; 🔧 Fix names gives each its own">⚠ 2 products · 1 name</span>':dk==='maybe'?' <span class="lrinv dupm" title="Same date, item, quantity and source as another entry, with no bill no — check whether it was entered twice">? same day·item·qty</span>':'';
    return `<tr class="${ok?'':'row-alert'}${recvSrc(r)==='cash'?' rvcash':''}${dk==='coll'?' rvcoll':dk?' rvdup':''}">
      <td style="width:34px"><input type="checkbox" class="rvsel selcb" data-n="${i}" data-g="${esc(gk||'')}" ${_rvSel.has(String(i))?'checked':''} title="Select this entry" onchange="rvSelToggle(this)"></td>
      <td class="nowrap">${imp?(r.date||'—'):`<input class="cell-input rvdate" type="date" value="${esc(r.date||'')}" title="Purchase date — editable" onchange="recvSetField(${i},'date',this.value)">`}</td>
      <td title="${esc(r.inv||'')}">${recvSrcChip(r,i)}${dupPill}${imp?(r.inv?` <span class="lrinv">${esc(String(r.inv).split('/').slice(-3).join('/'))}</span>`:''):`<input class="cell-input rvinv" value="${esc(r.inv||'')}" placeholder="${recvSrc(r)==='cash'?'bill no':'invoice no'}" title="${recvSrc(r)==='cash'?'Shop bill / memo no':'Invoice no'} — editable" onchange="recvSetField(${i},'inv',this.value)">`}</td>
      <td class="lrname"><input class="cell-input rvitem" list="rawItems" value="${esc(r.item)}" title="Item — editable: pick your Item Master item or type; the group follows" onchange="recvSetField(${i},'item',this.value)"></td>
      <td>${ok?`<span class="pill gray">${findRaw(r.item).group}</span>`:redBadge()}</td>
      <td class="num">${imp?`<span class="lrsg ${q>0?'plus':'zero'}">${q>0?'+':''}${qd}</span>`:`<input class="cell-input rvqty" value="${esc(String(r.qty==null?'':r.qty))}" placeholder="0" title="Bottles — editable (12+12 works)" onchange="recvSetField(${i},'qty',this.value)">`}</td>
      <td class="num"><input class="cell-input" style="width:60px" value="${mrp!=null?mrp:''}" placeholder="₹" title="MRP (₹) — printed on the bottle / invoice" onchange='invSet(${JSON.stringify(r.item)},"mrp",this.value);route()'></td>
      <td class="num"><input class="cell-input lrland" value="${eland||''}" placeholder="${mrp!=null?mrp:'₹'}" title="Landing ₹ per bottle for THIS entry (its BEVCO invoice, fees included) — the Item Master rate is separate and values the stock pages" onchange="recvSetLand(${i},this.value)"></td>
      <td class="num"><span class="lrval">${val?('₹ '+fmt(Math.round(val))):'<span class="muted">—</span>'}</span></td>
      <td class="right nowrap">${ok?'':`<button class="btn btn-gold btn-sm" onclick='openAddToRaw(${JSON.stringify(r.item)})'>＋ Item Master</button> `}<button class="btn btn-danger btn-sm" onclick="delRecv(${i})">✕</button></td></tr>`; };
  // the sheet reads like a purchase register: entries grouped under their invoice (first-seen order = import order),
  // each invoice with a gold header (no · date · items) and a subtotal (bottles · landing ₹). Entries without an
  // invoice number (manual / Excel) sit under one "Manual · Excel" group; a sheet with ONLY such entries stays flat.
  const rvGroups=[]; const rvIx={};
  rows.forEach(x=>{ const k=recvSrc(x.r)==='cash'?'💵':(x.r.inv?String(x.r.inv):''); if(rvIx[k]==null){ rvIx[k]=rvGroups.length; rvGroups.push({k,items:[]}); } rvGroups[rvIx[k]].items.push(x); });
  const flat = rvGroups.length===1 && rvGroups[0].k==='';
  const gLabel=k=> k==='💵' ? '💵 Cash purchases' : (k ? '🧾 Invoice '+esc(k) : '🧾 BEVCO · manual entries');
  const gShort=k=> k==='💵' ? 'Cash' : (k ? esc(String(k).split('/').slice(-3).join('/')) : 'BEVCO manual');
  const body=rvGroups.map(g=>{
    const its=g.items, gQ=its.reduce((a,x)=>a+fnum(x.r.qty),0), gV=its.reduce((a,x)=>a+recvVal(x.r),0);
    const d0=its[0].r.date||'';
    const gAll=its.length>0 && its.every(x=>_rvSel.has(String(x.i)));
    const head=flat?'':`<tr class="grp-row lrgrp"><td colspan="10"><input type="checkbox" class="rvselg selcb" data-g="${esc(g.k)}" ${gAll?'checked':''} title="Select every entry on this invoice" onchange="rvSelGroup(this)"> <span class="g">${gLabel(g.k)}</span><span class="n">${d0?esc(d0)+' · ':''}${its.length} item${its.length===1?'':'s'}</span></td></tr>`;
    const sub=flat?'':`<tr class="lrsub"><td colspan="5" class="right"><strong>${gShort(g.k)} — TOTAL</strong></td>
      <td class="num"><strong class="lrsg ${gQ>0?'plus':'zero'}">${gQ>0?'+':''}${fmt(gQ)}</strong></td><td colspan="2" class="right muted" style="font-size:10.5px">landing amount</td>
      <td class="num"><strong class="lrval">₹ ${fmt(Math.round(gV))}</strong></td><td></td></tr>`;
    return head+its.map(x=>rowHtml(x,g.k)).join('')+sub;
  }).join('')
    || '<tr><td colspan="10" class="center muted" style="padding:24px">Nothing here yet — upload a 🧾 BEVCO invoice, the liquor-receive Excel, or ＋ Add an entry.</td></tr>';
  const shownVal=rows.reduce((a,x)=>a+recvVal(x.r),0);
  const shownN=rows.length, shownSel=rows.filter(x=>_rvSel.has(String(x.i))).length;
  const ft=(id,l)=>`<div class="tab ${recvFilter===id?'active':''}" onclick="recvTab('${id}')">${l}</div>`;
  const fs=(id,l)=>`<div class="tab ${recvSrcF===id?'active':''}" onclick="recvSrcTab('${id}')">${l}</div>`;
  // ---- Royal looks (charts driven by the same real data) ----
  const look=pref.recvLook||'def';
  const SER="font-family:Georgia,'Times New Roman',serif";
  const byGroup={}, byDay={}; let mVal=0;
  receivedStock.forEach(r=>{ const ok=inRaw(r.item); const v=recvVal(r);
    const g=ok?findRaw(r.item).group:'⚠ unmatched'; byGroup[g]=(byGroup[g]||0)+v;
    const d=r.date||'—'; byDay[d]=(byDay[d]||0)+v; if(ok) mVal+=v; });
  const gTop=Object.entries(byGroup).sort((a,b)=>b[1]-a[1]);
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#3a2f1c','#2a2620'];
  const dotc=c=>`<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c};margin-right:4px"></span>`;
  const legend=gTop.slice(0,4).map((g,i)=>`${dotc(GOLDS[i])}${esc(g[0])} <strong style="color:var(--text)">₹ ${fmt(g[1])}</strong>`).join('<br>');
  const pieCard=(id,title,lg,h)=>`<div class="card" style="flex:1;min-width:220px"><div class="card-head"><h3 style="${SER};color:var(--gold)">${title}</h3></div>
    <div class="card-body" style="display:flex;gap:12px;align-items:center"><div style="width:${h||120}px;height:${h||120}px;flex:none;position:relative"><canvas id="${id}"></canvas></div>
    <div style="font-size:11px;color:var(--text-muted);line-height:1.9">${lg||''}</div></div></div>`;
  // group-wise value ledger — click a group to open its items
  const grpItems={}; receivedStock.forEach(r=>{ const ok=inRaw(r.item); const g=ok?findRaw(r.item).group:'⚠ unmatched'; (grpItems[g]=grpItems[g]||[]).push(r); });
  const topLedger=gTop.map(([g,val])=>{ const its=grpItems[g]||[]; const open=rvGrpOpen===g;
    return `<div style="border-bottom:1px solid var(--border-soft)">
      <div class="flex between items-center" style="padding:5px 0;cursor:pointer;gap:8px" onclick='rvGrpToggle(${jatt(g)})'>
        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:12px"><span class="muted">${open?'▾':'▸'}</span> <strong>${esc(g)}</strong> <span class="muted" style="font-size:10.5px">· ${its.length} entr${its.length===1?'y':'ies'}</span></span>
        <strong class="gold" style="font-size:12px">₹ ${fmt(val)}</strong></div>
      ${open?its.map(r=>`<div class="flex between" style="padding:3px 0 3px 18px;font-size:11.5px;color:var(--text-muted);gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${r.item} <span style="font-size:10px">· ${r.date||'—'}</span></span><span class="nowrap">${fmt(r.qty)} × ₹${fmt(recvLand(r))} = <strong class="gold">₹ ${fmt(Math.round(recvVal(r)))}</strong></span></div>`).join(''):''}
    </div>`; }).join('')||'<span class="muted" style="font-size:12px">no entries</span>';
  let royalHtml='';
  if(look==='donut'){
    royalHtml=`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px">${pieCard('rvC1','🥇 Group-wise value',legend)}
      <div class="card" style="flex:1.3;min-width:260px"><div class="card-head"><h3 style="${SER};color:var(--gold)">Group-wise value — click a group</h3></div><div class="card-body">${topLedger}</div></div></div>`;
  } else if(look==='trend'){
    royalHtml=`<div class="card" style="margin-bottom:14px"><div class="card-head"><h3 style="${SER};color:var(--gold)">🥂 Receive value — trend (₹/day)</h3></div>
      <div class="card-body"><div style="height:150px;position:relative"><canvas id="rvC2"></canvas></div></div></div>`;
  } else if(look==='tri'){
    royalHtml=`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px">
      ${pieCard('rvC3','Matched vs Unmatched (qty)','' ,100)}
      ${pieCard('rvC4','Top group share (₹)','',100)}
      <div class="card" style="flex:1.3;min-width:240px"><div class="card-head"><h3 style="${SER};color:var(--gold)">By day (₹)</h3></div>
        <div class="card-body"><div style="height:110px;position:relative"><canvas id="rvC7"></canvas></div></div></div></div>`;
  } else if(look==='gauge'){
    const pct=totalVal? Math.round(mVal/totalVal*100):0;
    royalHtml=`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px">
      <div class="card" style="width:250px;flex:none"><div class="card-head"><h3 style="${SER};color:var(--gold)">👑 Matched value</h3></div>
        <div class="card-body" style="text-align:center"><div style="height:110px;position:relative"><canvas id="rvC5"></canvas></div>
        <div style="${SER};font-size:22px;color:var(--gold);margin-top:-34px">${pct}%</div><div class="muted" style="font-size:11px">of ₹ ${fmt(totalVal)}</div></div></div>
      <div class="card" style="flex:1;min-width:280px"><div class="card-head"><h3 style="${SER};color:var(--gold)">Royal Receive Book</h3></div><div class="card-body">${topLedger}</div>
        <div class="card-body" style="border-top:1px solid var(--gold-dim);display:flex;justify-content:space-between"><span class="muted" style="${SER}">GRAND TOTAL</span><strong class="gold" style="${SER};font-size:16px">₹ ${fmt(totalVal)}</strong></div></div></div>`;
  } else if(look==='register'){
    royalHtml=`<div class="card" style="margin-bottom:14px"><div class="card-body" style="text-align:center;border-bottom:1px solid var(--gold)">
        <div style="${SER};font-size:10px;letter-spacing:3px;color:var(--text-dim);text-transform:uppercase">— ${esc(cfg.company||'Traffic Gastropub')} · Receive Register —</div>
        <div style="${SER};font-size:26px;color:var(--text);margin-top:4px">₹ ${fmt(totalVal)}</div>
        <div class="muted" style="font-size:11px"><strong class="gold">${fmt(total)} bot.</strong> · total landing amount · ${period.from} → ${period.to}</div></div>
      <div class="card-body" style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">
        <div style="flex:1.4;min-width:240px">${topLedger}</div>
        <div style="width:150px;flex:none;text-align:center"><div style="width:110px;height:110px;margin:0 auto;position:relative"><canvas id="rvC1"></canvas></div>
          <div style="height:40px;position:relative;margin-top:8px"><canvas id="rvC6"></canvas></div></div></div></div>`;
  }
  return `
    <div class="page-head"><div><h1>Purchase</h1><p>Upload the liquor-receive Excel (auto-reads <strong>Date · Item · Qty</strong>); group matched from Item Master. Unmatched names turn red — add them to Item Master.</p></div>
      <div class="page-actions">
        <select class="input" style="width:auto;padding:6px 9px;font-size:12px" title="Royal look" onchange="setRecvLook(this.value)">
          ${[['def','① Default'],['donut','② Royal Donut'],['trend','③ Champagne Trend'],['tri','④ Imperial Tri-Chart'],['gauge','⑤ Crown Gauge'],['register','⑥ Monogram Register']].map(o=>`<option value="${o[0]}" ${look===o[0]?'selected':''}>${o[1]}</option>`).join('')}
        </select>
        <label class="btn btn-sm btn-gold" style="cursor:pointer" title="Upload the WBSBCL BEVCO invoice PDF — items, MRP & fees auto-read">🧾 BEVCO Invoice<input type="file" accept=".pdf" multiple style="display:none" onchange="bevcoUpload(this)"></label>
        <button class="btn btn-sm" onclick="bevcoList()">📜 Invoices${invoices.length?' ('+invoices.length+')':''}</button>
        <label class="btn btn-sm" style="cursor:pointer">📂 Upload Excel/CSV<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="uploadReceived(this)"></label>
        <button class="btn btn-sm" onclick="openRecvAdd()">＋ Add</button>
        <button class="btn btn-sm" onclick="openCashInv()" title="Photograph a shop bill — number, date, items, rates and quantities are read and shown for checking">📷 Cash Invoice</button>
        <button class="btn btn-sm" onclick="expReport('recv','xlsx')" title="Download this sheet as Excel">📊 Excel</button>
        <button class="btn btn-sm" onclick="printSheet('recv')" title="Clean print of this sheet — Save as PDF from the dialog">🖨 Print</button>
        ${nCash?`<button class="btn btn-danger btn-sm" onclick="clearCashRecv()" title="Delete every cash purchase entry — BEVCO entries stay">🗑️ Clear cash (${nCash})</button>`:''}
        <button class="btn btn-danger btn-sm" onclick="clearAllRecv()">🗑️ Clear All</button></div></div>
    ${(()=>{ // royal head (v2.32.0) — same figures the old stat strip showed, plus honest sub-lines; nothing recomputed differently
      const nInv=new Set(receivedStock.map(r=>r.inv).filter(Boolean)).size;
      const nGrp=new Set(receivedStock.filter(r=>inRaw(r.item)).map(r=>findRaw(r.item).group)).size;
      const ds=receivedStock.map(r=>r.date).filter(Boolean).sort(); const span=ds.length?`${ds[0]} → ${ds[ds.length-1]}`:'';
      const pct=totalVal>0?Math.round(mVal/totalVal*100):100;   // share of the landing value that is matched to Item Master
      const avg=total>0?totalVal/total:0;
      return `<div class="card lrflow rvflow">
      <div class="lrf-head"><div class="t">Purchase</div><div class="f">Landing Amount <b>=</b> Bottles <b>×</b> Landing ₹/bottle <span class="p">· invoice fees included${span?' · '+esc(span):''}</span></div></div>
      <div class="lrf-body">
        <div class="lrf-steps">
          <div class="st"><div class="ic">🧾</div><div class="l">Invoices</div><div class="v">${fmt(nInv)}<small>nos</small></div><div class="m sub">${invoices.length?fmt(invoices.length)+' in register':'BEVCO PDF → auto'}</div></div>
          <div class="arr">›</div>
          <div class="st"><div class="ic">📋</div><div class="l">Entries</div><div class="v">${fmt(receivedStock.length)}<small>rows</small></div><div class="m sub">${fmt(nGrp)} group${nGrp===1?'':'s'}</div></div>
          <div class="arr">›</div>
          <div class="st rv"><div class="ic">🍾</div><div class="l">Bottles Received</div><div class="v">+${fmt(total)}<small>btl</small></div><div class="m ${unmatched?'bad':'ok'}">${unmatched?fmt(unmatched)+' unmatched — fix in red':'all matched to Item Master'}</div></div>
          <div class="arr">=</div>
          <div class="st cl"><div class="ic">♛</div><div class="l">Total Purchase</div><div class="v amt">₹ ${fmt(Math.round(totalVal))}</div><div class="m">🧾 BEVCO ₹ ${fmt(Math.round(bevVal))} <b style="color:var(--gold)">+</b> 💵 Cash ₹ ${fmt(Math.round(cashVal))}</div></div>
        </div>
        <div class="lrf-ring"><div class="ring" style="--pct:${pct}"><div class="in"><div class="k">Purchase value</div><div class="amt">₹ ${fmt(Math.round(totalVal))}</div><div class="k2">${fmt(total)} bottles · avg ₹ ${fmt(Math.round(avg))}</div><div class="k3 ${pct>=100?'ok':'bad'}">${pct}% matched</div></div></div></div>
      </div>
    </div>`; })()}
    ${royalHtml}
    ${DUP.n?`<div class="card noprint" style="margin-bottom:10px;border-color:var(--${DUP.nDup||DUP.n>DUP.nColl?'red':'amber'})"><div class="card-body" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:9px 14px;font-size:12px"><span style="color:var(--${DUP.nDup?'red':'amber'});font-weight:700">⚠ ${DUP.n} entr${DUP.n===1?'y needs':'ies need'} a look</span><span class="muted">${DUP.nDup?DUP.nDup+' entered twice (same bill / invoice no + item + rate) — ✕ the extra one':''}${DUP.nDup&&DUP.nColl?' · ':''}${DUP.nColl?DUP.nColl+' on one invoice share ONE Item Master name at different landed rates — two different BEVCO products mapped onto the same name (e.g. Old No. 7 and Gentleman Jack); give each its own':''}${(DUP.nDup||DUP.nColl)&&DUP.n>DUP.nDup+DUP.nColl?' · ':''}${DUP.n>DUP.nDup+DUP.nColl?(DUP.n-DUP.nDup-DUP.nColl)+' with the same day · item · qty and no bill no':''}.</span>${DUP.nColl?`<button class="btn btn-gold btn-sm" onclick="recvCollFix()">🔧 Fix names</button>`:''}<button class="btn btn-sm" style="background:var(--${DUP.nDup?'red':'amber'});color:#fff;border-color:transparent" onclick="recvTab('dup')">Show them</button></div></div>`:''}
    <div class="tabs">${ft('all','All ('+receivedStock.length+')')}${ft('ok','✅ Matched')}${ft('un','🔴 Unmatched ('+unmatched+')')}${DUP.n?ft('dup','⚠ Duplicates ('+DUP.n+')'):''}<span class="tabsep"></span>${fs('all','Both')}${fs('bevco','🧾 BEVCO ('+nBev+' · ₹ '+fmt(Math.round(bevVal))+')')}${fs('cash','💵 Cash ('+nCash+' · ₹ '+fmt(Math.round(cashVal))+')')}${rvSelBarHtml()}</div>
    <div class="card barinv recvtbl"><div class="card-head" style="flex-wrap:wrap;gap:8px"><div><h3>Purchase Register</h3><p>${rows.length} shown${iq.rv?' (filtered)':''}${flat?'':' · grouped by invoice'} · <span style="color:var(--gold)">date order</span></p></div>
      <div class="search" style="width:280px">🔎<input id="searchBox" placeholder="Search item / invoice / bill no…" value="${esc(iq.rv||'')}" oninput="isearch('rv',this.value)" title="Matches the item name, the invoice / bill number (or its last part) and the shop"></div></div>
      <div class="table-wrap" style="max-height:540px;overflow-y:auto"><table class="tbl rawhead">
      <thead><tr><th style="width:34px"><input type="checkbox" id="rvSelAll" class="selcb" ${shownN&&shownSel===shownN?'checked':''} title="Select all shown" onchange="rvSelAll(this.checked)"></th><th style="width:124px" title="The register is always in date order, oldest first — whatever order the entries were uploaded or typed in. Two entries on the same date keep the order they were entered. An entry with no date yet sits at the bottom.">Date <span style="color:var(--gold);font-weight:700">↑</span></th><th style="width:150px">Source · Invoice / Bill No</th><th>Item</th><th style="width:150px">Group / Match</th><th class="right" style="width:76px">Bottles</th><th class="right" style="width:66px">MRP ₹</th><th class="right nowrap" style="width:96px">Landing ₹/bot</th><th class="right nowrap" style="width:118px">Landing Amount ₹</th><th style="width:110px"></th></tr></thead>
      <tbody>${body}</tbody>${rawNamesDatalist()}
      <tfoot>${(()=>{ const sb=rows.filter(x=>recvSrc(x.r)==='bevco'), sc=rows.filter(x=>recvSrc(x.r)==='cash'); if(!sb.length||!sc.length) return '';
        const line=(lbl,arr)=>`<tr class="lrsub rvsplit"><td colspan="5" class="right">${lbl}</td><td class="num">+${fmt(arr.reduce((a,x)=>a+fnum(x.r.qty),0))}</td><td colspan="2"></td><td class="num">₹ ${fmt(Math.round(arr.reduce((a,x)=>a+recvVal(x.r),0)))}</td><td></td></tr>`;
        return line('🧾 BEVCO',sb)+line('💵 Cash',sc); })()}<tr class="lrsub" style="position:sticky;bottom:0"><td colspan="5" class="right"><strong>${rows.some(x=>recvSrc(x.r)==='cash')&&rows.some(x=>recvSrc(x.r)==='bevco')?'GRAND TOTAL (BEVCO + Cash)':'TOTAL'}${rows.length!==receivedStock.length?' (shown)':''}</strong></td><td class="num"><strong class="lrsg ${rows.length?'plus':'zero'}">${rows.length?'+':''}${fmt(rows.reduce((a,x)=>a+fnum(x.r.qty),0))}</strong></td><td colspan="2" class="right muted" style="font-size:10.5px">landing amount</td><td class="num"><strong class="lrval">₹ ${fmt(Math.round(shownVal))}</strong></td><td></td></tr></tfoot>
      </table></div></div>`;
};
function setRecvLook(v){ pref.recvLook=v; bsv('pref',pref); route(); }
AFTER.received = () => {
  if(typeof Chart==='undefined') return;
  const byGroup={}, byDay={}; let mVal=0, tVal=0, mQty=0, uQty=0;
  receivedStock.forEach(r=>{ const ok=inRaw(r.item); const v=recvVal(r);
    const g=ok?findRaw(r.item).group:'⚠ unmatched'; byGroup[g]=(byGroup[g]||0)+v;
    const d=r.date||'—'; byDay[d]=(byDay[d]||0)+v; tVal+=v;
    if(ok){ mVal+=v; mQty+=fnum(r.qty); } else uQty+=fnum(r.qty); });
  const gTop=Object.entries(byGroup).sort((a,b)=>b[1]-a[1]);
  const days=Object.keys(byDay).sort();
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#3a2f1c','#2a2620'];
  const mk=(id,cfg)=>{ const el=$('#'+id); if(el) CHARTS.push(new Chart(el,cfg)); };
  const noleg={plugins:{legend:{display:false}},responsive:true,maintainAspectRatio:false};
  mk('rvC1',{type:'doughnut',data:{labels:gTop.slice(0,6).map(g=>g[0]).concat(gTop.length>6?['Others']:[]),
    datasets:[{data:gTop.slice(0,6).map(g=>Math.round(g[1])).concat(gTop.length>6?[Math.round(gTop.slice(6).reduce((a,g)=>a+g[1],0))]:[]),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'62%'}});
  mk('rvC2',{type:'line',data:{labels:days,datasets:[{data:days.map(d=>Math.round(byDay[d])),borderColor:'#d8bd7f',
    backgroundColor:'rgba(216,189,127,.15)',fill:true,tension:.35,pointRadius:2,pointBackgroundColor:'#d8bd7f'}]},
    options:{...noleg,scales:{x:{ticks:{color:'#8a8272',font:{size:9}},grid:{display:false}},y:{ticks:{color:'#8a8272',font:{size:9}},grid:{color:'rgba(138,130,114,.12)'}}}}});
  mk('rvC3',{type:'doughnut',data:{labels:['Matched','Unmatched'],datasets:[{data:[mQty,uQty],
    backgroundColor:['#4ecf9d','#d96a5c'],borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'62%'}});
  mk('rvC4',{type:'doughnut',data:{labels:[gTop.length?gTop[0][0]:'—','Others'],
    datasets:[{data:[gTop.length?Math.round(gTop[0][1]):0, Math.round(gTop.slice(1).reduce((a,g)=>a+g[1],0))],
    backgroundColor:['#d8bd7f','#3a2f1c'],borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'62%'}});
  mk('rvC5',{type:'doughnut',data:{labels:['Matched','Rest'],datasets:[{data:[Math.round(mVal),Math.max(0,Math.round(tVal-mVal))],
    backgroundColor:['#d8bd7f','#2a2620'],borderColor:'#161a23',borderWidth:2}]},
    options:{...noleg,cutout:'72%',rotation:270,circumference:180}});
  mk('rvC6',{type:'line',data:{labels:days,datasets:[{data:days.map(d=>Math.round(byDay[d])),borderColor:'#d8bd7f',
    backgroundColor:'rgba(216,189,127,.12)',fill:true,tension:.35,pointRadius:0}]},
    options:{...noleg,scales:{x:{display:false},y:{display:false}}}});
  mk('rvC7',{type:'bar',data:{labels:days,datasets:[{data:days.map(d=>Math.round(byDay[d])),
    backgroundColor:days.map((d,i)=>i===days.length-1?'#d8bd7f':'#3a2f1c'),borderRadius:3}]},
    options:{...noleg,scales:{x:{ticks:{color:'#8a8272',font:{size:9}},grid:{display:false}},y:{ticks:{color:'#8a8272',font:{size:9}},grid:{color:'rgba(138,130,114,.12)'}}}}});
};
function clearAllRecv(){ modal('Clear All Purchases', `<p>Delete <strong>all ${receivedStock.length}</strong> purchase entries${(typeof invoices!=='undefined'&&invoices.length)?' and the <strong>'+invoices.length+'</strong> invoices in the BEVCO register':''}? This cannot be undone.</p><p class="muted" style="font-size:11.5px">The register goes with the entries, so the same PDFs can be imported again afterwards (they would otherwise be skipped as “already in the register”).</p>`,
  `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" style="background:var(--red);color:#fff" onclick="receivedStock=[];bsv('recv',receivedStock);if(typeof invoices!=='undefined'){invoices=[];bsv('invoices',invoices);}closeModal();route();toast('Cleared','All purchases and the invoice register removed','err')">Clear All</button>`); }
/* ---- MR by Photo — upload a handwritten MR/issue slip → read/confirm → add MR issues ---- */
let photoRecv=null;
function openPhotoRecv(){ if(!photoRecv) photoRecv={img:'', date:period.from, rows:[{item:'',qty:''}]};
  modal('📷 MR by Photo', photoRecvBody(), photoRecvFoot()); }
function photoRecvBody(){
  if(!photoRecv.img){
    return `<label class="btn btn-gold" style="cursor:pointer">📁 Choose / Capture photo<input type="file" accept="image/*" capture="environment" style="display:none" onchange="photoRecvLoad(this)"></label>
      <p class="muted" style="font-size:11.5px;margin-top:12px;line-height:1.6">Snap the handwritten MR slip, then read it and enter the items — names auto-match to Item Master; confirm to issue (Liquor Room → Bar).<br>⚠️ True auto-reading of handwriting (AI vision) needs the online app; for now you confirm/type from the photo.</p>`;
  }
  return `${rawNamesDatalist()}
    <div style="display:flex;gap:14px;flex-wrap:wrap">
      <div style="flex:1;min-width:210px"><img src="${photoRecv.img}" style="max-width:100%;border-radius:10px;border:1px solid var(--border)">
        <div class="flex gap-8 mt-8" style="flex-wrap:wrap">
          <label class="btn btn-sm" style="cursor:pointer">🔄 Change<input type="file" accept="image/*" capture="environment" style="display:none" onchange="photoRecvLoad(this)"></label>
          <button class="btn btn-sm" onclick="photoRecvOpenTab()" title="Opens the photo in a new tab — right-click there → Search with Google Lens">🔍 Open in Lens</button></div></div>
      <div style="flex:1.2;min-width:260px">
        <div class="field"><label>Date</label><input class="input" type="date" value="${photoRecv.date||period.from}" onchange="photoRecvSet('date',this.value)"></div>
        <div class="field"><label>🎯 Most accurate: <strong>🔍 Open in Lens</strong> → right-click the photo in the new tab → “Search with Google Lens” → Select text → Copy → paste below (auto-parses)</label>
          <textarea class="input" id="prPaste" style="height:56px;font-size:11.5px" placeholder="Paste the Lens-copied text here…" onpaste="setTimeout(photoRecvParse,80)"></textarea></div>
        <button class="btn btn-sm btn-block" id="prAutoBtn" onclick="photoRecvAuto()" style="margin-bottom:10px" title="Free OCR — less accurate on handwriting">🤖 Auto-read (free OCR)</button>
        <label class="muted" style="font-size:12px">Items (check & correct)</label>
        <div id="prRows" class="mt-8">${photoRecvRows()}</div>
        <button class="btn btn-sm mt-8" onclick="photoRecvAddRow()">＋ Add row</button>
      </div></div>`;
}
function photoRecvRowHtml(i,r){
  const rr=r.item?findRaw(r.item):null;
  const lr=rr?(fnum(invGet(rr.item).lrOpen)+receivedForItem(rr.item)-issuedForItem(rr.item)):null;
  const hint=r.item?(rr?`<span class="muted" style="font-size:10px;width:56px;text-align:right;flex:none" title="Liquor Room stock now">LR ${fmt(lr)}</span>`
                       :`<span style="font-size:10px;width:56px;text-align:right;flex:none;color:var(--red)" title="Not in Item Master — fix the name">✕ fix</span>`):'<span style="width:56px;flex:none"></span>';
  const sug=(r.item&&!rr)?mrVoiceClosest(r.item).slice(0,2):[];
  const chips=sug.length?`<div style="margin:-3px 0 7px 2px">${sug.map(n=>`<button class="btn btn-sm" style="font-size:10px;padding:2px 8px;margin-right:4px" onclick='photoRecvPickSug(${i},${JSON.stringify(n)})'>→ ${esc(n)}</button>`).join('')}</div>`:'';
  return `<div><div class="rline" style="gap:6px;margin-bottom:6px;align-items:center">
    <input class="input" style="flex:1;${r.item&&!rr?'border-color:var(--red);color:var(--red)':''}" list="rawItems" value="${esc(r.item||'')}" placeholder="item name…" onchange="photoRecvRowSet(${i},'item',this.value)">
    ${hint}
    <input class="input" style="width:60px" type="number" value="${r.qty||''}" placeholder="qty" onchange="photoRecvRowSet(${i},'qty',this.value)">
    ${photoRecv.rows.length>1?`<button class="btn btn-danger btn-sm" onclick="photoRecvDelRow(${i})">✕</button>`:''}
  </div>${chips}</div>`;
}
function photoRecvPickSug(i,name){ if(!photoRecv.rows[i]) return; photoRecv.rows[i].item=name; const el=$('#prRows'); if(el) el.innerHTML=photoRecvRows(); }
function photoRecvRows(){ return photoRecv.rows.map((r,i)=>photoRecvRowHtml(i,r)).join(''); }
// parse pasted OCR text (Google Lens etc): each line = [srno] NAME [UOM 750/330] [req] [issue] → item + qty(last small number)
function photoRecvParse(){
  const ta=$('#prPaste'); const txt=ta?String(ta.value):''; if(!txt.trim()){ toast('Empty','Paste the slip text first','err'); return; }
  const skip=/INDENT|SLIP|TRAFFIC|GASTROPUB|CITY CENTRE|DEPARTMENT|PARTICULAR|REQUISITION|RECEIVE|AUTHORIZE|ISSUE|FOR DATE|^DATE\b|KOL|UOM|SIGN/i;
  const out=[];
  txt.split(/\r?\n+/).forEach(line=>{
    let s=line.replace(/\t/g,'  ').trim(); if(!s||skip.test(s)) return;
    s=s.replace(/\b[oO](\d)/g,'0$1').replace(/(\d)[oO]\b/g,'$10');   // OCR O↔0 mixups (e.g. "O3" → "03")
    let sr=null; const mSr=s.match(/^\s*(\d{1,2})[).\s]+/);          // capture Sr-No → keeps the slip's serial order
    if(mSr){ sr=+mSr[1]; s=s.slice(mSr[0].length); }
    const nums=(s.match(/\d+/g)||[]).map(Number);
    let name=s.replace(/\d+/g,' ').replace(/[^A-Za-z&' ]/g,' ').replace(/\s+/g,' ').trim();
    if(name.replace(/[^A-Za-z]/g,'').length<4) return;               // too little text = junk line
    // Issue qty: never above 50 on a slip; also drop 750 broken into "7 50" by OCR
    const cand=[]; for(let k=0;k<nums.length;k++){ const n=nums[k];
      if(n<=0||n>50) continue;
      if(n===50&&k>0&&nums[k-1]===7) continue;                       // "7 50" = 750 UOM
      cand.push(n); }
    // a single number that is a bottle/keg size (30/60/90…) is the UOM column, not the issue qty
    const UOMS=[30,60,90,180,275,300,330,375,500,650,700,750,1000];
    const qty=(cand.length===1 && nums.length===1 && UOMS.includes(cand[0])) ? '' :
              (cand.length?cand[cand.length-1]:'');                  // Issue = last sensible number
    // match against Raw Data (Liquor Room names): exact/contains first, then smart OCR-fuzzy
    let it='';
    const f=mrVoiceFind(name);
    if(f) it=f;
    else { const bm=bestRawMatch(name); it = bm.score>=0.5 ? bm.name : name.toUpperCase(); }
    out.push({item:it, qty, _sr:(sr!=null?sr:900+out.length)});
  });
  if(!out.length){ toast('No items','Could not read any item line','err'); return; }
  out.sort((a,b)=>a._sr-b._sr);                                      // slip serial-wise
  photoRecv.rows=out.map(r=>({item:r.item, qty:r.qty})).concat([{item:'',qty:''}]);
  const el=$('#prRows'); if(el) el.innerHTML=photoRecvRows();
  const un=photoRecv.rows.filter(r=>r.item&&!findRaw(r.item)).length;
  toast('Read',out.length+' item(s) filled'+(un?' · '+un+' red = fix the name':''), un?'err':'ok');
}
function photoRecvSet(f,v){ photoRecv[f]=v; }
function photoRecvRowSet(i,f,v){ if(!photoRecv.rows[i]) return; photoRecv.rows[i][f]=v;
  if(f==='item'){ if(v.trim() && i===photoRecv.rows.length-1) photoRecv.rows.push({item:'',qty:''});
    const el=$('#prRows'); if(el) el.innerHTML=photoRecvRows(); } }   // re-render → red/LR hint updates instantly
function photoRecvAddRow(){ photoRecv.rows.push({item:'',qty:''}); const el=$('#prRows'); if(el) el.insertAdjacentHTML('beforeend', photoRecvRowHtml(photoRecv.rows.length-1, photoRecv.rows[photoRecv.rows.length-1])); }
function photoRecvDelRow(i){ photoRecv.rows.splice(i,1); if(!photoRecv.rows.length) photoRecv.rows=[{item:'',qty:''}]; const el=$('#prRows'); if(el) el.innerHTML=photoRecvRows(); }
function photoRecvLoad(inp){ const f=inp.files&&inp.files[0]; if(!f) return; if(f.size>10*1024*1024){ toast('Too big','Max 10 MB image','err'); return; }
  const rd=new FileReader(); rd.onload=()=>{ photoRecv.img=rd.result; closeModal(); openPhotoRecv(); }; rd.readAsDataURL(f); }
// open the photo in a new tab — there the browser's right-click "Search with Google Lens" menu is available
function photoRecvOpenTab(){ if(!photoRecv||!photoRecv.img) return;
  fetch(photoRecv.img).then(r=>r.blob()).then(b=>{ const u=URL.createObjectURL(b); window.open(u,'_blank'); }).catch(()=>toast('Failed','Could not open image','err')); }
// TRUE auto-read: downscale on canvas → free online OCR (OCR.space, handwriting engine) → same parser
function photoRecvAuto(){
  if(!photoRecv||!photoRecv.img){ toast('No photo','Choose a photo first','err'); return; }
  const btn=$('#prAutoBtn'); if(btn){ btn.disabled=true; btn.textContent='⏳ Reading… (online)'; }
  const img=new Image();
  img.onload=()=>{
    const sc=Math.min(1, 1400/Math.max(img.width,img.height));
    const c=document.createElement('canvas'); c.width=Math.round(img.width*sc); c.height=Math.round(img.height*sc);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const fd=new FormData();
    fd.append('base64Image', c.toDataURL('image/jpeg',0.85));
    fd.append('OCREngine','2'); fd.append('scale','true'); fd.append('language','eng'); fd.append('isTable','true');
    fetch('https://api.ocr.space/parse/image',{method:'POST',headers:{apikey:(cfg&&cfg.ocrKey)||'helloworld'},body:fd})
      .then(r=>r.json())
      .then(j=>{
        const t=j&&j.ParsedResults&&j.ParsedResults[0]&&j.ParsedResults[0].ParsedText;
        if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read from photo (online)'; }
        if(!t){ toast('Could not read', ((j&&j.ErrorMessage&&String(j.ErrorMessage))||'Free OCR struggles with handwriting')+' — use Lens paste, or 📂 Excel / Paste on the MR page','err'); return; }
        const ta=$('#prPaste'); if(ta) ta.value=t;
        photoRecvParse();
      })
      .catch(()=>{ if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read from photo (online)'; }
        toast('Offline?','Auto-read needs internet — use Lens paste, or 📂 Excel / Paste (works offline)','err'); });
  };
  img.onerror=()=>{ if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read from photo (online)'; } toast('Bad image','Could not load the photo','err'); };
  img.src=photoRecv.img;
}
function photoRecvFoot(){ return `<button class="btn" onclick="closeModal()">Cancel</button>${photoRecv&&photoRecv.img?`<button class="btn btn-gold" onclick="photoRecvConfirm()">✅ Confirm & Add</button>`:''}`; }
function photoRecvConfirm(){
  const valid=photoRecv.rows.filter(r=>(r.item||'').trim() && (+r.qty>0));
  if(!valid.length){ toast('Nothing','Add at least one item + qty','err'); return; }
  let n=0, un=0;
  valid.forEach(r=>{ let it=r.item.trim().toUpperCase(); if(!findRaw(it)){ const c=mrVoiceClosest(it); if(c.length) it=c[0]; } const rr=findRaw(it); if(!rr) un++;
    mrDetail.push({date:photoRecv.date||period.from, group:rr?rr.group:'', item:it, qty:+r.qty}); n++; });
  bsv('mr',mrDetail); photoRecv=null; closeModal(); route();
  toast('Issued',`${n} MR issue(s) added${un?' · '+un+' unmatched (red)':''}`, un?'err':'ok');
}
// Add an unmatched received item into Raw Data (and thus Liquor Room) via a popup
function openAddToRaw(item){
  const sizeM=(item.match(/(\d{2,5})\s*ML/i)||[])[1]; const sz=sizeM?sizeM+' ML':'750 ML';
  const cats=['IMFL WHISKY','OS WHISKY','OSBI WHISKY','IMFL VODKA','OS VODKA','IMFL RUM','OS RUM','IMFL GIN','IMFL GIN &LIQ','OS GIN &LIQ','IMFL BRANDY','OS BRANDY','IMFL BEER','BEER','DRAUGHT BEER','WINE','BREEEZER'];
  modal('Add to Item Master', `
    <div class="field"><label>Item</label><input class="input" id="arItem" value="${esc(item)}"></div>
    <div class="form-grid">
      <div class="field"><label>Category</label><select class="input" id="arCat" onchange="arGroupSuggest()">${cats.map(c=>`<option>${c}</option>`).join('')}</select></div>
      <div class="field"><label>Unit</label><select class="input" id="arUnit"><option>ML</option><option>PCS</option></select></div>
    </div>
    <div class="field"><label>Group (auto from category — editable, can be new)</label><input class="input" id="arGroup" value=""></div>
    <p class="muted" style="font-size:11.5px">Example group: <code>OS WHISKY 750 ML</code>, <code>IMFL GIN 350 ML</code>. Adds to Item Master → shows in Liquor Room & matches automatically.</p>
    <input type="hidden" id="arSize" value="${sz}">`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="saveAddToRaw()">Add to Item Master</button>`);
  arGroupSuggest();
}
function arGroupSuggest(){ const cat=$('#arCat').value, sz=$('#arSize').value; $('#arGroup').value=(cat+' '+sz).replace(/\s+/g,' ').trim(); }
function saveAddToRaw(){ const item=$('#arItem').value.trim().toUpperCase(), group=$('#arGroup').value.trim().toUpperCase()||'(UNGROUPED)';
  if(!item){ toast('Item?','Enter item','err'); return; }
  if(!inRaw(item)) rawData.push({item, group}); saveRaw();
  closeModal(); route(); toast('Added to Item Master',`${item} · ${group} — now matches everywhere`,'ok'); }
function uploadReceived(inp){
  const f=inp.files[0]; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page (xlsx.full.min.js)','err'); inp.value=''; return; }
  const reader=new FileReader();
  reader.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    const grid=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,blankrows:false});
    let hdr=-1, ci={};
    for(let r=0;r<Math.min(grid.length,20);r++){ const row=(grid[r]||[]).map(x=>norm(x));
      let it=row.findIndex(x=>/(^ITEM|PRODUCT|DESCRIPTION|BRAND)/.test(x)&&!/SUPPLIER/.test(x));
      if(it<0) it=row.findIndex(x=>/NAME/.test(x)&&!/SUPPLIER/.test(x));
      const q=row.findIndex(x=>/(^QTY|QUANTITY|^NOS)/.test(x));
      const d=row.findIndex(x=>/DATE/.test(x));
      const g=row.findIndex(x=>/(GROUP|CATEGORY)/.test(x));
      if(it>-1&&q>-1){ hdr=r; ci={d,it,q,g}; break; } }
    const C = hdr>-1 ? ci : {d:1,it:3,q:6,g:-1};   // positional fallback for the BEVCO report layout
    let added=0; const start=hdr>-1?hdr+1:0;
    for(let r=start;r<grid.length;r++){ const row=grid[r]||[];
      const item=(row[C.it]??'').toString().trim().toUpperCase(); if(!item||/^ITEM$/i.test(item)) continue;
      const qty=parseFloat((row[C.q]??'').toString().replace(/[^\d.\-]/g,'')); if(isNaN(qty)||qty===0) continue;
      const grp = (C.g>-1 ? (row[C.g]??'').toString().trim().toUpperCase() : '') || (findRaw(item)?findRaw(item).group:'');
      receivedStock.push({ date:excelDate(row[C.d]), item, qty, group:grp }); added++; }
    bsv('recv',receivedStock); inp.value=''; route();
    const um=receivedStock.filter(r=>!inRaw(r.item)).length;
    if(added) toast('Imported',`${added} rows · ${um?um+' unmatched (red)':'all matched Item Master'}`,'ok');
    else toast('Nothing added','Could not detect Item/Qty columns','err');
  }catch(err){ inp.value=''; toast('Upload failed', String(err.message||err),'err'); } };
  reader.readAsArrayBuffer(f);
}
/* ---- manual purchase entry: one bill, several item lines (v2.41.0) ----
   Date · Purchased from · Invoice/Bill no are the bill's; under them one row per item (item · qty · MRP · landing),
   ＋ Add item for the next line, one Add saves every row as its own entry sharing date/source/bill no. A row whose
   bill no + item already exists in the register is a double entry: the save asks first (see recvDupInfo). */
var _rcSrc='bevco', _rcRows=null, _rcHead=null;
function _rcNewRow(){ return {item:'', qty:1, mrp:'', land:''}; }
function openRecvAdd(){ _rcSrc='cash'; _rcRows=[_rcNewRow()]; _rcHead={date:period.from, inv:''}; recvAddRender(); }   // a hand-typed bill is a cash buy by default (client, 2026-09-19); BEVCO is the switch
function recvAddBody(){
  const H=_rcHead, rows=_rcRows.map((r,i)=>`<tr>
      <td class="muted num" style="width:26px">${i+1}</td>
      <td><input class="cell-input" id="rcIt${i}" list="rawItems" style="width:100%;text-align:left${r.item&&!findRawExact(r.item)?';border-color:var(--red)':''}" value="${esc(r.item)}" placeholder="item name (Item Master)" title="${r.item&&!findRawExact(r.item)?'Not in the Item Master — it will be added':'Item Master name'}" onchange="rcRowSet(${i},'item',this.value)"></td>
      <td class="num"><input class="cell-input" id="rcQ${i}" style="width:56px" value="${esc(String(r.qty))}" placeholder="1" title="Bottles — 12+12 works" onchange="rcRowSet(${i},'qty',this.value)"></td>
      <td class="num"><input class="cell-input" id="rcM${i}" style="width:72px" value="${esc(String(r.mrp))}" placeholder="MRP" title="MRP ₹ per bottle — saved on the item" onchange="rcRowSet(${i},'mrp',this.value)"></td>
      <td class="num"><input class="cell-input" id="rcL${i}" style="width:80px" value="${esc(String(r.land))}" placeholder="landing" title="Landing ₹ per bottle — this entry's own rate" onchange="rcRowSet(${i},'land',this.value)"></td>
      <td class="num muted" id="rcAmt${i}" style="font-size:11px;white-space:nowrap">${(+r.qty>0&&+r.land>0)?'₹ '+fmt(Math.round(+r.qty*+r.land)):'—'}</td>
      <td style="width:34px">${_rcRows.length>1?`<button class="btn btn-danger btn-sm rmx" onclick="rcDelRow(${i})">✕</button>`:''}</td></tr>`).join('');
  return `<div class="form-grid" style="margin-bottom:10px">
      <div class="field"><label>Date</label><input class="input" type="date" id="rcDate" value="${esc(H.date||'')}" onchange="_rcHead.date=this.value"></div>
      <div class="field"><label>Purchased from</label><div class="seg" id="rcSrc"><button type="button" class="${_rcSrc==='bevco'?'on':''}" data-v="bevco" onclick="rcSrcSet('bevco')">🧾 BEVCO</button><button type="button" class="${_rcSrc==='cash'?'on':''}" data-v="cash" onclick="rcSrcSet('cash')">💵 Cash</button></div><div class="muted" style="font-size:11px;margin-top:4px"><a href="#" style="color:var(--gold)" onclick="closeModal();openCashInv();return false">📷 or read a cash bill from a photo</a></div></div>
      <div class="field full"><label id="rcInvL">${_rcSrc==='cash'?'Bill no (optional)':'Invoice no (optional)'}</label><input class="input" id="rcInv" value="${esc(H.inv||'')}" placeholder="${_rcSrc==='cash'?'shop bill / memo no':'BEVCO invoice no'}" onchange="_rcHead.inv=this.value.trim()"></div>
    </div>
    <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl" style="min-width:640px"><thead><tr><th>#</th><th>Item (matches Item Master)</th><th class="right">Qty</th><th class="right">MRP ₹</th><th class="right">Landing ₹/bot</th><th class="right">Amount</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><button class="btn btn-sm" onclick="rcAddRow()">＋ Add item</button><span class="muted" id="rcSum" style="font-size:11px">${rcSumText()}</span></div>
    <div class="muted" style="font-size:11px;margin-top:8px">Landing ₹ is each line's own rate (Bottles × Landing = its amount). MRP typed here is saved on the item. The Item Master's own landing rate is not changed by a purchase.</div>
    ${rawNamesDatalist()}`;
}
function rcSumText(){ return `${_rcRows.length} line${_rcRows.length===1?'':'s'} on this bill · ₹ ${fmt(Math.round(_rcRows.reduce((a,r)=>a+((+r.qty>0&&+r.land>0)?+r.qty*+r.land:0),0)))}`; }
function rcAddLabel(){ const n=_rcRows.filter(r=>r.item&&+evalNum(r.qty)>0).length; return 'Add'+(n>1?' '+n+' items':''); }
function recvAddFoot(){ return `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="rcAddBtn" onclick="saveRecvAdd()">${rcAddLabel()}</button>`; }
function recvAddRender(focusRow){ const had=!!document.querySelector('.modal-back'); if(had) closeModal(); modal('Add Purchase Entry', recvAddBody(), recvAddFoot());
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
  if(focusRow!=null){ const inp=document.querySelectorAll('#modalBack tbody tr')[focusRow]; const f=inp&&inp.querySelector('input'); if(f) f.focus(); } }
function rcSrcSet(v){ _rcSrc=v==='cash'?'cash':'bevco'; recvAddRender(); }
function rcAddRow(){ _rcRows.push(_rcNewRow()); recvAddRender(_rcRows.length-1); }
function rcDelRow(i){ _rcRows.splice(i,1); if(!_rcRows.length) _rcRows.push(_rcNewRow()); recvAddRender(); }
// picking an item prefills MRP + landing from what the system already knows (only into boxes still empty)
function rcRowSet(i,f,v){ const r=_rcRows[i]; if(!r) return;
  if(f==='item'){ r.item=String(v||'').trim().toUpperCase(); const ex=findRawExact(r.item)||findRaw(r.item);
    if(ex){ const iv=invGet(ex.item); if(r.mrp==='' && iv.mrp!=null && iv.mrp!=='') r.mrp=iv.mrp; if(r.land==='' && landOf(ex.item)>0) r.land=Math.round(landOf(ex.item)*100)/100;
      const m=$('#rcM'+i), l=$('#rcL'+i); if(m&&m.value==='') m.value=r.mrp; if(l&&l.value==='') l.value=r.land; }
    const it=$('#rcIt'+i); if(it) it.style.borderColor=(r.item&&!findRawExact(r.item))?'var(--red)':''; }
  else if(f==='qty'){ const n=evalNum(v); r.qty=(n===''||isNaN(+n))?'':+n; const q=$('#rcQ'+i); if(q&&r.qty!=='') q.value=r.qty; }
  else r[f]=String(v||'').trim();
  // patch in place — a re-render here would steal the focus from the field the person is tabbing to
  const a=$('#rcAmt'+i); if(a) a.textContent=(+r.qty>0&&+r.land>0)?'₹ '+fmt(Math.round(+r.qty*+r.land)):'—';
  const sm=$('#rcSum'); if(sm) sm.textContent=rcSumText(); const b=$('#rcAddBtn'); if(b) b.textContent=rcAddLabel(); }
function rcItemPick(){}   // kept for old onclick strings
function saveRecvAdd(force){
  const H=_rcHead||{}; const inv=String(($('#rcInv')||{}).value||H.inv||'').trim(); const date=String(($('#rcDate')||{}).value||H.date||'').trim();
  const rows=_rcRows.map(r=>({...r, item:String(r.item||'').trim().toUpperCase(), qty:+evalNum(r.qty)||0})).filter(r=>r.item&&r.qty>0);
  if(!rows.length){ toast('Item?','Type at least one item with a quantity','err'); return; }
  if(!force && inv){ const d=recvDupCheck(inv, rows.map(r=>r.item)); if(d.length){ confirmAsk(`This ${_rcSrc==='cash'?'bill':'invoice'} <strong>${esc(inv)}</strong> already has <strong>${d.map(esc).join(', ')}</strong> in the register — adding again would be a <span style="color:var(--red)">double entry</span>. Add anyway?`, ()=>saveRecvAdd(true)); return; } }
  let added=0, total=0;
  rows.forEach(r=>{ const g=findRaw(r.item)?findRaw(r.item).group:'';
    const e={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6), date, item:r.item, qty:r.qty, group:g};
    if(_rcSrc==='cash') e.src='cash'; if(inv) e.inv=inv;
    if(r.land!=='' && !isNaN(+r.land)) e.land=Math.round(+r.land*10000)/10000;
    if(r.mrp!=='' && !isNaN(+r.mrp)){ e.mrp=+r.mrp; invSet(r.item,'mrp',+r.mrp); }       // MRP is the bottle's printed price → the item's
    receivedStock.push(e); added++; total+=r.qty*(e.land!=null?e.land:landOf(r.item)); });
  _recvRateDrop(); bsv('recv',receivedStock); closeModal(); _rcRows=null; route();
  toast('Added', added+' '+(_rcSrc==='cash'?'💵 cash':'🧾 BEVCO')+' purchase line'+(added===1?'':'s')+(inv?' on '+inv:'')+' · ₹ '+fmt(Math.round(total)), rows.every(r=>inRaw(r.item))?'ok':'err'); }
/* ---- double entries (v2.41.0) ----
   Same bill / invoice number + same item twice = a double entry (red). Without a bill number the app can only
   suspect: same date, item, quantity and source as another entry (amber). Shown on the rows, counted in a red card
   above the register with a Duplicates filter, and asked about before a manual or photo save. */
function recvDupCheck(inv, items){ const k=String(inv||'').trim(); if(!k) return []; const want=new Set(items.map(norm));
  return receivedStock.filter(r=>r.inv&&String(r.inv).trim()===k&&want.has(norm(r.item))).map(r=>r.item).filter((x,i,a)=>a.indexOf(x)===i); }
function recvDupInfo(){
  const byInv={}, byDay={}; const info={};
  receivedStock.forEach((r,i)=>{ const it=norm(r.item); if(r.inv){ const k=String(r.inv).trim()+''+it; (byInv[k]=byInv[k]||[]).push(i); }
    const d=(r.date||'')+''+it+''+fnum(r.qty)+''+recvSrc(r); (byDay[d]=byDay[d]||[]).push(i); });
  // same bill + same item twice: identical landed rates = the same line entered twice (dup, red); different rates = two
  // different BEVCO products mapped onto ONE Item Master name (coll, amber → 🔧 Fix names) (v2.47.0)
  const groups=[];
  Object.values(byInv).forEach(ix=>{ if(ix.length>1){ const rates=new Set(ix.map(i=>Math.round(fnum(receivedStock[i].land)*100))); const kind=rates.size>1?'coll':'dup';
    ix.forEach(i=>{ info[i]=kind; }); groups.push({ix, kind, inv:String(receivedStock[ix[0]].inv).trim(), item:receivedStock[ix[0]].item}); } });
  Object.values(byDay).forEach(ix=>{ if(ix.length>1 && ix.some(i=>!receivedStock[i].inv)) ix.forEach(i=>{ if(!info[i]) info[i]='maybe'; }); });
  const vals=Object.values(info);
  return {info, groups, n:vals.length, nDup:vals.filter(v=>v==='dup').length, nColl:vals.filter(v=>v==='coll').length};
}
/* ---- two BEVCO products on one Item Master name (v2.47.0) ----
   BEVCO lists a product once per invoice, so the same name twice on one invoice at different landed rates means two
   different products were mapped onto one name (JACK DANIEL'S OLD NO. 7 and GENTLEMAN JACK → JACK DANIELS WHISKY 750ML).
   The invoice register still holds each line's BEVCO name; an entry is matched to its line by landed rate. The modal
   shows both, suggests a house name for each (the matcher — the weaker line takes the alternative when both would land
   on one name), and on save moves the entry to that name, remembers the mapping (bevmap) and creates the item when new. */
var _rcColl=null;
function _recvInvLines(inv){ const reg=invoices.find(v=>String(v.no||'').trim()===String(inv||'').trim()); if(!reg||!reg.items) return [];
  const grand=(reg.fees&&reg.fees.total)||(reg.calc&&reg.calc.total)||0, base=(reg.calc&&reg.calc.base)||0; const factor=(base>0&&grand>0)?grand/base:1;
  return reg.items.map(x=>({name:x.name, bots:x.bots, mrp:x.mrp, amount:x.amount, rate:Math.round(x.amount*factor/(x.bots||1)*100)/100})); }
function recvCollFix(){
  const D=recvDupInfo(); const groups=D.groups.filter(g=>g.kind==='coll'); if(!groups.length){ toast('Nothing to fix','No invoice carries two products on one name','ok'); return; }
  const rows=[]; groups.forEach(g=>{ const lines=_recvInvLines(g.inv); const used=new Set();
    g.ix.forEach(i=>{ const r=receivedStock[i]; const rate=Math.round(fnum(r.land)*100);
      const ln=lines.find(l=>!used.has(l) && Math.round(l.rate*100)===rate) || null; if(ln) used.add(ln);
      rows.push({i, inv:g.inv, item:r.item, qty:r.qty, land:r.land, line:ln?ln.name:'', mrp:ln?ln.mrp:'', sug:r.item, m:null}); }); });
  rows.forEach(r=>{ if(!r.line) return; const m=bevcoMatch(r.line); r.m=m; r.sug=m.name||bevcoCleanName(r.line); });
  groups.forEach(g=>{ const gr=rows.filter(r=>g.ix.indexOf(r.i)>=0); const byName={}; gr.forEach(r=>{ (byName[norm(r.sug)]=byName[norm(r.sug)]||[]).push(r); });
    Object.values(byName).forEach(list=>{ if(list.length<2) return; list.sort((a,b)=>((b.m&&b.m.score)||0)-((a.m&&a.m.score)||0));
      list.slice(1).forEach(r=>{ r.sug=(r.m&&r.m.alt&&norm(r.m.alt)!==norm(list[0].sug))?r.m.alt:(r.line?bevcoCleanName(r.line):r.item); }); }); });
  _rcColl=rows;
  const body=`<p class="muted" style="font-size:12px;margin:0 0 8px">BEVCO lists a product once per invoice — the same name twice at different landed rates means two <strong>different</strong> products were mapped onto one Item Master name. Give each its own name (type or pick; a name not in the Item Master is created there and in the Liquor Room). The mapping is remembered for every future invoice.</p>
    <div class="table-wrap" style="max-height:380px;overflow:auto"><table class="tbl"><thead><tr><th>Invoice · BEVCO line</th><th>Now under</th><th>Item Master name</th><th class="right">Qty</th><th class="right">Landed ₹</th></tr></thead><tbody>
    ${rows.map((r,k)=>`<tr><td style="font-size:11.5px"><span class="muted">${esc(String(r.inv).slice(-13))}</span><br>${r.line?esc(r.line):'<span style="color:var(--amber)">line not found in the invoice register</span>'}</td><td style="font-size:11.5px">${esc(r.item)}</td>
      <td><input class="cell-input bmap ${norm(r.sug)!==norm(r.item)?'bmap-guess':''}" list="rawItems" id="rcCol${k}" style="text-align:left;width:260px" value="${esc(r.sug)}" oninput="recvCollEdit(${k})"><div id="rcColSt${k}" class="muted" style="font-size:10.5px;margin-top:2px">${findRawExact(r.sug)?'✔ in the Item Master':'＋ new item · '+esc(bevcoGuessGroup(r.line||r.sug))}</div></td>
      <td class="num">${fmt(r.qty)}</td><td class="num gold">₹ ${fmt(Math.round(fnum(r.land)*100)/100)}</td></tr>`).join('')}</tbody></table></div>${rawNamesDatalist()}`;
  modal('🔧 Two products on one name', body, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="recvCollApply()">💾 Save names</button>`);
  { const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide'); }
}
function recvCollEdit(k){ const inp=$('#rcCol'+k), st=$('#rcColSt'+k), r=(_rcColl||[])[k]; if(!inp||!st||!r) return; const v=inp.value.trim(); const ex=v&&findRawExact(v);
  st.textContent=ex?'✔ in the Item Master':(v?'＋ new item · '+bevcoGuessGroup(r.line||v):'type a name'); inp.classList.toggle('bmap-guess', !!v && (!ex || norm(v)!==norm(r.item))); }
function recvCollApply(){
  const rows=_rcColl||[]; let moved=0, created=0; const newNames=[];
  rows.forEach((r,k)=>{ const inp=$('#rcCol'+k); const v=inp?inp.value.trim():''; if(!v) return; const e=receivedStock[r.i]; if(!e) return;
    let ex=findRawExact(v); const name=ex?ex.item:v.toUpperCase();
    if(!ex){ const group=bevcoGuessGroup(r.line||name)||'BEVCO IMPORT'; rawData.push({item:name, group}); rebuildRawIdx(); ex=findRawExact(name); created++; newNames.push(name); }
    if(norm(name)!==norm(e.item)){ e.item=name; e.group=ex?ex.group:''; moved++; }
    if(r.line) bevMap[norm(r.line)]=name;                                                                    // remembered for every future invoice
    if(r.mrp && (invGet(name).mrp==null||invGet(name).mrp==='')) invSet(name,'mrp',r.mrp);
    if(invGet(name).land==null||invGet(name).land===''){ const l=fnum(e.land); if(l>0) invSet(name,'land',Math.round(l*100)/100); }   // the Item Master rate only where blank
  });
  _recvRateDrop(); bsv('recv',receivedStock); bsv('bevmap',bevMap); if(created) saveRaw(); _bevDupCache={ver:-1,list:null};
  closeModal(); _rcColl=null; route();
  toast('Names fixed', moved+' entr'+(moved===1?'y':'ies')+' moved'+(created?' · '+created+' new in Item Master + Liquor Room: '+newNames.join(', '):'')+' · mapping remembered', 'ok');
}
function clearCashRecv(){ const cash=receivedStock.filter(r=>recvSrc(r)==='cash'); if(!cash.length){ toast('No cash purchases','Nothing to clear','ok'); return; }
  const amt=cash.reduce((a,r)=>a+recvVal(r),0);
  confirmAsk(`Delete <strong>all ${cash.length}</strong> 💵 cash purchase entr${cash.length===1?'y':'ies'} (₹ ${fmt(Math.round(amt))})? BEVCO entries and the invoice register stay.`, ()=>{
    receivedStock=receivedStock.filter(r=>recvSrc(r)!=='cash'); _recvRateDrop(); bsv('recv',receivedStock); recvSrcF='all'; route(); toast('Cleared', cash.length+' cash purchase'+(cash.length===1?'':'s')+' removed','err'); }); }
/* ---- 📷 Cash invoice from a photo (v2.40.0) ----
   A shop bill (thermal print: shop · Inv_No · Inv_Date · Sl Items Rate Qty Amt · Tot · Paid By Cash) is photographed,
   read by the same free online OCR the MR-by-Photo tool uses (OCR.space, or a Google-Lens paste when offline /
   rate-limited), parsed by cashInvParse() and shown for checking: bill no, date, shop, total, one row per line with
   the Item Master item it matches (the BEVCO matcher, on a copy of the list with glued spellings like GIN750ML
   split so "Blue riband 750" finds it). Confirm → one cash purchase entry per row, rate = that bottle's landed
   cost. Every value is editable before it is saved; nothing is guessed silently — a misread rate is corrected from
   amount ÷ qty and unmatched names stay red until picked. */
let cashInv=null;
function openCashInv(){ if(!cashInv) cashInv={img:'', text:'', meta:null, rows:[], queue:[], total:0, done:0, sumN:0, sumAmt:0}; modal('📷 Cash Invoice — read from a photo', cashInvBody(), cashInvFoot()); }
function cashInvBody(){
  const c=cashInv; const parsed=!!c.meta;
  const pick=`<label class="btn btn-gold btn-sm" style="cursor:pointer">📷 ${c.img?'More photos':'Take / choose photos'}<input type="file" accept="image/*" multiple style="display:none" onchange="cashInvLoad(this)"></label>${c.total>1?` <span class="muted" style="font-size:11.5px">photo ${c.done+1} of ${c.total}${c.queue.length?' · '+c.queue.length+' waiting':''}</span>`:''}`;
  const top=c.img
    ? `<div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:8px"><img src="${c.img}" style="max-height:150px;max-width:220px;border-radius:8px;border:1px solid var(--border)">
        <div style="display:flex;flex-direction:column;gap:6px"><button class="btn btn-gold btn-sm" id="ciAutoBtn" onclick="cashInvAuto()">🤖 Auto-read (online)</button><button class="btn btn-sm" onclick="cashInvOpenTab()" title="Opens the photo in a tab — right-click → Search with Google Lens → copy the text → paste below">🔍 Open for Google Lens</button>${pick}</div></div>`
    : `<div style="margin-bottom:8px">${pick} <span class="muted" style="font-size:11.5px">or paste the bill's text below (Google Lens / any OCR)</span></div>`;
  const paste=`<details ${(parsed&&c.rows.length)?'':'open'} style="margin-bottom:8px"><summary class="muted" style="font-size:11.5px;cursor:pointer">Bill text${c.text?' (read)':''}</summary>
      <textarea class="input" id="ciPaste" rows="6" placeholder="INVOICE … Inv_No … Inv_Date … 1 WHITE MISCHIEF 750  680  3  2040 … Tot … Paid By Cash" style="font-family:monospace;font-size:11.5px">${esc(c.text||'')}</textarea>
      <button class="btn btn-sm" style="margin-top:6px" onclick="cashInvParseBtn()">🔎 Read this text</button></details>`;
  if(!parsed) return top+paste+rawNamesDatalist();
  const m=c.meta; const sum=c.rows.reduce((a,r)=>a+(+r.amt||0),0); const okSum=!m.total||Math.abs(sum-m.total)<=1;
  const rows=c.rows.map((r,i)=>`<tr>
      <td class="muted num" style="width:26px">${i+1}</td>
      <td style="font-size:11px;color:var(--text-dim);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.raw)}">${esc(r.raw)}</td>
      <td><input class="cell-input" list="rawItems" style="width:100%;text-align:left;${r.item?(findRawExact(r.item)?(r.sure?'':'border-color:var(--amber)'):'border-color:var(--red)'):'border-color:var(--red)'}" value="${esc(r.item||'')}" placeholder="pick your item… or type a new name" title="${r.item?(findRawExact(r.item)?(r.sure?'Matched to your Item Master':'Best guess — check'):'Not in your Item Master — will be ADDED under the category on the right'):'No match — pick from the Item Master, or type a new name'}" onchange="cashInvRowSet(${i},'item',this.value)">${(r.item&&!findRawExact(r.item))?'<div style="font-size:10px;color:var(--red);margin-top:2px">＋ new item — set its category →</div>':''}</td>
      <td>${cashInvCatCell(r,i)}</td>
      <td class="num"><input class="cell-input" style="width:64px" value="${r.rate}" onchange="cashInvRowSet(${i},'rate',this.value)"></td>
      <td class="num"><input class="cell-input" style="width:52px" value="${r.qty}" onchange="cashInvRowSet(${i},'qty',this.value)"></td>
      <td class="num"><input class="cell-input" style="width:74px" value="${r.amt}" onchange="cashInvRowSet(${i},'amt',this.value)"></td>
      <td><button class="btn btn-danger btn-sm" onclick="cashInvDelRow(${i})">✕</button></td></tr>`).join('');
  return top+paste+`
    <div class="form-grid" style="margin-bottom:8px">
      <div class="field"><label>Shop</label><input class="input" value="${esc(m.shop||'')}" onchange="cashInvSet('shop',this.value)"></div>
      <div class="field"><label>Bill / Invoice no</label><input class="input" value="${esc(m.no||'')}" onchange="cashInvSet('no',this.value)"></div>
      <div class="field"><label>Date</label><input class="input" type="date" value="${esc(m.date||'')}" onchange="cashInvSet('date',this.value)"></div>
      <div class="field"><label>Bill total ₹ (as printed)</label><input class="input" type="number" step="0.01" value="${m.total||''}" onchange="cashInvSet('total',this.value)"></div>
    </div>
    <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl" style="min-width:820px"><thead><tr><th style="width:26px">#</th><th style="width:120px">As printed</th><th style="width:250px">Your item (Item Master)</th><th style="width:170px">Category</th><th class="right">Rate ₹</th><th class="right">Qty</th><th class="right">Amount ₹</th><th style="width:40px"></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:12px"><button class="btn btn-sm" onclick="cashInvAddRow()">＋ Row</button>
      <span id="ciSum" style="color:${okSum?'var(--green)':'var(--amber)'}">Rows ₹ ${fmt(Math.round(sum))}${m.total?' · bill says ₹ '+fmt(Math.round(m.total))+(okSum?' ✔':' ⚠ check the rows'):''} · paid by <strong>${esc(m.paid||'cash')}</strong> → saved as 💵 Cash</span></div>
    <div class="muted" style="font-size:11px;margin-top:6px">Each row becomes one cash purchase entry: Rate = its landing ₹ per bottle (the amount is Qty × Rate). A typed name that is not in the Item Master is added to it.</div>
    ${rawNamesDatalist()}`;
}
function cashInvFoot(){ const c=cashInv||{}; const n=c.meta?c.rows.filter(r=>r.item&&+r.qty>0).length:0; const q=(c.queue||[]).length;
  return `<button class="btn" onclick="cashInvCancelAll()">${q?'Cancel all':'Cancel'}</button>${q?`<button class="btn" onclick="cashInvSkip()" title="Leave this photo out and go to the next">Skip →</button>`:''}${n?`<button class="btn btn-gold" onclick="cashInvConfirm()">✅ Add ${n} cash purchase${n===1?'':'s'}${q?' · next ('+q+' more)':''}</button>`:''}`; }
function cashInvRefresh(){ closeModal(); modal('📷 Cash Invoice — read from a photo', cashInvBody(), cashInvFoot());   // modal() stacks — replace, don't pile up
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide'); }
function cashInvLoad(inp){ const files=[...(inp.files||[])].filter(f=>f.size<=12*1024*1024); if(!files.length){ toast('No photo','Choose an image up to 12 MB','err'); return; }
  if(files.length<(inp.files||[]).length) toast('Skipped','Images over 12 MB were left out','err');
  if(!cashInv) cashInv={img:'', text:'', meta:null, rows:[], queue:[], total:0, done:0, sumN:0, sumAmt:0};
  cashInv.queue=files.slice(1); cashInv.total=(cashInv.done||0)+files.length;
  cashInvShow(files[0]); }
// one photo onto the screen (fresh state for it) → auto-read
function cashInvShow(f){ const rd=new FileReader(); rd.onload=()=>{ cashInv.img=rd.result; cashInv.text=''; cashInv.meta=null; cashInv.rows=[]; cashInvRefresh(); setTimeout(cashInvAuto,150); }; rd.readAsDataURL(f); }
function cashInvNext(){ const c=cashInv; if(!c) return;
  if(c.queue.length){ const f=c.queue.shift(); cashInvShow(f); return; }
  const n=c.sumN, amt=c.sumAmt, ph=c.total; cashInv=null; closeModal(); route();
  if(ph>1) toast('All photos done', ph+' photos · '+n+' cash entr'+(n===1?'y':'ies')+' · ₹ '+fmt(Math.round(amt)), 'ok'); }
function cashInvSkip(){ if(!cashInv) return; cashInv.done++; cashInvNext(); }
function cashInvCancelAll(){ cashInv=null; closeModal(); }
function cashInvOpenTab(){ if(!cashInv||!cashInv.img) return;
  fetch(cashInv.img).then(r=>r.blob()).then(b=>{ window.open(URL.createObjectURL(b),'_blank'); }).catch(()=>toast('Failed','Could not open the image','err')); }
// same free OCR the MR-by-Photo tool uses; a printed bill reads far better than handwriting
function cashInvAuto(){
  if(!cashInv||!cashInv.img){ toast('No photo','Choose a photo first','err'); return; }
  const btn=$('#ciAutoBtn'); if(btn){ btn.disabled=true; btn.textContent='⏳ Reading… (online)'; }
  const img=new Image();
  img.onload=()=>{
    const sc=Math.min(1, 1600/Math.max(img.width,img.height));
    const c=document.createElement('canvas'); c.width=Math.round(img.width*sc); c.height=Math.round(img.height*sc);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const fd=new FormData(); fd.append('base64Image', c.toDataURL('image/jpeg',0.88));
    fd.append('OCREngine','2'); fd.append('scale','true'); fd.append('language','eng'); fd.append('isTable','true');
    fetch('https://api.ocr.space/parse/image',{method:'POST',headers:{apikey:(cfg&&cfg.ocrKey)||'helloworld'},body:fd})
      .then(r=>r.json()).then(j=>{
        const t=j&&j.ParsedResults&&j.ParsedResults[0]&&j.ParsedResults[0].ParsedText;
        if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read (online)'; }
        if(!t){ const err=String((j&&(j.ErrorMessage||j.error))||''); const busy=/throttl|overload|E551|limit/i.test(err);
          toast(busy?'Free OCR is busy right now':'Could not read', busy?'The shared demo key is throttled — add your own free key in Settings → Company & Admin → Photo-reading key, or use 🔍 Google Lens and paste the text':(err||'The free OCR returned nothing')+' — try 🔍 Google Lens and paste the text','err'); return; }
        cashInv.text=t; cashInvApply(t);
      })
      .catch(()=>{ if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read (online)'; } toast('Offline?','Auto-read needs internet — use 🔍 Google Lens and paste the text','err'); });
  };
  img.onerror=()=>{ if(btn){ btn.disabled=false; btn.textContent='🤖 Auto-read (online)'; } toast('Bad image','Could not load the photo','err'); };
  img.src=cashInv.img;
}
function cashInvParseBtn(){ const t=($('#ciPaste')||{}).value||''; if(!t.trim()){ toast('No text','Paste the bill text first','err'); return; } cashInv.text=t; cashInvApply(t); }
function cashInvApply(text){
  const P=cashInvParse(text);
  P.rows.forEach(r=>{ const m=cashInvMatch(r.name); r.item=m.item; r.sure=m.sure; r.grp='';
    if(!r.item){ try{ const g=bevcoGuessGroup(r.name); if(g&&g!=='BEVCO IMPORT'&&rawGroups().indexOf(g)>=0) r.grp=g; }catch(e){} } });
  cashInv.meta=P.meta; cashInv.rows=P.rows; cashInvRefresh();
  if(!P.rows.length) toast('No item lines found','Check the text — each line needs name, rate, qty, amount (or add rows by hand)','err');
}
/* the bill text → {meta:{no,date,shop,paid,total}, rows:[{raw,name,rate,qty,amt}]} — pure, testable */
function cashInvParse(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n').map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
  const T=lines.join('\n'); const meta={no:'',date:'',shop:'',paid:'cash',total:0}; let m;
  // bill number: "Inv_No :- 2627-834341", "Bill No: 45", "lnv No:- …" (OCR l for I), "Receipt / Voucher / Memo / Ref No", or the keyword + ":" alone
  if((m=T.match(/(?:[Il1]nv(?:oice)?|Bill|Memo|Receipt|Rcpt|Voucher|Ref(?:erence)?|Txn|Order|Slip)[\s_.]*(?:No|Num|Number|#|ID)[\s_.]*[:\-.]*\s*([A-Z0-9][A-Z0-9\-\/]{2,})/i)) ||
     (m=T.match(/(?:[Il1]nv(?:oice)?|Bill|Memo|Receipt|Voucher)\s*[:#\-]+\s*([A-Z0-9][A-Z0-9\-\/]{2,})/i))) meta.no=m[1];
  const dm=T.match(/(?:Inv(?:oice)?[\s_.]*Date|Bill[\s_.]*Date|Date)\s*[:\-.]*\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/i) || T.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2})/);
  if(dm){ const y=dm[3].length===2?'20'+dm[3]:dm[3]; meta.date=`${y}-${String(dm[2]).padStart(2,'0')}-${String(dm[1]).padStart(2,'0')}`; }
  if((m=T.match(/Paid\s*(?:By|Mode|Through)?\s*[:\-]?\s*(Cash|Card|UPI|Credit|Online)/i))) meta.paid=m[1].toLowerCase();
  const hi=lines.findIndex(l=>/^(?:[^A-Za-z0-9]?\w\s+)?(tax\s*)?(invoice|bill|receipt|cash\s*memo|estimate)\s*$/i.test(l));
  meta.shop=(hi>=0&&lines[hi+1])?lines[hi+1]:(lines.find(l=>/[A-Za-z]{4,}/.test(l)&&!/\d{3,}/.test(l)&&!/^(sl|items?|desc)/i.test(l))||'');
  const hIx=lines.findIndex(l=>/(item|desc|particular|product)/i.test(l) && /(rate|qty|quantity|amt|amount|price)/i.test(l));
  let tIx=lines.findIndex((l,i)=>i>hIx && /^(tot\b|tot\.|total|grand|net|sub\s*total|g\.?\s*total)/i.test(l)); if(tIx<0) tIx=lines.length;
  // OCR sometimes breaks a line: "1 OLD MONK 750" then "680 1 680" — a lettered line with fewer than 2 trailing numbers takes the next numbers-only line
  const body=[]; const raw=lines.slice(hIx+1, tIx);
  for(let i=0;i<raw.length;i++){ const l=raw[i], nx=raw[i+1]||'';
    if(/[A-Za-z]/.test(l) && !/(\d[\d.,]*\s+){2,}\d[\d.,]*$/.test(l) && /^(\d[\d.,]*\s*){2,3}$/.test(nx)){ body.push(l+' '+nx); i++; } else body.push(l); }
  const rows=[];
  body.forEach(l=>{ if(/^(rupees|rs\.?\s+[a-z]|goods|it is|paid|thank|licen|time|gst|cgst|sgst|round)/i.test(l)) return;
    if(/\b(tot\.?|total|ltr|litre|liter|time)\b|\bqty\s*[:\-]/i.test(l)) return;                        // a totals / litres line is never an item row
    const mm=l.match(/^(?:\d{1,3}[.)]?\s+)?(.*?[A-Za-z].*?)\s+((?:\d+(?:[.,]\d+)?\s*){2,3})$/); if(!mm) return;
    const name=mm[1].replace(/[|:]+$/,'').replace(/^[^A-Za-z0-9]*[A-Za-z|)\]]\s+(?=\S)/,'').trim(); const cols=mm[2].trim().split(/\s+/).map(x=>+x.replace(/,/g,'')); if(cols.some(isNaN)) return;
    let rate=0,qty=0,amt=0;
    if(cols.length>=3){ rate=cols[cols.length-3]; qty=cols[cols.length-2]; amt=cols[cols.length-1];
      if(Math.abs(rate*qty-amt)>1 && Math.abs(rate*amt-qty)<=1){ const q=amt; amt=qty; qty=q; }      // "rate amt qty" layouts
      if(qty>0 && Math.abs(rate*qty-amt)>1) rate=Math.round(amt/qty*100)/100; }                          // a misread rate digit: amount ÷ qty wins
    else { qty=cols[0]; amt=cols[1]; if(qty>amt){ const t=qty; qty=amt; amt=t; } rate=qty?Math.round(amt/qty*100)/100:0; }
    if(!(qty>0)||!(amt>0)||qty>500||!Number.isInteger(qty)) return;                                    // bottles are whole numbers — 0.750 is a litre figure, not a qty
    const nm2=name.replace(new RegExp('^'+(rows.length+1)+'\\s+(?=[A-Za-z])'),'');
    rows.push({raw:nm2, name:nm2.toUpperCase(), rate, qty, amt}); });
  const sum=rows.reduce((a,r)=>a+r.amt,0);
  if(tIx<lines.length){ const cand=[]; for(let i=Math.max(0,tIx-1);i<=Math.min(lines.length-1,tIx+1);i++){ [...lines[i].matchAll(/(\d+(?:,\d{3})*(?:\.\d+)?)/g)].forEach(x=>{ const n=+x[1].replace(/,/g,''); if(!isNaN(n)&&n>0) cand.push(n); }); }
    if(cand.length){ if(sum){ cand.sort((a,b)=>Math.abs(a-sum)-Math.abs(b-sum)); meta.total=cand[0]; } else meta.total=Math.max.apply(null,cand); } }
  if(!meta.total || (sum && (meta.total<sum*0.5 || meta.total>sum*2))) meta.total=sum;   // nothing believable printed → Σ rows
  return {meta, rows};
}
/* "WHITE MISCHIEF 750" → the Item Master item. Runs the BEVCO matcher over a copy of the list whose glued spellings
   ("GIN750ML", "750ML") are split, and maps the answer back to the stored name. */
function cashInvMatch(name){
  const list=[], back={};
  rawData.forEach(r=>{ const n=String(r.item).replace(/([A-Z])(\d)/g,'$1 $2').replace(/(\d)(ML)\b/g,'$1 $2').replace(/\s+/g,' ').trim(); list.push({item:n, group:r.group}); back[norm(n)]=r.item; });
  const q=String(name||'').replace(/(\d{2,4})\s*ML\b/i,'$1 ML');
  let m=bevcoMatch(q,{list}); if(!m.name && !/ML\b/i.test(q) && /\d{2,4}$/.test(q)) m=bevcoMatch(q+' ML',{list});
  const item=m.name?(back[norm(m.name)]||m.name):''; return {item, sure:!!(item&&m.sure), top:m.top?(back[norm(m.top.name)]||m.top.name):''};
}
// matched → the item's own group (read-only); new name → the client's groups to pick from, or a new one
function cashInvCatCell(r,i){
  const ex=r.item?findRawExact(r.item):null;
  if(ex) return `<span class="pill gray" title="Your Item Master category for this item">${esc(ex.group||'(ungrouped)')}</span>`;
  if(!r.item) return '<span class="muted" style="font-size:11px">—</span>';
  const groups=rawGroups().filter(g=>g&&g!=='BEVCO IMPORT'); const cur=r.grp||'';
  if(r.grpNew) return `<input class="cell-input" style="width:100%;text-align:left;border-color:var(--amber)" value="${esc(cur)}" placeholder="new category name…" title="Type the new category" onchange="cashInvRowSet(${i},'grp',this.value)"> <a href="#" class="muted" style="font-size:10px" onclick="cashInvRowSet(${i},'grpNew',false);return false">pick existing</a>`;
  return `<select class="input" style="width:100%;padding:4px 6px;font-size:11.5px;${cur?'':'border-color:var(--amber)'}" title="Category for the new item" onchange="cashInvRowSet(${i},'grp',this.value)"><option value="">— choose category —</option>${groups.map(g=>`<option value="${esc(g)}" ${g===cur?'selected':''}>${esc(g)}</option>`).join('')}<option value="__new">＋ New category…</option></select>`;
}
function cashInvSet(f,v){ if(!cashInv||!cashInv.meta) return; cashInv.meta[f]=(f==='total')?(+v||0):v; const s=$('#ciSum'); if(s&&f==='total') cashInvRefresh(); }
function cashInvRowSet(i,f,v){ const r=cashInv&&cashInv.rows[i]; if(!r) return;
  if(f==='item'){ r.item=String(v||'').trim().toUpperCase(); r.sure=!!findRawExact(r.item); if(r.item&&!findRawExact(r.item)&&!r.grp){ try{ const g=bevcoGuessGroup(r.item); if(g&&g!=='BEVCO IMPORT'&&rawGroups().indexOf(g)>=0) r.grp=g; }catch(e){} } }
  else if(f==='grp'){ if(v==='__new'){ r.grpNew=true; r.grp=''; } else r.grp=String(v||'').replace(/\s+/g,' ').trim().toUpperCase(); }
  else if(f==='grpNew'){ r.grpNew=!!v; if(!r.grpNew) r.grp=''; }
  else { const n=+String(v).replace(/,/g,''); r[f]=isNaN(n)?0:n; if(f==='amt'&&r.qty>0) r.rate=Math.round(r.amt/r.qty*100)/100; else r.amt=Math.round(r.rate*r.qty*100)/100; }
  cashInvRefresh(); }
function cashInvAddRow(){ if(!cashInv||!cashInv.meta) return; cashInv.rows.push({raw:'(typed)', name:'', item:'', sure:false, rate:0, qty:1, amt:0}); cashInvRefresh(); }
function cashInvDelRow(i){ if(!cashInv||!cashInv.meta) return; cashInv.rows.splice(i,1); cashInvRefresh(); }
function cashInvConfirm(force){
  const c=cashInv; if(!c||!c.meta) return; const m=c.meta;
  const use=c.rows.filter(r=>r.item&&+r.qty>0); if(!use.length){ toast('Nothing to add','Pick an Item Master item on at least one row','err'); return; }
  if(!force && m.no){ const d=recvDupCheck(m.no, use.map(r=>r.item)); if(d.length){ confirmAsk(`Bill <strong>${esc(m.no)}</strong> already has <strong>${d.map(esc).join(', ')}</strong> in the register — adding again would be a <span style="color:var(--red)">double entry</span> (was this photo read before?). Add anyway?`, ()=>cashInvConfirm(true)); return; } }
  const date=m.date||new Date().toISOString().slice(0,10); let added=0, created=0, total=0;
  const missingCat=use.filter(r=>!findRawExact(r.item)&&!(r.grp||'').trim()); if(missingCat.length){ toast('Category?','Choose a category for the new item'+(missingCat.length>1?'s':'')+': '+missingCat.map(r=>r.item).join(', '),'err'); return; }
  const _ciMade=[];
  use.forEach(r=>{ let it=findRawExact(r.item); if(!it){ const nm=String(r.item).replace(/\s(\d{2,4})$/,' $1 ML').toUpperCase();
      const mk=newItemEverywhere(nm, (r.grp||'').trim()||'(ungrouped)');   // Item Master · Liquor Room · Tally · Beverage Control (v2.74.0)
      if(mk) _ciMade.push(mk); it=findRawExact(nm); created++; }
    const rate=+r.rate||(r.qty?Math.round(r.amt/r.qty*100)/100:0);
    const e={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6), date, item:it.item, qty:+r.qty, group:it.group||'', src:'cash', land:rate, mrp:rate};
    if(m.no) e.inv=String(m.no).trim(); if(m.shop) e.shop=String(m.shop).trim();
    const iv=invGet(it.item); if(iv.mrp==null||iv.mrp==='') invSet(it.item,'mrp',rate);
    receivedStock.push(e); added++; total+=(+r.qty)*rate; });
  _recvRateDrop(); const CIM=newItemCommit(_ciMade); bsv('recv',receivedStock); recvSrcF='all';
  toast('Cash invoice added', added+' entr'+(added===1?'y':'ies')+' · ₹ '+fmt(Math.round(total))+(m.no?' · bill '+m.no:'')+(CIM.items?' · '+CIM.items+' new item'+(CIM.items===1?'':'s')+' in Item Master + Liquor Room'+(CIM.brands?' + Tally Sheet + Beverage Control':''):''), 'ok');
  c.sumN+=added; c.sumAmt+=total; c.done++;
  if(c.queue.length){ cashInvNext(); } else { cashInv=null; closeModal(); route(); if(c.total>1) toast('All photos done', c.total+' photos · '+c.sumN+' cash entr'+(c.sumN===1?'y':'ies')+' · ₹ '+fmt(Math.round(c.sumAmt)), 'ok'); }
}
function delRecv(i){ confirmAsk('Delete this received-stock entry?', ()=>{ receivedStock.splice(i,1); bsv('recv',receivedStock);
  _rvSel.clear(); _rvSelLen=receivedStock.length;   /* every index after i has just moved */
  route(); toast('Deleted','Entry removed','err'); }); }

/* Purchase Register: tick rows (one invoice, or all shown) -> Delete selected (v2.105.0).
   THE OTHER TWO LISTS KEY THEIR SET BY NAME; THIS ONE CANNOT. A purchase register holds the
   same item over and over — the same bottle bought on four invoices is four entries — so an
   entry's only identity is its index in receivedStock, which is exactly what delRecv(i) and
   recvSetField(i,…) already use. Three things follow from that and none of them is optional:
     · the delete runs HIGHEST INDEX FIRST, because splicing a low index first slides every
       later one down by one and the second splice would then take the wrong row;
     · _rvSelGuard() throws the whole selection away the moment receivedStock changes length
       under it — an upload, a ✕, Clear All, a month roll — since those indices now point at
       different entries. One guard at the top of the view covers every path;
     · the tabs clear it too (recvTab / recvSrcTab): the rows behind a filter are not the rows
       in front of it.
   Ticking never re-renders — the bar updates in place, the way Item Master's does. */
var _rvSel=new Set(), _rvSelLen=-1;
function _rvSelGuard(){ if(_rvSelLen!==receivedStock.length){ _rvSel.clear(); _rvSelLen=receivedStock.length; } }
function _rvSelSum(){ let q=0, v=0; _rvSel.forEach(k=>{ const r=receivedStock[+k]; if(r){ q+=fnum(r.qty); v+=recvVal(r); } });
  return {n:_rvSel.size, q, v}; }
function rvSelToggle(cb){ _selMany(_rvSel,[cb],cb.checked); rvSelSync(); }
function rvSelAll(on){ _selMany(_rvSel,[...document.querySelectorAll('#view .rvsel')],on); document.querySelectorAll('#view .rvselg').forEach(x=>{ x.checked=on; }); rvSelSync(); }
function rvSelGroup(cb){ const g=cb.getAttribute('data-g'); _selMany(_rvSel,[...document.querySelectorAll('#view .rvsel')].filter(x=>x.getAttribute('data-g')===g),cb.checked); rvSelSync(); }
function rvSelClear(){ _rvSel.clear(); document.querySelectorAll('#view .rvsel, #view .rvselg, #rvSelAll').forEach(x=>{ x.checked=false; }); rvSelSync(); }
function recvTab(k){ recvFilter=k; rvSelClear(); route(); }
function recvSrcTab(k){ recvSrcF=k; rvSelClear(); route(); }
/* the bar carries the BOTTLES and the ₹ as well as the count — this list is money, and what a
   delete costs should be readable before the dialog, not only inside it. */
function rvSelBarHtml(){ const s=_rvSelSum();
  return `<span class="selbar" id="rvSelBar" style="${s.n?'':'display:none'}"><strong id="rvSelN">${s.n}</strong> selected<span class="muted" id="rvSelSum" style="font-size:11.5px">${s.n?fmt(s.q)+' btl · ₹ '+fmt(Math.round(s.v)):''}</span>`
    +`<button class="btn btn-sm seldel" onclick="rvSelDelete()">🗑 Delete selected</button><button class="btn btn-sm" onclick="rvSelClear()">Clear</button></span>`; }
function rvSelSync(){ const b=$('#rvSelBar'); if(!b) return; const s=_rvSelSum();
  b.style.display=s.n?'':'none';
  const n=$('#rvSelN'); if(n) n.textContent=s.n;
  const m=$('#rvSelSum'); if(m) m.textContent=s.n?fmt(s.q)+' btl · ₹ '+fmt(Math.round(s.v)):''; }
function rvSelDelete(){
  const ix=[..._rvSel].map(Number).filter(i=>receivedStock[i]).sort((a,b)=>b-a);   /* HIGHEST FIRST */
  if(!ix.length){ toast('Nothing selected','Tick the entries to remove first','err'); return; }
  const s=_rvSelSum();
  const list=ix.slice().sort((a,b)=>a-b).map(i=>{ const r=receivedStock[i];
    return `${esc(r.date||'—')} · ${esc(r.item)} · ${fmt(fnum(r.qty))} btl${r.inv?' · '+esc(String(r.inv).split('/').slice(-3).join('/')):''}`; });
  confirmAsk(`Delete <strong>${ix.length}</strong> purchase entr${ix.length===1?'y':'ies'} — <strong>${fmt(s.q)} bottles</strong>, <strong>₹ ${fmt(Math.round(s.v))}</strong> of landing amount?`
    +`<span class="muted" style="display:block;font-size:11.5px;margin-top:5px">The Liquor Room's <strong>Received</strong> drops by those bottles, so its Closing drops with it — that is the point of deleting a purchase. The items themselves stay on the Item Master, the Liquor Room and Beverage Control, and the invoice stays in 📜 Invoices.</span>`
    +`<span class="muted" style="display:block;font-size:11px;max-height:140px;overflow:auto;margin-top:6px">${list.join('<br>')}</span>`, ()=>{
    ix.forEach(i=>receivedStock.splice(i,1));
    bsv('recv',receivedStock); _rvSel.clear(); _rvSelLen=receivedStock.length;
    route(); toast('Deleted', ix.length+' entr'+(ix.length===1?'y':'ies')+' removed from the Purchase Register','err'); });
}

/* ============================================================
   3) MR DETAIL — easy manual issue (date · item search · qty · auto group)
   + AUTO entry (2026-07-17): ⚡ mirror Received Stock → issues (idempotent
   per-item deficit), 📂 Excel/CSV/paste bulk import with check-&-confirm.
   ============================================================ */
function mrAutoFromRecv(){
  const seen={}; receivedStock.forEach(r=>{ const k=norm(r.item);
    (seen[k]=seen[k]||{item:r.item, qty:0, date:r.date||period.from}).qty+=fnum(r.qty);
    if(String(r.date||'')>String(seen[k].date||'')) seen[k].date=r.date; });
  const issued={}; mrDetail.forEach(r=>{ const k=norm(r.item); issued[k]=(issued[k]||0)+fnum(r.qty); });
  const plan=Object.keys(seen).map(k=>({item:seen[k].item, date:seen[k].date, qty:seen[k].qty-(issued[k]||0)})).filter(p=>p.qty>0);
  if(!plan.length){ toast('Nothing to issue','Every received qty is already issued to the bar','ok'); return; }
  const tot=plan.reduce((a,p)=>a+p.qty,0);
  confirmAsk(`Auto-issue <strong>${plan.length} items · ${fmt(tot)} qty</strong> from Purchase → Bar?
    <div style="max-height:200px;overflow:auto;margin:8px 0;font-size:11.5px;line-height:1.8;border:1px solid var(--border-soft);border-radius:8px;padding:6px 10px">${plan.map(p=>`${esc(p.item)} — <strong>${fmt(p.qty)}</strong>`).join('<br>')}</div>
    <span class="muted" style="font-size:10.5px">Already-issued quantities are skipped, so pressing this again never doubles anything.</span>`, ()=>{
    plan.forEach(p=>{ const rr=findRaw(p.item);
      mrDetail.push({date:p.date||period.from, group:rr?rr.group:'', item:String(p.item).toUpperCase(), qty:p.qty}); });
    bsv('mr',mrDetail); closeModal(); route();
    toast('Auto MR done', plan.length+' issues created from Purchase','ok');
  });
}
var _mrImp=[];
function mrImportModal(){
  modal('📂 MR Import — Excel / CSV / Paste', `
    <p class="muted" style="font-size:11.5px">Excel/CSV columns: <strong>Item</strong> · <strong>Qty</strong> · <strong>Date</strong> (optional — else period start). Or copy-paste lines from Excel / WhatsApp: <code>ITEM NAME&nbsp;&nbsp;QTY</code> — one per line, qty at the end.</p>
    <textarea class="input" id="mrPaste" style="height:110px;font-family:monospace;font-size:11px;margin-top:8px" placeholder="OLD MONK XXX RUM 750 ML&#9;4&#10;KINGFISHER PREMIUM 650 ML&#9;12"></textarea>
    <div class="flex gap-8 mt-8" style="flex-wrap:wrap">
      <button class="btn btn-gold btn-sm" onclick="mrPasteParse()">＋ Read pasted lines</button>
      <label class="btn btn-sm" style="cursor:pointer">📂 Excel / CSV file<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="uploadMrExcel(this)"></label>
    </div>`,
    `<button class="btn" onclick="closeModal()">Close</button>`);
}
function mrPasteParse(){
  const txt=($('#mrPaste')&&$('#mrPaste').value)||''; if(!txt.trim()){ toast('Empty','Paste ITEM + QTY lines first','err'); return; }
  const rows=[];
  txt.split(/\r?\n/).forEach(line=>{ const s=line.trim(); if(!s) return;
    let parts=s.split('\t'); if(parts.length<2) parts=s.split(/\s{2,}/);
    if(parts.length>=2 && parts[parts.length-1].trim().match(/^\d+(\.\d+)?$/)){
      rows.push({item:parts.slice(0,-1).join(' ').trim(), qty:parseFloat(parts[parts.length-1])}); return; }
    const m=s.match(/^(.*?)[\s,·—-]+(\d+(?:\.\d+)?)$/);          // fallback: trailing number = qty
    if(m && m[1].trim() && !/^\d/.test(m[1].trim())) rows.push({item:m[1].trim(), qty:parseFloat(m[2])}); });
  mrImpPreview(rows);
}
function uploadMrExcel(inp){
  const f=inp.files[0]; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page (xlsx.full.min.js)','err'); inp.value=''; return; }
  const reader=new FileReader();
  reader.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    const grid=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,blankrows:false});
    let hdr=-1, ci={};
    for(let r=0;r<Math.min(grid.length,20);r++){ const row=(grid[r]||[]).map(x=>norm(x));
      let it=row.findIndex(x=>/(^ITEM|PRODUCT|DESCRIPTION|BRAND)/.test(x)&&!/SUPPLIER/.test(x));
      if(it<0) it=row.findIndex(x=>/NAME/.test(x)&&!/SUPPLIER/.test(x));
      const q=row.findIndex(x=>/(^QTY|QUANTITY|^NOS|ISSUE)/.test(x));
      const d=row.findIndex(x=>/DATE/.test(x));
      if(it>-1&&q>-1){ hdr=r; ci={d,it,q}; break; } }
    const C = hdr>-1 ? ci : {d:-1,it:0,q:1};        // no header → assume col A item, col B qty
    const rows=[]; const start=hdr>-1?hdr+1:0;
    for(let r=start;r<grid.length;r++){ const row=grid[r]||[];
      const item=(row[C.it]??'').toString().trim(); if(!item||/^ITEM$/i.test(item)) continue;
      const qty=parseFloat((row[C.q]??'').toString().replace(/[^\d.\-]/g,'')); if(isNaN(qty)||qty<=0) continue;
      rows.push({item, qty, date:C.d>-1?excelDate(row[C.d]):''}); }
    inp.value=''; mrImpPreview(rows);
  }catch(err){ inp.value=''; toast('Upload failed', String(err.message||err),'err'); } };
  reader.readAsArrayBuffer(f);
}
function mrImpPreview(rows){
  if(!rows||!rows.length){ toast('Nothing found','No ITEM + QTY lines detected','err'); return; }
  _mrImp=rows.map(r=>{ let it=String(r.item||'').trim().toUpperCase();
    if(it && !findRaw(it)){ const c=mrVoiceClosest(it); if(c.length) it=c[0]; }   // fuzzy snap to Raw Data
    return {date:r.date||period.from, item:it, orig:String(r.item||''), qty:fnum(r.qty)}; });
  const body=_mrImp.map((r,i)=>{ const ok=inRaw(r.item);
    return `<tr class="${ok?'':'row-alert'}">
      <td><input class="input" type="date" style="width:126px;padding:4px 6px;font-size:11.5px" value="${r.date}" onchange="_mrImp[${i}].date=this.value"></td>
      <td><input class="input" list="rawItems" style="width:100%;min-width:180px;padding:4px 6px;font-size:11.5px" value="${esc(r.item)}" title="read as: ${esc(r.orig)}" onchange="_mrImp[${i}].item=this.value.trim().toUpperCase()"></td>
      <td class="num"><input class="input" type="number" style="width:64px;padding:4px 6px;font-size:11.5px" value="${r.qty}" onchange="_mrImp[${i}].qty=+this.value||0"></td>
      <td>${ok?`<span class="pill gray">${esc(findRaw(r.item).group)}</span>`:redBadge()}</td></tr>`; }).join('');
  modal('✔ Check &amp; Confirm — '+_mrImp.length+' issues', `
    <p class="muted" style="font-size:11px">Red = not in Item Master yet — fix the name (suggestions appear as you type) or confirm as-is.</p>
    <div class="table-wrap" style="max-height:300px;overflow:auto;margin-top:6px"><table class="tbl">
      <thead><tr><th>Date</th><th>Item</th><th class="right">Qty</th><th>Group</th></tr></thead><tbody>${body}</tbody></table></div>
    ${rawNamesDatalist()}`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="mrImpConfirm()">💾 Add issues</button>`);
}
function mrImpConfirm(){
  let n=0, un=0;
  _mrImp.forEach(r=>{ const it=String(r.item||'').trim().toUpperCase(); if(!it||!(fnum(r.qty)>0)) return;
    const rr=findRaw(it); if(!rr) un++;
    mrDetail.push({date:r.date||period.from, group:rr?rr.group:'', item:it, qty:fnum(r.qty)}); n++; });
  bsv('mr',mrDetail); _mrImp=[]; closeModal(); route();
  if(n) toast('Imported', n+' issues added'+(un?' · '+un+' unmatched (red)':' · all matched'), un?'err':'ok');
  else toast('Nothing added','No valid rows (need item + qty > 0)','err');
}
let mrDraft=[{date:'', item:'', qty:''}];
let mrVoiceLang='en-US', mrVoiceOn=false, mrVoiceHeard='', mrVoiceItem='', mrVoiceDate='', mrVoiceMsg='', mrVoiceSuggest=[], mrVoiceStep='item', _mrRec=null;
VIEWS.mrdetail = () => {
  const WIN=mrDetail;                                    // every issue — this page is period-free (v2.73.0)
  const total=WIN.reduce((a,r)=>a+fnum(r.qty),0);
  const totalAmt=WIN.reduce((a,r)=>a+fnum(r.qty)*landOf(r.item),0);
  const RG=mrRegHtml(); const body=RG.body;   // rows of the register under the current search / filters (v2.49.1)
  // royal head figures (v2.32.0) — the same totals the old stat strip showed, plus today's issues and the
  // issued-of-available share (Liquor Room Opening + Received) that the Crown Gauge look already uses
  const NEG=mrNegTotal();                                // issued past the stock (v2.75.0)
  const nItems=new Set(WIN.map(r=>norm(r.item))).size;
  const mds=WIN.map(r=>r.date).filter(Boolean).sort(); const mspan=mds.length?`${mds[0]} → ${mds[mds.length-1]}`:'';
  const LT=lrTotals(), avail=LT.op+LT.rv, pctIs=avail>0?Math.min(100,Math.round(LT.is/avail*100)):0;
  const avgIs=total>0?totalAmt/total:0; const SRC=mrSrcCounts();
  return `
    <div class="page-head"><div><h1>Bar Stock Issue</h1><p>Liquor Room → Bar issues. Issue Slip: type the item, pick it, bottles, Enter — live stock beside it; the next line opens by itself.</p></div>
      <div class="page-actions">
        <button class="btn btn-sm" onclick="mrImportModal()" title="Bulk add from Excel / CSV or copy-paste lines">📂 Excel / Paste</button>
        <button class="btn btn-sm" onclick="openPhotoRecv()">📷 Photo</button>
        <button class="btn btn-sm" onclick="expReport('mrd','xlsx')" title="Download this sheet as Excel">📊 Excel</button>
        <button class="btn btn-sm" onclick="printSheet('mrd')" title="Clean print of this sheet — Save as PDF from the dialog">🖨 Print</button><button class="btn btn-danger btn-sm" onclick="clearAllMr()" title="Delete every issue in the register — the Liquor Room's Issued drops to nothing and its Closing rises by the same bottles. Asks first.">🗑️ Clear All</button></div></div>
    ${mrWinHtml()}
    <div class="card lrflow mrflow">
      <div class="lrf-head"><div class="t">Bar Stock Issue</div><div class="f">Issue Amount <b>=</b> Bottles issued <b>×</b> Landing ₹/bottle <span class="p">· Liquor Room → Bar · every date${mspan?' · '+esc(mspan):''}</span></div></div>
      <div class="lrf-body">
        <div class="lrf-steps">
          <div class="st"><div class="ic">📋</div><div class="l">Saved Issues</div><div class="v">${fmt(WIN.length)}<small>rows</small></div><div class="m sub">${fmt(nItems)} item${nItems===1?'':'s'}</div></div>
          <div class="arr">›</div>
          <div class="st is"><div class="ic">🍸</div><div class="l">Bottles Issued</div><div class="v">−${fmt(total)}<small>btl</small></div><div class="m sub">out of ${fmt(avail)} available in Liquor Room</div></div>
          <div class="arr">=</div>
          <div class="st cl"><div class="ic">♛</div><div class="l">Issue Amount</div><div class="v amt">₹ ${fmt(Math.round(totalAmt))}</div><div class="m">avg ₹ ${fmt(Math.round(avgIs))} / bottle</div>${(SRC.b.n&&SRC.c.n)?`<div class="m sub">🧾 ₹ ${fmt(Math.round(SRC.b.a))} <span class="mu">+</span> 💵 ₹ ${fmt(Math.round(SRC.c.a))}</div>`:''}</div>
          <div class="arr">·</div>
          <div class="st ng${NEG.n?' on':''}"${NEG.n?' onclick="mrNegModal()" title="Click to see every item that has been issued past its stock"':''}><div class="ic">${NEG.n?'⚠️':'✅'}</div><div class="l">Negative Stock</div><div class="v">${NEG.n?'−'+fmt(NEG.short):'0'}<small>btl</small></div><div class="m sub">${NEG.n?fmt(NEG.n)+' item'+(NEG.n===1?'':'s')+' issued past the stock':'nothing issued past its stock'}</div>${NEG.n?`<div class="m nm" title="${esc(NEG.list.map(x=>x.item+' '+x.cl).join(' · '))}">${NEG.list.slice(0,3).map(x=>esc(x.item)+' <b>'+fmt(x.cl)+'</b>').join(' · ')}${NEG.n>3?` · +${fmt(NEG.n-3)} more`:''}</div>`:''}</div>
        </div>
        <div class="lrf-ring"><div class="ring" style="--pct:${pctIs}"><div class="in"><div class="k">Issued to Bar</div><div class="amt">₹ ${fmt(Math.round(totalAmt))}</div><div class="k2">${fmt(total)} bottles · ${fmt(nItems)} item${nItems===1?'':'s'}</div><div class="k3">${pctIs}% of liquor room</div></div></div></div>
      </div>
    </div>
    ${mrFindPanel()}
    ${(()=>{ const lay=pageLay('mrdetail');
      const defCard=`<div class="card barinv laydense mrtbl"><div class="card-head" style="flex-wrap:wrap;gap:8px 14px"><div><h3>Issue Register</h3><p>All issues, Liquor Room → Bar · last column = that item's Liquor-Room stock <em>now</em> · search by date, group or item</p></div>
      <div class="flex gap-8 items-center" style="flex-wrap:wrap">${mrRegFilterHtml()}${layDrop('mrdetail')}</div></div>
      <div id="mrDupCard">${mrDupCardHtml()}</div>
      <div class="table-wrap" style="max-height:460px;overflow-y:auto"><table class="tbl">
      <thead><tr><th style="width:96px">Date</th><th style="width:104px" title="Where this issue came from — click a chip to switch">Source</th><th style="width:150px">Group</th><th>Item</th><th class="right" style="width:84px">Issued</th><th class="right" style="width:104px">Amount ₹</th><th class="right nowrap" style="width:118px" title="Opening + Received − Issued, as it stands now">In Liquor Room</th><th style="width:46px"></th></tr></thead>
      <tbody id="mrRegBody">${body}</tbody>
      <tfoot id="mrRegFoot">${RG.foot}</tfoot>
      </table></div>${rawNamesDatalist()}</div>`;
      if(lay==='def') return defCard;
      if(lay==='dense') return `<div class="laydense">${defCard}</div>`;
      const byG={}; RG.idx.forEach(i=>{ const r=mrDetail[i]; const k=r.group||'— no group'; (byG[k]=byG[k]||[]).push({r,i}); });
      const grp=Object.keys(byG).sort().map(k=>({ id:k, title:k, sub:`${byG[k].length} issues`,
        right:`<span class="num gold" style="font-weight:700">${fmt(byG[k].reduce((a,x)=>a+fnum(x.r.qty),0))}</span>`,
        detail: byG[k].map(x=>`<div class="flex between items-center" style="padding:4px 0;border-bottom:1px solid var(--border-soft);font-size:12px;gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis"><span class="muted">${x.r.date||'—'}</span> ${x.r.item}</span><span class="nowrap"><strong>${x.r.qty}</strong> <button class="btn btn-danger btn-sm" onclick="delMr(${x.i})">✕</button></span></div>`).join('') }));
      return `<div class="card-head" style="padding:0 0 8px 0;border:none"><div><h3>Saved Issues</h3></div><div class="flex gap-8 items-center">${layDrop('mrdetail')}</div></div>`+renderLay('mrdetail',lay,grp,{listTitle:'Groups'});
    })()}`;
};
/* ---- Issue Register search & check (v2.49.1) — client: "issue hobar por date, group, item-wise register search & check
   option". A filter bar in the register head: From → To date, Group, a text search (item / group / date). Filtering
   rewrites only the tbody / tfoot / count (no route), so typing never re-renders the page; the head cards keep the
   page totals, the tfoot shows the SHOWN total when a filter is on. Row markup is shared with the full render. */
/* same-date double entries (v2.49.2): the same item twice on one date — identical bottles = almost surely entered twice
   (dup, red); different bottles = two issues or a slip (maybe, amber). Flagged in the register, counted in a card, and the
   slip asks before issuing an item a second time on the same date. */
function mrDupInfo(){ const by={}; mrDetail.forEach((r,i)=>{ const k=String(r.date||'')+'\x01'+norm(r.item); (by[k]=by[k]||[]).push(i); });
  const info={}, groups=[];
  Object.values(by).forEach(ix=>{ if(ix.length<2) return; const qs=new Set(ix.map(i=>String(fnum(mrDetail[i].qty)))); const kind=qs.size===1?'dup':'maybe';
    ix.forEach(i=>{ info[i]=kind; }); groups.push({ix, kind, date:mrDetail[ix[0]].date, item:mrDetail[ix[0]].item}); });
  const vals=Object.values(info); return {info, groups, n:vals.length, nDup:vals.filter(v=>v==='dup').length, nMaybe:vals.filter(v=>v==='maybe').length}; }
function mrDupOn(date,item){ const d=String(date||''), k=norm(item); return mrDetail.map((r,i)=>({r,i})).filter(x=>String(x.r.date||'')===d && norm(x.r.item)===k); }
function mrDupCardHtml(){ const D=mrDupInfo(); if(!D.n) return '';
  const col=D.nDup?'red':'amber';
  return `<div class="mrdup noprint" style="--c:var(--${col})"><span class="t">⚠ ${D.n} entr${D.n===1?'y looks':'ies look'} like double entries</span><span class="muted">${D.nDup?D.nDup+' with the same date · item · bottles — entered twice? ✕ the extra one':''}${D.nDup&&D.nMaybe?' · ':''}${D.nMaybe?D.nMaybe+' with the same date · item but different bottles — check they are two real issues':''}.</span><button class="btn btn-sm" onclick="mrRegSet('dup', _mrf.dup?'':'1')">${_mrf.dup?'Show all':'Show them'}</button></div>`; }
var _mrf={q:'', from:'', to:'', grp:'', dup:'', src:''};   // the Issue Register's own search + filters
/* ---- this page counts EVERY date — the period belongs to Beverage Control (v2.73.0) ----------
   v2.71.0 made the period this page's window so the two pages could be tied together; the client
   then fixed the rule the other way: "Beverage Control-e date change korle Bar Issue-r date change
   hobe na — Bar Issue-te start month theke end month-er total issue dekhabe." So the Bar Stock
   Issue page is period-free again, exactly like the Liquor Room, and only Beverage Control's
   Receipt reads period.from..period.to. Do not reopen: the client has now stated it twice. */
function mrPeriodTxt(){ return (period.from||'…')+' → '+(period.to||'…'); }
const MR_NOTE='title="Bar Stock Issue shows every issue you have typed — the whole month. The period is Beverage Control\'s: it decides which dates that sheet receipts, and it never changes anything here."';
function mrWinHtml(){ return `<div class="mrdup mrwin noprint" style="--c:var(--gold)" ${MR_NOTE}><span class="t">📅 Every date</span><span class="muted">This page shows <strong>every issue</strong> you have typed — the whole month. The period on <strong>Beverage Control</strong> (${esc(mrPeriodTxt())}) only decides which dates that sheet receipts; it changes nothing here.</span></div>`; }
/* ---- where an issue came from (v2.70.0) — the Purchase page's v2.39.0 pattern on the issue side.
   BEVCO is the norm, so every issue ever saved stays BEVCO and only 'cash' is written on the entry. */
function mrSrc(r){ return (r&&r.src==='cash')?'cash':'bevco'; }
function mrSrcChip(r,i,mini){ const cash=mrSrc(r)==='cash';   // mini = icon only, for the slip's narrow group cell
  return `<span class="lrinv ${cash?'cash':'bev'} tog${mini?' mini':''}" title="${cash?'Cash issue':'BEVCO issue'} — click to switch" onclick="mrToggleSrc(${i})">${mini?(cash?'💵':'🧾'):(cash?'💵 CASH':'🧾 BEVCO')}</span>`; }
function mrToggleSrc(i){ const r=mrDetail[i]; if(!r) return;
  if(mrSrc(r)==='cash') delete r.src; else r.src='cash';
  bsv('mr',mrDetail); routeQuiet();   // the head split, the register and the slip all follow; the scroll is kept (v2.49.0)
  toast('Issue source', esc(r.item)+' → '+(mrSrc(r)==='cash'?'💵 Cash':'🧾 BEVCO'),'ok'); }
function mrSrcCounts(){ const o={b:{n:0,q:0,a:0}, c:{n:0,q:0,a:0}};
  mrDetail.forEach(r=>{ const t=(mrSrc(r)==='cash')?o.c:o.b; const q=fnum(r.qty); t.n++; t.q+=q; t.a+=q*landOf(r.item); });
  return o; }
var _msSrc='bevco';                                   // what the NEXT slip line is — BEVCO unless they switch
function mrSetSrc(v){ _msSrc=(v==='cash')?'cash':'bevco';
  $$('#msSrcSeg button').forEach(b=>b.classList.toggle('on', b.dataset.s===_msSrc));
  const i=$('#msItem'); if(i) i.focus({preventScroll:true}); }
function mrRegIdx(){ const q=norm(_mrf.q), g=norm(_mrf.grp), sf=_mrf.src; const out=[]; const D=_mrf.dup?mrDupInfo():null;
  mrDetail.forEach((r,i)=>{ if(D && !D.info[i]) return; if(sf && mrSrc(r)!==sf) return;
    if(_mrf.from && (r.date||'')<_mrf.from) return; if(_mrf.to && (r.date||'')>_mrf.to) return;
    const ex=findRaw(r.item); const grp=ex?(ex.group||''):(r.group||'');
    if(g && norm(grp)!==g) return;
    if(q && !(norm(r.item).includes(q) || norm(grp).includes(q) || String(r.date||'').includes(_mrf.q.trim()))) return;
    out.push(i); });
  /* DATE ORDER, same rule and same reasoning as the Purchase register (v2.106.0): `out` holds INDICES into
     mrDetail, and an issue's identity on this page IS that index (delMr(i) / mrSetField(i,…)), so sorting the
     index list reorders what is DRAWN while every row keeps pointing at its own entry. mrDetail is untouched.
     Stable, so two issues on the same date keep the order they were entered in. */
  out.sort((a,b)=>regDateKey(mrDetail[a]).localeCompare(regDateKey(mrDetail[b])));
  return out; }
function mrRegOn(){ return !!(_mrf.q.trim()||_mrf.from||_mrf.to||_mrf.grp||_mrf.dup||_mrf.src); }
function mrRegHtml(){
  const _c={}; const lrNow=name=>{ if(_c[name]==null){ const op=fnum(invGet(name).lrOpen), rv=receivedForItem(name), is=issuedForItem(name); _c[name]=op+rv-is; } return _c[name]; };
  const idx=mrRegIdx(); const NW=mrDetail.length; let total=0, amt=0; const DUP=mrDupInfo(); const sB={q:0,a:0}, sC={q:0,a:0};
  const rows=idx.map(i=>{ const r=mrDetail[i]; const ok=inRaw(r.item); const dk=DUP.info[i];
    const dupPill=dk==='dup'?' <span class="lrinv dupx" title="Same date + same item + same bottles appears more than once — a double entry; ✕ the extra one">⚠ duplicate</span>':dk==='maybe'?' <span class="lrinv dupm" title="Same date + same item, different bottles — two real issues, or a slip">? same day</span>':''; const q=fnum(r.qty), a=q*landOf(r.item), qd=Number.isInteger(q)?fmt(q):String(r.qty); total+=q; amt+=a;
    { const t=(mrSrc(r)==='cash')?sC:sB; t.q+=q; t.a+=a; }
    const cl=ok?lrNow(r.item):null;
    /* date · qty are inputs (v2.48.3, client: a wrong entry must be fixable in place); the ITEM is fixed text
       since v2.86.0 — client: "name fixed rakho sudu qty change optison rakho nahole proble hoche". A stray
       keystroke used to re-point the issue at another item, and its datalist also swallowed ↑/↓. To move an
       issue to a different item: ✕ the line and enter it again on the Issue Slip. */
    return `<tr class="${ok?'':'row-alert'}${mrSrc(r)==='cash'?' rvcash':''}${dk==='dup'?' rvdup':''}">
      <td class="nowrap"><input class="cell-input rvdate" type="date" value="${esc(r.date||'')}" title="Issue date — click to change. The register is always in date order, oldest first, whatever order the issues were entered; two on the same date keep their entry order, and an issue with no date sits at the bottom." onchange="mrSetField(${i},'date',this.value)"></td>
      <td class="nowrap">${mrSrcChip(r,i)}</td>
      <td class="nowrap">${ok?`<span class="pill gray">${esc(findRaw(r.item).group)}</span>`:redBadge()}${dupPill}</td>
      <td class="lrname"><span class="mritem" title="${esc(r.item)} — the name is fixed. To move this issue to another item, remove the line with ✕ and enter it again on the Issue Slip above.">${esc(r.item)}</span></td>
      <td class="num nowrap"><span class="lrsg ${q>0?'minus':'zero'}">${q>0?'−':''}</span><input class="cell-input rvqty" value="${esc(qd)}" title="Bottles issued — click to change (12+12 works)" onchange="mrSetField(${i},'qty',this.value)"></td>
      <td class="num"><span class="lrval">${a?('₹ '+fmt(Math.round(a))):'<span class="muted">—</span>'}</span></td>
      <td class="num">${cl==null?'<span class="muted">—</span>':`<strong class="lrclose ${cl<0?'neg':''}">${fmt(cl)}</strong>`}</td>
      <td class="right"><button class="btn btn-danger btn-sm" onclick="delMr(${i})">✕</button></td></tr>`; }).join('');
  const body=rows || (NW
    ? `<tr><td colspan="8" class="center muted" style="padding:20px">No issue matches this search — <a href="#" onclick="mrRegClear();return false" style="color:var(--gold)">clear the filters</a>.</td></tr>`
    : '<tr><td colspan="8" class="center muted" style="padding:20px">No issues yet — search an item above and press Enter.</td></tr>');
  const on=mrRegOn();
  const both=sB.q>0 && sC.q>0;                                   // both kinds on screen → name them before the grand total (v2.70.0)
  const splitRow=(lbl,s)=>`<tr class="lrsub rvsplit"><td colspan="4" class="right"><strong>${lbl}</strong></td><td class="num"><strong class="lrsg minus">−${fmt(s.q)}</strong></td><td class="num"><strong class="lrval">₹ ${fmt(Math.round(s.a))}</strong></td><td colspan="2"></td></tr>`;
  const foot=(both?splitRow('🧾 BEVCO',sB)+splitRow('💵 Cash',sC):'')+`<tr class="lrsub" style="position:sticky;bottom:0"><td colspan="4" class="right"><strong>${both?'GRAND TOTAL (BEVCO + Cash)':'TOTAL'+(on?' (shown)':'')}</strong>${on?`<span class="muted" style="font-weight:500;margin-left:6px;font-size:11px">${fmt(idx.length)} of ${fmt(NW)} issues</span>`:''}</td><td class="num"><strong class="lrsg ${total>0?'minus':'zero'}">${total>0?'−':''}${fmt(total)}</strong></td><td class="num"><strong class="lrval">₹ ${fmt(Math.round(amt))}</strong></td><td colspan="2"></td></tr>`;
  const count=on?`<b>${fmt(idx.length)}</b> of ${fmt(NW)} · ${fmt(total)} btl · ₹ ${fmt(Math.round(amt))}`:`${fmt(NW)} issue${NW===1?'':'s'}`;
  return {body, foot, count, idx, total, amt};
}
function mrRegFilterHtml(){
  const groups=[...new Set(mrDetail.map(r=>{ const ex=findRaw(r.item); return ex?(ex.group||''):(r.group||''); }).filter(Boolean))].sort();
  const SC=mrSrcCounts();
  return `<div class="mrfilt noprint">
    <span class="lb" title="Issue date from → to">📅</span><input class="input" type="date" id="mrfFrom" value="${esc(_mrf.from)}" onchange="mrRegSet('from',this.value)"><span class="lb">→</span><input class="input" type="date" id="mrfTo" value="${esc(_mrf.to)}" onchange="mrRegSet('to',this.value)">
    <select class="input" id="mrfGrp" onchange="mrRegSet('grp',this.value)"><option value="">All groups</option>${groups.map(g=>`<option value="${esc(g)}" ${norm(g)===norm(_mrf.grp)?'selected':''}>${esc(g)}</option>`).join('')}</select>
    <select class="input" id="mrfSrc" title="Show only BEVCO issues or only cash issues" onchange="mrRegSet('src',this.value)">
      <option value="">All sources</option>
      <option value="bevco" ${_mrf.src==='bevco'?'selected':''}>🧾 BEVCO (${fmt(SC.b.n)} · ₹ ${fmt(Math.round(SC.b.a))})</option>
      <option value="cash" ${_mrf.src==='cash'?'selected':''}>💵 Cash (${fmt(SC.c.n)} · ₹ ${fmt(Math.round(SC.c.a))})</option></select>
    <input class="input q" id="mrfQ" placeholder="🔎 Search item / group / date…" value="${esc(_mrf.q)}" oninput="mrRegType(this.value)" onkeydown="if(event.key==='Escape'){this.value='';mrRegType('');}">
    <button class="btn btn-sm" id="mrfClear" onclick="mrRegClear()" title="Clear the search and filters" ${mrRegOn()?'':'style="display:none"'}>✕ Clear</button>
    <span class="muted n" id="mrfN">${mrRegHtml().count}</span>
  </div>`;
}
function mrRegPaint(){ const R=mrRegHtml(); const b=$('#mrRegBody'), f=$('#mrRegFoot'), n=$('#mrfN'), c=$('#mrfClear'), d=$('#mrDupCard');
  if(b) b.innerHTML=R.body; if(f) f.innerHTML=R.foot; if(n) n.innerHTML=R.count; if(c) c.style.display=mrRegOn()?'':'none'; if(d) d.innerHTML=mrDupCardHtml(); }
function mrRegType(v){ _mrf.q=v; mrRegPaint(); }
function mrRegSet(k,v){ _mrf[k]=v||''; mrRegPaint(); }
function mrRegClear(){ _mrf={q:'', from:'', to:'', grp:'', dup:'', src:''}; { const s=$('#mrfSrc'); if(s) s.value=''; } ['mrfFrom','mrfTo','mrfQ'].forEach(id=>{ const e=$('#'+id); if(e) e.value=''; }); const g=$('#mrfGrp'); if(g) g.value=''; mrRegPaint(); const q=$('#mrfQ'); if(q) q.focus({preventScroll:true}); }
function mrSetField(i,f,v){ const r=mrDetail[i]; if(!r) return;   // v2.48.3 — the register's date · item · qty edited in place
  if(f==='qty'){ const n=evalNum(v); if(n===''||isNaN(+n)||!(+n>0)){ toast('Qty?','Bottles issued must be more than 0 — ✕ removes the line','err'); route(); return; } r.qty=+n; }
  else if(f==='date'){ const nd=String(v||'').trim(); if(!nd){ route(); return; }
    const was=r.date; r.date=nd;
    if(was!==nd) toast('Moved to '+nd, esc(r.item)+' — it now sits on that date', 'ok'); }
  else if(f==='item'){ const nm=String(v||'').replace(/\s+/g,' ').trim().toUpperCase(); if(!nm){ route(); return; } const ex=findRawExact(nm)||findRaw(nm); r.item=ex?ex.item:nm; r.group=ex?(ex.group||''):(r.group||''); }
  bsv('mr',mrDetail); route(); }
function clearAllMr(){ if(!mrDetail.length){ toast('Empty','No MR issues to clear','err'); return; }
  confirmAsk(`Delete <strong>ALL ${mrDetail.length} MR issue(s)</strong>? This clears the entire Bar Stock Issue list and cannot be undone.`, ()=>{
    mrDetail.length=0; bsv('mr',mrDetail); route(); toast('Cleared','All MR issues removed','err'); }); }
/* ---- Royal Search & Issue panel (2026-07-17 night) — Beverage-Control-style search:
   type → matching Raw-Data items appear with LIVE Liquor-Room stock (Op + Recv − Issued
   = Closing) → qty + Enter (or ＋ Issue) = saved issue. Replaces the voice assistant. ---- */
let mrFind='';
var _mqDate=new Date().toISOString().slice(0,10);   // issue date defaults to TODAY (was period start — looked "stuck")
// SILENT search — only the results box re-renders (no route(), no page fade), so typing is butter-smooth
function mrFindType(v){ mrFind=v; const h=$('#mrHits'); if(h) h.innerHTML=mrHitsHtml(); else route(); }
function mrHitsHtml(){
  if(!mrFind.trim())
    return `<div class="muted" style="padding:10px 2px;font-size:12px">🔎 Type an item name — its <strong>Liquor Room stock</strong> (Opening + Received − Issued = Closing) appears instantly. <strong>↓</strong> = jump to qty · <strong>Enter</strong> = issue · <strong>Esc</strong> = clear.</div>`;
  const q=norm(mrFind);
  const hits=rawData.map((r,i)=>({r,i})).filter(x=>norm(x.r.item).includes(q)||norm(x.r.group||'').includes(q)).slice(0,8);
  return hits.map(({r,i})=>{
    const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is;
    return `<div class="mrhit">
      <div class="nm"><strong>${esc(r.item)}</strong><br><span class="pill gray" style="font-size:9.5px">${esc(r.group||'—')}</span></div>
      <div class="stk">
        <span>Opening <b>${fmt(op)}</b></span>
        <span>Received <b style="color:var(--green)">+${fmt(rv)}</b></span>
        <span>Issued <b style="color:var(--red)">−${fmt(is)}</b></span>
        <span class="cl">In Liquor Room <b>${fmt(cl)}</b></span>
      </div>
      <div class="act"><input class="input" id="mqQ_${i}" type="number" min="0" placeholder="qty" style="width:72px;padding:5px 7px" onkeydown="mrQtyKey(event,${i})">
        <button class="btn btn-gold btn-sm" onclick="mrQuickIssue(${i})">＋ Issue</button></div>
    </div>`; }).join('')
    || `<div class="muted center" style="padding:14px;font-size:12px">No Item Master entry matches “${esc(mrFind)}” — add it in Item Master first.</div>`;
}
/* ---- Issue Slip (v2.48.0) — the client: "one box: search item · issue date · item name · qty; after one item the next
   line opens by itself; live available stock; royal, compact". One ledger-framed box: the issue date in the head, a
   grid whose FIRST row is the live entry (item box = search with a dropdown of matches carrying their Liquor-Room stock
   → pick → qty → Enter = saved), the lines of that date beneath it (newest first). Same figures as before: stock =
   Opening + Received − Issued (`_msStock`), amount = qty × landOf. Saving pushes the same {date,group,item,qty} entry
   (plus an id, like manual purchases) and re-renders quietly, so the empty entry row is simply there again. */
var _ms={i:-1, q:'', sel:0, hits:[], qty:'', n:0, fit:false};   // the live row: picked rawData index · typed text · dropdown highlight · matches · typed qty (kept across a quiet re-render)
var _msLast=-1;                            // index of the line just saved — flashed green once
/* ---- what has been issued past the stock (v2.75.0) ---------------------------------------------
   Client: "today issue remove kore add koro negative stock issue & negative issue items name."
   The Today card said nothing they could act on; what they want to see is every item the bar has
   taken MORE of than the Liquor Room holds. Same arithmetic as the Issue Slip's live figure —
   _msStock() = lrOpen + received − issued — so nothing new is computed, only collected.
   Issued names that are not in the Item Master are included: they go negative first of all. */
function mrNegItems(){
  const seen=Object.create(null), out=[];
  const look=(name, group)=>{ const k=norm(name); if(!k || seen[k]) return; seen[k]=1;
    const s=_msStock(name); if(!(s.cl<0)) return;
    out.push({item:name, group:group||'', op:s.op, rv:s.rv, is:s.is, cl:s.cl, short:-s.cl}); };
  mrDetail.forEach(r=>{ const ex=findRawExact(r.item); look(ex?ex.item:r.item, ex?(ex.group||''):(r.group||'')); });
  rawData.forEach(r=>look(r.item, r.group));
  out.sort((a,b)=>b.short-a.short || String(a.item).localeCompare(String(b.item)));
  return out;
}
function mrNegTotal(){ const L=mrNegItems(); return {n:L.length, short:L.reduce((a,x)=>a+x.short,0), list:L}; }
function mrNegModal(){
  const L=mrNegItems();
  if(!L.length){ toast('All clear','No item has been issued past its Liquor Room stock','ok'); return; }
  const short=L.reduce((a,x)=>a+x.short,0);
  const rows=L.map((x,i)=>`<tr>
      <td class="num muted">${i+1}</td>
      <td class="lrname">${esc(x.item)}${findRawExact(x.item)?'':' '+redBadge()}</td>
      <td>${x.group?`<span class="pill gray">${esc(x.group)}</span>`:'<span class="muted">—</span>'}</td>
      <td class="num">${fmt(x.op)}</td>
      <td class="num">${x.rv?('+'+fmt(x.rv)):'<span class="muted">0</span>'}</td>
      <td class="num"><span class="lrsg minus">−</span>${fmt(x.is)}</td>
      <td class="num"><strong class="lrclose neg">${fmt(x.cl)}</strong></td>
      <td class="right"><button class="btn btn-sm" title="Show this item's issues in the register below" onclick="mrNegFind('${esc(String(x.item).replace(/'/g,"\\'"))}')">🔎</button></td></tr>`).join('');
  modal('⚠ Issued past the stock — '+fmt(L.length)+' item'+(L.length===1?'':'s'),
    `<p style="font-size:12px;margin:0 0 8px">These items have been issued to the bar in greater quantity than the Liquor Room holds — together <strong style="color:var(--red)">${fmt(short)}</strong> bottle${short===1?'':'s'} short. Closing = Opening + Received − Issued.</p>
     <p class="muted" style="font-size:11.5px;margin:0 0 8px">A red name is not in the Item Master at all, so it has no opening and no purchase to draw on. Fix either side: correct the issue in the register, or add the missing purchase / opening stock.</p>
     <div class="table-wrap" style="max-height:340px;overflow:auto"><table class="tbl">
       <thead><tr><th style="width:34px">#</th><th>Item</th><th style="width:150px">Group</th><th class="right" style="width:78px">Opening</th><th class="right" style="width:84px">Received</th><th class="right" style="width:78px">Issued</th><th class="right" style="width:86px">Closing</th><th style="width:46px"></th></tr></thead>
       <tbody>${rows}</tbody>
       <tfoot><tr class="lrsub"><td colspan="6" class="right"><strong>TOTAL SHORT</strong></td><td class="num"><strong class="lrclose neg">−${fmt(short)}</strong></td><td></td></tr></tfoot>
     </table></div>`,
    `<button class="btn" onclick="closeModal()">Close</button>`);
  { const bs=$$('.modal-back'); const bx=bs.length&&bs[bs.length-1].querySelector('.modal'); if(bx) bx.classList.add('xwide'); }
}
function mrNegFind(name){ closeModal(); _mrf.q=String(name||''); location.hash='#mrdetail'; route();
  const b=$('#mrfQ'); if(b){ b.value=_mrf.q; b.focus({preventScroll:true}); } }
function _msStock(name){ const op=fnum(invGet(name).lrOpen), rv=receivedForItem(name), is=issuedForItem(name); return {op, rv, is, cl:op+rv-is}; }
/* THE SLIP'S ITEM LIST (v2.100.1). The cap was EIGHT and the list never said how many names it
   had left out — the client's "search item er somoy all brands show korche na". The list scrolls
   (.msdd, max-height set by mrSlipFit), so forty is reachable, and _ms.n carries how many really
   matched so the foot can say what is not on it. */
const MS_FIND_MAX = 40;
function _msHits(q){ q=norm(q); if(!q){ _ms.n=0; return []; } const starts=[], incl=[];
  rawData.forEach((r,i)=>{ const n=norm(r.item); if(n.startsWith(q)) starts.push(i); else if(n.includes(q)||norm(r.group||'').includes(q)) incl.push(i); });
  const byStock=arr=>arr.map((i,k)=>({i,k,r:_msStock(rawData[i].item).cl>0?0:1})).sort((a,b)=>a.r-b.r||a.k-b.k).map(x=>x.i);   // what is in hand first, sheet order within
  const all=byStock(starts).concat(byStock(incl));
  _ms.n=all.length;                                      // every match, so the foot can name what is cut
  return all.slice(0,MS_FIND_MAX); }
function _msNewId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
function mrSlipLinesHtml(){
  /* EVERY line of this date is drawn now (v2.100.0). It used to be .slice(0,12) with a
     "… N more on this date" note, so on a 21-line day the cursor could never reach the last
     issue — the client's "last item issue porjonto carsarche na". The grid scrolls instead
     (.mrslip .msg, with the heading and the typing row sticky), so a long day cannot stretch
     the page either. */
  const d=_mqDate||period.from; const all=mrDetail.map((r,i)=>({r,i})).filter(x=>x.r.date===d).reverse(); const show=all;
  if(!all.length) return `<div class="empty">No issue on ${esc(d)} yet — type an item above, pick it, enter the bottles and press <b>Enter</b>.</div>`;
  return show.map((x,k)=>{ const r=x.r, ok=inRaw(r.item), q=fnum(r.qty), amt=q*landOf(r.item); const cl=ok?_msStock(r.item).cl:null;
    return `<div class="c n ${x.i===_msLast?'new':''}">${all.length-k}</div>
      <div class="c dt ${x.i===_msLast?'new':''}"><input class="msin dt" type="date" value="${esc(r.date||'')}" title="Issue date — change it and the line moves to that date · ↑↓ walk the lines" onkeydown="mrSlipKey(event,'dt')" onchange="mrSetField(${x.i},'date',this.value)"></div>
      <div class="c it ${x.i===_msLast?'new':''}"><strong title="${esc(r.item)}">${esc(r.item)}</strong>${ok?'':' '+redBadge()}</div><div class="c g">${mrSrcChip(r,x.i,true)}${ok?`<span class="pill gray">${esc(findRaw(r.item).group)}</span>`:'<span class="mu">—</span>'}</div>
      <div class="c r stk">${cl==null?'<span class="mu">—</span>':`<b class="${cl<0?'neg':''}">${fmt(cl)}</b><small>btl</small>`}</div><div class="c r q"><span class="lrsg minus">−</span><input class="msin q ln" value="${esc(String(r.qty))}" title="Bottles issued — type to correct it · ↑↓ walk the lines (✕ removes the line)" onkeydown="mrSlipKey(event,'q')" onchange="mrSetField(${x.i},'qty',this.value)"></div>
      <div class="c r amt">${amt?'₹ '+fmt(Math.round(amt)):'<span class="mu">—</span>'}</div><div class="c x"><button class="btn rmx" onclick="delMr(${x.i})" title="Remove this issue">✕</button></div>`; }).join('')
    + (all.length>show.length?`<div class="more">… ${all.length-show.length} more on this date — the Issue Register below lists them all</div>`:'');
}
function mrSlipHead(){ const d=_mqDate||period.from; const L=mrDetail.filter(r=>r.date===d); const q=L.reduce((a,r)=>a+fnum(r.qty),0), amt=L.reduce((a,r)=>a+fnum(r.qty)*landOf(r.item),0);
  return L.length?`${fmt(L.length)} line${L.length===1?'':'s'} · ${fmt(q)} btl · ₹ ${fmt(Math.round(amt))}`:'no line on this date yet'; }
function mrFindPanel(){
  return `<div class="card bcledger mrslip noprint">
    <div class="bh"><div class="t">Issue Slip</div><div class="f">Liquor Room <b>→</b> Bar · type the item, pick it, bottles, <b>Enter</b> — the next line opens by itself</div>
      <div class="sg"><label>Issued from</label><div class="seg" id="msSrcSeg">
        <button type="button" data-s="bevco" class="${_msSrc==='bevco'?'on':''}" onclick="mrSetSrc('bevco')" title="The usual — stock that came in on a BEVCO invoice">🧾 BEVCO</button>
        <button type="button" data-s="cash" class="${_msSrc==='cash'?'on':''}" onclick="mrSetSrc('cash')" title="Stock bought for cash">💵 Cash</button></div></div>
      <div class="dt"><label for="mqDate">Issue date</label><input class="input" type="date" id="mqDate" value="${esc(_mqDate||period.from)}" oninput="_mqDate=this.value" onchange="mrSlipDate(this.value)"></div>
      <div class="p" id="msHead">${mrSlipHead()}</div></div>
    <div class="msg">
      <div class="h c">#</div><div class="h c">Date</div><div class="h">Item · type to search</div><div class="h">Group</div><div class="h r" title="Opening + Received − Issued, as it stands now">In Liquor Room</div><div class="h r">Qty</div><div class="h r">Amount ₹</div><div class="h"></div>
      <div class="c lv n">→</div>
      <div class="c lv dt"><span class="d">${esc(_mqDate||period.from)}</span></div>
      <div class="c lv it"><input id="msItem" class="cell-input msin" placeholder="Search item…" autocomplete="off" value="${esc(_ms.q)}" oninput="mrSlipType(this.value)" onfocus="mrSlipType(this.value)" onblur="mrSlipBlur()" onkeydown="mrSlipItemKey(event)"></div>
      <div class="c lv g" id="msGrp"><span class="mu">—</span></div>
      <div class="c lv r stk" id="msStk"><span class="mu">—</span></div>
      <div class="c lv r"><input id="msQty" class="cell-input msin q" type="number" min="0" step="any" placeholder="qty" value="${esc(_ms.qty||'')}" oninput="_ms.qty=this.value;mrSlipLive()" onkeydown="mrSlipQtyKey(event)"></div>
      <div class="c lv r amt" id="msAmt"><span class="mu">—</span></div>
      <div class="c lv x"><button class="btn btn-gold btn-sm" onclick="mrSlipAdd()" title="Save this line (Enter does the same)">＋</button></div>
      <div id="msLines" style="display:contents">${mrSlipLinesHtml()}</div>
    </div>
    <div id="msDD" class="msdd"></div></div>`;
}
function mrSlipDate(v){ if(!v) return; _mqDate=v; const l=$('#msLines'), h=$('#msHead'); if(l) l.innerHTML=mrSlipLinesHtml(); if(h) h.innerHTML=mrSlipHead(); }   // innerHTML: mrSlipHead() carries the amber 'outside the period' mark (v2.71.0)
function mrSlipType(v){ _ms.q=v; _ms.i=-1; _ms.hits=_msHits(v); _ms.sel=0; mrSlipDD(); mrSlipLive(); }
/* THE LIST IS PLACED AGAINST THE VIEWPORT (v2.100.1). v2.100.0 made .mrslip .msg a scroll box so
   a long day's lines would not stretch the page — and an ABSOLUTELY positioned dropdown inside a
   scroll box is CLIPPED by it: measured on their own search, three names matched and only the
   first was on screen, 57px of the list sitting below the box. position:fixed escapes the box, so
   the place has to be worked out here, on every paint, scroll and resize. (Same trap as v2.66.0,
   where .modal{overflow:hidden} clipped the Resolve box's own list.) */
function mrSlipFit(){
  const d=$('#msDD'), b=$('#msItem'); if(!d || !b || !d.classList.contains('open')) return;
  const card=d.parentElement; if(!card) return;
  const r=b.getBoundingClientRect(), cr=card.getBoundingClientRect();
  if(!r.width && !r.height) return;
  /* The card wears a hover lift (transform: translateY(-2px)), and a transform makes an element
     the containing block for its positioned children — so a viewport-fixed list jumped by the
     card's own offset. Placing it by the DELTA of two rects taken in the same frame cannot be
     caught out by that, by a page zoom, or by the browser pane's scaling. */
  const sc = card.offsetHeight ? (cr.height/card.offsetHeight) : 1;      // rect px per layout px
  const bw = b.offsetWidth || 240;
  const room = (window.innerWidth*sc - r.left)/sc - 14;                  // layout px to the right of the box
  d.style.width = Math.round(Math.max(240, Math.min(Math.max(bw, 580), room))) + 'px';
  d.style.left  = Math.round((r.left - cr.left)/sc) + 'px';
  d.style.bottom= 'auto';
  const below=(window.innerHeight*sc - r.bottom)/sc - 12, above=r.top/sc - 12;
  const up = below<180 && above>below;                                   // under the box unless there is plainly more room over it
  d.style.maxHeight = Math.round(Math.min(Math.max(up?above:below, 150), 360)) + 'px';
  const h = d.offsetHeight || 150;                                       // read the real height, THEN place it
  let t = up ? (r.top - cr.top)/sc + 2 - h : (r.bottom - cr.top)/sc - 2;
  const wTop=(0 - cr.top)/sc + 8, wBot=(window.innerHeight*sc - cr.top)/sc - 8;   // the window, in the card's own frame
  if(t + h > wBot) t = wBot - h;                                         // a short window may not push it off screen
  if(t < wTop) t = wTop;
  d.style.top = Math.round(t) + 'px';
}
function mrSlipFitOn(){ if(_ms.fit) return; _ms.fit=true;
  window.addEventListener('scroll', mrSlipFit, true); window.addEventListener('resize', mrSlipFit); }
function mrSlipDD(){ const d=$('#msDD'); if(!d) return;
  if(!_ms.hits.length){ d.innerHTML=_ms.q.trim()?`<div class="none">No Item Master entry matches “${esc(_ms.q)}” — add it in Item Master first.</div>`:''; d.classList.toggle('open', !!_ms.q.trim()); mrSlipFit(); return; }
  d.innerHTML=_ms.hits.map((i,k)=>{ const r=rawData[i], s=_msStock(r.item);
    return `<div class="o ${k===_ms.sel?'on':''}" onmousedown="event.preventDefault();mrSlipPick(${i})"><span class="nm">${esc(r.item)}</span><span class="gp">${esc(r.group||'')}</span><b class="st ${s.cl<=0?'z':''}" title="Opening ${fmt(s.op)} + Received ${fmt(s.rv)} − Issued ${fmt(s.is)}">${fmt(s.cl)}<small>btl</small></b></div>`; }).join('')
    + `<div class="ft">${fmt(_ms.hits.length)} of ${fmt(_ms.n||_ms.hits.length)} item${(_ms.n||1)===1?'':'s'} match “${esc(_ms.q.trim())}”${(_ms.n||0)>_ms.hits.length?` · ${fmt(_ms.n-_ms.hits.length)} more — type a few more letters`:''} · ↑↓ to walk, Enter to pick</div>`;
  d.classList.add('open'); mrSlipFit(); mrSlipFitOn();
  const on=d.querySelector('.o.on'); if(on && on.scrollIntoView) on.scrollIntoView({block:'nearest'}); }
function mrSlipPick(i){ const r=rawData[i]; if(!r) return; _ms.i=i; _ms.q=r.item; _ms.hits=[]; const inp=$('#msItem'); if(inp) inp.value=r.item;
  const d=$('#msDD'); if(d){ d.classList.remove('open'); d.innerHTML=''; } mrSlipLive(); const q=$('#msQty'); if(q){ q.focus(); if(q.select) q.select(); } }
function mrSlipBlur(){ setTimeout(()=>{ const d=$('#msDD'); if(d) d.classList.remove('open'); },150);
  if(_ms.i<0){ const v=(($('#msItem')||{}).value||'').trim(); const ex=v&&findRawExact(v); if(ex){ const i=rawData.indexOf(ex); if(i>=0){ _ms.i=i; _ms.q=ex.item; mrSlipLive(); } } } }
function mrSlipLive(){   // group · stock (→ after) · amount of the live row, from the picked item and the qty as typed
  const g=$('#msGrp'), s=$('#msStk'), a=$('#msAmt'); const r=_ms.i>=0?rawData[_ms.i]:null; const qty=fnum(($('#msQty')||{}).value);
  if(!r){ [g,s,a].forEach(el=>{ if(el) el.innerHTML='<span class="mu">—</span>'; }); return; }
  const st=_msStock(r.item), after=st.cl-qty, amt=qty*landOf(r.item);
  if(g) g.innerHTML=`<span class="pill gray">${esc(r.group||'—')}</span>`;
  if(s) s.innerHTML=`<b class="${st.cl<=0?'z':''}" title="Opening ${fmt(st.op)} + Received ${fmt(st.rv)} − Issued ${fmt(st.is)}">${fmt(st.cl)}</b>${qty>0?`<span class="ar">→</span><b class="${after<0?'neg':'ok'}" title="after this issue">${fmt(after)}</b>`:''}<small>btl</small>`;
  if(a) a.innerHTML=amt>0?'₹ '+fmt(Math.round(amt)):'<span class="mu">—</span>';
}
function mrSlipItemKey(e){
  if(e.key==='ArrowDown'){ e.preventDefault(); if(_ms.hits.length){ _ms.sel=Math.min(_ms.hits.length-1,_ms.sel+1); mrSlipDD(); } else if(_ms.i>=0){ const q=$('#msQty'); if(q) q.focus(); } }
  else if(e.key==='ArrowUp'){ if(_ms.hits.length){ e.preventDefault(); _ms.sel=Math.max(0,_ms.sel-1); mrSlipDD(); } }
  else if(e.key==='Enter'||e.key==='Tab'){ if(_ms.i<0 && _ms.hits.length){ e.preventDefault(); mrSlipPick(_ms.hits[_ms.sel]); } else if(e.key==='Enter' && _ms.i>=0){ e.preventDefault(); const q=$('#msQty'); if(q){ q.focus(); if(q.select) q.select(); } } }
  else if(e.key==='Escape'){ e.target.value=''; mrSlipType(''); }
}
/* THE SLIP'S OWN LINES ARE WALKED BY THE ARROWS (v2.100.0). Client, on the Bar Stock Issue page:
   "item issue por down key page a one by one aseche na, carsar maja gap chole asche & last item
   issue porjonto carsarche na". FOUR causes, all measured on their own screen shape:
     (a) ↓ from the live qty box jumped STRAIGHT past every saved line into the Issue Register —
         that is the "gap" (mrSlipQtyKey, v2.49.0);
     (b) a saved line's qty box carried NO key handler at all, so ↓ did nothing;
     (c) a saved line's DATE box is <input type="date">, where Chrome's own ↓ decrements the day:
         onchange then MOVES that line to another date and it vanishes from under the cursor —
         so preventDefault() comes FIRST here, before anything else;
     (d) the slip drew only the newest 12 lines, so the last issue was not on the page to reach.
   The walk stays in its own column and bridges on at both ends: past the last line into the
   register below, above the first line back to the row you type in. */
function mrSlipLineBoxes(kind){
  return Array.prototype.slice.call(document.querySelectorAll('#view .msg .msin.'+(kind==='dt'?'dt':'q.ln')));
}
function mrSlipFocusBox(kind, ix){      // after a re-render the node is new — find it again by INDEX
  const go=function(){
    const all=mrSlipLineBoxes(kind); if(!all.length) return;
    const b=all[Math.max(0, Math.min(ix, all.length-1))];
    if(!b || b===document.activeElement) return;
    b.focus({preventScroll:true}); if(b.select){ try{ b.select(); }catch(e){} }
    b.scrollIntoView({block:'nearest'});
  };
  go();                 // AT ONCE — a held-down arrow fires again before a timer would run, and
  setTimeout(go, 0);    // both presses would otherwise read the old focus and lose a step
}
function mrSlipRegBox(kind, last){
  const all=Array.prototype.slice.call(document.querySelectorAll('#view .mrtbl .cell-input.'+(kind==='dt'?'rvdate':'rvqty')));
  return last ? all[all.length-1] : all[0];
}
function mrSlipKey(e, kind){
  const k=e.key;
  if(k==='Enter'){ e.preventDefault(); e.target.blur(); return; }          // commit the figure, stay on the line
  if(k!=='ArrowDown' && k!=='ArrowUp') return;
  e.preventDefault();                                                      // (c) — never let a date box step a day
  const all=mrSlipLineBoxes(kind), ix=all.indexOf(e.target); if(ix<0) return;
  if(k==='ArrowDown'){
    if(ix+1 < all.length){ mrSlipFocusBox(kind, ix+1); return; }
    const q=mrSlipRegBox(kind, false);                                     // past the last line → the register below
    if(q){ q.focus({preventScroll:true}); if(q.select) q.select(); q.scrollIntoView({block:'nearest',behavior:'smooth'}); }
    return;
  }
  if(ix>0){ mrSlipFocusBox(kind, ix-1); return; }
  const b=document.getElementById(kind==='dt'?'mqDate':'msQty');           // above the first line → the typing row
  if(b){ b.focus(); if(b.select){ try{ b.select(); }catch(err){} } }
}
function mrSlipQtyKey(e){
  if(e.key==='Enter'){ e.preventDefault(); mrSlipAdd(); }
  else if(e.key==='Tab' && !e.shiftKey){ e.preventDefault(); if(fnum(e.target.value)>0) mrSlipAdd(); else { const b=$('#msItem'); if(b) b.focus(); } }   // Tab after the qty = save the line and jump to the next item (v2.48.2); an empty qty just goes back to the item box
  else if(e.key==='ArrowUp'){ e.preventDefault(); const b=$('#msItem'); if(b){ b.focus(); try{ b.select(); }catch(err){} } }
  else if(e.key==='ArrowDown'){                                           // v2.100.0: the saved lines FIRST, the register after them
    const ln=mrSlipLineBoxes('q')[0] || mrSlipRegBox('q', false);
    if(ln){ e.preventDefault(); ln.focus({preventScroll:true}); if(ln.select) ln.select(); ln.scrollIntoView({block:'nearest',behavior:'smooth'}); } }
  else if(e.key==='Escape'){ e.target.value=''; mrSlipLive(); }
}
function mrSlipAdd(force){
  let r=_ms.i>=0?rawData[_ms.i]:null;
  if(!r){ const v=(($('#msItem')||{}).value||'').trim(); const ex=v&&findRawExact(v); if(ex) r=ex; else if(_ms.hits.length===1) r=rawData[_ms.hits[0]]; }
  if(!r){ toast('Which item?','Type a name and pick it from the list','err'); const b=$('#msItem'); if(b) b.focus(); return; }
  const q=fnum(($('#msQty')||{}).value); if(!(q>0)){ toast('Qty?','Enter the bottles to issue','err'); const qb=$('#msQty'); if(qb) qb.focus(); return; }
  const d=(($('#mqDate')||{}).value)||_mqDate||period.from; _mqDate=d;
  if(!force){ const prev=mrDupOn(d, r.item); if(prev.length){   // already issued on this date → ask (v2.49.2); Enter = Cancel, the safe answer
    const list=prev.map(x=>fmt(fnum(x.r.qty))+' btl').join(' + ');
    modal('⚠ Already issued on '+esc(d), `<p style="font-size:13.5px;line-height:1.6"><strong>${esc(r.item)}</strong> is already in the register on <strong>${esc(d)}</strong> — ${list}.<br>Is this <strong>${fmt(q)} btl</strong> a second issue, or the same entry typed twice?</p>`,
      `<button class="btn" id="mrDupNo" onclick="closeModal();mrSlipFocusQty()">Cancel — same entry</button><button class="btn btn-gold" onclick="closeModal();mrSlipAdd(true)">Yes, issue again</button>`);
    setTimeout(()=>{ const b=$('#mrDupNo'); if(b) b.focus(); },0); return; } }
  const left=_msStock(r.item).cl-q;
  const _e={id:_msNewId(), date:d, group:r.group||'', item:String(r.item).toUpperCase(), qty:q};
  if(_msSrc==='cash') _e.src='cash';                    // BEVCO is the norm and is never written (v2.70.0)
  mrDetail.push(_e);
  bsv('mr',mrDetail); _msLast=mrDetail.length-1; _ms={i:-1, q:'', sel:0, hits:[], qty:''};
  routeQuiet();   // the register, the head figures and the slip lines follow; the entry row comes back empty
  toast('Issued', r.item+' — '+fmt(q)+' → Bar · '+fmt(left)+' left in Liquor Room', left<0?'err':'ok');
  const b=$('#msItem'); if(b) b.focus();
}
function mrSlipFocusQty(){ const b=$('#msQty'); if(b){ b.focus(); if(b.select) b.select(); } }
AFTER.mrdetail=function(){ if(document.activeElement===document.body && ((document.scrollingElement||document.documentElement).scrollTop||0)<40){ const b=$('#msItem'); if(b) b.focus(); } };
/* keyboard flow in the panel: search ↓ → first qty · qty ↓/↑ → next/prev qty (↑ from the
   first goes back to search) · Enter = issue · Esc clears the search */
function mrFindKey(e){
  if(e.key==='ArrowDown'){ const q2=document.querySelector('[id^="mqQ_"]'); if(q2){ q2.focus(); if(q2.select) q2.select(); e.preventDefault(); } }
  else if(e.key==='Escape'){ e.target.value=''; mrFindType(''); }
}
function mrQtyKey(e,i){
  if(e.key==='Enter'){ e.preventDefault(); mrQuickIssue(i); return; }
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp') return;
  const all=Array.from(document.querySelectorAll('[id^="mqQ_"]'));
  const ix=all.indexOf(e.target); if(ix<0) return;
  e.preventDefault();
  if(e.key==='ArrowDown'){ const n2=all[ix+1]; if(n2){ n2.focus(); if(n2.select) n2.select(); } }
  else if(ix===0){ const b=$('#mrFindBox'); if(b){ b.focus(); try{ b.setSelectionRange(0,(b.value||'').length); }catch(err){} } }
  else { const p=all[ix-1]; if(p){ p.focus(); if(p.select) p.select(); } }
}
function mrQuickIssue(i){
  const r=rawData[i]; if(!r) return;
  const q=fnum(($('#mqQ_'+i)||{}).value); if(!(q>0)){ toast('Qty?','Enter a quantity first','err'); return; }
  const d=(($('#mqDate')||{}).value)||_mqDate||period.from; _mqDate=d;
  mrDetail.push({date:d, group:r.group||'', item:String(r.item).toUpperCase(), qty:q});
  bsv('mr',mrDetail); route(); toast('Issued', r.item+' — '+fmt(q)+' → Bar','ok');
  // back to the search box with the query selected — typing a new name replaces it instantly
  const b=$('#mrFindBox'); if(b){ b.focus(); try{ b.select(); }catch(e2){} }
}
function mrGrpSpan(item){ const it=(item||'').trim(); if(!it) return ''; const r=findRaw(it); return `<span class="${r?'muted':'pill red'}" style="font-size:11px">${r?r.group:'⚠ not in Item Master'}</span>`; }
function mrRowHtml(i,d){
  return `<tr>
    <td><input class="cell-input" style="width:140px" type="date" value="${d.date||period.from}" onchange="mrDField(${i},'date',this.value)"></td>
    <td><input class="cell-input" style="width:280px;text-align:left" list="rawItems" value="${esc(d.item||'')}" placeholder="Search item…" onchange="mrDItem(${i},this.value)"></td>
    <td><input class="cell-input" style="width:70px" type="number" value="${d.qty||''}" placeholder="qty" onchange="mrDField(${i},'qty',this.value)"></td>
    <td id="mrgrp${i}">${mrGrpSpan(d.item)}</td>
    <td class="right">${mrDraft.length>1?`<button class="btn btn-danger btn-sm" onclick="mrDraftDel(${i})">✕</button>`:''}</td></tr>`;
}
function mrManualStockInner(){
  let mi='';
  for(let i=mrDraft.length-1;i>=0;i--){ const it=(mrDraft[i].item||'').trim(); if(!it) continue; const r=findRaw(it); if(r){mi=r.item;break;} const c=mrVoiceClosest(it); if(c.length){mi=c[0];break;} }
  return mi ? `<div class="muted" style="font-size:11px;margin-bottom:6px">📦 Liquor Room stock — ${esc(mi)}</div>${mrVoiceStockHtml(mi,false)}`
            : '<div class="muted" style="font-size:12px">Type an item above to see its Liquor Room stock…</div>';
}
// SILENT field update — no re-render, so Tab flows Date→Item→Qty→next-row smoothly
function mrDField(i,field,val){ if(mrDraft[i]) mrDraft[i][field]=val; }
function mrDItem(i,val){
  if(!mrDraft[i]) return; mrDraft[i].item=val;
  const g=$('#mrgrp'+i); if(g) g.innerHTML=mrGrpSpan(val);          // update group cell in place
  const s=$('#mrStock'); if(s) s.innerHTML=mrManualStockInner();    // update stock preview in place
  if(val.trim() && i===mrDraft.length-1){ mrDraft.push({date:'',item:'',qty:''}); const tb=$('#mrDraftBody'); if(tb) tb.insertAdjacentHTML('beforeend', mrRowHtml(mrDraft.length-1, mrDraft[mrDraft.length-1])); }
}
function mrDraftDel(i){ mrDraft.splice(i,1); if(!mrDraft.length) mrDraft=[{date:'',item:'',qty:''}]; route(); }
function mrSaveAll(){
  const valid=mrDraft.filter(d=>d.item.trim() && (+d.qty>0));
  if(!valid.length){ toast('Nothing to save','Fill at least one item + qty','err'); return; }
  let unmatched=0;
  valid.forEach(d=>{ const item=d.item.trim().toUpperCase(); const r=findRaw(item); if(!r) unmatched++;
    mrDetail.push({date:d.date||period.from, group:r?r.group:'', item, qty:+d.qty}); });
  bsv('mr',mrDetail); mrDraft=[{date:'',item:'',qty:''}]; route();
  toast('Saved',`${valid.length} issue(s) added${unmatched?' · '+unmatched+' unmatched (red)':''}`, unmatched?'err':'ok');
}
function delMr(i){ confirmAsk('Delete this MR issue?', ()=>{ mrDetail.splice(i,1); bsv('mr',mrDetail); route(); toast('Deleted','Issue removed','err'); }); }

/* ---- MR Detail · Voice Assistant — continuous flow: Item → Date → Qty → issue → next ---- */
function mrVoicePanel(){
  const step = mrVoiceStep==='item' ? '① Say an ITEM name'
    : mrVoiceStep==='date' ? '② Say the DATE (“15 June”, “today”, or “skip”)'
    : '③ Say the QTY (e.g. “ten”)';
  const cur = mrVoiceItem ? `<div class="muted" style="font-size:12px;margin-bottom:4px">Selected: <strong style="color:var(--text)">${esc(mrVoiceItem)}</strong>${mrVoiceDate?` · Date <strong style="color:var(--text)">${mrVoiceDate}</strong>`:''}</div>` : '';
  const vers = mrVoiceVersionsList();
  const versHtml = (mrVoiceItem && vers.length>1) ? `<div style="margin:6px 0"><span class="muted" style="font-size:11px">Versions (tap to switch):</span> ${vers.map(n=>`<button class="btn btn-sm ${norm(n)===norm(mrVoiceItem)?'btn-gold':''}" style="margin:2px" onclick='mrVoicePick(${JSON.stringify(n)})'>${esc(n)}</button>`).join('')}</div>` : '';
  return `
    <div class="card" style="margin-bottom:16px"><div class="card-head" style="flex-wrap:wrap;gap:8px"><div><h3>🎤 Voice Assistant ${mrVoiceOn?'<span class="pill green" style="font-size:9px">● live</span>':''}</h3><p>Hands-free: Item → Date → Qty → issued, then next. Say “stop” to end · “cancel” to reset.</p></div>
      <div class="flex gap-8 items-center"><div class="tabs" style="margin:0;border:none"><div class="tab ${mrVoiceLang==='en-US'?'active':''}" onclick="mrSetLang('en-US')">English</div><div class="tab ${mrVoiceLang!=='en-US'?'active':''}" onclick="mrSetLang('bn-IN')">বাংলা</div></div>
      <button class="btn ${mrVoiceOn?'btn-danger':'btn-gold'} btn-sm" onclick="mrVoiceToggle()">${mrVoiceOn?'⏹ Stop':'🎤 Start'}</button></div></div>
      <div class="card-body">
        <div style="font-weight:700;margin-bottom:6px">${step}</div>
        ${cur}
        <div class="muted" id="mrHeardWrap" style="font-size:12px;margin:4px 0;${mrVoiceHeard?'':'display:none'}">Heard: “<strong id="mrHeard" style="color:var(--text)">${esc(mrVoiceHeard)}</strong>”</div>
        ${mrVoiceMsg?`<div style="font-size:12px;margin:4px 0;color:var(--gold-soft)">${mrVoiceMsg}</div>`:''}
        ${(!mrVoiceItem && mrVoiceSuggest.length)?`<div style="margin:6px 0"><span class="muted" style="font-size:11px">Did you mean:</span> ${mrVoiceSuggest.map(n=>`<button class="btn btn-sm" style="margin:2px" onclick='mrVoicePick(${JSON.stringify(n)})'>${esc(n)}</button>`).join('')}</div>`:''}
        ${versHtml}
        ${mrVoiceItem?mrVoiceStockHtml(mrVoiceItem):'<div class="muted" style="font-size:12px">🎧 Press Start, allow the mic once, then speak…</div>'}
      </div></div>`;
}
function mrSetLang(l){ mrVoiceLang=l; if(mrVoiceOn){ mrVoiceStop(); setTimeout(mrVoiceStart,200); } route(); }
function mrVoiceToggle(){ if(mrVoiceOn) mrVoiceStop(); else mrVoiceStart(); }
function mrVoiceStart(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ toast('Not supported','Voice needs Chrome/Edge + internet','err'); return; }
  try{
    _mrRec=new SR(); _mrRec.lang=mrVoiceLang; _mrRec.continuous=true; _mrRec.interimResults=true; _mrRec.maxAlternatives=6;
    _mrRec.onresult=e=>{ const res=e.results[e.results.length-1]; if(!res) return;
      if(!res.isFinal){ const w=$('#mrHeardWrap'), h=$('#mrHeard'); if(h){ h.textContent=res[0].transcript; if(w) w.style.display=''; } return; }   // live interim = feels fast
      const alts=[]; for(let k=0;k<res.length;k++) alts.push(String(res[k].transcript).trim()); mrVoiceHandleAlts(alts); };
    _mrRec.onerror=ev=>{
      if(ev.error==='not-allowed'||ev.error==='service-not-allowed'){ mrVoiceOn=false;
        mrVoiceMsg='⚠ Microphone blocked — click the 🔒 / mic icon in the address bar, ALLOW the microphone, then press Start again.'; route(); }
      else if(ev.error==='network'){ mrVoiceOn=false;
        mrVoiceMsg='⚠ Voice needs INTERNET (the browser sends speech to its online service). Offline? Use 📂 Excel / Paste instead — it works without voice.'; route(); }
      else if(ev.error==='audio-capture'){ mrVoiceOn=false;
        mrVoiceMsg='⚠ No microphone found — plug one in / check Windows sound settings, then press Start again.'; route(); }
    };   // 'no-speech'/'aborted' are transient — onend auto-restarts
    _mrRec.onend=()=>{ if(mrVoiceOn){ try{ _mrRec.start(); }catch(_){} } };   // auto-restart → stays live, no repeat permission
    _mrRec.start(); mrVoiceOn=true; mrVoiceHeard=''; mrVoiceMsg='🎧 Listening… speak an item name.'; route();
  }catch(err){ toast('Mic busy','Try again in a moment','err'); }
}
function mrVoiceStop(){ mrVoiceOn=false; if(_mrRec){ try{ _mrRec.stop(); }catch(_){} } mrVoiceMsg='⏹ Stopped.'; route(); }
function mrVoiceReset(){ mrVoiceItem=''; mrVoiceDate=''; mrVoiceSuggest=[]; mrVoiceStep='item'; }
function mrVoiceHandle(txt){
  mrVoiceHeard=txt; const low=txt.toLowerCase().trim(); if(!low) return;
  if(/\b(stop|band)\b/.test(low)||low.includes('স্টপ')||low.includes('বন্ধ')||low.includes('থাম')){ mrVoiceStop(); return; }
  if(/\b(cancel|reset|clear|back)\b/.test(low)||low.includes('বাতিল')||low.includes('ক্যানসেল')){ mrVoiceReset(); mrVoiceMsg='Reset — say an item.'; route(); return; }
  if(mrVoiceStep==='item'){
    const m=mrVoiceFind(txt);
    if(m){ mrVoiceItem=m; mrVoiceSuggest=[]; mrVoiceStep='date'; mrVoiceMsg='✓ '+esc(m)+' — now say the DATE, or “skip”.'; }
    else { mrVoiceItem=''; mrVoiceSuggest=mrVoiceClosest(txt); mrVoiceMsg=mrVoiceSuggest.length?'Not sure — tap the closest below, or say it again:':'No match. Say the item name again.'; }
    route(); return;
  }
  if(mrVoiceStep==='date'){
    mrVoiceDate=parseSpokenDate(txt, period.from); mrVoiceStep='qty'; mrVoiceMsg='Date '+mrVoiceDate+' — now say the QTY.'; route(); return;
  }
  if(mrVoiceStep==='qty'){
    const qty=parseSpokenQty(txt);
    if(qty>0 && mrVoiceItem) mrVoiceCommit(qty);
    else { mrVoiceMsg='Didn’t catch a number — say the quantity again.'; route(); }
    return;
  }
}
// pick the best of the recognition guesses — hugely improves brand-name accuracy
function mrVoiceHandleAlts(alts){
  alts=alts.filter(Boolean); if(!alts.length) return;
  if(mrVoiceStep==='item'){
    let best='', bestAlt=alts[0], bestScore=0;
    alts.forEach(a=>{ const m=mrVoiceFind(a); if(m){ const sc=_sim(a,m); if(sc>bestScore){ bestScore=sc; best=m; bestAlt=a; } } });
    mrVoiceHandle(best?bestAlt:alts[0]); return;
  }
  const withNum=alts.find(a=>/\d/.test(a)) || alts[0];   // date/qty → prefer a guess containing a number
  mrVoiceHandle(withNum);
}
function mrVoiceCommit(qty){
  const name=mrVoiceItem, d=mrVoiceDate||period.from, r=findRaw(name);
  mrDetail.push({date:d, group:r?r.group:'', item:String(name).toUpperCase(), qty}); bsv('mr',mrDetail);
  toast('Issued',`${qty} × ${name} → Bar`,'ok');
  mrVoiceReset(); mrVoiceMsg='✅ Issued '+qty+' × '+esc(name)+' on '+d+'. Say the next item…'; route();
}
function mrVoicePick(name){ mrVoiceItem=name; mrVoiceSuggest=[]; if(mrVoiceStep==='item') mrVoiceStep='date'; mrVoiceMsg='✓ '+esc(name)+' — say the DATE, or “skip”.'; route(); }
function mrVoiceFind(txt){
  const n=norm(txt); if(n.length<2) return '';
  const ex=rawData.find(r=>norm(r.item)===n); if(ex) return ex.item;
  const part=rawData.find(r=>{ const nn=norm(r.item); return nn.includes(n)||n.includes(nn); }); if(part) return part.item;
  const words=n.split(' ').filter(w=>w.length>2);
  const tok=words.length? rawData.find(r=>{ const nn=norm(r.item); return words.every(w=>nn.includes(w)); }) : null;
  if(tok) return tok.item;
  const c=mrVoiceClosest(txt); return (c.length && _sim(txt,c[0])>=0.55) ? c[0] : '';   // strong fuzzy = auto-accept
}
function _bigrams(s){ const a=[]; for(let i=0;i<s.length-1;i++) a.push(s.substr(i,2)); return a; }
function _sim(a,b){ a=norm(a).replace(/\s/g,''); b=norm(b).replace(/\s/g,''); if(!a||!b) return 0; if(a===b) return 1;
  const A=_bigrams(a), B=_bigrams(b); if(!A.length||!B.length) return 0;
  const map={}; A.forEach(g=>map[g]=(map[g]||0)+1); let hit=0; B.forEach(g=>{ if(map[g]>0){ map[g]--; hit++; } });
  return (2*hit)/(A.length+B.length); }
function mrVoiceClosest(txt){
  const pool=[...new Set(rawData.map(r=>r.item))];
  return pool.map(n=>({n, s:_matchScore(txt,n)})).filter(x=>x.s>0.25).sort((a,b)=>b.s-a.s).slice(0,4).map(x=>x.n);
}
// Levenshtein similarity (0..1) — much better than bigrams on OCR-garbled words
function _lev(a,b){ const m=a.length,n=b.length; if(!m||!n) return 0; const d=new Array(n+1);
  for(let j=0;j<=n;j++) d[j]=j;
  for(let i=1;i<=m;i++){ let prev=d[0]; d[0]=i;
    for(let j=1;j<=n;j++){ const t=d[j]; d[j]=Math.min(d[j]+1, d[j-1]+1, prev+(a[i-1]===b[j-1]?0:1)); prev=t; } }
  return 1-d[n]/Math.max(m,n); }
// token score: each OCR word vs its best-matching word in the raw name (prefix bonus), length-weighted
function _tokScore(q,name){ const qt=norm(q).split(' ').filter(w=>w.length>=3); if(!qt.length) return 0;
  const nt=norm(name).split(' ').filter(w=>w.length>=2); if(!nt.length) return 0;
  let tot=0,wsum=0;
  qt.forEach(t=>{ let best=0; nt.forEach(w=>{ let s=_lev(t,w); if(w.slice(0,3)===t.slice(0,3)) s=Math.max(s,0.62); if(s>best) best=s; });
    tot+=best*t.length; wsum+=t.length; });
  return tot/wsum; }
function _matchScore(q,name){
  const a=norm(q).replace(/\s/g,''), b=norm(name).replace(/\s/g,'');
  return Math.max(_sim(q,name), 0.6*_tokScore(q,name)+0.4*_lev(a,b));
}
function bestRawMatch(txt){ let best='',bs=0;
  [...new Set(rawData.map(r=>r.item))].forEach(n=>{ const s=_matchScore(txt,n); if(s>bs){bs=s;best=n;} });
  return {name:best,score:bs}; }
// all raw-data versions/sizes sharing the selected item's first significant words
function mrVoiceVersionsList(){
  if(!mrVoiceItem) return [];
  const base=norm(mrVoiceItem).split(' ').filter(w=>w.length>2).slice(0,2); if(!base.length) return [mrVoiceItem];
  const list=rawData.map(r=>r.item).filter(n=>{ const nn=norm(n); return base.every(w=>nn.includes(w)); });
  return list.length?[...new Set(list)]:[mrVoiceItem];
}
function parseSpokenDate(txt, fallback){
  const low=txt.toLowerCase();
  if(/today|now|আজ/.test(low)) return new Date().toISOString().slice(0,10);
  if(/skip|default|same|no date|একই|ওই/.test(low)) return fallback;
  const M={january:1,jan:1,february:2,feb:2,march:3,mar:3,april:4,apr:4,may:5,june:6,jun:6,july:7,jul:7,august:8,aug:8,september:9,sept:9,sep:9,october:10,oct:10,november:11,nov:11,december:12,dec:12};
  let mo=null; for(const k in M){ if(low.includes(k)){ mo=M[k]; break; } }
  const nums=(low.match(/\d+/g)||[]).map(Number);
  const yr=(fallback&&fallback.length>=4)?fallback.slice(0,4):String(new Date().getFullYear());
  if(mo){ const day=nums.find(n=>n>=1&&n<=31)||1; return `${yr}-${String(mo).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }
  if(nums.length>=3){ const a=nums[0],b=nums[1],c=nums[2]; if(a>31) return `${a}-${String(b).padStart(2,'0')}-${String(c).padStart(2,'0')}`; return `${c>31?c:yr}-${String(b).padStart(2,'0')}-${String(a).padStart(2,'0')}`; }
  if(nums.length===1&&nums[0]>=1&&nums[0]<=31){ const fm=(fallback&&fallback.length>=7)?fallback.slice(5,7):'01'; return `${yr}-${fm}-${String(nums[0]).padStart(2,'0')}`; }
  return fallback;
}
function parseSpokenQty(txt){
  const low=txt.toLowerCase(); const d=(low.match(/\d+/)||[])[0]; if(d) return +d;
  const W={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,eighteen:18,twenty:20,twentyfive:25,thirty:30,forty:40,fifty:50,hundred:100,'এক':1,'দুই':2,'তিন':3,'চার':4,'পাঁচ':5,'ছয়':6,'সাত':7,'আট':8,'নয়':9,'দশ':10};
  for(const k in W){ if(low.includes(k)) return W[k]; }
  return 0;
}
function mrVoiceStockHtml(name, btn){
  const op=fnum(invGet(name).lrOpen), rv=receivedForItem(name), is=issuedForItem(name), cl=op+rv-is;
  const r=findRaw(name);
  return `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
    <div style="flex:1;min-width:170px"><div style="font-size:15px;font-weight:800">${esc(name)}</div>
      <div class="${r?'muted':'pill red'}" style="font-size:11px;margin-top:2px;display:inline-block">${r?r.group:'⚠ not in Item Master'}</div></div>
    <div class="stat-strip" style="flex:3;margin:0">
      <div class="s"><div class="l">Opening</div><div class="v">${fmt(op)}</div></div>
      <div class="s"><div class="l">Received</div><div class="v">${fmt(rv)}</div></div>
      <div class="s"><div class="l">Issued</div><div class="v">${fmt(is)}</div></div>
      <div class="s"><div class="l">In Liquor Room</div><div class="v gold">${fmt(cl)}</div></div>
    </div>
    ${btn===false?'':`<button class="btn btn-gold btn-sm" onclick="mrVoiceAddPrompt()">➕ Add (type)</button>`}</div>`;
}
function mrVoiceAddPrompt(){
  const name=mrVoiceItem; if(!name){ toast('No item','Speak / pick an item first','err'); return; }
  modal('➕ Add MR Issue — '+esc(name), `
    <div class="field"><label>Date</label><input class="input" type="date" id="mvDate" value="${mrVoiceDate||period.from}"></div>
    <div class="field"><label>Qty to issue (Liquor Room → Bar)</label><input class="input" type="number" id="mvQty" placeholder="qty"></div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="mrVoiceAddSave()">Add Issue</button>`);
  setTimeout(()=>{ const q=$('#mvDate'); if(q) q.focus(); },60);
}
function mrVoiceAddSave(){
  const name=mrVoiceItem; if(!name) return;
  const d=$('#mvDate').value||period.from, qty=+$('#mvQty').value||0;
  if(qty<=0){ toast('Qty?','Enter a quantity','err'); return; }
  const r=findRaw(name);
  mrDetail.push({date:d, group:r?r.group:'', item:String(name).toUpperCase(), qty}); bsv('mr',mrDetail);
  closeModal(); mrVoiceReset(); mrVoiceMsg='✅ Issued '+qty+' × '+esc(name); route(); toast('Issued',`${qty} × ${name} → Bar`,'ok');
}

/* ============================================================
   4) LIQUOR ROOM — Opening(manual) + Received(auto) − Issued = Closing
   (all Raw Data items + any red unmatched names)
   ============================================================ */
let lrFilter='all';
let lrBlank='none';
/* One column filter with both sides (v2.63.0): 'hop/hrv/his/hcl' = that column has something,
   'op/rv/is/cl' = it is empty, 'none' = every row. The select and the column heads drive the same state. */
function lrColTh(c,lbl){ const on=(lrBlank==='h'+c)?'has':(lrBlank===c)?'none':'';
  return `<button class="lrcolf${on?' on '+on:''}" onclick="lrColCycle('${c}')" title="Click: only rows WITH ${lbl.toLowerCase()} · again: only rows without · again: off">${lbl}${on==='has'?'<i>●</i>':on==='none'?'<i>○</i>':''}</button>`; }
function lrColCycle(c){ lrBlank = (lrBlank==='h'+c) ? c : (lrBlank===c) ? 'none' : 'h'+c; route(); }
/* ---- Liquor Room: close the month (v2.84.0) ----------------------------------------------
   The client asked for the store room to do what Beverage Control just did: "liquor room closing
   opning koro". Its closing is not a typed figure — it is Opening + Received − Issued over EVERY
   date (v2.72.0) — so carrying it up without a floor would count every purchase and every issue a
   SECOND time. lrFrom() is that floor: the day the count was taken. Everything older is already
   inside the new opening, so Received / Issued count only what is dated on or after it, and the
   page says so. Blank = every date, which is where every company starts.                         */
function lrRollRows(){
  const rows=[]; let op=0, rv=0, is=0, cl=0, val=0, neg=0;
  rawData.forEach(r=>{
    const o=fnum(invGet(r.item).lrOpen), v=receivedForItem(r.item), i=issuedForItem(r.item), c=o+v-i;
    if(!o && !v && !i && !c) return;
    rows.push({item:r.item, grp:r.group||'', op:o, rv:v, is:i, cl:c, val:c*landOf(r.item)});
    op+=o; rv+=v; is+=i; cl+=c; val+=c*landOf(r.item); if(c<0) neg++;
  });
  rows.sort((a,b)=>b.cl-a.cl);
  return {rows, op, rv, is, cl, val, neg, n:rows.length};
}
function _lrMaxEntryDate(){ let m='';
  const walk=l=>{ for(let i=0;i<l.length;i++){ const d=String(l[i].date||''); if(d>m) m=d; } };
  walk(receivedStock); walk(mrDetail); return m; }
function _lrNextDay(d){ try{ const t=new Date(d+'T00:00:00'); t.setDate(t.getDate()+1); return t.toISOString().slice(0,10); }catch(e){ return d; } }
function lrRollDefaultDate(){
  const today=new Date().toISOString().slice(0,10), mx=_lrMaxEntryDate();
  return (mx && mx>=today) ? _lrNextDay(mx) : today;      // never leave an entry on the wrong side
}
function lrRollAfter(from){                                // what would still count on top of the new opening
  let p=0, i=0;
  for(let k=0;k<receivedStock.length;k++){ if(String(receivedStock[k].date||'')>=from) p++; }
  for(let k=0;k<mrDetail.length;k++){ if(String(mrDetail[k].date||'')>=from) i++; }
  return {p, i};
}
var _lrRollD='';
function lrRollSetDate(v){ _lrRollD=String(v||'').trim(); lrRollPaint(); }
function lrRollPaint(){
  const from=_lrRollD||lrRollDefaultDate(), a=lrRollAfter(from), el=document.getElementById('lrRollAfter');
  if(el) el.innerHTML = (a.p||a.i)
    ? `<span style="color:var(--red)">⚠ ${fmt(a.p)} purchase${a.p===1?'':'s'} and ${fmt(a.i)} issue${a.i===1?'':'s'} are dated on or after ${esc(from)}. They are already inside the new opening, so they would be counted a second time — pick a later day.</span>`
    : `✓ Nothing is dated on or after ${esc(from)}, so the figures stay exactly as they are now.`;
  const b=document.getElementById('lrRollBtn'); if(b) b.disabled=false;
}
function lrRollAsk(){
  const T=lrRollRows();
  if(!T.n){ toast('Nothing to carry','The Liquor Room has no figures yet','err'); return; }
  _lrRollD=lrRollDefaultDate();
  const from=_lrRollD;
  const top=T.rows.filter(r=>r.cl).slice(0,10);
  modal('📅 Close the month — the Liquor Room closing becomes the opening', `
    <div class="bevxl"><div class="k k3">
      <div class="c"><div class="l">Items counted</div><div class="v gold">${fmt(T.n)}</div><div class="s">every item that holds a figure</div></div>
      <div class="c"><div class="l">Closing → new opening</div><div class="v gold">${fmt(T.cl)} <small>btl</small></div><div class="s">opening ${fmt(T.op)} + received ${fmt(T.rv)} − issued ${fmt(T.is)}</div></div>
      <div class="c"><div class="l">Stock value</div><div class="v">₹ ${fmt(T.val)}</div><div class="s">at the rate this page already uses</div></div>
    </div>
    <div class="w" style="border-color:color-mix(in srgb,var(--gold) 45%,transparent)">
      <strong>Counted on</strong> <input type="date" id="lrRollDate" class="cell-input" style="width:150px" value="${esc(from)}" onchange="lrRollSetDate(this.value)">
      <div id="lrRollAfter" style="margin-top:6px;font-size:11.5px"></div>
      <div class="muted" style="font-size:11px;margin-top:5px">From that day the Liquor Room counts Received and Issued again from zero — everything before it is already inside this opening.
        Purchase and Bar Stock Issue keep every line; only this page's running total starts afresh.</div></div>
    ${T.neg?`<div class="w" style="border-color:color-mix(in srgb,var(--red) 45%,transparent);color:var(--red)">⚠ ${fmt(T.neg)} item${T.neg===1?' is':'s are'} below zero — ${T.neg===1?'it':'they'} will start the new month negative. Check them on the Negative Stock card first if that is not right.</div>`:''}
    <div class="table-wrap" style="max-height:250px"><table class="tbl"><thead><tr><th>#</th><th>Item</th><th class="num">Opening</th><th class="num">Received</th><th class="num">Issued</th><th class="num">New opening</th></tr></thead><tbody>
      ${top.map((r,i)=>`<tr><td class="num muted">${i+1}</td><td>${esc(r.item)}</td><td class="num muted">${fmt(r.op)}</td><td class="num" style="color:var(--green)">${r.rv?'+'+fmt(r.rv):'0'}</td><td class="num" style="color:var(--red)">${r.is?'−'+fmt(r.is):'0'}</td><td class="num"><strong class="gold">${fmt(r.cl)}</strong></td></tr>`).join('')}
      ${T.rows.filter(r=>r.cl).length>10?`<tr><td colspan="6" class="center muted" style="padding:8px">… and ${fmt(T.rows.filter(r=>r.cl).length-10)} more — the sheet below lists every one</td></tr>`:''}
    </tbody></table></div>
    <div class="muted" style="font-size:10.5px;margin-top:6px">Your figures as they are now are kept, and ↩ Put the old figures back undoes this in one click.</div></div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="lrRollBtn" onclick="lrRollDo()">📅 Start the new month · ${fmt(T.n)} item${T.n===1?'':'s'}</button>`);
  lrRollPaint();
}
function lrRollDo(){
  const from=_lrRollD||lrRollDefaultDate(), T=lrRollRows();
  try{ localStorage.setItem(CO_PREFIX+'lrbak', JSON.stringify({at:new Date().toISOString(), from:lrFrom(), inv:invData})); }catch(e){}
  T.rows.forEach(r=>{ const k=norm(r.item); const iv=invData[k]||(invData[k]={}); iv.lrOpen = r.cl===0 ? '' : r.cl; });
  bsv('inv', invData); bsv('lrfrom', from);
  try{ invalidateCalcCache(); }catch(e){}
  closeModal(); route();
  toast('New month started', `${fmt(T.n)} item${T.n===1?'':'s'} · ${fmt(T.cl)} bottles carried up · Received and Issued now count from ${from}`, 'ok');
}
function lrRollUndo(){
  let B=null; try{ B=JSON.parse(localStorage.getItem(CO_PREFIX+'lrbak')||'null'); }catch(e){}
  if(!B){ toast('Nothing to put back','No month close has been run on this device','err'); return; }
  confirmAsk(`Put the Liquor Room back to what it held before the month close?<br><span class="muted" style="font-size:11.5px">The openings return to the figures of ${esc(String(B.at||'').slice(0,10))}, and Received · Issued count ${B.from?('from '+esc(B.from)):'every date'} again.</span>`, ()=>{
    Object.keys(invData).forEach(k=>{ delete invData[k]; });
    Object.keys(B.inv||{}).forEach(k=>{ invData[k]=B.inv[k]; });
    bsv('inv', invData); bsv('lrfrom', B.from||'');
    try{ localStorage.removeItem(CO_PREFIX+'lrbak'); }catch(e){}
    try{ invalidateCalcCache(); }catch(e){}
    route(); toast('Put back','The Liquor Room holds what it held before the month close','ok');
  }, {title:'↩ Put the old figures back', ok:'↩ Put them back'});
}
function lrWhenTxt(){ const f=lrFrom(); return f ? ('counted from '+esc(f)) : 'every date'; }
function lrWhenTitle(){ const f=lrFrom();
  return f ? ('The month was closed on '+f+': that day’s count is the opening, and Received · Issued count only what is dated on or after it. Everything older is already inside the opening.')
           : 'The Liquor Room is the stock in hand, so Opening · Received · Issued · Closing count EVERY date — the whole month. The period above belongs to Beverage Control and the reports.'; }
/* ---- 🗑️ Clear All on the Liquor Room (v2.107.0) ----------------------------------------------------
   The client chose "the whole item list", with the consequence named in the question: the ITEM MASTER AND
   THE LIQUOR ROOM ARE ONE LIST (rawData), so emptying one empties the other. That is not a cascade being
   introduced — it is how those two pages have always shared a list; the rule fixed on 2026-09-18 is that
   Beverage Control keeps its OWN brands, and that still holds here (tallyItems is not touched).
   What is NOT deleted, and the dialog says each of these:
     · the purchases and the issues  — those lines keep their names and show as "not in Item Master"
     · every brand on Beverage Control / the Tally Sheet
     · each item's typed Opening, rate and receive name (invData is keyed by NAME), so adding the same
       name back brings its figures with it
   And because this empties the Item Master, it is the one Clear All in the app that can be undone. */
function lrClearBak(){ return bls('rawbak', null); }
function lrOpenBak(){ return bls('lropenbak', null); }
function lrClearCount(){
  const n=rawData.length;
  const held=rawData.filter(r=>{ try{ return _rawRefs(r.item).any; }catch(e){ return false; } }).length;
  const open=rawData.reduce((a,r)=>a+fnum(invGet(r.item).lrOpen),0);
  const nOpen=rawData.filter(r=>{ const v=invGet(r.item).lrOpen; return v!=null && v!==''; }).length;
  const grp=new Set(rawData.map(r=>r.group||'\u2014')).size;
  return {n, held, open, nOpen, grp};
}
/* ---- CLEAR ALL = the Opening column only (v2.113.0) -------------------------------------------
   v2.107.0 asked the client what this button should clear and they chose the WHOLE ITEM LIST.
   They then pressed it, lost every name, and said so (2026-12-23: "liquor room a item name all
   time jano show kore"), then decided: "clear all a sudhu opening muchbe, name thakbe". The
   Opening is the only thing TYPED on this page \u2014 Received, Issued and Closing are computed \u2014 so
   this is now the one column it empties, and no name can go. The old whole-list clear is gone;
   its undo (lrClearAllUndo, key rawbak) is KEPT, because a device may still hold that backup.  */
function lrClearAllAsk(){
  if(!rawData.length){ toast('Empty','The Liquor Room has no items','err'); return; }
  const C=lrClearCount();
  if(!C.nOpen){ toast('Nothing to clear','No item has an Opening typed in','err'); return; }
  const list=rawData.filter(r=>{ const v=invGet(r.item).lrOpen; return v!=null && v!==''; })
    .slice(0,10).map(r=>esc(r.item)+' <span class="gold">'+esc(String(invGet(r.item).lrOpen))+'</span>').join('<br>')
    +(C.nOpen>10?'<br><span class="muted">\u2026 and '+(C.nOpen-10)+' more</span>':'');
  confirmAsk(
     '<div class="bevxl"><div class="k k3">'
      +'<div class="c"><div class="l">Openings emptied</div><div class="v">'+fmt(C.nOpen)+'</div><div class="s">of '+fmt(C.n)+' items</div></div>'
      +'<div class="c"><div class="l">Bottles typed in</div><div class="v">'+fmt(Math.round(C.open*100)/100)+'</div><div class="s">they go to blank</div></div>'
      +'<div class="c"><div class="l">Item names kept</div><div class="v">'+fmt(C.n)+'</div><div class="s">every one of them</div></div>'
     +'</div>'
     +'<p><strong>Only the Opening column is emptied \u2014 every item name stays</strong>, here and on the Item Master.</p>'
     +'<p class="muted" style="font-size:12px">Not touched: your <strong>purchases</strong> and <strong>issues</strong> (so Received and Issued read exactly as before), each item\u2019s <strong>landing rate</strong>, <strong>group</strong> and <strong>receive name</strong>, and your brands on Beverage Control and the Tally Sheet. Closing becomes <strong>Received \u2212 Issued</strong> until you type the new Opening.</p>'
     +'<p style="color:var(--green);font-size:12px">\u21a9 <strong>Put the openings back</strong> appears on this page afterwards, so this can be undone.</p>'
     +'<span class="muted" style="display:block;font-size:11px;max-height:120px;overflow:auto;margin-top:6px">'+list+'</span></div>',
    lrClearAllDo, {title:'\ud83e\uddf9 Clear every Opening?', ok:'\ud83e\uddf9 Yes, clear '+fmt(C.nOpen)+' opening'+(C.nOpen===1?'':'s')});
}
function lrClearAllDo(){
  const C=lrClearCount();
  const st=activeInv(), map={};
  /* written straight into the store and saved ONCE \u2014 invSet() saves on every call */
  rawData.forEach(r=>{ const k=norm(r.item), v=(st[k]||{}).lrOpen;
    if(v!=null && v!==''){ map[k]=v; delete st[k].lrOpen; } });
  activeInvSave();
  bsv('lropenbak', {t:Date.now(), n:Object.keys(map).length, btl:C.open, open:map});   /* the way back */
  invalidateCalcCache(); route();
  toast('Cleared', C.nOpen+' opening'+(C.nOpen===1?'':'s')+' emptied \u2014 all '+fmt(C.n)+' item names are still here \u00b7 \u21a9 Put the openings back is on the toolbar','ok');
}
function lrOpenUndo(){
  const b=lrOpenBak(); if(!b||!b.open||!Object.keys(b.open).length){ toast('Nothing to put back','No backup was found','err'); return; }
  confirmAsk('Put <strong>'+fmt(b.n)+'</strong> opening'+(b.n===1?'':'s')+' back on the Liquor Room?',()=>{
    const st=activeInv();
    Object.keys(b.open).forEach(k=>{ (st[k]=st[k]||{}).lrOpen=b.open[k]; });
    activeInvSave(); bsv('lropenbak', null); invalidateCalcCache(); route();
    toast('Put back', b.n+' opening'+(b.n===1?'':'s')+' back on the sheet','ok');
  }, {title:'\u21a9 Put the openings back', ok:'\u21a9 Put them back'});
}
function lrClearAllUndo(){
  const b=lrClearBak(); if(!b||!b.rows||!b.rows.length){ toast('Nothing to put back','No backup was found','err'); return; }
  confirmAsk('Put <strong>'+fmt(b.rows.length)+'</strong> item'+(b.rows.length===1?'':'s')+' back on the Liquor Room &amp; Item Master?', ()=>{
    rawData.length=0; b.rows.forEach(r=>rawData.push(r));
    saveRaw(); invalidateCalcCache(); _bevIdx=null; _bevDupCache={ver:-1,list:null};
    bsv('rawbak', null); route();
    toast('Put back', b.rows.length+' items are on the Liquor Room & Item Master again','ok');
  }, {title:'\u21a9 Put the items back', ok:'\u21a9 Put them back'});
}
/* ---- WHY the sheet is empty (v2.112.0) --------------------------------------------------------
   Client, 2026-12-23, with a screenshot of a Liquor Room showing a heading and nothing under it:
   "liquor room a item name all time jano show kore fixed koro". The sheet drew a bare <tbody> and
   said NOTHING — no clue that the item list had been cleared, and no sign that the way back was
   one press away on the toolbar. Beverage Control has carried an empty line since it was written
   (line ~3995); this page never had one. Three different reasons, each named, with its own way out. */
function lrEmptyRow(nq){
  const b=lrClearBak(), n=rawData.length;
  const cell=h=>'<tr><td colspan="8" class="center muted" style="padding:26px;line-height:1.95">'+h+'</td></tr>';
  if(!n && b && b.rows && b.rows.length){
    let when=''; try{ when=b.t?new Date(b.t).toLocaleString():''; }catch(e){}
    return cell('<div style="font-size:14px;color:var(--red)"><strong>The item list was cleared</strong>'+(when?' &middot; '+esc(when):'')+'</div>'
      +'<div>All <strong>'+fmt(b.rows.length)+'</strong> names were removed from the Liquor Room and the Item Master together &mdash; they are one list.</div>'
      +'<div style="margin-top:12px"><button class="btn" onclick="lrClearAllUndo()">&#8617; Put the '+fmt(b.rows.length)+' items back</button></div>'
      +'<div style="font-size:11.5px;margin-top:9px">Every item&rsquo;s Opening, landing rate and receive name were kept, so the names come back with their figures.</div>');
  }
  if(!n) return cell('<div style="font-size:14px"><strong>No items here yet</strong></div>'
      +'<div>This sheet lists the <strong>Item Master</strong> &mdash; the two are one list.</div>'
      +'<div style="margin-top:12px"><button class="btn btn-sm" onclick="location.hash=\'#rawdata\'">&#128220; Open Item Master</button> '
      +'<button class="btn btn-sm" onclick="location.hash=\'#received\'">&#128230; Upload a purchase</button></div>'
      +'<div style="font-size:11.5px;margin-top:9px">A purchase or an issue typed on a name that is not here still shows, in red, under &ldquo;not in Item Master&rdquo;.</div>');
  const why=nq ? 'No item matches &ldquo;<strong>'+esc(nq)+'</strong>&rdquo;'
                : 'No item matches this filter';
  return cell('<div style="font-size:14px">'+why+'</div>'
      +'<div style="font-size:12px">The Item Master holds <strong>'+fmt(n)+'</strong> item'+(n===1?'':'s')+' &mdash; they are hidden by what is chosen above, not missing.</div>'
      +'<div style="margin-top:12px">'+(nq?'<button class="btn btn-sm" onclick="lrFindClear()">&#10005; Clear the search</button> ':'')
      +'<button class="btn btn-sm" onclick="lrFilter=\'all\';lrBlank=\'all\';route()">&#9776; Show every item</button></div>');
}
function lrClearNoteHtml(){
  const ob=lrOpenBak(), ib=lrClearBak();
  let h='';
  if(rawData.length) h+='<button class="btn btn-danger btn-sm" onclick="lrClearAllAsk()" title="Empty the Opening column on every item. The item NAMES stay \u2014 here and on the Item Master. Purchases, issues, landing rates and receive names are all kept. Asks first, and can be undone.">\ud83d\uddd1\ufe0f Clear All</button>';
  if(ob&&ob.n) h+='<button class="btn btn-sm" onclick="lrOpenUndo()" title="Put the '+fmt(ob.n)+' cleared Opening figure'+(ob.n===1?'':'s')+' back on the sheet">\u21a9 Put the openings back</button>';
  if(ib&&ib.rows&&ib.rows.length) h+='<button class="btn btn-sm" onclick="lrClearAllUndo()" title="Put the '+fmt(ib.rows.length)+' items back on the Liquor Room &amp; Item Master \u2014 from an older whole-list clear">\u21a9 Put the items back</button>';
  return h;
}
function lrRollNoteHtml(){
  const f=lrFrom(); if(!f) return '';
  const back=(function(){ try{ return !!JSON.parse(localStorage.getItem(CO_PREFIX+'lrbak')||'null'); }catch(e){ return false; } })();
  return `<span class="invfixnote"><button class="btn btn-sm" onclick="lrRollAsk()" title="${esc(lrWhenTitle())}">📅 New month from ${esc(f)}</button>${back?`<button class="btn btn-sm x" title="Put the Liquor Room back to what it held before the month close" onclick="lrRollUndo()">↩</button>`:''}</span>`;
}
/* ---- WHICH items moved (v2.87.0) -------------------------------------------------------------
   Client, with a screenshot of the ISSUED TO BAR card reading −1 BTL ₹4,153: "issue to dakhache
   but kon item hoyache show korche na". The head card carried the TOTAL and nothing else, so a
   single bottle leaving the store room could not be traced from this page. Same figures as the
   sheet below — issuedForItem / receivedForItem, so the v2.84.0 month-close floor applies here
   too — only collected and named.                                                               */
function lrMoveList(kind){
  const rows=[]; let qty=0, val=0;
  rawData.forEach(r=>{
    const q = (kind==='rv') ? receivedForItem(r.item) : issuedForItem(r.item);
    if(!(q>0)) return;
    const v=q*landOf(r.item);
    rows.push({item:r.item, grp:r.group||'', qty:q, val:v});
    qty+=q; val+=v;
  });
  rows.sort((a,b)=> (b.qty-a.qty) || (b.val-a.val) || String(a.item).localeCompare(String(b.item)));
  return {rows, n:rows.length, qty, val};
}
function lrMoveWord(kind){ return kind==='rv' ? 'from Purchase' : 'to Bar Stock Issue'; }
/* the card's own line: one item is NAMED outright — that is the whole point of the wave */
function lrMoveSub(kind){
  const L=lrMoveList(kind);
  if(!L.n) return kind==='rv' ? 'nothing purchased in this period' : 'no Bar Stock Issue yet';
  if(L.n===1) return lrMoveWord(kind)+' · <strong>'+esc(L.rows[0].item)+'</strong>';
  return lrMoveWord(kind)+' · <strong>'+fmt(L.n)+' items</strong> · '+esc(L.rows[0].item)+(L.n>1?' +'+fmt(L.n-1)+' more':'');
}
function lrMoveTitle(kind){
  const L=lrMoveList(kind); if(!L.n) return 'Nothing yet';
  return L.rows.slice(0,14).map(r=>r.item+' — '+fmt(r.qty)+' btl').join('\n') + (L.n>14 ? ('\n… and '+fmt(L.n-14)+' more') : '') + '\n\nClick to see every one.';
}
function lrMoveFind(kind, name){
  closeModal();
  if(kind==='rv'){ iq.rv=String(name||''); location.hash='#received'; route();
    const b=document.getElementById('searchBox'); if(b){ b.value=iq.rv; b.focus({preventScroll:true}); } return; }
  mrNegFind(name);                                    // the Issue Register, filtered to that item (v2.75.0)
}
function lrMoveModal(kind){
  const L=lrMoveList(kind);
  if(!L.n){ toast('Nothing to show', kind==='rv'?'No purchase reached the Liquor Room yet':'Nothing has been issued to the bar yet','err'); return; }
  const ttl = kind==='rv' ? '📦 Received into the Liquor Room — which items' : '🍸 Issued to the bar — which items';
  const sgn = kind==='rv' ? '+' : '−';
  modal(ttl, `
    <div class="bevxl"><div class="k k3">
      <div class="c"><div class="l">Items</div><div class="v gold">${fmt(L.n)}</div><div class="s">${lrMoveWord(kind)}</div></div>
      <div class="c"><div class="l">Bottles</div><div class="v ${kind==='rv'?'':'am'}">${sgn}${fmt(L.qty)}</div><div class="s">${lrWhenTxt()}</div></div>
      <div class="c"><div class="l">Value</div><div class="v">₹ ${fmt(Math.round(L.val))}</div><div class="s">at the rate this page uses</div></div>
    </div>
    <div class="table-wrap" style="max-height:330px"><table class="tbl"><thead><tr><th>#</th><th>Item</th><th>Group</th><th class="num">Bottles</th><th class="num">₹</th><th></th></tr></thead><tbody>
      ${L.rows.map((r,i)=>`<tr><td class="num muted">${i+1}</td><td class="lrname"><strong>${esc(r.item)}</strong></td>
        <td><span class="pill gray">${esc(r.grp)}</span></td>
        <td class="num"><strong class="${kind==='rv'?'':'lrclose neg'}">${sgn}${fmt(r.qty)}</strong></td>
        <td class="num">₹ ${fmt(Math.round(r.val))}</td>
        <td class="right"><button class="btn btn-sm" title="Open ${kind==='rv'?'Purchase':'the Issue Register'} filtered to this item" onclick="lrMoveFind('${kind}',this.getAttribute('data-n'))" data-n="${esc(r.item)}">🔎</button></td></tr>`).join('')}
      </tbody><tfoot><tr><td></td><td><strong>TOTAL</strong></td><td></td><td class="num"><strong>${sgn}${fmt(L.qty)}</strong></td><td class="num"><strong>₹ ${fmt(Math.round(L.val))}</strong></td><td></td></tr></tfoot></table></div>
    <div class="muted" style="font-size:10.5px;margin-top:6px">Counted ${lrWhenTxt()} — the same figures as the sheet below. 🔎 opens that item on the page it came from.</div></div>`,
    `<button class="btn btn-gold" onclick="closeModal()">Close</button>`);
}
/* ---- the item search sits ABOVE the item names (v2.88.0) --------------------------------------
   Client, with a screenshot of the whole page: "liquor room a sarch items ta top a soriya — item
   name jakha takhe sarte hoche tar upor a koro kore dynamic sarche". The box was one cell of the
   crowded top toolbar (.lrbar .search.lrq is flex:1 1 120px / min-width:110px, so it rendered
   about a hundred pixels wide with its own placeholder cut off) while the item names start several
   hundred pixels further down the page — so they typed in one place and had to scroll to another
   to read the answer. It is its own bar now, directly above the sheet, pinned under the topbar
   while the rows scroll, and it ANSWERS as it is typed: a live count of what is left on the sheet
   and the matching item names with the stock in hand beside each (down/up + Enter to pick one,
   Esc to clear). Same match rule as the sheet itself (name, else group), so the list and the rows
   can never disagree, and no figure is computed here that the page did not already have. */
var _lrFindOpen = false, _lrFindSel = -1;
const LR_FIND_MAX = 8;
function lrFindHits(q){
  const nq = norm(q || ''); if(!nq) return [];
  const a = [], b = [], c = [];
  rawData.forEach(r => { const n = norm(r.item);
    if(n.startsWith(nq)) a.push(r);                       // the name begins with it — first
    else if(n.includes(nq)) b.push(r);                    // the name carries it
    else if(norm(r.group || '').includes(nq)) c.push(r);  // only the group matches — last
  });
  return a.concat(b, c).slice(0, LR_FIND_MAX).map(r => {
    const op = fnum(invGet(r.item).lrOpen);
    return { item:r.item, grp:r.group || '', cl: op + receivedForItem(r.item) - issuedForItem(r.item) };
  });
}
function lrFindDD(q){
  if(!_lrFindOpen || !q) return '';
  const H = lrFindHits(q);
  if(!H.length) return `<div class="msdd lrdd open"><div class="none">No item or group of that name — the sheet below is empty too.</div></div>`;
  return `<div class="msdd lrdd open">${H.map((h,i)=>`<div class="o${i===_lrFindSel?' on':''}" data-n="${esc(h.item)}" title="Show only this item" onmousedown="event.preventDefault();lrFindPick(this.getAttribute('data-n'))">
      <span class="nm">${esc(h.item)}</span><span class="gp">${esc(h.grp)}</span><span class="st${h.cl<=0?' z':''}">${fmt(h.cl)}<small>btl</small></span></div>`).join('')}</div>`;
}
/* re-focusing the box after a pick is OURS, not the person's — without this flag that focus()
   fires onfocus, which reopens the list for a box that already holds the chosen name (a real click
   on the box still reopens it, which is the Resolve box's own behaviour, v2.66.0) */
var _lrFindMine = false;
function _lrFindPut(){ _lrFindMine=true; const b=document.getElementById('searchBox');
  if(b){ b.focus(); try{ b.setSelectionRange(b.value.length,b.value.length); }catch(e){} } _lrFindMine=false; }
/* Show or hide the rows that are already there instead of building the page again. Returns the
   number of rows left on the sheet, or -1 when this layout has no sheet (cards / two-pane / the
   accordion), where the old whole-page road is still the only one. */
function lrSheetFilter(){
  const tb=document.querySelector('#view .tbl.rawhead tbody'); if(!tb) return -1;
  const nq=iq.lr?norm(iq.lr):'';
  const rows=tb.children; let shown=0, gi=-1; const groups=[];
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(r.classList.contains('grp-row')){ groups.push({row:r, n:0, sub:null, name:(r.querySelector('.rdselg')||{getAttribute:()=>''}).getAttribute('data-g')||''}); gi=groups.length-1; continue; }
    if(r.hasAttribute('data-lrsub')){ if(gi>=0) groups[gi].sub=r; continue; }
    if(!r.hasAttribute('data-lr')) continue;
    const nm=r.querySelector('.lrname strong'), g=r.querySelector('.rdsel');
    const name=nm?nm.textContent:'', grp=g?(g.getAttribute('data-g')||''):'';
    const hit = !nq || norm(name).includes(nq) || norm(grp).includes(nq);   // the sheet's own rule (groupRaw)
    r.style.display = hit?'':'none';
    if(hit){ shown++; if(gi>=0) groups[gi].n++; }
  }
  groups.forEach(g=>{ const on=g.n>0;
    g.row.style.display = on?'':'none';
    if(g.sub){ g.sub.style.display = on?'':'none'; if(on && g.name) lrPaintSub(g.name); } });
  return shown;
}
function lrFindCntPaint(shown){
  const c=document.querySelector('#view .lrfind .cnt'); if(!c) return;
  const has=!!iq.lr, total=rawData.length+unmatchedNames().length;
  c.className='cnt'+(has&&!shown?' no':'');
  c.innerHTML = has ? (shown ? '<strong>'+fmt(shown)+'</strong> of '+fmt(total)+' items' : 'nothing matches that name')
                    : '<strong>'+fmt(shown)+'</strong> items';
}
function lrFindDDPaint(){ const h=document.getElementById('lrddHost'); if(h) h.innerHTML=lrFindDD(iq.lr); }
function lrFindType(v){
  _lrFindOpen=true; _lrFindSel=-1; iq.lr=v;
  const shown=lrSheetFilter();
  if(shown<0){ isearch('lr', v); return; }      // no sheet on this layout — the whole page it is
  lrFindDDPaint(); lrFindCntPaint(shown); lrPaintTotSoon();
}
function lrFindFocus(){ if(_lrFindMine) return; if(iq.lr && !_lrFindOpen){ _lrFindOpen=true; routeQuiet(); _lrFindPut(); } }
function lrFindHide(){ _lrFindOpen=false; _lrFindSel=-1; const d=document.querySelector('.lrfind .lrdd'); if(d) d.classList.remove('open'); }
/* A re-render removes the focused input, which Chrome reports as a blur, so the timer must ask
   where the cursor ended up rather than trust the event — isearch puts it straight back in the new
   box, and the list has to stay open while they type. */
function lrFindBlur(){ setTimeout(function(){
  const b=document.getElementById('searchBox');
  if(b && document.activeElement===b) return;   // the cursor is still in the box — only the element changed
  lrFindHide();
}, 170); }
function lrFindGo(q){                            // one road for pick / clear / Esc
  iq.lr=String(q||'');
  const b=document.getElementById('searchBox'); if(b) b.value=iq.lr;
  const shown=lrSheetFilter();
  if(shown<0){ routeQuiet(); _lrFindPut(); return; }
  lrFindDDPaint(); lrFindCntPaint(shown); lrPaintTotSoon();
  const btn=document.querySelector('#view .lrfind .clr');          // the ✕ appears / goes with the text
  if(!!iq.lr !== !!btn){ const bar=document.querySelector('#view .lrfind'); if(bar) bar.classList.toggle('on', !!iq.lr); }
  _lrFindPut();
}
function lrFindPick(name){ _lrFindOpen=false; _lrFindSel=-1; lrFindGo(name); }
function lrFindClear(){ _lrFindOpen=false; _lrFindSel=-1; lrFindGo(''); routeQuiet(); }
/* The arrows and Enter move INSIDE the open list, in the DOM — a 300-row sheet is not rebuilt on
   every keypress, which is the Resolve box's own rule (v2.66.0). */
function lrFindKey(e){
  const dd = document.querySelector('.lrfind .lrdd.open');
  const opts = dd ? [].slice.call(dd.querySelectorAll('.o')) : [];
  if(e.key==='ArrowDown' || e.key==='ArrowUp'){
    if(!opts.length) return;
    e.preventDefault(); e.stopPropagation();
    _lrFindSel = e.key==='ArrowDown' ? Math.min(_lrFindSel+1, opts.length-1) : Math.max(_lrFindSel-1, 0);
    opts.forEach((o,i)=>o.classList.toggle('on', i===_lrFindSel));
    try{ opts[_lrFindSel].scrollIntoView({block:'nearest'}); }catch(err){}
    return;
  }
  if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation();
    if(_lrFindSel>=0 && opts[_lrFindSel]) lrFindPick(opts[_lrFindSel].getAttribute('data-n')); else lrFindHide();
    return; }
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation();
    if(dd) lrFindHide(); else lrFindClear(); }
}
/* the bar itself — built down in the view, where the sheet's own counts are already known */
function lrFindBar(q, shown, total){
  const has = !!q;
  return `<div class="lrfind noprint${has?' on':''}">
    <span class="ic">🔎</span>
    <div class="bx">
      <input id="searchBox" autocomplete="off" spellcheck="false" value="${esc(q)}"
        placeholder="Search the items below — type a name or a group, the sheet filters as you type…"
        oninput="lrFindType(this.value)" onkeydown="lrFindKey(event)" onfocus="lrFindFocus()" onblur="lrFindBlur()">
      <span id="lrddHost">${lrFindDD(q)}</span>
    </div>
    ${has?`<button class="clr" onclick="lrFindClear()" title="Clear the search (Esc)">✕</button>`:''}
    <span class="cnt${has&&!shown?' no':''}" title="${has?'rows on the sheet below that match what you typed':'items on the sheet below'}">${
      has ? (shown ? `<strong>${fmt(shown)}</strong> of ${fmt(total)} items` : `nothing matches that name`)
          : `<strong>${fmt(shown)}</strong> items`}</span>
  </div>`;
}
/* ---- the Liquor Room sheet edits in place too (v2.89.0) ---------------------------------------
   Two things were wrong here, both found by typing into the page: the Opening box called
   invSetRaw(), so (a) NOTHING on screen moved — the Closing, the Value, the status pill, the group
   total and the head all stayed as they were until the page happened to render again — and (b) the
   box's own tooltip offers "12+12" but the raw string was stored, and fnum("12+12") is 0, so a
   client who typed a sum silently lost that stock. invSetNum() runs evalNum, as every other
   quantity box in the app does, and the row + its group total are repainted at once. */
const lrPass  = cl=> lrFilter==='all' || (lrFilter==='instock'&&cl>0) || (lrFilter==='zero'&&cl===0) || (lrFilter==='neg'&&cl<0);
const lrPassB = v => lrBlank==='none'
  || (lrBlank==='op'&&v.op===0) || (lrBlank==='rv'&&v.rv===0) || (lrBlank==='is'&&v.is===0) || (lrBlank==='cl'&&v.cl===0)
  || (lrBlank==='hop'&&v.op!==0) || (lrBlank==='hrv'&&v.rv>0)  || (lrBlank==='his'&&v.is>0)  || (lrBlank==='hcl'&&v.cl!==0);
function lrCalc(name){ const op=fnum(invGet(name).lrOpen), rv=receivedForItem(name), is=issuedForItem(name); return {op,rv,is,cl:op+rv-is}; }
function lrRowHtml(name,idx,grpKnown,op,rv,is,cl,grp,hide){
  const land=invGet(name).land, mrp=invGet(name).mrp, val=cl*landOf(name);
  const sgn=(n,cls,pre)=> n>0 ? `<span class="lrsg ${cls}">${pre}${fmt(n)}</span>` : `<span class="lrsg zero">0</span>`;
  const nq=esc(name).replace(/'/g,"\\'");
  const set=k=> idx>=0 ? `lrEdit(${idx},'${k}',this.value)` : `lrEditName('${nq}','${k}',this.value)`;
  return `<tr class="${grpKnown?'':'row-alert'}" data-lr="${esc(norm(name))}"${hide?' style="display:none"':''}>
      <td class="lrname">${idx>=0?`<input type="checkbox" class="rdsel selcb" data-n="${esc(norm(name))}" data-g="${esc(grp||'')}" ${_rdSel.has(norm(name))?'checked':''} title="Select" onchange="rdSelToggle(this)"> `:''}<strong>${name}</strong>${grpKnown?'':' '+redBadge()}</td>
      <td class="num"><input class="cell-input lrland" value="${land!=null?land:''}" placeholder="${landOf(name)?Math.round(landOf(name)*100)/100:'₹'}" title="${land!=null&&land!==''?'Your Item Master rate — values this item everywhere':'Automatic: the latest BEVCO invoice rate (or MRP) — type a rate to make it yours'}" onchange="${set('land')}"></td>
      <td class="num"><input class="cell-input lrobox" value="${invGet(name).lrOpen!=null?invGet(name).lrOpen:''}" placeholder="0" title="Opening bottles — or 12+12" onchange="${set('lrOpen')}"></td>
      <td class="num">${sgn(rv,'plus','+')}</td>
      <td class="num">${sgn(is,'minus','−')}</td>
      <td class="num"><strong class="lrclose ${cl<0?'neg':''}">${fmt(cl)}</strong></td>
      <td class="num"><span class="lrval">${val?('₹ '+fmt(Math.round(val))):'<span class="muted">—</span>'}</span></td>
      <td class="nowrap">${cl<0?'<span class="pill red">negative</span>':cl===0?'<span class="pill gray">empty</span>':cl<5?'<span class="pill amber">low</span>':'<span class="pill green">ok</span>'}${idx>=0?` <button class="btn btn-danger btn-sm rmx" title="Remove this item from the Item Master & Liquor Room (linked Beverage Control brand goes too unless it has figures)" onclick="rawRemoveAsk(${idx})">✕</button>`:''}</td></tr>`;
}
/* the group's own TOTAL line — the view passes the figures it has just added up, the repainter asks
   for them (same filters, same search, so the two can never print different numbers) */
function lrGroupTot(grp){
  const nq=iq.lr?norm(iq.lr):''; const T={gO:0,gR:0,gI:0,gC:0,gV:0,gN:0,gSel:0};
  rawData.forEach(r=>{ if((r.group||'')!==(grp||'')) return;
    if(nq && !(norm(r.item).includes(nq)||norm(r.group||'').includes(nq))) return;
    const v=lrCalc(r.item); if(!lrPass(v.cl)||!lrPassB(v)) return;
    T.gN++; if(_rdSel.has(norm(r.item))) T.gSel++;
    T.gO+=v.op; T.gR+=v.rv; T.gI+=v.is; T.gC+=v.cl; T.gV+=v.cl*landOf(r.item); });
  return T;
}
function lrSubHtml(grp,T,hide){
  const t=T||lrGroupTot(grp);
  return `<tr class="lrsub" data-lrsub="${esc(grp||'')}"${hide?' style="display:none"':''}><td colspan="2" class="right"><strong>${grp} — TOTAL</strong></td>
      <td class="num"><strong>${fmt(t.gO)}</strong></td><td class="num"><strong class="lrsg ${t.gR>0?'plus':'zero'}">${t.gR>0?'+':''}${fmt(t.gR)}</strong></td>
      <td class="num"><strong class="lrsg ${t.gI>0?'minus':'zero'}">${t.gI>0?'−':''}${fmt(t.gI)}</strong></td><td class="num"><strong class="lrclose">${fmt(t.gC)}</strong></td>
      <td class="num"><strong class="lrval">₹ ${fmt(Math.round(t.gV))}</strong></td><td></td></tr>`;
}
function lrEdit(idx,key,val){ const r=rawData[idx]; if(!r) return; invSetNum(idx,key,val); lrAfterEdit(r.item, r.group||''); }
function lrEditName(name,key,val){ invSet(name,key,evalNum(val)); lrAfterEdit(name,''); }
function lrAfterEdit(name,grp){ setTimeout(function(){   // a tick later — see bcPaint for why
  if(!lrPaintRow(name)){ routeQuiet(); return; }   // a card / two-pane layout has no sheet row to patch
  lrPaintSub(grp);
  lrPaintTotSoon();
}, 0); }
function lrPaintRow(name){
  const key=norm(name); const rows=document.querySelectorAll('#view .tbl.rawhead tbody tr[data-lr]');
  let tr=null; for(let i=0;i<rows.length;i++){ if(rows[i].getAttribute('data-lr')===key){ tr=rows[i]; break; } }
  if(!tr) return false;
  const r=findRawExact(name); const idx=r?rawData.indexOf(r):-1; const v=lrCalc(name);
  const act=document.activeElement; let fi=-1, ss=null, se=null;
  if(act && tr.contains(act)){ const f=[].slice.call(tr.querySelectorAll('input,button'));
    fi=f.indexOf(act); try{ ss=act.selectionStart; se=act.selectionEnd; }catch(e){} }
  const tmp=document.createElement('tbody');
  tmp.innerHTML=lrRowHtml(name, idx, idx>=0, v.op,v.rv,v.is,v.cl, r?(r.group||''):'');
  const nr=tmp.firstElementChild; if(!nr) return false;
  tr.className=nr.className; tr.innerHTML=nr.innerHTML;     // the row ELEMENT stays — see bcPaintRow for why
  if(fi>=0){ const f=[].slice.call(tr.querySelectorAll('input,button'))[fi];
    if(f){ f.focus(); try{ if(ss!=null) f.setSelectionRange(ss,se); }catch(e){} } }
  return true;
}
function lrPaintSub(grp){
  const subs=document.querySelectorAll('#view .tbl.rawhead tbody tr[data-lrsub]');
  for(let i=0;i<subs.length;i++) if(subs[i].getAttribute('data-lrsub')===(grp||'')){
    const tmp=document.createElement('tbody'); tmp.innerHTML=lrSubHtml(grp);
    subs[i].innerHTML=tmp.firstElementChild.innerHTML; return true; }
  return false;
}
/* The head (all three looks), the premium-look card and the search bar's count are the page's own
   arithmetic over every row, so they are rebuilt from the view itself — with _lrHeadOnly set, which
   makes it return the head and an EMPTY sheet, so none of the 255 rows is parsed or laid out.
   A beat behind, like Beverage Control: the row under the cursor is already right. */
var _lrHeadOnly=false, _lrTotT=null;
function lrPaintTotSoon(){ if(_lrTotT) clearTimeout(_lrTotT); _lrTotT=setTimeout(function(){ _lrTotT=null; lrPaintTot(); }, 90); }
function lrPaintTot(){
  if(_lrTotT){ clearTimeout(_lrTotT); _lrTotT=null; }
  const host=document.getElementById('lrTop'); if(!host) return;
  let html; _lrHeadOnly=true;
  try{ html=VIEWS.liquorroom(); } finally { _lrHeadOnly=false; }
  const d=document.createElement('div'); d.innerHTML=html;
  const nt=d.querySelector('#lrTop');
  if(nt){
    CHARTS.forEach(c=>{ try{ c.destroy(); }catch(e){} }); CHARTS=[];   // the premium look's canvases go with the node
    host.innerHTML=nt.innerHTML;
    if(AFTER.liquorroom) AFTER.liquorroom();
  }
  const oc=document.querySelector('#view .lrfind .cnt'), nc=d.querySelector('.lrfind .cnt');
  if(oc && nc){ oc.className=nc.className; oc.innerHTML=nc.innerHTML; }
}
VIEWS.liquorroom = () => {
  const q=iq.lr;
  /* The SEARCH no longer removes rows from this sheet — every row is drawn and the ones that do not
     match are hidden, so deleting a letter brings them back with no rebuild at all (v2.90.0). */
  const _nq = q ? norm(q) : '';
  const lrHit = r => !_nq || norm(r.item).includes(_nq) || norm(r.group||'').includes(_nq);
  const groups=groupRaw();
  let tOpen=0,tRecv=0,tIss=0,tClose=0, tValO=0,tValR=0,tValI=0, shownN=0, shownSel=0;
  let shownX=0;   // rows of the red NOT-IN-ITEM-MASTER section — on the sheet, but outside shownN (v2.88.0)
  const pass=lrPass, passB=lrPassB;   // moved out so a repaint filters exactly as the sheet does (v2.89.0)
  let tVal=0;
  const rowHtml=lrRowHtml, calc=lrCalc;   // both moved out of the view (v2.89.0)
  let body=groups.map(g=>{
    let gO=0,gR=0,gI=0,gC=0, gN=0, gSel=0;
    const rows=g.items.map(r=>{ const v=calc(r.item); if(!pass(v.cl)||!passB(v)) return '';
      const hit=lrHit(r);
      if(hit){ gN++; shownN++; if(_rdSel.has(norm(r.item))){ gSel++; shownSel++; }
        gO+=v.op; gR+=v.rv; gI+=v.is; gC+=v.cl;
        const m=landOf(r.item);
        tOpen+=v.op; tRecv+=v.rv; tIss+=v.is; tClose+=v.cl; tValO+=v.op*m; tValR+=v.rv*m; tValI+=v.is*m; tVal+=v.cl*m; }
      return rowHtml(r.item, rawData.indexOf(r), true, v.op,v.rv,v.is,v.cl, g.group, !hit); }).join('');
    if(!rows) return '';
    // per-group separate totals: Opening · Received · Issued · Closing · Value
    const gV=g.items.reduce((a,r)=>{ const v=calc(r.item); return (pass(v.cl)&&passB(v)&&lrHit(r)) ? a+v.cl*landOf(r.item) : a; },0);
    const sub=lrSubHtml(g.group,{gO,gR,gI,gC,gV}, !gN);
    return `<tr class="grp-row lrgrp"${gN?'':' style="display:none"'}><td colspan="8"><input type="checkbox" class="rdselg selcb" data-g="${esc(g.group)}" ${gN&&gSel===gN?'checked':''} title="Select this group" onchange="rdSelGroup(this)"> <span class="g">${g.group}</span><span class="n">${g.items.length} items</span></td></tr>${rows}${sub}`;
  }).join('');
  const extraAll=unmatchedNames();   // the red NOT-IN-ITEM-MASTER rows are on the sheet, so the search bar counts them on both sides of its "N of M"
  const extra=extraAll;   // drawn whatever the search says; the ones that do not match are hidden (v2.90.0)
  if(extra.length){ const erows=extra.map(n=>{ const v=calc(n); if(!pass(v.cl)||!passB(v)) return '';
      const hit=!_nq || norm(n).includes(_nq);
      if(hit){ shownX++;
        const m=landOf(n);
        tOpen+=v.op; tRecv+=v.rv; tIss+=v.is; tClose+=v.cl; tValO+=v.op*m; tValR+=v.rv*m; tValI+=v.is*m; tVal+=v.cl*m; }
      return rowHtml(n,-1,false,v.op,v.rv,v.is,v.cl,'',!hit); }).join('');
    if(erows) body += `<tr class="grp-row"><td colspan="8" style="color:var(--red)">⚠ NOT IN ITEM MASTER — add these to Item Master</td></tr>`+erows; }
  if(!body) body = lrEmptyRow(_nq);   /* v2.112.0: a blank sheet must say why it is blank */
  const ftab=(id,lbl)=>`<div class="tab ${lrFilter===id?'active':''}" onclick="lrFilter='${id}';route()">${lbl}</div>`;
  const lay=pageLay('liquorroom');
  const defCard=`<div class="card"><div class="table-wrap" style="max-height:600px;overflow-y:auto"><table class="tbl rawhead">
      <thead><tr><th><input type="checkbox" id="rdSelAll" class="selcb" ${shownN&&shownSel===shownN?'checked':''} title="Select all shown" onchange="rdSelAll(this.checked)"> Item</th><th class="right nowrap" style="width:112px">Landing ₹/bot</th><th class="right" style="width:96px">${lrColTh('op','Opening')}</th><th class="right" style="width:90px">${lrColTh('rv','Received')}</th><th class="right" style="width:90px">${lrColTh('is','Issued')}</th><th class="right" style="width:96px">${lrColTh('cl','Closing')}</th><th class="right" style="width:112px">Value ₹</th><th style="width:86px">Status</th></tr></thead>
      <tbody>${body}</tbody></table></div></div>`;
  let bodyHtml;
  if(lay==='def') bodyHtml=defCard;
  else if(lay==='dense') bodyHtml=`<div class="laydense">${defCard}</div>`;
  else {
    const grp=groups.map(g=>{
      const its=g.items.filter(lrHit).map(r=>{ const name=r.item, op=fnum(invGet(name).lrOpen), rv=receivedForItem(name), is=issuedForItem(name), cl=op+rv-is; return {name, idx:rawData.indexOf(r), op, rv, is, cl}; })
        .filter(x=>pass(x.cl)&&passB(x));
      return { id:g.group, title:g.group, sub:`${its.length} items`,
        right:`<span class="num gold" style="font-weight:700">${fmt(its.reduce((a,x)=>a+x.cl,0))}</span>`,
        detail: its.map(x=>`<div class="flex between items-center" style="padding:4px 0;border-bottom:1px solid var(--border-soft);font-size:12px;gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${x.name}</span><span class="nowrap muted" style="font-size:11px">op <input class="cell-input" style="width:46px" value="${invGet(x.name).lrOpen!=null?invGet(x.name).lrOpen:''}" placeholder="0" onchange="lrEdit(${x.idx},'lrOpen',this.value)"> +${x.rv} −${x.is} = <strong class="${x.cl<0?'':'gold'}" style="${x.cl<0?'color:var(--red)':''}">${x.cl}</strong></span></div>`).join('')||'<span class="muted" style="font-size:12px">none</span>' };
    }).filter(g=>g.detail.indexOf('none')<0 || lrFilter==='all');
    bodyHtml=renderLay('liquorroom',lay,grp,{listTitle:'Groups'});
  }
  // ---- 5 premium looks (Chart.js canvases built in AFTER.liquorroom) ----
  const look=pref.lrLook||'def';
  const SER="font-family:Georgia,'Times New Roman',serif";
  let lrRoyal='';
  if(look!=='def'){
    const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#3a2f1c','#2a2620'];
    const dotc=c=>`<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c};margin-right:4px"></span>`;
    const gv={}; const top=[];
    rawData.forEach(r=>{ const v=calc(r.item); const m=landOf(r.item); const val=v.cl*m;
      if(val>0){ gv[r.group]=(gv[r.group]||0)+val; top.push({n:r.item, val, cl:v.cl}); } });
    top.sort((a,b)=>b.val-a.val);
    const gTop=Object.entries(gv).sort((a,b)=>b[1]-a[1]);
    const legend=gTop.slice(0,5).map((g,i)=>`${dotc(GOLDS[i])}${esc(g[0])} <strong style="color:var(--text)">₹ ${fmt(Math.round(g[1]))}</strong>`).join('<br>');
    const ledger=gTop.map(([g,v])=>`<div class="flex between items-center" style="padding:4px 0;border-bottom:1px solid var(--border-soft);font-size:12px;gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(g)}</span><strong class="gold">₹ ${fmt(Math.round(v))}</strong></div>`).join('')||'<span class="muted" style="font-size:12px">no stock value yet — set Opening / Landing ₹</span>';
    const pieCard=(id,title,lg,h)=>`<div class="card" style="flex:1;min-width:220px"><div class="card-head"><h3 style="${SER};color:var(--gold)">${title}</h3></div>
      <div class="card-body" style="display:flex;gap:12px;align-items:center"><div style="width:${h||120}px;height:${h||120}px;flex:none;position:relative"><canvas id="${id}"></canvas></div>
      <div style="font-size:11px;color:var(--text-muted);line-height:1.9">${lg||''}</div></div></div>`;
    if(look==='donut'){
      lrRoyal=`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px">${pieCard('lrC1','👑 Closing value — group-wise',legend)}
        <div class="card" style="flex:1.3;min-width:250px"><div class="card-head"><h3 style="${SER};color:var(--gold)">Royal Stock Ledger</h3></div><div class="card-body">${ledger}</div></div></div>`;
    } else if(look==='bars'){
      lrRoyal=`<div class="card" style="margin-bottom:14px"><div class="card-head"><h3 style="${SER};color:var(--gold)">🥇 Top items — closing value (₹)</h3></div>
        <div class="card-body"><div style="height:${Math.max(140, Math.min(top.length,10)*26)}px;position:relative"><canvas id="lrC2"></canvas></div></div></div>`;
    } else if(look==='gauge'){
      const avail=tOpen+tRecv, pct=avail?Math.round(tIss/avail*100):0;
      lrRoyal=`<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px">
        <div class="card" style="width:250px;flex:none"><div class="card-head"><h3 style="${SER};color:var(--gold)">👑 Issued of available</h3></div>
          <div class="card-body" style="text-align:center"><div style="height:110px;position:relative"><canvas id="lrC3"></canvas></div>
          <div style="${SER};font-size:22px;color:var(--gold);margin-top:-34px">${pct}%</div><div class="muted" style="font-size:11px">${fmt(tIss)} of ${fmt(avail)} bots</div></div></div>
        <div class="card" style="flex:1;min-width:280px"><div class="card-head"><h3 style="${SER};color:var(--gold)">Royal Stock Ledger</h3></div><div class="card-body">${ledger}</div>
          <div class="card-body" style="border-top:1px solid var(--gold-dim);display:flex;justify-content:space-between"><span class="muted" style="${SER}">CLOSING VALUE</span><strong class="gold" style="${SER};font-size:16px">₹ ${fmt(Math.round(tVal))}</strong></div></div></div>`;
    } else if(look==='register'){
      lrRoyal=`<div class="card" style="margin-bottom:14px"><div class="card-body" style="text-align:center;border-bottom:1px solid var(--gold)">
          <div style="${SER};font-size:10px;letter-spacing:3px;color:var(--text-dim);text-transform:uppercase">— ${esc(cfg.company||'Traffic Gastropub')} · Liquor Room Register —</div>
          <div style="${SER};font-size:26px;color:var(--text);margin-top:4px">₹ ${fmt(Math.round(tVal))}</div>
          <div class="muted" style="font-size:11px"><strong class="gold">${fmt(tClose)} bots</strong> closing stock · ${lrWhenTxt()}</div></div>
        <div class="card-body" style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">
          <div style="flex:1.4;min-width:240px">${ledger}</div>
          <div style="width:150px;flex:none;text-align:center"><div style="width:110px;height:110px;margin:0 auto;position:relative"><canvas id="lrC4"></canvas></div></div></div></div>`;
    }
  }
  // ---- head looks (v2.46.0): the client picked BOTH mockups of the Liquor Room canvas — ① Royal Ledger (the Excel
  //   TOTAL row as a gilded grid + the stock ring, every control in ONE toolbar row above) and ② Crown Seal (double
  //   frame, centre seal, two + two cards, the controls in a gold band below) — with the v2.31.0 flow kept as ③ Classic.
  //   pref.lrHead picks one (here and in Settings → Appearance). Same totals as always; theme tokens only.
  const headLook=lrHeadNow();
  const nInHand=groups.reduce((a,g)=>a+g.items.filter(r=>{const v=calc(r.item);return pass(v.cl)&&passB(v)&&v.cl!==0;}).length,0);
  const nOpen=groups.reduce((a,g)=>a+g.items.filter(r=>{const v=calc(r.item);return pass(v.cl)&&passB(v)&&v.op>0;}).length,0);
  const per=(v,b)=>b>0?'₹ '+fmt(Math.round(v/b)):'—';
  const pctOf=v=>tVal>0?v/tVal*100:0;
  const smallSel=(title,onchange,opts,cur)=>`<select class="input" style="width:auto;padding:4px 8px;font-size:11.5px" title="${title}" onchange="${onchange}">${opts.map(o=>`<option value="${o[0]}" ${cur===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select>`;
  const LOOK_OPTS=[['def','① Classic'],['donut','② Royal Donut'],['bars','③ Golden Bars'],['gauge','④ Crown Gauge'],['register','⑤ Monogram Register']];
  const BLANK_OPTS=[['none','— every row'],
    ['hop','🏛️ Opening — has'],['hrv','📦 Received — has'],['his','🍸 Issued — has'],['hcl','♛ Closing — has'],
    ['op','🏛️ Opening — none'],['rv','📦 Received — none'],['is','🍸 Issued — none'],['cl','♛ Closing — none']];
  const headSel=smallSel('Head look — how the top section is drawn','setLrHead(this.value)',LR_HEADS,headLook);
  const fpill=(id,lbl,d)=>`<button class="lrpill ${lrFilter===id?'on':''}" onclick="lrFilter='${id}';route()">${d?`<i class="d ${d}"></i>`:''}${lbl}</button>`;
  const tools=`<span class="lrnote noprint" title="${esc(lrWhenTitle())}">${lrFrom()?`counts <strong>from ${esc(lrFrom())}</strong> · the month before it is in the opening`:`counts <strong>every date</strong>`}</span><span class="lrsep"></span>${fpill('all','All')}${fpill('instock','In Stock','g')}${fpill('zero','Zero','z')}${fpill('neg','Negative','r')}${smallSel('Blank / zero filter','lrBlank=this.value;route()',BLANK_OPTS,lrBlank)}${rdSelBarHtml()}
      <button class="btn btn-sm" onclick="expReport('lroom','xlsx')" title="Download this sheet as Excel">📊 Excel</button><button class="btn btn-sm" onclick="printSheet('lroom')" title="Clean print of this sheet — Save as PDF from the dialog">🖨 Print</button>${lrClearNoteHtml()}${invFixNoteHtml()}${lrRollNoteHtml()}`;
  const tl=`<div class="tl noprint">${headSel}${smallSel('Premium look','setLrLook(this.value)',LOOK_OPTS,look)}${layDrop('liquorroom')}</div>`;
  // ① Royal Ledger — the .bcledger title + .bclh grid of the Beverage Control head, five columns, the .lrflow ring
  const shareCell=(v,c,hi)=>{ const p=pctOf(v); return `<div class="s${hi?' hi':''}">${p.toFixed(1)}%<span class="bar ${c}"><i style="width:${Math.min(100,p).toFixed(1)}%"></i></span></div>`; };
  const ledgerHead=`<div class="card lrflow bcledger lrledger">
      <div class="bh"><div class="t">Liquor Room Ledger</div><div class="f">Opening <b>+</b> Received <b>−</b> Issued to bar <b>=</b> Closing</div><div class="p" title="${esc(lrWhenTitle())}">${nInHand} items in hand · ${lrWhenTxt()}</div>${tl}</div>
      <div class="lrl-body">
        <div class="bclh lr5">
          <div class="h c">Column</div><div class="h">🏛️ Opening</div><div class="h">📦 Received</div><div class="h">🍸 Issued to bar</div><div class="h">♛ Closing stock</div>
          <div class="k">Bottles</div><div class="rs big tx">${fmt(tOpen)}<small>btl</small></div><div class="rs big vp${tRecv>0?' tap':''}"${tRecv>0?` onclick="lrMoveModal('rv')" title="${esc(lrMoveTitle('rv'))}"`:''}>${tRecv>0?'+':''}${fmt(tRecv)}<small>btl</small></div><div class="rs big ${tIss>0?'vn tap':'mu'}"${tIss>0?` onclick="lrMoveModal('is')" title="${esc(lrMoveTitle('is'))}"`:''}>${tIss>0?'−':''}${fmt(tIss)}<small>btl</small></div><div class="rs big hi">${fmt(tClose)}<small>btl</small></div>
          <div class="k">Landing ₹</div><div class="rs">₹ ${fmt(Math.round(tValO))}</div><div class="rs">₹ ${fmt(Math.round(tValR))}</div><div class="rs">₹ ${fmt(Math.round(tValI))}</div><div class="rs hi">₹ ${fmt(Math.round(tVal))}</div>
          <div class="k">₹ per bottle</div><div class="q">${per(tValO,tOpen)}</div><div class="q">${per(tValR,tRecv)}</div><div class="q ${tIss>0?'':'mu'}">${per(tValI,tIss)}</div><div class="q hi">${per(tVal,tClose)}</div>
          <div class="k s" title="each column's landing value as a share of the closing stock value">Share of stock value <small>of closing ₹</small></div>${shareCell(tValO,'')}${shareCell(tValR,'g')}${shareCell(tValI,'r')}${shareCell(tVal,'',true)}
        </div>
        <div class="lrf-ring"><div class="ring"><div class="in"><div class="k">Stock in hand</div><div class="amt">₹ ${fmt(Math.round(tVal))}</div><div class="k2">${fmt(tClose)} bottles · ${nInHand} items</div><div class="k3">${per(tVal,tClose)} per bottle</div></div></div></div>
      </div>
    </div>`;
  // ② Crown Seal — double frame, ribbon title, Opening + Received · seal · Issued = Closing, the controls in a gold band
  const sc=(cls,ico,label,btl,sgn,val,sub,kind)=>`<div class="sc ${cls}${kind?' tap':''}"${kind?` onclick="lrMoveModal('${kind}')" title="${esc(lrMoveTitle(kind))}"`:''}><div class="l">${ico} ${label}</div><div class="v">${sgn}${fmt(btl)}<small>btl</small></div><div class="m">₹ ${fmt(Math.round(val))}</div><div class="n">${sub}</div></div>`;
  const sealHead=`<div class="card lrflow lrseal"><i class="cd tl"></i><i class="cd tr"></i><i class="cd bl"></i><i class="cd br"></i>${tl}
      <div class="rib"><span class="ln"></span><div class="c"><div class="t">❖ Liquor Room ❖</div><div class="f">Opening <b>+</b> Received <b>−</b> Issued <b>=</b> Closing <span class="p" title="The Liquor Room is the stock in hand, so Opening · Received · Issued · Closing count EVERY date — the whole month. The period above belongs to Beverage Control and the reports.">· ${nInHand} items in hand · every date</span></div></div><span class="ln r"></span></div>
      <div class="sg">
        ${sc('op','🏛️','Opening',tOpen,'',tValO,`${nOpen} items · ${per(tValO,tOpen)} / bottle`)}<div class="opr">+</div>
        ${sc('rv','📦','Received',tRecv,tRecv>0?'+':'',tValR,lrMoveSub('rv'),tRecv>0?'rv':'')}
        <div class="sealwrap"><div class="seal"><div class="in"><div class="ico">♛</div><div class="k">Stock in hand</div><div class="amt">₹ ${fmt(Math.round(tVal))}</div><div class="k2">${fmt(tClose)} bottles · ${nInHand} items</div><i class="rule"></i><div class="k3">${per(tVal,tClose)} per bottle</div></div></div></div>
        ${sc('is','🍸','Issued to bar',tIss,tIss>0?'−':'',tValI,lrMoveSub('is'),tIss>0?'is':'')}<div class="opr">=</div>
        ${sc('cl','♛','Closing stock',tClose,'',tVal,`${nInHand} items · ${per(tVal,tClose)} / bottle`)}
      </div>
      <div class="band noprint">${tools}</div>
    </div>`;
  // ③ Classic — the v2.31.0 page exactly as it was (head-look selector added to its actions)
  const classicTop=`
    <div class="page-head"><div><h1>Liquor Room</h1><p>Formula · <span class="gold">Opening + Received − Issued = Closing</span>. Filter by stock status.</p></div>
      <div class="page-actions">
        ${headSel}
        <select class="input" style="width:auto;padding:6px 9px;font-size:12px" title="Premium look" onchange="setLrLook(this.value)">
          ${LOOK_OPTS.map(o=>`<option value="${o[0]}" ${look===o[0]?'selected':''}>${o[1]}</option>`).join('')}
        </select>
        ${layDrop('liquorroom')}<button class="btn btn-sm" onclick="expReport('lroom','xlsx')" title="Download this sheet as Excel">📊 Excel</button><button class="btn btn-sm" onclick="printSheet('lroom')" title="Clean print of this sheet — Save as PDF from the dialog">🖨 Print</button>${lrClearNoteHtml()}</div></div>
    <div class="tabs" style="align-items:center">${ftab('all','All')}${ftab('instock','✅ In Stock (&gt;0)')}${ftab('zero','⚪ Zero')}${ftab('neg','🔴 Negative')}
      <select class="input" style="width:auto;padding:5px 8px;font-size:12px;margin-left:10px" title="Blank / zero filter" onchange="lrBlank=this.value;route()">
        ${BLANK_OPTS.map(o=>`<option value="${o[0]}" ${lrBlank===o[0]?'selected':''}>${o[1]}</option>`).join('')}
      </select>${rdSelBarHtml()}</div>
    <div class="card lrflow">
      <div class="lrf-head"><div class="t">Liquor Room</div><div class="f">Opening <b>+</b> Received <b>−</b> Issued <b>=</b> Closing <span class="p" title="The Liquor Room is the stock in hand, so Opening · Received · Issued · Closing count EVERY date — the whole month. The period above belongs to Beverage Control and the reports.">· every date</span></div></div>
      <div class="lrf-body">
        <div class="lrf-steps">
          <div class="st op"><div class="ic">🏛️</div><div class="l">Opening</div><div class="v">${fmt(tOpen)}<small>btl</small></div><div class="m">₹ ${fmt(Math.round(tValO))}</div></div>
          <div class="arr">+</div>
          <div class="st rv"><div class="ic">📦</div><div class="l">Received</div><div class="v">${fmt(tRecv)}<small>btl</small></div><div class="m">₹ ${fmt(Math.round(tValR))}</div></div>
          <div class="arr">−</div>
          <div class="st is"><div class="ic">🍸</div><div class="l">Issued to Bar</div><div class="v">${fmt(tIss)}<small>btl</small></div><div class="m">₹ ${fmt(Math.round(tValI))}</div></div>
          <div class="arr">=</div>
          <div class="st cl"><div class="ic">♛</div><div class="l">Closing Stock</div><div class="v">${fmt(tClose)}<small>btl</small></div><div class="m">₹ ${fmt(Math.round(tVal))}</div></div>
        </div>
        <div class="lrf-ring"><div class="ring"><div class="in"><div class="k">Stock in hand</div><div class="amt">₹ ${fmt(Math.round(tVal))}</div><div class="k2">${fmt(tClose)} bottles · ${nInHand} items</div></div></div></div>
      </div>
    </div>`;
  // look 3 kept its own search card until v2.88.0 — all three looks now use the one lrFindBar below
  const top = headLook==='ledger' ? `<div class="card lrbar noprint"><div class="card-body">${tools}</div></div>${ledgerHead}`
            : headLook==='seal'   ? sealHead
            : classicTop;
  /* the item search sits directly above the names now, in every head look (v2.88.0) —
     shownN is what the sheet actually drew, so the count can never disagree with it */
  const findBar = lrFindBar(q, shownN + shownX, rawData.length + extraAll.length);
  if(_lrHeadOnly) bodyHtml='';   // a head-only build for lrPaintTot: all the arithmetic, none of the 255 rows
  return `
    <div id="lrTop">${top}
    ${lrRoyal}</div>
    ${bevDupNotice()}
    ${findBar}
    ${bodyHtml}`;
};
const LR_HEADS=[['ledger','① Royal Ledger'],['seal','② Crown Seal'],['flow','③ Classic Flow']];
function lrHeadNow(){ return LR_HEADS.some(o=>o[0]===pref.lrHead) ? pref.lrHead : 'ledger'; }
function setLrHead(v){ pref.lrHead=v; bsv('pref',pref); route(); }
function setLrLook(v){ pref.lrLook=v; bsv('pref',pref); route(); }
/* pin the Item Master's find bar exactly under the topbar — measured, not guessed (v2.88.0) */
AFTER.rawdata = () => {
  const tb=document.querySelector('.topbar'), fb=document.querySelector('#view .rdfind');
  if(tb && fb && getComputedStyle(fb).position==='sticky') fb.style.top=Math.round(tb.getBoundingClientRect().height)+'px';
};
AFTER.liquorroom = () => {
  /* pin the find bar exactly under the topbar: its height is 77.8px in the app's own skin but moves
     with the edition and the theme, so it is measured, not guessed. Must stay ABOVE the two early
     returns below, or the bar is only pinned correctly while a premium look is on. */
  const _tb=document.querySelector('.topbar'), _fb=document.querySelector('#view .lrfind');
  if(_tb && _fb && getComputedStyle(_fb).position==='sticky') _fb.style.top=Math.round(_tb.getBoundingClientRect().height)+'px';
  if(typeof Chart==='undefined') return;
  const look=pref.lrLook||'def'; if(look==='def') return;
  const gv={}; const top=[]; let tI=0,tAvail=0;
  rawData.forEach(r=>{ const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is, m=landOf(r.item);
    const val=cl*m; if(val>0){ gv[r.group]=(gv[r.group]||0)+val; top.push({n:r.item,val}); }
    tI+=is; tAvail+=op+rv; });
  top.sort((a,b)=>b.val-a.val);
  const gTop=Object.entries(gv).sort((a,b)=>b[1]-a[1]);
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#3a2f1c','#2a2620'];
  const mk=(id,cfg2)=>{ const el=$('#'+id); if(el) CHARTS.push(new Chart(el,cfg2)); };
  const noleg={plugins:{legend:{display:false}},responsive:true,maintainAspectRatio:false};
  const gData={labels:gTop.slice(0,6).map(g=>g[0]).concat(gTop.length>6?['Others']:[]),
    datasets:[{data:gTop.slice(0,6).map(g=>Math.round(g[1])).concat(gTop.length>6?[Math.round(gTop.slice(6).reduce((a,g)=>a+g[1],0))]:[]),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]};
  mk('lrC1',{type:'doughnut',data:gData,options:{...noleg,cutout:'62%'}});
  mk('lrC2',{type:'bar',data:{labels:top.slice(0,10).map(x=>x.n.length>22?x.n.slice(0,21)+'…':x.n),
    datasets:[{data:top.slice(0,10).map(x=>Math.round(x.val)),backgroundColor:'#d8bd7f',borderRadius:4}]},
    options:{...noleg,indexAxis:'y',scales:{x:{ticks:{color:'#8a8f98',font:{size:9}},grid:{color:'rgba(138,143,152,.12)'}},y:{ticks:{color:'#8a8f98',font:{size:9}},grid:{display:false}}}}});
  mk('lrC3',{type:'doughnut',data:{labels:['Issued','In room'],datasets:[{data:[tI,Math.max(tAvail-tI,0)],
    backgroundColor:['#d8bd7f','#2a3140'],borderColor:'#161a23',borderWidth:2}]},
    options:{...noleg,cutout:'74%',rotation:270,circumference:180}});
  mk('lrC4',{type:'doughnut',data:gData,options:{...noleg,cutout:'62%'}});
};

/* ============================================================
   5) BAR INVENTORY — main sheet (bottle.loose, variance)
   ============================================================ */
function barRow(t){
  const { cmlMap, smlMap } = calcGrandTotals(); // (cheap, cached)
  const name=t.name, cat=t.category, u=tallyUnit(t), iv=invGet(name);   // v2.97.0: the brand's own unit, its category as the fallback
  const rname=rawNameFor(name);                                   // Raw Data full name (Excel col A)
  const _own=_receiptOwner();                                        // one owner per issued item (v2.73.0)
  const recBtl = rname ? (_own[norm(rname)]===norm(name) ? receiptExact(rname) : 0) : receiptInPeriod(name);
  const sale=Math.round(getEffectiveCocktailMl(t,cmlMap)+getEffectiveStraightMl(t,smlMap));
  let consAuto;
  if(u==='pcs'){ consAuto=fnum(iv.openBL)+recBtl-fnum(iv.closeBL); }
  else { const sizeL=sizeOf(name); consAuto=Math.round((toLitres(fnum(iv.openBL),sizeL)-toLitres(fnum(iv.closeBL),sizeL)+recBtl*sizeL)*1000); }
  // Consumption & Variance auto-calc, but a manual value (override) wins when entered.
  const consOver=(iv.consOverride!=null&&iv.consOverride!=='')?iv.consOverride:null;
  const cons=consOver!=null?fnum(consOver):consAuto;
  /* VARIANCE = Sale − Consumption (v2.80.0, the client's own rule, stated with their own example:
     opening 1 btl + receipt 1 btl − closing 1 btl = 700 ml consumed against a 900 ml sale, so the bar
     sold 200 ml MORE than the stock that moved = a PLUS, in green). Their Excel's VARIANCE column is
     the other way round (G*1000 − INT(H)) — same figure, opposite sign; everything downstream reads
     this one line, so the ₹, the colours and the + are all consistent with it. */
  const varAuto=sale-cons;
  const varOver=(iv.varOverride!=null&&iv.varOverride!=='')?iv.varOverride:null;
  const varv=varOver!=null?fnum(varOver):varAuto;
  // Variance broken into full bottles + loose ml (magnitudes; sign shown by colour). pcs → count only.
  let varBtl=0, varMl=null;
  if(u==='pcs'){ varBtl=Math.abs(varv); }
  else { const sm=Math.round(sizeOf(name)*1000); const a=Math.abs(varv); varBtl=sm>0?Math.trunc(a/sm):0; varMl=sm>0?Math.round(a-varBtl*sm):a; }
  return {name,cat,u,iv,recBtl,sale,consAuto,cons,consOver,varAuto,varv,varOver,varBtl,varMl,rname};
}
/* MRP + ₹ amounts for a bar-inventory row. MRP is per bottle (ml items) / per pc (pcs items),
   shared with Raw Data / Liquor Room / Received via the receive name when mapped.
   Amounts NEVER touch the qty calculations — qty in bottles = litres/sizeL, then × MRP. */
function biAmt(t,R){
  const key=R.rname||t.name;
  // LANDING ₹/bottle is the money basis everywhere (falls back to MRP until an invoice sets it);
  // the Raw-Data name's value wins → change it in Raw Data / invoice and it changes EVERYWHERE
  const gv=(n,f)=>{ const v=invGet(n)[f]; return (v!=null&&v!=='')?v:null; };
  const landV=(R.rname?gv(R.rname,'land'):null); const landB=gv(t.name,'land');
  const mrpV =(R.rname?gv(R.rname,'mrp') :null); const mrpB =gv(t.name,'mrp');
  const mrpDisp=(landV!=null)?landV:((landB!=null)?landB:((mrpV!=null)?mrpV:mrpB));
  const mrp=+mrpDisp||0;
  let openQ,recQ,closeQ,consQ,saleQ,varQ;                       // qty in bottles (ml) / pcs
  if(R.u==='pcs'){ openQ=fnum(R.iv.openBL); recQ=R.recBtl; closeQ=fnum(R.iv.closeBL); consQ=R.cons; saleQ=R.sale; varQ=R.varv; }
  else { const sl=sizeOf(t.name)||0;
    openQ=sl?toLitres(fnum(R.iv.openBL),sl)/sl:0; recQ=R.recBtl; closeQ=sl?toLitres(fnum(R.iv.closeBL),sl)/sl:0;
    consQ=sl?R.cons/1000/sl:0; saleQ=sl?R.sale/1000/sl:0; varQ=sl?R.varv/1000/sl:0; }
  return { key, mrp, mrpDisp, open:openQ*mrp, rec:recQ*mrp, close:closeQ*mrp, cons:consQ*mrp, sale:saleQ*mrp, varv:varQ*mrp };
}
// one Bar-Inventory <tr> — shared by the sheet body and the Search & Add panel
/* ---- an edit lands in place, the page does not rebuild (v2.89.0) ------------------------------
   Every figure box on this sheet used to carry `;route()`. One typed Opening therefore rebuilt the
   whole page — MEASURED 230-400 ms on a 147-row sheet with 1,097 inputs — and the client types
   dozens in a row: "kono item plus minus korla instand jano kaj hoy superfast, page refresh er kono
   bapar jano na takhe". Now the edited ROW is rebuilt from the same biRowHtml() and the derived
   blocks above and below it from the same bcBlocks(); the other 146 rows are never touched, so
   there is no re-layout of a thousand inputs and nothing moves under the cursor.
   WHICH EDITS QUALIFY: opening · closing · consumption · variance · size · rate change only their
   own row (a rate is shared by the brands that point at one Item Master name, so those rows are
   repainted too). **The receive-name box still calls route()** — `_receiptOwner()` gives every
   issued name exactly ONE owner (v2.73.0), so re-pointing a name can move a receipt from another
   row, and only a full render can show that honestly.
   A row whose figures are cleared is left on the sheet rather than filtered away mid-typing — the
   next real render applies the filters (the v2.49.0 lesson: nothing may jump while they type). */
function bcPaintRow(idx){
  const t=tallyItems[idx]; if(!t) return false;
  const key=norm(t.name); let tr=null;
  const rows=document.querySelectorAll('#view .bctbl tbody tr[data-bi]');
  for(let i=0;i<rows.length;i++){ if(rows[i].getAttribute('data-bi')===key){ tr=rows[i]; break; } }
  if(!tr) return false;                      // filtered off the sheet — the totals below still repaint
  /* onchange fires when the box is LEFT, so the cursor is already in the next cell — which may be
     in this very row. Put it back where it was, by position, or a Tab would land nowhere. */
  const act=document.activeElement; let fi=-1, ss=null, se=null;
  if(act && tr.contains(act)){
    const f=[].slice.call(tr.querySelectorAll('input,select,button'));
    fi=f.indexOf(act); try{ ss=act.selectionStart; se=act.selectionEnd; }catch(e){}
  }
  /* The row element itself is KEPT and only its cells are rewritten. Measured on this very sheet:
     replaceChild of the <tr> = 72 ms (the table re-lays out around a new row box), rewriting the
     same row's innerHTML = 15.7 ms, and writing nothing but text = 14.8 ms — so the cells are not
     the cost, inserting a row into a 147-row table is. */
  const tmp=document.createElement('tbody'); tmp.innerHTML=biRowHtml(t);
  const nr=tmp.firstElementChild; if(!nr) return false;
  tr.innerHTML=nr.innerHTML;
  if(fi>=0){ const f=[].slice.call(tr.querySelectorAll('input,select,button'))[fi];
    if(f){ f.focus(); try{ if(ss!=null) f.setSelectionRange(ss,se); }catch(e){} } }
  return true;
}
/* The ledger head, the Category Register and the bottom tiles are a fresh bcBlocks() plus their own
   layout — about 50 ms. A person typing a column of figures must not pay that on every Tab, so they
   are repainted a beat after the last edit; the row under the cursor is already right. */
var _bcTotT=null;
function bcPaintTotSoon(){ if(_bcTotT) clearTimeout(_bcTotT); _bcTotT=setTimeout(function(){ _bcTotT=null; bcPaintTot(); }, 90); }
function bcPaintTot(){
  if(_bcTotT){ clearTimeout(_bcTotT); _bcTotT=null; }
  const B=bcBlocks(), set=(id,h)=>{ const e=document.getElementById(id); if(e) e.innerHTML=h; };
  set('bcTop',B.top); set('bcFoot',B.foot); set('bcAudit',B.audit);
  const fr=document.getElementById('biFindResults'); if(fr) fr.innerHTML=biFindInner();   // the Search & Add box shows the same figures
}
/* ONE TICK LATER, deliberately. Chrome fires change during the blur, while document.activeElement
   is still the box being left, and the sheet's Tab handler has already focused the next cell
   synchronously (v2.73.0) — repainting there would replace that cell and send the cursor back. */
function bcPaint(idx, rateShared){ setTimeout(function(){ bcPaintNow(idx, rateShared); }, 0); }
function bcPaintNow(idx, rateShared){
  bcPaintRow(idx);
  if(rateShared){                            // one Item Master rate can value several brands
    const t=tallyItems[idx];
    if(t){ const k=norm(rawNameFor(t.name)||t.name);
      tallyItems.forEach((x,i)=>{ if(i!==idx && norm(rawNameFor(x.name)||x.name)===k) bcPaintRow(i); }); }
  }
  bcPaintTotSoon();
}
function biRowHtml(t){
  const idx=tallyItems.indexOf(t); const R=barRow(t); const iv=R.iv; const A=biAmt(t,R); const u=R.u;
  const amtLine=(v,col)=>{ const r=Math.round(v); return r?`<div class="biamt"${col?` style="color:${col}"`:''}>₹ ${fmt(r)}</div>`:''; };
  /* …and under Opening / Closing, what the figure AS TYPED means — client: ".3 korla jano excel moto
     300 ml ney & .03 mane 30 ml hoi". The arithmetic always read it that way; now it is on the page. */
  const qtyLine=(raw)=>{ const m=bcMeanTxt(raw, sizeOf(t.name)||0, u); return m?`<div class="biamt bcmean" title="how this sheet reads what you typed">${m}</div>`:''; };
  const mrpRaw=A.mrpDisp;
  const vcol=R.varv>0?'var(--green)':(R.varv<0?'var(--red)':'var(--text-muted)');
  const vbg=R.varv>0?'var(--green-dim)':(R.varv<0?'var(--red-dim)':'transparent');
  const sizeCell = u==='pcs'
    ? `<td class="num"><input class="cell-input size" value="${iv.sizePcs!=null?iv.sizePcs:''}" placeholder="pcs" title="pack size in pcs (editable; does not change consumption)" onchange="invSetTNum(${idx},'sizePcs',this.value);bcPaint(${idx})"></td>`
    : `<td class="num"><input class="cell-input size" value="${Math.round(sizeOf(t.name)*1000)}" title="bottle size in ml (e.g. 750 · Draught 50000)" onchange="invSetSizeMl(${idx},this.value);bcPaint(${idx})"></td>`;
  const rnMissing = !R.rname;
  const varSub = u==='pcs' ? '' : `<div class="muted" style="font-size:9px;white-space:nowrap;text-align:right">±${R.varBtl} btl · ${R.varMl} ml</div>`;
  return `<tr data-bi="${esc(norm(t.name))}">
    <td><div style="display:flex;align-items:center;gap:4px"><input type="checkbox" class="bisel selcb" data-n="${esc(norm(t.name))}" data-c="${esc(t.category||'')}" ${_biSel.has(norm(t.name))?'checked':''} title="Mark" onchange="biSelToggle(this)"><strong style="flex:1;min-width:0">${t.name}</strong><button class="btn btn-danger btn-sm rmx" title="Remove this brand from Beverage Control & the Tally Sheet (with its POS aliases)" onclick="biRemove(${idx})">✕</button></div>
      <div style="margin-top:2px"><input class="cell-input rname" style="text-align:left;color:${rnMissing?'var(--red)':'var(--text-muted)'}" list="rawItems" value="${esc(R.rname||'')}" placeholder="↳ receive name (Item Master col A)…" title="Item Master full name — receipts in Bar Stock Issue / Purchase / Liquor Room are matched against THIS (Excel col A). Edit if blank/wrong." onchange="invSetT(${idx},'rawName',this.value);route()"></div></td>
    ${sizeCell}
    <td class="num"><input class="cell-input mrpcell" value="${mrpRaw!=null?mrpRaw:''}" placeholder="₹" title="Landing ₹ ${u==='pcs'?'per pc':'per bottle'} — shared with Item Master / Liquor Room / Purchase (auto-set by BEVCO invoice)" onchange='invSet(${jatt(A.key)},"land",this.value);bcPaint(${idx},1)'></td>
    <td class="num"><input class="cell-input obox" value="${iv.openBL!=null?iv.openBL:''}" placeholder="0" title="${u==='pcs'?'pieces':'bottle.loose: 2.35 = 2 bottles + 350 ml · .3 = 300 ml · .03 = 30 ml — or 12+12'}" onchange="invSetTNum(${idx},'openBL',this.value);bcPaint(${idx})">${qtyLine(iv.openBL)}${amtLine(A.open)}</td>
    <td class="num calc" title="Bar Stock Issue entries for '${esc(R.rname||t.name)}' within the period">${R.recBtl}${amtLine(A.rec)}</td>
    <td class="num"><input class="cell-input cbox" value="${iv.closeBL!=null?iv.closeBL:''}" placeholder="0" title="${u==='pcs'?'pieces — or 12+12':'physical count · 2.35 = 2 bottles + 350 ml · .3 = 300 ml — or 12+12'}" onchange="invSetTNum(${idx},'closeBL',this.value);bcPaint(${idx})">${qtyLine(iv.closeBL)}${amtLine(A.close)}</td>
    <td class="num"><input class="cell-input cv" style="color:${R.consOver!=null?'var(--gold)':'inherit'}" value="${R.consOver!=null?R.consOver:''}" placeholder="${fmt(R.consAuto)}" title="auto = Opening + Receipt − Closing · type a value to override (e.g. Draught keg)" onchange="invSetTNum(${idx},'consOverride',this.value);bcPaint(${idx})">${amtLine(A.cons)}</td>
    <td class="num gold">${fmt(R.sale)}${amtLine(A.sale)}</td>
    <td class="num"><input class="cell-input cv vcell" style="color:${vcol};background:${vbg}" value="${R.varOver!=null?R.varOver:''}" placeholder="${R.varAuto>0?'+':''}${fmt(R.varAuto)}" title="auto = Sale − Consumption · + = sold more than the stock that moved · type a value to override (${u==='pcs'?'pcs':'ml'})" onchange="invSetTNum(${idx},'varOverride',this.value);bcPaint(${idx})">${varSub}</td>
    <td class="num" title="variance amount = variance qty in bottles × Landing ₹"><strong style="color:${vcol};font-size:12.5px">${Math.round(A.varv)?('₹ '+fmt(Math.round(A.varv))):'—'}</strong></td></tr>`;
}
// royal-look dashboard data over ACTIVE items (same activity rule as the sheet)
/* ---- Receipt <-> Bar Stock Issue, the same dates (v2.71.0) -------------------------------------
   Receipt already reads ONLY the issues inside period.from..period.to (receiptExact). What it can
   not show is a bottle issued on an Item Master name that NO brand row on this sheet points at —
   that bottle has nowhere to land. So the two totals are compared on the page and any difference is
   named instead of disappearing. Nothing here changes a figure; it only reports. */
function bcRecvAudit(){
  const _P=activePeriod(), f=_P.from, t=_P.to; let n=0, q=0; const claim=Object.create(null), lost=Object.create(null);
  tallyItems.forEach(x=>{ claim[norm(rawNameFor(x.name)||x.name)]=1; });
  mrDetail.forEach(r=>{ const d=String(r.date||''); if((f&&d<f)||(t&&d>t)) return;
    const v=fnum(r.qty); n++; q+=v; if(!claim[norm(r.item)]) lost[r.item]=(lost[r.item]||0)+v; });
  /* ONE pass over the brands (v2.95.0): the receipt total, the brands that received with no
     opening typed, the receive names that point at nothing, and a brand listed twice. barRow()
     is called exactly as often as before. */
  let got=0; const openMiss=[], dead=[], dup=[], seen=Object.create(null);
  tallyItems.forEach(x=>{
    const k=norm(x.name); if(seen[k]) dup.push(x.name); else seen[k]=1;
    const R=barRow(x); got+=R.recBtl;
    if(R.recBtl>0 && (R.iv.openBL==null||R.iv.openBL===''))
      openMiss.push({name:x.name, cat:x.category, u:R.u, rec:R.recBtl, cons:R.cons});
    const rn=rawNameFor(x.name);
    if(rn && !findRawExact(rn)) dead.push({name:x.name, rn, rec:R.recBtl});
  });
  openMiss.sort((a,b)=>b.rec-a.rec); dead.sort((a,b)=>b.rec-a.rec);
  return {n, q, got, lost, gap:Math.round((q-got)*1000)/1000, openMiss, dead, dup};
}
/* ---- add a brand to this sheet, from the alert or by hand (v2.90.0) ---------------------------
   Client: "kono name jokhon beverage control a na takhche & bar issue korche sai name er alart
   jamon diche tamni akhana add to beverage control er optision dau … catagory, ml & baki sob
   mathai rakhe … kono name double add hole alart deba & manual name o add korbar er option dau".
   The ⚠ Receipt alert already NAMED the items whose bottles have nowhere to land (v2.71.0) and then
   left them there. One form now serves both roads — the alert's ＋ Add and the toolbar's ＋ New
   brand — so they ask the same questions and cannot drift apart.
   It goes through newItemEverywhere() (v2.74.0), so a new product lands on Item Master, Liquor Room,
   Tally Sheet and Beverage Control together with its receive name set — never rawData.push alone. */
var _bcAdd={name:'',cat:'',grp:'',size:'',land:'',open:'',rname:'',catTouched:false,sizeTouched:false,src:''};

/* what a typed bottle.loose figure actually MEANS — client: ".3 korla jano excel moto 300 ml ney
   & .03 mane 30 ml hoi". The arithmetic has always read it that way (toLitres); what was missing is
   being able to SEE it. Kegs are typed in ml, like their own sheet (v2.42.0). */
function bcMeanTxt(v, sizeL, unit){
  const s=String(v==null?'':v).trim(); if(s==='') return '';
  const x=fnum(evalNum(s)); if(!x) return '';
  if(unit==='pcs') return fmt(x)+' pcs';
  if(sizeL>=5) return fmt(Math.round(x))+' ml';
  const b=Math.trunc(x), loose=Math.round((x-b)*1000);
  if(b && loose) return fmt(b)+' btl + '+fmt(loose)+' ml';
  if(b) return fmt(b)+(b===1?' bottle':' bottles');
  return fmt(loose)+' ml';
}
function bcAddDupe(nm){
  const n=String(nm||'').trim();
  return { brand: n?getTallyItem(n):null, item: n?findRawExact(n):null };
}
function bcAddGuessSize(nm){ const m=String(nm||'').match(/(\d{2,5})\s*ML/i); if(m) return +m[1];
  return Math.round(deriveSizeL(nm)*1000); }
/* A pcs brand (beer · breezer · cigarettes) is counted in PIECES, so the ml in its name is not a
   size to fill in — "BUDWEISER … 330 ML" would otherwise come out as a pack of 330 pieces. Its
   Pack size stays blank unless they type one; only an ml brand takes the ml from its name. */
function bcAddAutoSize(nm, cat){ return invUnit(cat)==='pcs' ? '' : String(bcAddGuessSize(nm)); }
function bcAddAsk(name, fromIssue){
  const nm=String(name||'').trim();
  const ex=nm?findRawExact(nm):null;
  _bcAdd={ name:nm, cat:nm?catFindFor(nm, ex?(ex.group||''):''):'', grp:ex?(ex.group||''):'',
           size:'', land:'', open:'', rname:nm,
           catTouched:false, sizeTouched:false, src:fromIssue?String(name||''):'' };
  _bcAdd.size = nm ? bcAddAutoSize(nm, _bcAdd.cat) : '';
  modal('➕ Add a brand to Beverage Control', `<div class="bevxl bcadd">
      <div id="bcAddWarn"></div>
      <div class="rw"><label>Name</label><input class="input" id="bcAddName" value="${esc(_bcAdd.name)}" placeholder="e.g. JAMESON WHISKY 750 ML" oninput="bcAddSet('name',this.value)" autocomplete="off"></div>
      <div class="rw"><label>Category</label><select class="input gold" id="bcAddCat" onchange="bcAddSet('cat',this.value)">${tallyCatOpts(_bcAdd.cat)}</select>
        <span class="hint" id="bcAddUnit"></span></div>
      <div class="rw"><label id="bcAddSizeL">Bottle size</label><input class="input" id="bcAddSize" value="${esc(_bcAdd.size)}" placeholder="750" oninput="bcAddSet('size',this.value)" autocomplete="off">
        <span class="hint" id="bcAddSizeH"></span></div>
      <div class="rw"><label>Item Master group</label><input class="input" id="bcAddGrp" list="bcAddGrps" value="${esc(_bcAdd.grp)}" placeholder="e.g. IMFL WHISKY 750 ML" oninput="bcAddSet('grp',this.value)" autocomplete="off">
        <datalist id="bcAddGrps">${[...new Set(rawData.map(r=>String(r.group||'').trim()).filter(Boolean))].sort().map(g=>`<option value="${esc(g)}"></option>`).join('')}</datalist></div>
      <div class="rw"><label>Receive name</label><input class="input" id="bcAddRn" list="rawItems" value="${esc(_bcAdd.rname)}" oninput="bcAddSet('rname',this.value)" autocomplete="off">
        <span class="hint">the Item Master name its Bar Stock Issue bottles are matched on</span></div>
      <div class="rw"><label>Landing ₹</label><input class="input" id="bcAddLand" value="" placeholder="optional" oninput="bcAddSet('land',this.value)" autocomplete="off">
        <span class="hint">per bottle — leave blank and the latest invoice rate (or MRP) is used</span></div>
      <div class="rw"><label>Opening</label><input class="input" id="bcAddOpen" value="" placeholder="optional" oninput="bcAddSet('open',this.value)" autocomplete="off">
        <span class="hint" id="bcAddOpenH"></span></div>
      <div class="muted" style="font-size:11px;margin-top:8px">It is created in one go on <strong>Item Master · Liquor Room · Tally Sheet · Beverage Control</strong>, with its receive name set so its issues are received on its own row.</div>
    </div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><span id="bcAddGo"></span>`);
  bcAddPaint();
}
function bcAddSet(f,v){
  _bcAdd[f]=v;
  if(f==='cat'){ _bcAdd.catTouched=true;                 // ml ⇄ pcs changes what the size field even means
    if(!_bcAdd.sizeTouched){ const z=bcAddAutoSize(_bcAdd.name,v); _bcAdd.size=z; const b=document.getElementById('bcAddSize'); if(b) b.value=z; } }
  if(f==='size') _bcAdd.sizeTouched=true;
  if(f==='name'){                                     // the guesses follow the name until they are touched
    if(!_bcAdd.catTouched){ const c=catFindFor(v,_bcAdd.grp); if(c){ _bcAdd.cat=c; const b=document.getElementById('bcAddCat'); if(b) b.value=c; } }
    if(!_bcAdd.sizeTouched){ const z=bcAddAutoSize(v,_bcAdd.cat); _bcAdd.size=z; const b=document.getElementById('bcAddSize'); if(b) b.value=z; }
    if(!_bcAdd.src){ _bcAdd.rname=v; const b=document.getElementById('bcAddRn'); if(b) b.value=v; }
  }
  bcAddPaint();
}
/* repainted IN PLACE — modal() again would stack a second dialog (v2.40.0) */
function bcAddPaint(){
  const nm=String(_bcAdd.name||'').trim(), D=bcAddDupe(nm);
  const unit=invUnit(_bcAdd.cat), sz=fnum(_bcAdd.size)/1000;
  const set=(id,h)=>{ const e=document.getElementById(id); if(e) e.innerHTML=h; };
  const txt=(id,t)=>{ const e=document.getElementById(id); if(e) e.textContent=t; };
  set('bcAddUnit', unit==='pcs'
    ? '<span class="pill gray">counted in pieces</span>'
    : '<span class="pill gray">counted in ml</span>');
  txt('bcAddSizeL', unit==='pcs' ? 'Pack size (pcs)' : 'Bottle size (ml)');
  set('bcAddSizeH', unit==='pcs' ? 'pieces in one pack — display only' : (fnum(_bcAdd.size)>=5000?'a keg: its figures are typed in ml, like your sheet':'750 · 700 · 375 …'));
  set('bcAddOpenH', unit==='pcs' ? 'pieces' :
    `<strong>2.35</strong> = 2 bottles + 350 ml · <strong>.3</strong> = 300 ml${_bcAdd.open?` → <strong class="gold">${esc(bcMeanTxt(_bcAdd.open, sz, unit))}</strong>`:''}`);
  /* the duplicate alert the client asked for */
  let warn='', can=true;
  if(!nm){ warn=`<div class="w">Type the brand name.</div>`; can=false; }
  else if(D.brand){
    can=false;
    warn=`<div class="w" style="border-color:color-mix(in srgb,var(--red) 45%,transparent);color:var(--red);background:color-mix(in srgb,var(--red) 7%,transparent)">
      ⛔ <strong>${esc(D.brand.name)}</strong> is already on Beverage Control (${esc(D.brand.category||'—')}) — adding it again would make two rows for one brand.
      ${_bcAdd.src?`<br><span class="muted" style="color:inherit">Its bottles are issued as “${esc(_bcAdd.src)}”, so point that row's receive name at the issued name instead.</span>`:''}</div>`;
  }
  else if(D.item) warn=`<div class="w">“${esc(D.item.item)}” is already in your Item Master (${esc(D.item.group||'no group')}) — only the Beverage Control brand will be created, and it keeps that group.</div>`;
  set('bcAddWarn', warn);
  set('bcAddGo', can
    ? `<button class="btn btn-gold" onclick="bcAddSave()">✅ Add to all four pages</button>`
    : (D.brand && _bcAdd.src
       ? `<button class="btn btn-gold" onclick="bcAddPoint()">🔗 Point ${esc(D.brand.name)} at this item</button>`
       : `<button class="btn" disabled style="opacity:.5;cursor:not-allowed">✅ Add</button>`));
}
/* the near-duplicate road: the brand exists under its own spelling, the issue arrives under another */
function bcAddPoint(){
  const D=bcAddDupe(_bcAdd.name); if(!D.brand||!_bcAdd.src) return;
  invSet(D.brand.name,'rawName', _bcAdd.src); bsv('inv',invData);
  try{ invalidateCalcCache(); }catch(e){}
  closeModal(); route();
  toast('Pointed', esc(D.brand.name)+' now receives the bottles issued as “'+esc(_bcAdd.src)+'”','ok');
}
function bcAddSave(){
  const nm=String(_bcAdd.name||'').trim(); if(!nm) return;
  if(bcAddDupe(nm).brand){ toast('Already here','That brand is already on Beverage Control','err'); bcAddPaint(); return; }
  const cat=_bcAdd.cat||catFindFor(nm,_bcAdd.grp), unit=invUnit(cat);
  const res=newItemEverywhere(nm, _bcAdd.grp, cat);
  if(!res){ toast('Name?','Type the brand name','err'); return; }
  const iv=invData[norm(nm)]||(invData[norm(nm)]={});
  const sz=fnum(_bcAdd.size);
  if(sz>0){ if(unit==='pcs') iv.sizePcs=sz; else iv.sizeL=sz/1000; }
  const rn=String(_bcAdd.rname||'').trim(); if(rn) iv.rawName=rn;
  if(String(_bcAdd.land||'').trim()!=='') iv.land=evalNum(_bcAdd.land);
  if(String(_bcAdd.open||'').trim()!=='') iv.openBL=evalNum(_bcAdd.open);
  newItemCommit([res]); bsv('inv',invData);
  closeModal(); route();
  const R=barRow(getTallyItem(nm));
  toast('Added', nm+' · '+cat+' — on Item Master, Liquor Room, Tally Sheet and Beverage Control'
    + (R.recBtl?' · it receives '+fmt(R.recBtl)+' btl in this period':''), 'ok');
}
/* every missing name at once, from the ⚠ Receipt alert */
function bcAddAllAsk(){
  const A=bcRecvAudit(); const names=Object.keys(A.lost).sort((a,b)=>A.lost[b]-A.lost[a]);
  if(!names.length){ toast('Nothing to add','Every issued item already has a row here','err'); return; }
  const rows=names.map((k,i)=>{ const ex=findRawExact(k); const cat=catFindFor(k, ex?(ex.group||''):''); const dup=!!getTallyItem(k);
    return `<tr${dup?' class="row-alert"':''}><td class="num muted">${i+1}</td><td class="lrname"><strong>${esc(k)}</strong>${dup?' '+redBadge():''}</td>
      <td><span class="pill gray">${esc(cat)}</span></td><td class="num">${fmt(bcAddGuessSize(k))}<small class="muted"> ${invUnit(cat)==='pcs'?'pcs':'ml'}</small></td>
      <td class="num"><strong>${fmt(A.lost[k])}</strong></td>
      <td class="right"><button class="btn btn-sm" title="Add this one, with its category and size to check first" onclick="closeModal();bcAddAsk(this.getAttribute('data-n'),1)" data-n="${esc(k)}">＋ Add</button></td></tr>`; }).join('');
  const dup=names.filter(k=>getTallyItem(k)).length;
  modal('➕ Add '+fmt(names.length)+' issued name'+(names.length===1?'':'s')+' to Beverage Control', `<div class="bevxl">
    <p style="font-size:12px;margin:0 0 8px">These names are issued in Bar Stock Issue but have no row on this sheet, so their bottles cannot be received. Each is given the category and bottle size found from its name — check them, then add.</p>
    ${dup?`<div class="w" style="border-color:color-mix(in srgb,var(--red) 45%,transparent);color:var(--red);background:color-mix(in srgb,var(--red) 7%,transparent)">⛔ ${fmt(dup)} of them already exist as a brand here (marked) and are skipped — open one with ＋ Add to point the existing row's receive name at it instead.</div>`:''}
    <div class="table-wrap" style="max-height:330px"><table class="tbl"><thead><tr><th>#</th><th>Item issued</th><th>Category</th><th class="num">Size</th><th class="num">Bottles</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="muted" style="font-size:11px;margin-top:6px">Each one is created on Item Master · Liquor Room · Tally Sheet · Beverage Control together, with its receive name set to the issued name.</div></div>`,
    `<button class="btn" onclick="closeModal()">Close</button><button class="btn btn-gold" onclick="bcAddAllDo()">✅ Add ${fmt(names.length-dup)} now</button>`);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
}
function bcAddAllDo(){
  const A=bcRecvAudit(); const names=Object.keys(A.lost).filter(k=>!getTallyItem(k));
  if(!names.length){ toast('Nothing to add','Every one of them already has a brand here','err'); return; }
  const res=names.map(k=>{ const ex=findRawExact(k); const cat=catFindFor(k, ex?(ex.group||''):'');
    const r=newItemEverywhere(k, ex?(ex.group||''):'', cat);
    if(r && invUnit(cat)!=='pcs'){ const sz=bcAddGuessSize(k);
      if(sz>0) invData[norm(k)]=Object.assign(invData[norm(k)]||{},{sizeL:sz/1000}); }
    return r; });
  const made=newItemCommit(res); bsv('inv',invData);
  closeModal(); route();
  const A2=bcRecvAudit();
  toast('Added', fmt(made.brands)+' brand'+(made.brands===1?'':'s')+' · '+fmt(made.items)+' Item Master name'+(made.items===1?'':'s')
    +' — this sheet now receipts '+fmt(A2.got)+' of '+fmt(A2.q)+' btl', 'ok');
}
/* ---- 🔍 Deep check — Receipt AND Opening, every name that is left out, with its fix ----------
   Client, with the ledger head (variance −₹10,56,082) and the sheet on screen: "reciving bottle
   match korche na cheack koro & beverage control er reciving er sange match koro & sob cheak koro
   opning & reciving all, kichu name jodi bad pore alat er optision & add korbar o jaiga, deeply
   cheak koro".

   MEASURED FIRST, on a Canteen store shaped like theirs (298 items, 120 purchases, 90 issues):
     · the store room's ISSUED and this sheet's RECEIPT tie exactly (223 = 223) — the receipt link
       itself is sound, and the only gap was the one issued name with no row (10 btl);
     · but the Liquor Room / Purchase RECEIVED reads 480 — bottles bought INTO the store room, a
       different question that nothing on this page named, and the likeliest thing being compared;
     · and 67 of the 90 brands that received have NO OPENING typed, 59 of them no closing either,
       so Consumption IS the whole receipt and the Variance is as large and as negative as the
       receipt. That is exactly the picture in their screenshot;
     · 32 brands carry a receive name the Item Master does not hold, so they can never receive by
       the exact path.
   All four are reported here, each with the button that fixes it. No figure is computed twice:
   every number below comes from barRow / lrTotals / _receiptOwner, the page's own sources. */
function bcDeep(){
  const A=bcRecvAudit();                       // issues in the period · what the sheet receipts · the gap
  const _P=activePeriod(), own=_receiptOwner(), f=_P.from, t=_P.to;
  const by=Object.create(null);
  mrDetail.forEach(r=>{ const d=String(r.date||''); if((f&&d<f)||(t&&d>t)) return;
    const k=norm(r.item); if(!by[k]) by[k]={name:r.item, q:0}; by[k].q+=fnum(r.qty); });
  const noRow=[], ghostLands=[];
  Object.keys(by).forEach(k=>{ const e=by[k], inM=!!findRawExact(e.name);
    if(!own[k]) noRow.push({name:e.name, q:e.q, inM});
    else if(!inM) ghostLands.push({name:e.name, q:e.q, on:own[k]}); });
  noRow.sort((a,b)=>b.q-a.q); ghostLands.sort((a,b)=>b.q-a.q);
  const LR=lrTotals();
  return { A, noRow, ghostLands, openMiss:A.openMiss, dead:A.dead, dup:A.dup,
           room:{rv:LR.rv, is:LR.is},
           n: noRow.length + A.openMiss.length + A.dead.length + A.dup.length };
}
function bcDeepChip(){
  let D; try{ D=bcDeep(); }catch(e){ return ''; }
  if(!D.n) return `<span class="lrinv bev" title="Every bottle issued in these dates is on this sheet, every brand that received has an opening, and every receive name points at a real item.">🔍 checked · all clear</span>`;
  return `<button class="btn btn-sm bcdeepb" title="Receipt, opening and the names that are left out — with the button that puts each one right" onclick="bcDeepModal()">🔍 Deep check · ${fmt(D.n)} to fix</button>`;
}
function bcDeepBody(){
  const D=bcDeep(), A=D.A, ok=Math.abs(A.gap)<0.001;
  const card=(l,v,s,cls)=>`<div class="c"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div><div class="s">${s}</div></div>`;
  const sec=(ico,title,sub,inner)=>`<div class="smsec"><div class="smsh">${ico} <strong>${title}</strong> <span class="muted">${sub}</span></div>${inner}</div>`;
  let out=`${rawNamesDatalist()}
    <div class="k k3">
      ${card('Issued to the bar', fmt(A.q)+'<small>btl</small>', fmt(A.n)+' issues · '+esc(activePeriod().from)+' → '+esc(activePeriod().to),'gold')}
      ${card('Receipt on this sheet', fmt(A.got)+'<small>btl</small>', ok?'the same figure — nothing is missing':'the two do not agree', ok?'':'am')}
      ${card('Difference', (A.gap>0?'+':'')+fmt(A.gap)+'<small>btl</small>', A.gap>0?'issued but nowhere to land':(A.gap<0?'counted twice':'none'), A.gap?'am':'')}
    </div>
    <div class="w" style="${ok?'border-color:color-mix(in srgb,var(--green) 45%,transparent);color:var(--green);background:color-mix(in srgb,var(--green) 7%,transparent)':''}">
      ${ok?'✔ Every bottle the store room issued in these dates is on this sheet.'
          :'⚠ '+fmt(Math.abs(A.gap))+' bottle'+(Math.abs(A.gap)===1?'':'s')+' '+(A.gap>0?'issued in these dates are not on this sheet':'are counted twice on this sheet')+'. The list below names them.'}
    </div>
    <div class="muted bcdeepnote">
      <strong>Two different “receiving”.</strong> Purchase put <strong class="gold">${fmt(D.room.rv)}</strong> bottle${D.room.rv===1?'':'s'} INTO the store room (every date) — that is the Liquor Room's <em>Received</em>.
      This sheet's <strong>Receipt</strong> is what the store room <strong>ISSUED to the bar</strong> in the period above: <strong class="gold">${fmt(A.q)}</strong>. They are not meant to be equal.
    </div>`;

  if(D.noRow.length){
    const q=D.noRow.reduce((s,x)=>s+x.q,0);
    out+=sec('⚠️','Issued, but there is no row here for it',
      `${fmt(D.noRow.length)} name${D.noRow.length===1?'':'s'} · ${fmt(q)} btl · fix: add the brand, or point an existing brand's receive name at it`,
      `<div class="table-wrap" style="max-height:260px"><table class="tbl"><thead><tr><th>Item issued</th><th class="num">Bottles</th><th></th></tr></thead><tbody>${
        D.noRow.map(x=>`<tr class="row-alert"><td class="lrname"><strong>${esc(x.name)}</strong>${x.inM?'':' <span class="pill red" title="This name is not in the Item Master either">not in Item Master</span>'}</td>
          <td class="num"><strong>${fmt(x.q)}</strong></td>
          <td class="right"><button class="btn btn-sm" onclick="closeModal();bcAddAsk(this.getAttribute('data-n'),1)" data-n="${esc(x.name)}" style="white-space:nowrap">＋ Add</button></td></tr>`).join('')
      }</tbody><tfoot><tr class="lrsub"><td class="right"><strong>TOTAL</strong></td><td class="num"><strong>${fmt(q)}</strong></td><td></td></tr></tfoot></table></div>`);
  }
  if(D.ghostLands.length){
    out+=sec('📦','Issued on a name the Item Master does not hold',
      `${fmt(D.ghostLands.length)} · the bottles DO land (on the brand named beside each one) · fix: add the item so the store room counts it too`,
      `<div class="table-wrap" style="max-height:200px"><table class="tbl"><thead><tr><th>Item issued</th><th>Lands on</th><th class="num">Bottles</th><th></th></tr></thead><tbody>${
        D.ghostLands.slice(0,30).map(x=>`<tr><td class="lrname">${esc(x.name)}</td><td class="muted">${esc(x.on)}</td><td class="num">${fmt(x.q)}</td>
          <td class="right"><button class="btn btn-sm" onclick="closeModal();bcAddAsk(this.getAttribute('data-n'),1)" data-n="${esc(x.name)}">＋ Add</button></td></tr>`).join('')
      }</tbody></table></div>`);
  }
  if(D.openMiss.length){
    const rec=D.openMiss.reduce((s,x)=>s+x.rec,0);
    out+=sec('📥','Received stock, but no OPENING was ever typed',
      `${fmt(D.openMiss.length)} brand${D.openMiss.length===1?'':'s'} · ${fmt(rec)} btl received · fix: type the opening here, or press 🔄 Sheet match`,
      `<div class="muted" style="font-size:11px;margin:2px 0 6px">With the Opening box empty the sheet reads <strong>0 + receipt − closing</strong>, so <strong>Consumption becomes the whole receipt</strong> and the Variance is as large and as negative as it. Type what was on the shelf when the month began — <strong>2.35</strong> means 2 bottles + 350 ml, <strong>.3</strong> means 300 ml.</div>
       <div class="table-wrap" style="max-height:300px"><table class="tbl"><thead><tr><th>Brand</th><th>Category</th><th class="num">Received</th><th class="num">Consumption</th><th style="width:150px">Opening</th></tr></thead><tbody>${
        D.openMiss.slice(0,60).map(x=>`<tr class="row-alert"><td class="lrname"><strong>${esc(x.name)}</strong></td>
          <td><span class="pill gray">${esc(x.cat||'')}</span></td>
          <td class="num">${fmt(x.rec)}<small class="muted"> btl</small></td>
          <td class="num" style="color:var(--red)">${fmt(Math.round(x.cons))}<small class="muted"> ${x.u}</small></td>
          <td><input class="input bcdeepin" placeholder="—" onchange="bcDeepOpen(this.getAttribute('data-n'), this.value)" data-n="${esc(x.name)}"></td></tr>`).join('')
      }</tbody></table>${D.openMiss.length>60?`<div class="muted center" style="font-size:11px;padding:6px">+ ${fmt(D.openMiss.length-60)} more — 🔄 Sheet match fills every one your workbook holds</div>`:''}</div>`);
  }
  if(D.dead.length){
    out+=sec('🔗','Receive name points at an item that does not exist',
      `${fmt(D.dead.length)} brand${D.dead.length===1?'':'s'} · they can never receive by name · fix: point it at a real item, or clear it`,
      `<div class="muted" style="font-size:11px;margin:2px 0 6px">A brand receives the bottles issued on its <em>receive name</em>. When that name is not one of your Item Master items, nothing can ever reach it. It only bites once you start issuing that brand — but it is the quiet reason a receipt goes missing. Pick the item it really is; the suggestion is already filled in where the app is sure. <strong>Leaving the box empty puts the original name back</strong> (it comes from your workbook), so point it somewhere real instead.</div>
       <div class="table-wrap" style="max-height:280px"><table class="tbl"><thead><tr><th>Brand</th><th>Points at</th><th>Set it to</th></tr></thead><tbody>${
        D.dead.slice(0,40).map(x=>{ let sug=''; try{ const m=bevcoMatch(x.rn); if(m&&m.sure) sug=m.name; }catch(e){}
          return `<tr><td class="lrname"><strong>${esc(x.name)}</strong></td>
          <td class="muted" style="text-decoration:line-through">${esc(x.rn)}</td>
          <td><input class="input bcdeepin" list="rawItems" value="${esc(sug)}" placeholder="Item Master name" onchange="bcDeepRname(this.getAttribute('data-n'), this.value)" data-n="${esc(x.name)}" style="min-width:190px"></td></tr>`; }).join('')
      }</tbody></table>${D.dead.length>40?`<div class="muted center" style="font-size:11px;padding:6px">+ ${fmt(D.dead.length-40)} more</div>`:''}</div>`);
  }
  if(D.dup.length){
    out+=sec('🧬','The same brand twice',
      `${fmt(D.dup.length)} · its receipt and its sale are counted twice · fix: ⚖️ Sale match keeps one`,
      `<div class="muted" style="font-size:11.5px">${D.dup.map(n=>esc(n)).join(' · ')}</div>`);
  }
  if(!D.n) out+=`<div class="w" style="border-color:color-mix(in srgb,var(--green) 45%,transparent);color:var(--green);background:color-mix(in srgb,var(--green) 7%,transparent);margin-top:12px">✔ Nothing is left out — every issued name has a row, every brand that received has an opening, and every receive name points at a real item.</div>`;
  return out;
}
function bcDeepModal(){
  modal('🔍 Deep check · Receipt &amp; Opening', `<div class="bevxl" id="bcDeepBody">${bcDeepBody()}</div>`,
    `<button class="btn" onclick="closeModal();route()">Close</button>
     <button class="btn" onclick="closeModal();location.hash='#mrdetail'">🔁 Bar Stock Issue</button>
     <button class="btn" onclick="closeModal();invFixRun()">🔄 Sheet match</button>
     <button class="btn btn-gold" onclick="closeModal();route()">✅ Done</button>`);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
}
/* repaint IN PLACE — modal() again would stack a second copy (v2.40.0) */
function bcDeepRepaint(){ const b=document.getElementById('bcDeepBody'); if(b) b.innerHTML=bcDeepBody(); }
function bcDeepOpen(name, v){
  const s=String(v==null?'':v).trim(); if(s==='') return;
  invSet(name, 'openBL', evalNum(s)); invalidateCalcCache();
  const t=getTallyItem(name)||{name};
  toast('Opening set', name+' · '+(bcMeanTxt(s, sizeOf(name), invUnit(t.category||'')) || s), 'ok');
  bcDeepRepaint();
}
function bcDeepRname(name, v){
  const s=String(v==null?'':v).trim();
  invSet(name, 'rawName', s); invalidateCalcCache();
  /* rawNameFor() falls back to the workbook's own INV_MAP entry when the stored value is empty,
     so a blank box does NOT clear it — say that instead of pretending otherwise. */
  if(s) toast('Receive name set', name+' ⇢ '+s, 'ok');
  else toast('Left as it was', name+' ⇢ '+(rawNameFor(name)||'nothing')+' — a blank box puts your workbook\'s own name back', 'warn');
  bcDeepRepaint();
}
function bcRecvGapModal(){
  const A=bcRecvAudit(); const names=Object.keys(A.lost).sort((a,b)=>A.lost[b]-A.lost[a]);
  const lostQ=names.reduce((s,k)=>s+A.lost[k],0);
  modal('📅 Receipt · '+esc(activePeriod().from)+' → '+esc(activePeriod().to), `
    <p style="font-size:12px;margin:0 0 8px">Bar Stock Issue holds <strong class="gold">${fmt(A.n)}</strong> issue${A.n===1?'':'s'} · <strong class="gold">${fmt(A.q)}</strong> bottle${A.q===1?'':'s'} in these dates. This sheet receipts <strong class="gold">${fmt(A.got)}</strong>.</p>
    ${names.length?`<p class="muted" style="font-size:11.5px;margin:0 0 6px">These item names have no row on this sheet, so their bottles cannot appear here. Add the brand in the Tally Sheet, or point an existing brand's <em>receive name</em> at the item.</p>
    <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead><tr><th>Item issued</th><th class="right" style="width:90px">Bottles</th><th style="width:86px"></th></tr></thead>
    <tbody>${names.map(k=>`<tr><td>${esc(k)}</td><td class="num"><strong>${fmt(A.lost[k])}</strong></td>
      <td class="right"><button class="btn btn-sm" title="Add this brand to Beverage Control — its category and bottle size are found for you first" onclick="closeModal();bcAddAsk(this.getAttribute('data-n'),1)" data-n="${esc(k)}" style="white-space:nowrap">＋ Add</button></td></tr>`).join('')}</tbody>
    <tfoot><tr class="lrsub"><td class="right"><strong>TOTAL</strong></td><td class="num"><strong>${fmt(lostQ)}</strong></td><td></td></tr></tfoot></table></div>`
    :`<p class="muted" style="font-size:11.5px">Every issued item has a row here, so the difference comes from a brand whose <em>receive name</em> is not set: its receipt is then matched on the brand name instead of exactly, which can pick a name up twice or miss one. Set the receive name on the Beverage Control row to make it exact.</p>`}`,
    `<button class="btn" onclick="closeModal()">Close</button><button class="btn" onclick="closeModal();location.hash='#mrdetail'">🔁 Open Bar Stock Issue</button>${names.length?`<button class="btn btn-gold" onclick="closeModal();bcAddAllAsk()">➕ Add ${fmt(names.length)} to this sheet</button>`:''}`);
}
/* ---- the Tally Sheet and Beverage Control tie, and the tie is ON THE PAGE (v2.91.0) -----------
   Client, with both heads on screen — Tally "Grand Total 5,19,108 ml" against Beverage Control
   "SALE · ml items 5,16,595 ml · pcs items 2,513 pcs": "pos sale update hobar por … tally sheet a
   tally holo cocktails sale & stright sale & sei total ml ta beverage control er sange match korte
   hobe 100% & kothai miss match hoche show korte hobe".
   THEY ALREADY TIE, to the unit: 5,16,595 + 2,513 = 5,19,108. The Tally head was adding PIECES into
   a millilitre total — beer, breezer and cigarettes are counted in pieces (invUnit), and
   computeStraightMlMap returns pieces for them (the v2.65.0 lesson, fixed on the alias pages and
   never carried to this one). Beverage Control splits them, so the two looked 2,513 apart.
   Per brand the two can only ever be the same number: barRow's `sale` IS
   getEffectiveCocktailMl + getEffectiveStraightMl, the very figures the Tally Sheet prints, and
   biRoyalData walks every tallyItem with no filter. saleMatch() proves that on the page instead of
   asking them to trust it, and names any brand where it stops being true. Nothing is computed here
   that the two pages did not already compute. */
function saleMatch(){
  const G=calcGrandTotals();
  const T={ml:0,pcs:0,cml:0,cpcs:0,sml:0,spcs:0}, B={ml:0,pcs:0};
  const rows=[]; let raw=0, nml=0, npcs=0;
  tallyItems.forEach(x=>{
    const u=tallyUnit(x);
    const c=getEffectiveCocktailMl(x,G.cmlMap), s=getEffectiveStraightMl(x,G.smlMap), tv=c+s;
    raw+=tv;
    if(u==='pcs'){ T.pcs+=tv; T.cpcs+=c; T.spcs+=s; if(tv) npcs++; }
    else         { T.ml +=tv; T.cml +=c; T.sml +=s; if(tv) nml++; }
    const bv=barRow(x).sale;                 // what the Beverage Control row prints for this brand
    B[u]+=bv;
    const d=bv-Math.round(tv);
    if(Math.abs(d)>=1) rows.push({name:x.name, cat:x.category, u, tally:Math.round(tv), bev:bv, diff:d});
  });
  rows.sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff) || String(a.name).localeCompare(String(b.name)));
  const R=v=>Math.round(v);
  const o={ ml:R(T.ml), pcs:R(T.pcs), cml:R(T.cml), cpcs:R(T.cpcs), sml:R(T.sml), spcs:R(T.spcs),
            bevMl:R(B.ml), bevPcs:R(B.pcs), grand:R(raw), nml, npcs, rows, n:rows.length };
  o.gapMl=o.bevMl-o.ml; o.gapPcs=o.bevPcs-o.pcs;
  o.ok = !o.n && !o.gapMl && !o.gapPcs;
  return o;
}
/* saleAudit() — everything that can keep the two Sale totals apart, each with the place to fix it
   (v2.92.0). Client, with the SALE column on screen: "sale cloum er sale & tally sale total match
   koro & kono gap takhle seta list dau & fixed korbar jaiga kore dau".
   FOUR things, and only four, can do it — all of them are listed, none of them are guesses:
     1. a brand in a category of its own — until v2.92.0 the Tally Sheet's sale table looped
        CATEGORIES, so such a brand was never drawn or counted there while Beverage Control kept it
        (measured: one brand with a 5,280 ml sale moved to "SINGLE MALT WHISKY" took 5,280 off this
        sheet alone; on Canteen 165 of 330 brands sat outside the twelve). It is drawn now, so this
        is no longer a gap — but an unknown category is counted in ML by invUnit(), so a breezer or
        a beer filed under one is counted in millilitres, and that IS wrong. Hence the move-them-all
        control, with a category suggested by the brand names themselves.
     2. the same brand name twice — counted twice on BOTH pages, so the pages agree and are both
        wrong. One click keeps one row.
     3. a POS name the engine cannot place — in NEITHER total. Resolve opens straight from here.
     4. a per-brand difference — impossible by construction (barRow's `sale` IS the Tally Sheet's
        own Cocktail + Straight), so it is listed loudest of all if it ever happens. */
function saleAudit(){
  const M=saleMatch(), G=calcGrandTotals();
  const saleOf=t=>Math.round(getEffectiveCocktailMl(t,G.cmlMap)+getEffectiveStraightMl(t,G.smlMap));
  const odd=[], dup=[], seen={};
  tallyItems.forEach((t,i)=>{
    const k=norm(t.name);
    if(seen[k]!=null) dup.push({name:t.name, cat:t.category||'', i, first:seen[k], sale:saleOf(t)}); else seen[k]=i;
    const c=t.category||'';
    if(CATEGORIES.indexOf(c)<0) odd.push({name:t.name, cat:c, i, sale:saleOf(t)});
  });
  // one row per unknown category, with a category suggested by the brand names themselves
  const byCat={};
  odd.forEach(o=>{ const g=byCat[o.cat]||(byCat[o.cat]={cat:o.cat, n:0, sale:0, names:[], guess:{}});
    g.n++; g.sale+=o.sale; if(g.names.length<4) g.names.push(o.name);
    let gs=''; try{ gs=(typeof rvGuessCat==='function')?(rvGuessCat(o.name)||''):''; }catch(e){}
    if(gs) g.guess[gs]=(g.guess[gs]||0)+1; });
  const oddCats=Object.keys(byCat).map(c=>{ const g=byCat[c];
    const best=Object.keys(g.guess).sort((a,b)=>g.guess[b]-g.guess[a])[0]||'';
    return {cat:g.cat, n:g.n, sale:g.sale, names:g.names, u:invUnit(c), best, wrongUnit: !!best && invUnit(best)!==invUnit(c)}; })
    .sort((a,b)=>b.n-a.n || String(a.cat).localeCompare(String(b.cat)));
  /* 5 (v2.97.0) — a brand that READS like pieces and is counted in millilitres. Since the unit
     follows the BRAND now (tallyUnit), this no longer needs a category move: one click counts
     them in pieces and their own category keeps its name. The guess comes from the brand name
     itself (rvGuessCat), so it is offered, never applied by itself. */
  const pcsLike=[];
  tallyItems.forEach(t=>{
    if(tallyUnit(t)!=='ml') return;
    let g=''; try{ g=(typeof rvGuessCat==='function')?(rvGuessCat(t.name)||''):''; }catch(e){}
    if(!g || invUnit(g)!=='pcs') return;
    pcsLike.push({name:t.name, cat:t.category||'', like:g, sale:saleOf(t)});
  });
  pcsLike.sort((a,b)=>b.sale-a.sale || String(a.name).localeCompare(String(b.name)));
  let err=[]; try{ err=errorRows().map(p=>({name:String(p.name), qty:+p.qty||0})).sort((a,b)=>b.qty-a.qty); }catch(e){}
  return {M, odd, oddCats, dup, err, pcsLike, errQty:err.reduce((a,x)=>a+x.qty,0),
          nFix:M.n+oddCats.length+dup.length+err.length+pcsLike.length};
}
function saleMatchChip(small, A){
  if(!A){ try{ A=saleAudit(); }catch(e){ return ''; } }
  const M=A.M, st=small?' style="font-size:10px"':'';
  if(!M.ml && !M.pcs) return `<span class="smchip mu"${st} title="Upload the month's POS sales first — Sales → POS Upload">no POS sale in this period yet</span>`;
  if(!M.ok){ const n=M.n||((M.gapMl?1:0)+(M.gapPcs?1:0));
    return `<button class="smchip bad"${st} onclick="saleMatchModal()" title="Click to see which brands differ, by how much, and how to put each one right">⚠ ${fmt(n)} ${M.n?('brand'+(M.n===1?'':'s')+' differ'+(M.n===1?'s':'')):('total'+(n===1?'':'s')+' differ')}</button>`; }
  if(A.nFix) return `<button class="smchip look"${st} onclick="saleMatchModal()" title="The two pages agree on every brand. ${fmt(A.nFix)} thing${A.nFix===1?' is':'s are'} still worth putting right — click to see them.">✔ agrees · ${fmt(A.nFix)} to check</button>`;
  return `<button class="smchip ok"${st} onclick="saleMatchModal()" title="Every brand's Cocktail + Straight on the Tally Sheet is the same number Beverage Control prints in its Sale column. Click to see it side by side.">✔ Beverage Control agrees</button>`;
}
function smCatOpts(sel){ return `<option value="">— move into…</option>`+CATEGORIES.map(c=>`<option ${norm(c)===norm(sel||'')?'selected':''}>${esc(c)}</option>`).join(''); }
function saleAuditBody(){
  const A=saleAudit(), M=A.M;
  const sign=v=>(v>0?'+':'')+fmt(v);
  const card=(l,v,s,cls)=>`<div class="c"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div><div class="s">${s}</div></div>`;
  const sec=(ico,title,sub,inner)=>`<div class="smsec"><div class="smsh">${ico} <strong>${title}</strong> <span class="muted">${sub}</span></div>${inner}</div>`;
  let out=`<div class="k k3">
      ${card('Tally Sheet · Sale', fmt(M.ml)+'<small>ml</small>', fmt(M.nml)+' brands counted in ml','gold')}
      ${card('Beverage Control · Sale', fmt(M.bevMl)+'<small>ml</small>', M.gapMl?('difference '+sign(M.gapMl)):'the same figure, brand by brand', M.gapMl?'am':'')}
      ${card('Pieces', fmt(M.pcs)+'<small>pcs</small>', M.gapPcs?('Beverage Control '+fmt(M.bevPcs)+' · difference '+sign(M.gapPcs)):fmt(M.npcs)+' brands · beer · breezer · cigarettes', M.gapPcs?'am':'')}
    </div>
    <div class="w" style="${M.ok?'border-color:color-mix(in srgb,var(--green) 45%,transparent);color:var(--green);background:color-mix(in srgb,var(--green) 7%,transparent)':''}">
      ${M.ok
        ? '✔ The two columns tie, brand by brand. A brand\'s Sale on Beverage Control <em>is</em> its Cocktail ml + Straight ml here — they read one engine.'
        : '⚠ '+fmt(M.n)+' brand'+(M.n===1?'':'s')+' below '+(M.n===1?'does':'do')+' not agree. Each row shows what this sheet says and what Beverage Control says.'}
      ${A.nFix?` <strong>${fmt(A.nFix)}</strong> thing${A.nFix===1?'':'s'} to put right ${A.nFix===1?'is':'are'} listed below.`:' Nothing is left to fix.'}
    </div>
    <div class="muted" style="font-size:11.5px;margin:8px 0 4px">
      <strong>Why the total is two numbers.</strong> Beer, breezer and cigarettes are counted in <strong>pieces</strong>, never in millilitres, so they cannot be added to the ml total.
      Cocktail ${fmt(M.cml)} ml${M.cpcs?' · '+fmt(M.cpcs)+' pcs':''} + Straight ${fmt(M.sml)} ml${M.spcs?' · '+fmt(M.spcs)+' pcs':''} = <strong class="gold">${fmt(M.ml)} ml</strong>${M.pcs?' · <strong class="gold">'+fmt(M.pcs)+' pcs</strong>':''}.
    </div>`;
  /* 1 — brands the two pages print differently (should never happen) */
  if(M.n) out+=sec('⚠️','Brands the two pages print differently',`${fmt(M.n)} · fix: open the brand and check its aliases`,
    `<div class="table-wrap" style="max-height:240px"><table class="tbl"><thead><tr><th>#</th><th>Brand</th><th>Category</th><th class="num">Tally Sheet</th><th class="num">Beverage Control</th><th class="num">Difference</th><th></th></tr></thead><tbody>${
      M.rows.map((r,i)=>`<tr><td class="num muted">${i+1}</td><td class="lrname"><strong>${esc(r.name)}</strong></td>
        <td><span class="pill gray">${esc(r.cat||'')}</span></td>
        <td class="num">${fmt(r.tally)}<small class="muted"> ${r.u}</small></td>
        <td class="num">${fmt(r.bev)}<small class="muted"> ${r.u}</small></td>
        <td class="num"><strong style="color:var(--red)">${sign(r.diff)}</strong></td>
        <td class="right"><button class="btn btn-sm" title="Open this brand on Beverage Control" onclick="saleMatchFind(this.getAttribute('data-n'))" data-n="${esc(r.name)}">🔎</button></td></tr>`).join('')
    }</tbody></table></div>`);
  /* 2 — categories of their own */
  if(A.oddCats.length) out+=sec('🏷️','Filed under a category of their own',
    `${fmt(A.odd.length)} brand${A.odd.length===1?'':'s'} in ${fmt(A.oddCats.length)} categor${A.oddCats.length===1?'y':'ies'} · both pages count them · fix: move them into one of the twelve`,
    `<div class="muted" style="font-size:11px;margin:2px 0 6px">A category the app does not know is counted in <strong>millilitres</strong>, so anything sold by the piece — beer, breezer, cigarettes — must be moved or its sale lands in the ml column. The suggestion is read from the brand names themselves.</div>
     <div class="table-wrap" style="max-height:260px"><table class="tbl"><thead><tr><th>Category</th><th class="num">Brands</th><th class="num">Sale</th><th>Counted in</th><th>Move them all into</th></tr></thead><tbody>${
      A.oddCats.map(g=>`<tr${g.wrongUnit?' class="row-alert"':''}><td class="lrname"><strong>${esc(g.cat||'— no category')}</strong><div class="muted" style="font-size:10.5px">${esc(g.names.join(' · '))}${g.n>g.names.length?' +'+(g.n-g.names.length)+' more':''}</div></td>
        <td class="num">${fmt(g.n)}</td><td class="num">${fmt(g.sale)}<small class="muted"> ${g.u}</small></td>
        <td>${g.wrongUnit?`<span class="pill red" title="These names look like ${esc(g.best)}, which is counted in ${invUnit(g.best)} — right now they are counted in ${g.u}">${g.u} · should be ${invUnit(g.best)}</span>`:`<span class="pill gray">${g.u}</span>`}</td>
        <td><select class="input" style="padding:3px 6px;font-size:11.5px;min-width:150px" onchange="saleFixAllCat(this.getAttribute('data-c'), this.value)" data-c="${esc(g.cat)}">${smCatOpts(g.best)}</select></td></tr>`).join('')
    }</tbody></table></div>`);
  /* 2b — counted in millilitres although the name says pieces (v2.97.0) */
  if(A.pcsLike && A.pcsLike.length) out+=sec('🍺','Counted in millilitres, but the name says pieces',
    `${fmt(A.pcsLike.length)} brand${A.pcsLike.length===1?'':'s'} · fix: count them in pieces — their category keeps its name`,
    `<div class="muted" style="font-size:11px;margin:2px 0 6px">A beer, a breezer, a can or a cigarette is sold by the PIECE. Counted in ml it is given a bottle size, so its stock reads in millilitres and its Consumption and Variance are a bottle's worth of nonsense — <em>measured on this very data: 10 cans + 6 received − 4 left came out as 9,000 ml consumed instead of 12 pieces.</em> The unit belongs to the brand now, so one click is enough.</div>
     <div class="table-wrap" style="max-height:240px"><table class="tbl"><thead><tr><th>Brand</th><th>Category</th><th class="num">Sale</th><th>Looks like</th><th class="right"><button class="btn btn-sm btn-gold" onclick="saleFixUnitAll()" title="Count every brand on this list in pieces">🍺 All ${fmt(A.pcsLike.length)} in pieces</button></th></tr></thead><tbody>${
      A.pcsLike.slice(0,40).map(x=>`<tr class="row-alert"><td class="lrname"><strong>${esc(x.name)}</strong></td>
        <td><span class="pill gray">${esc(x.cat||'— no category')}</span></td>
        <td class="num">${fmt(x.sale)}<small class="muted"> ml</small></td>
        <td><span class="pill am" title="Read from the brand name itself">${esc(x.like)}</span></td>
        <td class="right"><button class="btn btn-sm" onclick="saleFixUnit(this.getAttribute('data-n'))" data-n="${esc(x.name)}">🍺 Pieces</button></td></tr>`).join('')
    }</tbody></table>${A.pcsLike.length>40?`<div class="muted" style="font-size:11px;padding:4px 2px">${fmt(A.pcsLike.length-40)} more — the button above takes them all.</div>`:''}</div>`);
  /* 3 — the same brand twice */
  if(A.dup.length) out+=sec('🧬','The same brand twice',
    `${fmt(A.dup.length)} · counted twice on BOTH pages · fix: keep one row`,
    `<div class="table-wrap" style="max-height:220px"><table class="tbl"><thead><tr><th>Brand</th><th>Category</th><th class="num">Sale</th><th></th></tr></thead><tbody>${
      A.dup.map(d=>`<tr class="row-alert"><td class="lrname"><strong>${esc(d.name)}</strong></td><td><span class="pill gray">${esc(d.cat)}</span></td>
        <td class="num">${fmt(d.sale)}</td>
        <td class="right"><button class="btn btn-sm" onclick="saleFixDup(this.getAttribute('data-n'))" data-n="${esc(d.name)}">🗑 Keep one</button></td></tr>`).join('')
    }</tbody></table></div>`);
  /* 4 — the Error Queue: the one thing missing from BOTH totals */
  if(A.err.length) out+=sec('🧭','POS sales the engine could not place',
    `${fmt(A.err.length)} name${A.err.length===1?'':'s'} · qty ${fmt(A.errQty)} · in NEITHER total · fix: Resolve each one`,
    `<div class="table-wrap" style="max-height:240px"><table class="tbl"><thead><tr><th>#</th><th>POS name</th><th class="num">Qty sold</th><th></th></tr></thead><tbody>${
      A.err.slice(0,40).map((e,i)=>`<tr class="row-alert"><td class="num muted">${i+1}</td><td class="lrname"><strong>${esc(e.name)}</strong></td><td class="num">${fmt(e.qty)}</td>
        <td class="right"><button class="btn btn-gold btn-sm" onclick="saleFixErr(this.getAttribute('data-n'))" data-n="${esc(e.name)}">Resolve</button></td></tr>`).join('')
    }</tbody></table>${A.err.length>40?`<div class="muted center" style="font-size:11px;padding:6px">+ ${fmt(A.err.length-40)} more — the Error Queue page lists them all</div>`:''}</div>`);
  out+=`<div class="muted" style="font-size:10.5px;margin-top:8px">Both figures come from the POS sheet through your aliases and cocktail recipes. Clear the Error Queue and both totals grow together — a name resolved there reaches this sheet and Beverage Control in the same moment.</div>`;
  return out;
}
function saleMatchModal(){
  modal('⚖️ Sale match · Tally Sheet ⇄ Beverage Control', `<div class="bevxl" id="smBody">${saleAuditBody()}</div>`,
    `<button class="btn" onclick="closeModal()">Close</button><button class="btn" onclick="closeModal();location.hash='#errors'">🧭 Error Queue</button><button class="btn btn-gold" onclick="closeModal();location.hash='#barinv'">🍾 Open Beverage Control</button>`);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
}
/* repaint IN PLACE — modal() again would stack a second copy (v2.40.0) */
function smRepaint(){ const b=document.getElementById('smBody'); if(b) b.innerHTML=saleAuditBody(); }
function saleFixCat(name, cat){
  if(!cat) return;
  const t=tallyItems.find(x=>norm(x.name)===norm(name)); if(!t) return;
  const old=t.category||''; if(cat===old) return;
  t.category=cat; bsv('tally',tallyItems);
  if(typeof rebuildIndexes==='function') rebuildIndexes();
  invalidateCalcCache(); toast('Category changed',`${name} · ${old||'(blank)'} → ${cat}`,'ok'); smRepaint();
}
function saleFixAllCat(from, cat){
  if(!cat) return;
  const hit=tallyItems.filter(t=>(t.category||'')===from);
  if(!hit.length) return;
  confirmAsk(`Move <strong>${fmt(hit.length)}</strong> brand${hit.length===1?'':'s'} out of <strong>${esc(from||'— no category')}</strong> and into <strong>${esc(cat)}</strong>?<br><span class="muted" style="font-size:12px">Only the category changes — their sale, stock and aliases stay exactly as they are. A move between ml and pieces does change how the stock pages count them, which is the point of it.</span>`,
    ()=>{ hit.forEach(t=>t.category=cat); bsv('tally',tallyItems);
      if(typeof rebuildIndexes==='function') rebuildIndexes();
      invalidateCalcCache(); toast('Moved',`${fmt(hit.length)} brand${hit.length===1?'':'s'} → ${cat}`,'ok'); smRepaint(); },
    {title:'Move a whole category', ok:'Move them'});
}
function saleFixDup(name){
  const k=norm(name), ix=[]; tallyItems.forEach((t,i)=>{ if(norm(t.name)===k) ix.push(i); });
  if(ix.length<2){ toast('Nothing to do', name+' is on the list once', 'ok'); smRepaint(); return; }
  confirmAsk(`<strong>${esc(name)}</strong> is on the brand list <strong>${ix.length}</strong> times, so its sale is counted ${ix.length} times on the Tally Sheet <em>and</em> on Beverage Control. Keep one row and drop the other ${ix.length-1}?<br><span class="muted" style="font-size:12px">Its aliases, stock figures and rate are untouched — they live under the name, not the row.</span>`,
    ()=>{ for(let j=ix.length-1;j>=1;j--) tallyItems.splice(ix[j],1);
      bsv('tally',tallyItems); if(typeof rebuildIndexes==='function') rebuildIndexes();
      invalidateCalcCache(); toast('Duplicate removed',`${name} · ${ix.length-1} extra row${ix.length===2?'':'s'} dropped`,'ok'); smRepaint(); },
    {title:'The same brand twice', ok:'Keep one'});
}
/* One brand, or every brand on the list, counted in pieces from now on (v2.97.0). setBrandUnit is
   the only writer; this saves ONCE for the whole list. */
function saleFixUnit(name){
  const t=tallyItems.find(x=>norm(x.name)===norm(name)); if(!t) return;
  const r=setBrandUnit(t,'pcs');
  if(r==='locked'){ toast('Its category decides this one', t.category+' is counted in pieces already','err'); return; }
  bsv('tally',tallyItems); if(typeof rebuildIndexes==='function') rebuildIndexes();
  invalidateCalcCache(); toast('Counted in pieces', t.name+' — Tally Sheet, Beverage Control and the alias pages all follow','ok');
  smRepaint();
}
function saleFixUnitAll(){
  let L=[]; try{ L=saleAudit().pcsLike||[]; }catch(e){}
  if(!L.length){ smRepaint(); return; }
  confirmAsk(`Count <strong>${fmt(L.length)}</strong> brand${L.length===1?'':'s'} in <strong>pieces</strong> instead of millilitres?<br>
    <span class="muted" style="font-size:12px">${esc(L.slice(0,6).map(x=>x.name).join(' · '))}${L.length>6?' +'+(L.length-6)+' more':''}.
    Their categories keep their names — only the way they are counted changes: one sale is one bottle, can or packet, and their Opening and Closing on Beverage Control become pieces instead of bottle.loose.</span>`,
    ()=>{ let k=0; L.forEach(x=>{ const t=tallyItems.find(y=>norm(y.name)===norm(x.name)); if(t && setBrandUnit(t,'pcs')==='pcs') k++; });
      bsv('tally',tallyItems); if(typeof rebuildIndexes==='function') rebuildIndexes();
      invalidateCalcCache(); toast('Counted in pieces', fmt(k)+' brand'+(k===1?'':'s')+' moved to pieces','ok'); smRepaint(); },
    {title:'Counted in pieces', ok:'🍺 Count them in pieces'});
}
function saleFixErr(name){
  closeModal(); location.hash='#errors'; route();
  setTimeout(()=>{ const L=window._errList||[]; const i=L.findIndex(x=>norm(x.name)===norm(name));
    if(i>=0) openResolve(i); else toast('Already resolved', name, 'ok'); }, 60);
}
function saleMatchFind(name){ closeModal(); biFind=''; iq.bi=String(name||''); biCat=''; location.hash='#barinv'; route(); }
function biRoyalData(){
  /* tot.hand = what is ON THE SHELF right now (v2.85.0): a brand whose Closing has been counted
     counts at its closing, one whose Closing is still empty counts at its OPENING — nothing has
     been counted off it yet. At the start of a month every Closing is empty (v2.83.0), and the
     old "stock value" read tot.close, so a full bar showed ₹0. tot.close is untouched: every
     line labelled Closing still means the closing. */
  const d={rows:[],byCatSale:{},byCatCons:{},tot:{open:0,rec:0,close:0,cons:0,sale:0,varv:0,hand:0},plus:0,minus:0,nCounted:0,nAtOpen:0,
    // quantities behind the ₹ (v2.43.0, display only): ml-unit items in ml (kegs in ml too), pcs-unit items in pcs
    qty:{ml:{open:0,rec:0,close:0,cons:0,sale:0,varv:0}, pcs:{open:0,rec:0,close:0,cons:0,sale:0,varv:0},
      // the plain column sums the Excel's TOTAL row shows (D287 = Σ OPENING BAL as typed — bottle.loose, pcs and keg ml
      // mixed; E287 = Σ receipt bottles; F287 = Σ CLOSING BAL) — the figure the client compares with (v2.43.1)
      raw:{open:0,rec:0,close:0}}, byCatQty:{}};
  tallyItems.forEach(t=>{ const R=barRow(t);
    if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
    const A=biAmt(t,R); d.rows.push({name:t.name,cat:t.category,A,cons:R.cons,varv:R.varv,u:R.u});
    d.byCatSale[t.category]=(d.byCatSale[t.category]||0)+A.sale;
    d.byCatCons[t.category]=(d.byCatCons[t.category]||0)+A.cons;
    d.tot.open+=A.open; d.tot.rec+=A.rec; d.tot.close+=A.close; d.tot.cons+=A.cons; d.tot.sale+=A.sale; d.tot.varv+=A.varv;
    const _counted=!(R.iv.closeBL==null||R.iv.closeBL==='');
    d.tot.hand+=_counted?A.close:A.open; if(_counted) d.nCounted++; else if(!(R.iv.openBL==null||R.iv.openBL==='')) d.nAtOpen++;
    if(A.varv>0) d.plus+=A.varv; else d.minus+=-A.varv;
    let q; if(R.u==='pcs'){ q=d.qty.pcs; q.open+=fnum(R.iv.openBL); q.rec+=R.recBtl; q.close+=fnum(R.iv.closeBL); }
    else { q=d.qty.ml; const sl=sizeOf(t.name)||0; q.open+=toLitres(fnum(R.iv.openBL),sl)*1000; q.rec+=R.recBtl*sl*1000; q.close+=toLitres(fnum(R.iv.closeBL),sl)*1000; }
    q.cons+=R.cons; q.sale+=R.sale; q.varv+=R.varv;
    d.qty.raw.open+=fnum(R.iv.openBL); d.qty.raw.rec+=R.recBtl; d.qty.raw.close+=fnum(R.iv.closeBL);
    // per category, in that category's unit (a category is all-ml or all-pcs): opening · received · closing · consumption · sale · variance (v2.43.2)
    /* v2.97.0: keyed by CATEGORY + the unit it is counted in — one category can hold both now,
       and adding pieces into a millilitre total is the one mistake this ledger must never make. */
    const _ck=t.category+' '+R.u;
    const cq=d.byCatQty[_ck]||(d.byCatQty[_ck]={cat:t.category,u:R.u,ml:0,pcs:0,open:0,rec:0,close:0,cons:0,sale:0,varv:0,rs:0});
    if(R.u==='pcs'){ const o=fnum(R.iv.openBL); cq.pcs+=o; cq.open+=o; cq.rec+=R.recBtl; cq.close+=fnum(R.iv.closeBL); }
    else { const sl=sizeOf(t.name)||0, o=toLitres(fnum(R.iv.openBL),sl)*1000; cq.ml+=o; cq.open+=o; cq.rec+=R.recBtl*sl*1000; cq.close+=toLitres(fnum(R.iv.closeBL),sl)*1000; }
    cq.cons+=R.cons; cq.sale+=R.sale; cq.varv+=R.varv; cq.rs+=A.sale;
  });
  return d;
}
function setBarLook(v){ pref.barLook=v; bsv('pref',pref); route(); }
/* Search & Add results — built on their own so typing can refresh ONLY this box.
   No route(), so the input element (and the whole page) never re-renders while you type. */
function biFindInner(){
  const findQ=(biFind||'').trim(); if(!findQ) return '';
  const matches=tallyItems.filter(t=>norm(t.name).includes(norm(findQ))||norm(t.category).includes(norm(findQ)));
  const show=matches.slice(0,15);
  return show.length
    ? `<div class="card-body" style="padding:0;border-top:1px solid var(--border)">
        <div class="table-wrap bizoom" style="max-height:460px;overflow:auto"><table class="tbl">
        <thead><tr><th>Item</th><th class="right">Size</th><th class="right">Landing ₹</th><th class="right">Opening</th><th class="right">Receipt</th><th class="right">Closing</th><th class="right">Consumption</th><th class="right">Sale</th><th class="right" title="Sale − Consumption · + green = sold more than the stock that moved · − red = stock gone with no sale">Variance</th><th class="right" title="variance qty in bottles × Landing ₹">Variance ₹</th></tr></thead>
        <tbody>${show.map(t=>biRowHtml(t)).join('')}</tbody></table></div>
        ${matches.length>show.length?`<div class="muted center" style="font-size:12px;padding:8px">+ ${matches.length-show.length} more</div>`:''}</div>`
    : `<div class="card-body" style="padding:0;border-top:1px solid var(--border)">
        <div class="center muted" style="padding:24px;font-size:16px">"<strong>${esc(findQ)}</strong>" — not found</div></div>`;
}
function biFindType(v){ biFind=v; const r=$('#biFindResults'); if(r) r.innerHTML=biFindInner(); else routeQuiet(); }
/* ============================================================
   OPENING & CLOSING FROM THEIR OWN EXCEL BAR SHEET (v2.78.0)
   The client keeps the month in the Liquor Inventory workbook's "<from>-<to>"
   sheet — col B brand · C size · D OPENING BAL · E RECEIPT · F CLOSING BAL.
   This reads that sheet (any workbook, any sheet: it is found by its OPENING
   and CLOSING headings), matches every brand to theirs, SHOWS what would
   change, and only then writes openBL / closeBL. Receipt stays the Bar Stock
   Issue's own figure (v2.71.0) and no rate, sale or issue is touched.
   ============================================================ */
var bevXl=null;                       // {sheet, file, rows, opt:{add,clear}}
function bevXlNum(v){ if(v==null||v==='') return null; if(typeof v==='number') return isFinite(v)?v:null;
  const n=+String(v).replace(/[, ]/g,''); return isFinite(n)?n:null; }
function bevXlTxt(v){ return v==null?'':String(v).replace(/[ \t\r\n]+/g,' ').trim(); }

/* EVERY sheet that could be a bar-inventory sheet, best first. A workbook holds more than one
   (their Liquor-Room sheet also says OPENING/CLOSING, and old months sit in the same file), so
   the best guess is scored and the person can still switch sheets in the preview. */
function bevXlDates(nm){ const out=[]; const re=/(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4})/g; let m;
  while((m=re.exec(String(nm||'')))){ const d=new Date(+m[3], +m[2]-1, +m[1]); if(!isNaN(+d)) out.push(+d); }
  return out; }
function bevXlCands(wb){
  const out=[];
  for(let si=0; si<wb.SheetNames.length; si++){
    let grid; try{ grid=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[si]],{header:1,defval:null}); }catch(e){ continue; }
    for(let h=0; h<Math.min(grid.length,15); h++){
      const row=(grid[h]||[]).map(x=>norm(x));
      const o=row.findIndex(x=>/^OPENING/.test(x)), cl=row.findIndex(x=>/^CLOSING/.test(x));
      if(o<0||cl<0) continue;
      const z=row.findIndex(x=>/^SIZE/.test(x)), rec=row.findIndex(x=>/^RECEIPT|^RECEIVED/.test(x));
      /* THE BRAND COLUMN. An explicit name heading wins, because the app's OWN export reads
         Item | Category | Unit | Opening | … — there o-1 is the UNIT column, and the old rule
         below read "ml" as the name of every one of its 345 brands, so the app could not read
         back a sheet it had just written. Their hand-made workbook carries no such heading,
         so that rule stays as the fallback and nothing about reading it changes. */
      const nm=row.findIndex(x=>/^(ITEM|ITEMS|ITEM NAME|BRAND|BRANDS|BRAND NAME|NAME|PARTICULAR|PARTICULARS|PRODUCT|PRODUCTS|DESCRIPTION)$/.test(x));
      const b=(nm>=0?nm:(z>0?z-1:o-1)); if(b<0) continue;
      /* the column that says "this row is a real brand, not a group heading": the one left of
         the brand in their workbook, and CATEGORY when the brand is the first column — without
         it every brand whose opening and closing are blank would be read as a heading and lost. */
      const cat=row.findIndex(x=>/^(CATEGORY|GROUP)/.test(x)), un=row.findIndex(x=>/^UNIT/.test(x));
      const zc=(z>=0?z:(un!==b?un:-1));
      const ac=(b>0?b-1:((cat>=0&&cat!==b)?cat:-1));
      /* a BAR sheet is the one with the whole formula on it — the Liquor Room has no variance */
      let sc=0;
      if(row.some(x=>/^VARIANCE/.test(x))) sc+=3;
      if(row.some(x=>/^CONSUMPTION/.test(x))) sc+=2;
      if(/^OPENING BAL/.test(row[o])) sc+=2;
      if(/^CLOSING BAL/.test(row[cl])) sc+=1;
      if(z>=0) sc+=1;
      const F={sheet:wb.SheetNames[si], grid:grid, h:h, c:{b:b, z:zc, o:o, cl:cl, rec:rec, a:ac}};
      const rows=bevXlRows(F);
      F.score=sc; F.n=rows.length; F.figs=rows.filter(r=>r.o!=null||r.cl!=null).length;
      /* their workbook keeps OLD months as sheets as well — the one whose NAME carries a date
         inside the period set on this page is the month they mean (v2.78.0) */
      const ds=bevXlDates(F.sheet), pf=Date.parse(period.from), pt=Date.parse(period.to), day=864e5;
      F.newest=ds.length?Math.max.apply(null,ds):0;
      F.inPeriod=(isFinite(pf)&&isFinite(pt))?ds.some(t=>t>=pf-3*day&&t<=pt+3*day):false;
      out.push(F); break;                                      // one header row per sheet is enough
    } }
  return out.sort((x,y)=>y.score-x.score || (y.inPeriod?1:0)-(x.inPeriod?1:0) || y.newest-x.newest || y.figs-x.figs || y.n-x.n);
}
function bevXlFind(wb){ const c=bevXlCands(wb); return c.length?c[0]:null; }
function bevXlSheet(i){
  if(!bevXl||!bevXl.cands||!bevXl.cands[i]) return;
  const F=bevXl.cands[i];
  bevXl.pick=+i; bevXl.sheet=F.sheet; bevXl.rows=bevXlResolve(bevXlRows(F));
  bevXlModal();
}
/* brand rows, with the group heading they sit under */
function bevXlRows(F){
  const g=F.grid, c=F.c, out=[]; let grp='';
  for(let i=F.h+1; i<g.length; i++){
    const r=g[i]||[]; const b=bevXlTxt(r[c.b]); if(!b) continue;
    if(/^(GRAND )?TOTAL/i.test(b)) continue;
    const zt=c.z>=0?bevXlTxt(r[c.z]):'', at=c.a>=0?bevXlTxt(r[c.a]):'';
    const o=bevXlNum(r[c.o]), cl=bevXlNum(r[c.cl]), rec=c.rec>=0?bevXlNum(r[c.rec]):null;
    if(!zt && !at && o==null && cl==null && !rec){ grp=b.toUpperCase(); continue; }   // a group heading
    out.push({b:b.toUpperCase(), grp:grp, z:zt, o:o, cl:cl, rec:rec, row:i+1});
  }
  return out;
}
/* each sheet brand → one of theirs (exact name, else a SURE smart match, else new) */
function bevXlResolve(rows){
  const list=tallyItems.map(t=>({item:t.name, group:t.category})); const seen={};
  rows.forEach(r=>{
    const ex=getTallyItem(r.b);
    if(ex){ r.t=ex.name; r.kind='exact'; }
    else { let m=null; try{ m=bevcoMatch(r.b,{list:list}); }catch(e){}
      if(m && m.name && m.sure){ r.t=m.name; r.kind='near'; }
      else { r.t=''; r.kind='new'; r.alt=(m&&m.name)||''; } }
    if(r.t){ const k=norm(r.t); if(seen[k]) r.dupOf=seen[k]; else seen[k]=r.b; }
    const iv=r.t?invGet(r.t):{};
    r.wasO=(iv.openBL==null?'':iv.openBL); r.wasC=(iv.closeBL==null?'':iv.closeBL);
  });
  return bevXlMark(rows, (bevXl&&bevXl.opt)||{});
}
/* WHICH of the sheet's two columns is taken. Unticking one makes the sheet look as though that
   column were blank all the way down, so the "clear" box then EMPTIES it — the two options compose
   instead of fighting, and the client's "sudhu closing bosbe, opening sob fanka" (2026-12-23) is
   one tick plus that box. Left ticked, nothing about this import changes. */
function bevXlMark(rows, opt){
  /* clToOpen: the sheet's CLOSING column becomes my OPENING — "column F er je closing ja ache tai
     opening hobe" (client, 2026-12-23). A new month starts from what was counted, so the sheet's own
     Opening column is ignored and the closing column is left empty for this month's count. */
  const toOpen=!!opt.clToOpen;
  const tO=(toOpen?false:(opt.takeO!==false)), tC=(opt.takeC!==false);
  rows.forEach(r=>{
    const o=(toOpen?(tC?r.cl:null):(tO?r.o:null)), cl=(toOpen?null:(tC?r.cl:null));
    r.useO=o; r.useC=cl;                           // what will actually be written
    r.dO=(o!=null && String(r.wasO)!==String(o));
    r.dC=(cl!=null && String(r.wasC)!==String(cl));
    r.clrO=(o==null && String(r.wasO)!=='');       // the sheet leaves it blank, the app holds one
    r.clrC=(cl==null && String(r.wasC)!=='');
  });
  return rows;
}
function bevXlStats(){ const R=(bevXl&&bevXl.rows)||[]; const n=f=>R.filter(f).length;
  return { n:R.length, exact:n(r=>r.kind==='exact'), near:n(r=>r.kind==='near'), neu:n(r=>r.kind==='new'),
    dO:n(r=>r.dO), dC:n(r=>r.dC), clrO:n(r=>r.clrO), clrC:n(r=>r.clrC), dup:n(r=>r.dupOf),
    hasO:n(r=>r.o!=null), hasC:n(r=>r.cl!=null),
    sumO:R.reduce((s,r)=>s+(r.o||0),0), sumC:R.reduce((s,r)=>s+(r.cl||0),0) }; }

function bevXlUpload(inp){
  const f=inp.files&&inp.files[0]; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page (xlsx.full.min.js)','err'); inp.value=''; return; }
  const rd=new FileReader();
  rd.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    const cands=bevXlCands(wb), F=cands[0];
    if(!F){ toast('Could not read it','No sheet in that file has an OPENING and a CLOSING column','err'); inp.value=''; return; }
    const rows=bevXlResolve(bevXlRows(F));
    if(!rows.length){ toast('Nothing on that sheet','"'+F.sheet+'" has the headings but no brand rows','err'); inp.value=''; return; }
    bevXl={sheet:F.sheet, file:f.name, cands:cands, pick:0, rows:rows, opt:{add:true, clear:false, takeO:true, takeC:true}};
    bevXlMark(bevXl.rows, bevXl.opt);        // resolve ran before bevXl existed, so mark against THIS import's choice
    bevXlModal();
  }catch(err){ toast('Could not read it', err.message,'err'); } inp.value=''; };
  rd.readAsArrayBuffer(f);
}
function bevXlOpt(k,v){ if(!bevXl) return; bevXl.opt[k]=!!v; bevXlMark(bevXl.rows, bevXl.opt); bevXlModal(); }
function bevXlCancel(){ bevXl=null; closeModal(); }

function bevXlModal(){
  if(!bevXl) return;
  const S=bevXlStats(), O=bevXl.opt;
  const changed=bevXl.rows.filter(r=>r.dO||r.dC||r.kind==='new'||r.dupOf||(O.clear&&(r.clrO||r.clrC)));
  const cap=changed.slice(0,400);
  const cell=(was,now,on)=>!on?`<td class="num muted">${was===''?'—':esc(String(was))}</td>`
    :`<td class="num">${was===''?'<span class="muted">—</span>':'<s class="muted">'+esc(String(was))+'</s>'} <strong class="gold">${now===''?'cleared':esc(String(now))}</strong></td>`;
  const body=`
    <div class="bevxl">
      ${(bevXl.cands&&bevXl.cands.length>1)?`<div class="sh"><span>Sheet</span>
        <select class="input" onchange="bevXlSheet(this.value)">${bevXl.cands.map((f,i)=>`<option value="${i}" ${i===bevXl.pick?'selected':''}>${esc(f.sheet.trim()||'(unnamed)')} — ${fmt(f.n)} rows · ${fmt(f.figs)} with figures${f.inPeriod?' · this period':''}</option>`).join('')}</select>
        <span class="muted">${fmt(bevXl.cands.length)} sheets in that file carry an opening and a closing — this is the one that looks like the bar sheet.</span></div>`:''}
      <div class="h">Read <strong class="gold">${esc(bevXl.file)}</strong> · sheet <strong class="gold">${esc(bevXl.sheet)}</strong>
        — <strong>${fmt(S.n)}</strong> brand rows, <strong>${fmt(S.hasO)}</strong> with an opening and <strong>${fmt(S.hasC)}</strong> with a closing.</div>
      <div class="k">
        <div class="c"><div class="l">Found in my sheet</div><div class="v">${fmt(S.exact+S.near)}</div><div class="s">${fmt(S.exact)} by name${S.near?' · '+fmt(S.near)+' matched':''}</div></div>
        <div class="c"><div class="l">Not in my sheet yet</div><div class="v ${S.neu?'am':''}">${fmt(S.neu)}</div><div class="s">${O.add?'will be added':'will be skipped'}</div></div>
        <div class="c"><div class="l">Openings to set</div><div class="v">${fmt(S.dO)}</div><div class="s">of ${fmt(O.clToOpen?S.hasC:S.hasO)} ${O.clToOpen?'<span class="gold">closings</span>':'openings'} on the sheet</div></div>
        <div class="c"><div class="l">Closings to set</div><div class="v">${fmt(S.dC)}</div><div class="s">of ${fmt(S.hasC)} on the sheet</div></div>
      </div>
      <label class="o" style="border-color:var(--gold)"><input type="checkbox" ${O.clToOpen?'checked':''} onchange="bevXlOpt('clToOpen',this.checked)">
        <span>Start a new month: the sheet's <strong>Closing</strong> becomes my <strong>Opening</strong>
        <span class="muted">— ${fmt(S.hasC)} figure${S.hasC===1?'':'s'} move across, the sheet's own Opening column is ignored, and my Closing column is left empty for this month's count</span></span></label>
      ${O.clToOpen?'':`<div class="o" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center"><span>Take from the sheet:</span>
        <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" ${O.takeO!==false?'checked':''} onchange="bevXlOpt('takeO',this.checked)"> <strong>Opening</strong></label>
        <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" ${O.takeC!==false?'checked':''} onchange="bevXlOpt('takeC',this.checked)"> <strong>Closing</strong></label>
        <span class="muted">${(O.takeO===false||O.takeC===false)?`the ${O.takeO===false?'Opening':'Closing'} column is left out, so the sheet counts as blank there`:'both columns, as the sheet has them'}</span></div>`}
      ${(O.takeO===false&&O.clear&&S.clrO)||(O.takeC===false&&O.clear&&S.clrC)?`<div class="w" style="border-color:var(--red)">⚠ With <strong>clear</strong> on and that column left out, ${O.takeO===false&&S.clrO?`<strong>${fmt(S.clrO)}</strong> opening${S.clrO===1?'':'s'}`:''}${(O.takeO===false&&S.clrO&&O.takeC===false&&S.clrC)?' and ':''}${O.takeC===false&&S.clrC?`<strong>${fmt(S.clrC)}</strong> closing${S.clrC===1?'':'s'}`:''} will be <strong>emptied</strong>. Consumption then reads whatever is left, so expect it to look odd until the other column is typed.</div>`:''}
      <label class="o"><input type="checkbox" ${O.add?'checked':''} onchange="bevXlOpt('add',this.checked)">
        Add the <strong>${fmt(S.neu)}</strong> brand${S.neu===1?'':'s'} that are on the sheet but not in my Beverage Control yet
        <span class="muted">— they also go to the Item Master and the Liquor Room</span></label>
      <label class="o"><input type="checkbox" ${O.clear?'checked':''} onchange="bevXlOpt('clear',this.checked)">
        Also <strong>clear</strong> the ${fmt(S.clrO+S.clrC)} figure${S.clrO+S.clrC===1?'':'s'} my sheet holds where the Excel is blank
        <span class="muted">— off by default, so nothing you typed is lost</span></label>
      ${S.dup?`<div class="w">⚠ ${fmt(S.dup)} row${S.dup===1?'':'s'} on the Excel point at a brand another row already took — those are listed and will be skipped.</div>`:''}
      <div class="table-wrap" style="max-height:320px">
        <table class="tbl"><thead><tr><th>#</th><th>On the Excel</th><th>My brand</th><th class="num">Opening</th><th class="num">Closing</th></tr></thead><tbody>
        ${cap.map((r,i)=>`<tr${r.dupOf?' class="rvdup"':''}>
            <td class="num muted">${i+1}</td>
            <td>${esc(r.b)}<div class="muted" style="font-size:9.5px">${esc(r.grp||'')}${r.z?' · '+esc(r.z):''}</div></td>
            <td>${r.dupOf?`<span class="pill red">already taken by ${esc(r.dupOf)}</span>`
                 :r.kind==='exact'?esc(r.t)
                 :r.kind==='near'?`${esc(r.t)} <span class="pill amber">matched</span>`
                 :`<span class="pill ${O.add?'green':'red'}">${O.add?'＋ new':'skipped'}</span> ${esc(r.b)}`}</td>
            ${r.dupOf?'<td class="num muted">—</td><td class="num muted">—</td>'
              :cell(r.wasO, r.useO==null?'':r.useO, r.dO||(O.clear&&r.clrO))+cell(r.wasC, r.useC==null?'':r.useC, r.dC||(O.clear&&r.clrC))}
          </tr>`).join('')||`<tr><td colspan="5" class="center muted" style="padding:14px">Everything on that sheet already matches — nothing to change.</td></tr>`}
        </tbody></table></div>
      ${changed.length>cap.length?`<div class="muted" style="font-size:10.5px;margin-top:5px">… and ${fmt(changed.length-cap.length)} more rows, all of them included when you apply.</div>`:''}
      <div class="muted" style="font-size:10.5px;margin-top:6px">Receipt is not read from the Excel — on this page it is always what the Bar Stock Issue holds for the period.</div>
    </div>`;
  const foot=`<button class="btn" onclick="bevXlCancel()">Cancel</button>
    <button class="btn btn-gold" onclick="bevXlApply()">✅ Put ${fmt(S.dO+S.dC)} figure${S.dO+S.dC===1?'':'s'} in${O.add&&S.neu?' · add '+fmt(S.neu)+' brands':''}</button>`;
  closeModal(); modal('📥 Opening &amp; Closing from my Excel', body, foot);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
}

function bevXlApply(){
  if(!bevXl) return;
  const R=bevXl.rows, O=bevXl.opt;
  let D0=null; try{ D0=biRoyalData(); }catch(e){}
  const made=[]; let setO=0,setC=0,clO=0,clC=0,skipped=0;
  const st=activeInv();
  R.forEach(r=>{
    if(r.dupOf){ skipped++; return; }
    if(!r.t){ if(!O.add){ skipped++; return; }
      const res=newItemEverywhere(r.b, r.grp||'', catFindFor(r.b, r.grp||'')); if(res) made.push(res); r.t=r.b; }
    const k=norm(r.t); const iv=st[k]||(st[k]={});
    if(r.useO!=null){ if(r.dO){ iv.openBL=r.useO; setO++; } }
    else if(O.clear && r.clrO){ iv.openBL=''; clO++; }
    if(r.useC!=null){ if(r.dC){ iv.closeBL=r.useC; setC++; } }
    else if(O.clear && r.clrC){ iv.closeBL=''; clC++; }
  });
  if(made.length) newItemCommit(made);
  activeInvSave();
  try{ invalidateCalcCache(); }catch(e){}
  const S={sheet:bevXl.sheet, file:bevXl.file, setO:setO, setC:setC, clO:clO, clC:clC,
           made:made.filter(x=>x&&x.madeBrand).length, items:made.filter(x=>x&&x.madeRaw).length, skipped:skipped, D0:D0};
  bevXl=null; closeModal(); route();
  bevXlResult(S);
}

/* what the money did — the client's "koto ta amount + holo, na − holo" */
function bevXlResult(S){
  let D=null; try{ D=biRoyalData(); }catch(e){}
  const money=v=>(v<0?'− ₹ ':'₹ ')+fmt(Math.abs(Math.round(v||0)));
  const sign=v=>v>0?'up':(v<0?'dn':'');
  const movedQ=(D&&D.qty)?{ml:(D.qty.ml.close-D.qty.ml.open), pcs:(D.qty.pcs.close-D.qty.pcs.open)}:{ml:0,pcs:0};
  const moved=D?(D.tot.close-D.tot.open):0;
  const before=S.D0?(S.D0.tot.close-S.D0.tot.open):null;
  const line=(l,v,cls,sub)=>`<div class="c"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div>${sub?`<div class="s">${sub}</div>`:''}</div>`;
  const body=`<div class="bevxl">
    <div class="h">Taken from <strong class="gold">${esc(S.file)}</strong> · sheet <strong class="gold">${esc(S.sheet)}</strong> —
      <strong>${fmt(S.setO)}</strong> opening${S.setO===1?'':'s'} and <strong>${fmt(S.setC)}</strong> closing${S.setC===1?'':'s'} put in${S.made?`, <strong>${fmt(S.made)}</strong> new brand${S.made===1?'':'s'} added`:''}${S.clO+S.clC?`, ${fmt(S.clO+S.clC)} cleared`:''}${S.skipped?`, ${fmt(S.skipped)} skipped`:''}.</div>
    <div class="k k3">
      ${line('Opening stock', money(D?D.tot.open:0), '', D?fmt(Math.round(D.qty.ml.open))+' ml · '+fmt(D.qty.pcs.open)+' pcs':'')}
      ${line('Closing stock', money(D?D.tot.close:0), 'gold', D?fmt(Math.round(D.qty.ml.close))+' ml · '+fmt(D.qty.pcs.close)+' pcs':'')}
      ${line('Closing − Opening', (moved>0?'+ ':'')+money(moved), sign(moved), fmt(Math.round(movedQ.ml))+' ml · '+fmt(movedQ.pcs)+' pcs')}
    </div>
    <div class="k k3" style="margin-top:6px">
      ${line('Receipt (Bar Stock Issue)', money(D?D.tot.rec:0), '', 'the period on this page')}
      ${line('Consumption', money(D?D.tot.cons:0), '', 'opening + receipt − closing')}
      ${line('Variance', (D&&D.tot.varv>0?'+ ':'')+money(D?D.tot.varv:0), sign(D?D.tot.varv:0), (D&&D.tot.sale>0)?'sale − consumption':'no POS sale in this period yet')}
    </div>
    <div class="n">${moved>=0
      ? `Stock value went <strong class="up">UP by ${money(moved)}</strong> over the month — the closing is worth more than the opening.`
      : `Stock value went <strong class="dn">DOWN by ${money(moved)}</strong> over the month — the closing is worth less than the opening.`}
      ${before!=null&&Math.round(before)!==Math.round(moved)?` Before this import it read ${(before>0?'+ ':'')+money(before)}.`:''}
      <div class="muted" style="margin-top:4px">Every figure is valued at the landing rate this app uses everywhere — the Item Master rate, else the latest invoice rate, else MRP.</div></div>
  </div>`;
  modal('✅ Opening &amp; Closing are in — what the money did', body,
    `<button class="btn btn-gold" onclick="closeModal()">Close</button>`);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
  toast('Sheet read', S.setO+' openings · '+S.setC+' closings'+(S.made?' · '+S.made+' new brands':''),'ok');
}
/* ---- Beverage Control: the blocks that are pure arithmetic (v2.89.0) --------------------------
   Client: "kono item plus minus korla instand jano kaj hoy superfast, page refresh er kono bapar
   jano na takhe". Every Opening / Closing box on this sheet carried `;route()`, so ONE typed figure
   rebuilt the whole page — measured 230-400 ms on a 147-row sheet with 1,097 inputs, and the client
   types dozens of these in a row. The derived blocks are lifted out of the view unchanged so they
   can be repainted on their own (they are a handful of small cards; the sheet table is the
   expensive part and an edit only touches ONE of its rows). Same figures, same markup. */
function bcAuditHtml(){
  const A=bcRecvAudit(); const ok=Math.abs(A.gap)<0.001;
  return `<span class="muted" style="font-size:9.5px">Receipt = Bar Stock Issue in these dates · <strong class="gold">${fmt(A.n)}</strong> issue${A.n===1?'':'s'} · <strong class="gold">${fmt(A.q)}</strong> btl</span>${ok?`<span class="lrinv bev" title="Every bottle issued in these dates is on this sheet">✔ matched</span>`:`<button class="btn btn-sm" style="border-color:var(--amber);color:var(--amber)" title="This sheet receipts ${fmt(A.got)} of them — click to see which bottles are missing and why" onclick="bcRecvGapModal()">⚠ ${fmt(Math.abs(A.gap))} btl ${A.gap>0?'not on this sheet':'counted twice'}</button>`} ${bcDeepChip()}`;
}
function bcBlocks(){
  const D=biRoyalData();
  // ① Grand totals (₹) as premium KPI chips — always on top, in EVERY layout
  const R0=v=>fmt(Math.round(v));
  // ① Head (v2.45.0 — the client picked "look 1 · Royal Ledger" whole from the mockup canvas): the Excel's own TOTAL
  //   row drawn as a gilded ledger — one grid, the six sheet columns across (Opening + Receipt − Closing = Consumption
  //   − Sale = Variance) and four rows down: Landing ₹ · ml items (kegs in ml, like the Excel) · pcs items · Σ column
  //   (the plain sum of the column as typed, = the sheet's TOTAL row; the three columns the sheet has no Σ for carry
  //   the formula / POS hint instead). Same figures as before (biRoyalData); .bcledger in styles.css, theme tokens only.
  /* the QUANTITY sold, not the money: D.tot.sale is ₹, and a company that has not typed its
     rates yet has ₹ 0 against a full POS sheet — it used to say "no POS sale in this period
     yet" over 5,66,055 ml of sale (v2.91.0) */
  const noSale=!(D.qty.ml.sale>0 || D.qty.pcs.sale>0);
  const sheetTxt=f=>{ if(!(f in D.qty.raw)) return ''; const v=D.qty.raw[f];
    return f==='rec' ? fmt(v)+' btl' : Number(v).toLocaleString('en-IN',{minimumFractionDigits:3,maximumFractionDigits:3}); };
  const BCOLS=[['open','Opening'],['rec','Receipt'],['close','Closing'],['cons','Consumption'],['sale','Sale'],['varv','Variance']];
  const bcSign=(f,v)=>f==='varv'?(v>=0?' vp':' vn'):'';
  const bcPlus=(f,v)=>(f==='varv'&&v>0)?'+':'';
  let AUD=null; try{ AUD=saleAudit(); }catch(e){}                     // worked out ONCE per build (v2.93.0)
  const bcHint={cons:'opening + receipt − closing', sale:noSale?'no POS sale in this period yet':'from the POS sheet', varv:'sale − consumption'};
  const bcCell=(cls,f,v,unit)=>`<div class="${cls}${bcSign(f,v)}">${bcPlus(f,v)}${fmt(Math.round(v))}<small>${unit}</small></div>`;
  const bcHead=`<div class="card bcledger">
      <div class="bh"><div class="t">Beverage Control Ledger</div><div class="f" title="Sale − Consumption: + (green) = sold more than the stock that moved · − (red) = stock gone with no sale">Opening <b>+</b> Receipt <b>−</b> Closing <b>=</b> Consumption · Sale <b>−</b> Consumption <b>=</b> Variance</div><div class="p">${saleMatchChip(1,AUD)} ${D.rows.length} items · ${esc(period.from)} → ${esc(period.to)}</div></div>
      <div class="bclh">
        <div class="h c">Column</div>${BCOLS.map(([f,l])=>`<div class="h">${l}</div>`).join('')}
        <div class="k">Landing ₹</div>${BCOLS.map(([f])=>`<div class="rs${bcSign(f,D.tot[f])}">₹ ${R0(D.tot[f])}</div>`).join('')}
        <div class="k" title="ml items in ml — kegs in ml, like the Excel">ml items</div>${BCOLS.map(([f])=>bcCell('q',f,D.qty.ml[f],'ml')).join('')}
        <div class="k">pcs items</div>${BCOLS.map(([f])=>bcCell('q',f,D.qty.pcs[f],'pcs')).join('')}
        <div class="k s" title="the plain sum of each column, exactly as the Excel's TOTAL row adds it (bottles.loose, pcs and keg ml as typed)">Σ column <small>Excel total row</small></div>${BCOLS.map(([f])=>{ const s=sheetTxt(f); return s?`<div class="s">${s}</div>`:`<div class="s hint">${bcHint[f]||'—'}</div>`; }).join('')}
      </div>
    </div>`;
  // closing stock on hand — pcs items and ml items counted separately (display only)
  let pcsStock=0, mlStock=0, activeN=0;
  tallyItems.forEach(t=>{ const R=barRow(t);
    if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
    activeN++;
    if(R.u==='pcs') pcsStock+=fnum(R.iv.closeBL);
    else mlStock+=toLitres(fnum(R.iv.closeBL), sizeOf(t.name)||0)*1000; });
  // ② Category register (v2.44.0 — "look 1's table"): one row per category with its Opening · Received · Sale ·
  //   Closing in the category's unit (a category is all-ml or all-pcs), a share bar (of that unit's opening), Sale ₹
  //   (+ its % of the total sale once there is any), and Σ rows for the ml items and the pcs items. A grid, not .tbl —
  //   the .barinv .tbl fixed column widths (v2.13.4) would shape it. Theme tokens only (.bcled in styles.css).
  const cats=Object.keys(D.byCatQty).map(k=>({n:D.byCatQty[k].cat||k, q:D.byCatQty[k], sale:D.byCatQty[k].rs||0}));
  const unOf=c=>c.q.u||invUnit(c.n);
  cats.sort((a,b)=>((unOf(a)==='pcs')-(unOf(b)==='pcs')) || (b.q.open-a.q.open) || a.n.localeCompare(b.n));
  const totU=u=>cats.filter(c=>unOf(c)===u).reduce((T,c)=>{ T.n++; T.open+=c.q.open; T.rec+=c.q.rec; T.sale+=c.q.sale; T.close+=c.q.close; T.rs+=c.sale; return T; },{n:0,open:0,rec:0,sale:0,close:0,rs:0});
  const TM=totU('ml'), TP=totU('pcs');
  const RN=v=>fmt(Math.round(v));
  const rupCell=v=>`₹ ${R0(v)}${D.tot.sale?`<small>${(v/D.tot.sale*100).toFixed(1)}%</small>`:''}`;
  const ledRow=(i,c)=>{ const u=unOf(c), T=u==='ml'?TM:TP, p=T.open?c.q.open/T.open*100:0;
    return `<div class="lc mu">${i}</div><div class="lc n">${esc(c.n)}<small>${u}</small></div>
      <div class="lc r o">${RN(c.q.open)}</div><div class="lc r${c.q.rec>0?' g':''}">${RN(c.q.rec)}</div><div class="lc r">${RN(c.q.sale)}</div><div class="lc r">${RN(c.q.close)}</div>
      <div class="lc"><div class="bar${u==='pcs'?' p':''}"><i style="width:${Math.min(100,p).toFixed(1)}%"></i></div></div>
      <div class="lc r mu">${p.toFixed(1)}%${u==='pcs'?'<small>of pcs</small>':''}</div><div class="lc r mu">${rupCell(c.sale)}</div>`; };
  const ledTot=(u,T)=>T.n?`<div class="lt">Σ</div><div class="lt">TOTAL · ${u} items <small>${T.n} categor${T.n===1?'y':'ies'}</small></div>
      <div class="lt r">${RN(T.open)}</div><div class="lt r">${RN(T.rec)}</div><div class="lt r">${RN(T.sale)}</div><div class="lt r">${RN(T.close)}</div>
      <div class="lt"><div class="bar"><i style="width:100%"></i></div></div><div class="lt r">100%</div><div class="lt r">${rupCell(T.rs)}</div>`:'';
  const bcLedger=`<div class="card bcledc" style="margin-bottom:10px"><div class="card-head" style="padding:6px 12px;flex-wrap:wrap;gap:4px 12px">
      <h3>Category Register — Opening · Received · Sale · Closing</h3>
      <span class="muted" style="font-size:10px;line-height:1.35;flex:1 1 260px">${noSale?'No sale in this period yet — upload the month&#39;s POS sales (Sales → POS Upload) and the Sale column and Sale ₹ fill in. ':''}ml items in ml (kegs in ml), pcs items in pieces · share = of that unit&#39;s opening</span>
      <button class="btn btn-sm" onclick="go('reports')" title="Full category breakdown in All Reports">View All →</button></div>
    <div class="card-body" style="padding:6px 8px 8px">
      ${cats.length?`<div class="bcled">
        <div class="lh">#</div><div class="lh">Category</div><div class="lh r">Opening</div><div class="lh r">Received</div><div class="lh r">Sale</div><div class="lh r">Closing</div><div class="lh">Share of opening</div><div class="lh r">%</div><div class="lh r">Sale ₹</div>
        ${cats.map((c,i)=>ledRow(i+1,c)).join('')}${ledTot('ml',TM)}${ledTot('pcs',TP)}</div>`
      :'<span class="muted" style="font-size:12px">Type an opening, or switch on ☰ All brands — the categories appear here</span>'}
    </div></div>`;
  /* ④ bottom summary tiles — the last one is the SALE COLUMN'S OWN SUM (v2.93.0).
     Client: "tally sheet a 5,16,595 ml · 2,513 pcs … beverage control a sell column er sange ki
     match korche & ki kore bujhbo match korche · avg variance % remove kore total sale column er
     total ta sum kore dau". Nothing new is computed: D.qty.ml.sale / D.qty.pcs.sale are the very
     figures the Sale cells above are built from, so the tile IS that column added up — printed
     directly under it, with the Tally Sheet's own answer on the label and the side-by-side proof
     one click away. Avg Variance % is gone at their word; its figure moved into the Total
     Variance tile's tooltip, so nothing was lost. */
  const avgVarPct = D.tot.sale ? (D.tot.varv/D.tot.sale*100) : 0;
  const saleML=Math.round(D.qty.ml.sale), salePC=Math.round(D.qty.pcs.sale);
  const smOK=AUD&&AUD.M.ok, smN=AUD?AUD.M.n:0;
  const saleVal=(saleML||!salePC)
      ? `${fmt(saleML)}<small> ml</small>${salePC?`<div class="v2">${fmt(salePC)} pcs</div>`:''}`
      : `${fmt(salePC)}<small> pcs</small>`;
  const saleLab=!AUD ? 'Total Sale — the Sale column'
      : (smOK ? 'Total Sale · ✔ Tally agrees'
              : `Total Sale · ⚠ ${fmt(smN||1)} brand${smN===1?'':'s'} differ${smN===1?'s':''}`);
  /* RECEIVING, at the client's word (v2.96.0): "reciving total & pcs & ml er total ta niche koro,
     item available & total stock pcs remove koro". D.qty.ml.rec / D.qty.pcs.rec are what
     biRoyalData accumulates from the Receipt cells above, and D.qty.raw.rec is the plain bottle
     count the Σ COLUMN row prints — nothing new is computed here either. */
  const recML=Math.round(D.qty.ml.rec), recPC=Math.round(D.qty.pcs.rec), recBtl=Math.round(D.qty.raw.rec);
  const recVal=(recML||!recPC)
      ? `${fmt(recML)}<small> ml</small>${recPC?`<div class="v2">${fmt(recPC)} pcs</div>`:''}`
      : `${fmt(recPC)}<small> pcs</small>`;
  const recTitle=`What the store room ISSUED to the bar between ${esc(activePeriod().from)} and ${esc(activePeriod().to)}: `
    +`${fmt(recBtl)} bottle${recBtl===1?'':'s'} — ${fmt(recML)} ml of spirits, wine and draught, `
    +`${fmt(recPC)} piece${recPC===1?'':'s'} of beer, breezer and cigarettes. Click for the Receipt & Opening check. `
    +`Purchase's own "Received" is a different figure: bottles bought INTO the store room.`;
  const saleTitle=!AUD ? 'The Sale column added up.'
      : (smOK ? `The Sale column added up: ${fmt(saleML)} ml${salePC?' and '+fmt(salePC)+' pcs':''}. The Tally Sheet's Grand Total reads the same — Cocktail + Straight on that sheet IS this column, brand by brand. Click to see them side by side.`
              : `The Sale column adds up to ${fmt(saleML)} ml${salePC?' and '+fmt(salePC)+' pcs':''}, and ${fmt(smN)} brand${smN===1?'':'s'} do not agree with the Tally Sheet. Click to see which.`);
  const footHtml=`<div class="bcfoot">
    ${[['📥','Total Receiving · '+fmt(recBtl)+' btl', recVal, '#4f8cff','var(--text)', recTitle, 'bcDeepModal()'],
       ['💧','Total Stock (ml)', fmt(Math.round(mlStock)), '#8b5cf6','var(--text)', 'spirits · wine · draught — counted in millilitres · beer, breezer and cigarettes hold '+fmt(Math.round(pcsStock*100)/100)+' pcs, in the PCS ITEMS row above · '+fmt(activeN)+' brands are active in this period'],
       ['💰','Total Sale Value', '₹ '+R0(D.tot.sale), '#e8c94b','var(--gold)', 'the Sale column priced at the landing rate'],
       ['⚖️','Total Variance', '₹ '+R0(D.tot.varv), D.tot.varv>=0?'#25c685':'#ef4f57', D.tot.varv>=0?'var(--green)':'var(--red)', 'sale − consumption, priced · average '+(avgVarPct>0?'+':'')+avgVarPct.toFixed(2)+'% of sale'],
       ['🧾', saleLab, saleVal, smOK?'#25c685':(AUD?'#e0a33e':'#8b5cf6'), smOK?'var(--green)':(AUD?'var(--amber,#e0a33e)':'var(--text)'), saleTitle, AUD?'saleMatchModal()':'']]
      .map(x=>`<div class="f${x[6]?' tap':''}" title="${esc(x[5]||'')}"${x[6]?` onclick="${x[6]}"`:''}><div class="ic" style="background:${x[3]}1f;border:1px solid ${x[3]}55">${x[0]}</div>
        <div class="v" style="color:${x[4]}">${x[2]}</div><div class="l">${x[1]}</div></div>`).join('')}
  </div>`;
  return { top: bcHead + bcLedger, foot: footHtml, audit: bcAuditHtml() };
}
VIEWS.barinv = () => {
  const q=iq.bi; const _gt=calcGrandTotals();
  const active=t=>{ const r=barRow(t); return r.sale>0||r.recBtl>0||t._fav||invGet(t.name).openBL!=null||invGet(t.name).closeBL!=null; };
  let list=tallyItems.filter(t=>{
    if(biCat && t.category!==biCat) return false;
    if(q && !(norm(t.name).includes(norm(q))||norm(t.category).includes(norm(q)))) return false;
    if(!q && !biCat && biConsF==='all' && biVarF==='all' && biSaleF==='all' && !pref.biAll && !active(t)) return false;   // default view: only active (pref.biAll = every brand)
    if(biConsF!=='all' || biVarF!=='all' || biSaleF!=='all'){ const r=barRow(t);
      if(!passSign(r.cons,biConsF)||!passSign(r.varv,biVarF)||!passSign(r.sale,biSaleF)) return false; }
    return true;
  });
  const groups={}; list.forEach(t=>{ (groups[t.category]=groups[t.category]||[]).push(t); });
  let mlC=0,mlV=0,pcC=0,pcV=0; const T={open:0,rec:0,close:0,cons:0,sale:0,varv:0};
  const body=Object.keys(groups).sort().map(cat=>{ const u=invUnit(cat);
    const rows=groups[cat].map(t=>{ const R=barRow(t); const A=biAmt(t,R);
      if(u==='pcs'){ pcC+=R.cons; pcV+=R.varv; } else { mlC+=R.cons; mlV+=R.varv; }
      T.open+=A.open; T.rec+=A.rec; T.close+=A.close; T.cons+=A.cons; T.sale+=A.sale; T.varv+=A.varv;
      return biRowHtml(t); }).join('');
    return `<tr class="grp-row"><td colspan="10"><input type="checkbox" class="biselc selcb" data-c="${esc(cat)}" title="Mark this category" onchange="biSelCat(this)"> ${cat} <span class="muted">· ${u}</span></td></tr>${rows}`;
  }).join('') || `<tr><td colspan="10" class="center muted" style="padding:24px">${(!q&&!biCat&&!pref.biAll)?'No item has figures yet. Switch on <b>☰ All brands</b> above to list every brand and type the opening stock, or search an item, or pick a category.':'No items match this filter.'}</td></tr>`;

  const allCats=[...new Set(tallyItems.map(t=>t.category))].sort();
  const chip=(c,lbl)=>`<button class="btn btn-sm ${biCat===c?'btn-gold':''}" onclick='setBiCat(${JSON.stringify(c)})'>${esc(lbl)}</button>`;
  const catChips = chip('','All') + allCats.map(c=>chip(c,c)).join('');
  const fopts=cur=>['all','plus','minus'].map(o=>`<option value="${o}" ${cur===o?'selected':''}>${o==='all'?'All':o==='plus'?'➕ Plus':'➖ Minus'}</option>`).join('');

  // ---- ₹ / stats / Search-Add panel (calculations untouched) ----
  const SER="font-family:Georgia,'Times New Roman',serif";
  const _BB=bcBlocks();   // the derived blocks, so an edit can repaint them alone (v2.89.0)
  // ---- Search & Add — big search box; results live in their own box (updated in place) ----
  const findHtml = `<div class="card bicomp noprint" style="margin-bottom:10px;border-color:var(--gold-dim)">
    <div class="card-body" style="padding:12px 14px">
      <div class="bigsearch"><span style="font-size:22px">🔎</span><input id="biFindBox" placeholder="Search item, brand, category…" value="${esc(biFind||'')}" oninput="biFindType(this.value)"></div>
    </div>
    <div id="biFindResults">${biFindInner()}</div></div>`;
  // filter row (mockup): Consumption · Sale · Variance ₹ + reset
  const anyF=(biConsF!=='all'||biVarF!=='all'||biSaleF!=='all'||!!biCat);
  const bcFilter=`<div class="bcfilter noprint">
    <div class="f"><span class="l">Consumption</span>
      <select class="input ${biConsF!=='all'?'on':''}" onchange="setBiConsF(this.value)">${fopts(biConsF)}</select></div>
    <div class="f"><span class="l">Sale</span>
      <select class="input ${biSaleF!=='all'?'on':''}" onchange="setBiSaleF(this.value)">${fopts(biSaleF)}</select></div>
    <div class="f"><span class="l">Variance ₹</span>
      <select class="input ${biVarF!=='all'?'on':''}" onchange="setBiVarF(this.value)">${fopts(biVarF)}</select></div>
    <button class="fbtn ${pref.biAll?'on':''}" style="width:auto;padding:0 10px;font-size:11.5px;letter-spacing:.6px" title="${pref.biAll?'Showing every brand — click for only the ones with figures':'Show every brand, including those with no figures yet (month-start entry)'}" onclick="pref.biAll=!pref.biAll;bsv('pref',pref);route()">${pref.biAll?'● All brands':'☰ All brands'}</button>
    <button class="fbtn ${anyF?'on':''}" title="${anyF?'Clear all filters':'No filter applied'}" onclick="biClearFilters()">⛃</button>
    ${biSelBarHtml()}
  </div>`;

  return `
    ${letterhead('Beverage Control · Bar Inventory')}
    <div class="royalwrap">
    <div class="card royalcard bcper" style="margin-bottom:8px"><div class="card-body flex items-center" style="flex-wrap:wrap;gap:8px 14px;padding:7px 12px;justify-content:space-between">
      <div class="flex items-center" style="gap:8px;flex-wrap:wrap">
        <span style="${SER};color:var(--gold);font-size:11.5px;letter-spacing:1.6px">🗓️ PERIOD</span>
        <input class="input" type="date" id="biFrom" value="${activePeriod().from}" style="width:auto" onchange="setBarPeriod()">
        <span class="gold">→</span>
        <input class="input" type="date" id="biTo" value="${activePeriod().to}" style="width:auto" onchange="setBarPeriod()">
        ${periodOwnPill()}
        <span id="bcAudit">${_BB.audit}</span>
        ${invFixNoteHtml()}
      </div>
      <div class="flex items-center" style="gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-gold" onclick="bcAddAsk('')" title="Add a brand to this sheet by hand — category, bottle size and receive name are asked for, and a name that is already here is refused">➕ New brand</button>
        <button class="btn btn-sm btn-gold" onclick="openBevClone()" title="Create / delete clone pages">📑 Page Clone${bevPages.length?' ('+bevPages.length+')':''}</button>
        <button class="btn btn-sm" onclick="expReport('bev','xlsx')" title="Download this sheet as Excel">📊 Excel</button>
        <button class="btn btn-sm" onclick="printSheet('bev')" title="Clean print of this sheet — Save as PDF from the dialog">🖨 Print</button>
        <label class="btn btn-sm btn-gold" style="cursor:pointer" title="Your own Liquor Inventory workbook — the month sheet with OPENING BAL and CLOSING BAL. Every brand is matched to yours, you see what would change, and only then is it put in.">📥 From Excel<input type="file" accept=".xlsx,.xlsm,.xls" style="display:none" onchange="bevXlUpload(this)"></label>
        <button class="btn btn-danger btn-sm" onclick="clearInvCol('openBL')" title="Clears EVERY Opening value">🧹 Opening</button>
        <button class="btn btn-danger btn-sm" onclick="clearInvCol('closeBL')" title="Clears EVERY Closing value">🧹 Closing</button>
      </div>
    </div></div>
    <div id="bcTop">${_BB.top}</div>
    ${findHtml}
    ${bcFilter}
    ${(()=>{ // sheet area — Classic table only (the Velvet Salon / Crown Glass card looks were
      // dropped on the client's request 2026-08-09; cardRow below stays dormant, repo convention)
      const lookB='def';
      const chipBar=`<div class="chip-bar" style="margin-bottom:${lookB==='def'?'0':'12px'}"><span class="muted" style="font-size:11px;margin-right:4px">Category:</span>${catChips}</div>`;
      if(lookB==='def') return `<div class="card barinv bicomp royalcard">
        <div class="card-body" style="padding:8px 14px;border-bottom:1px solid var(--border)">${chipBar}</div>
        <div class="table-wrap" style="max-height:560px;overflow-y:auto"><table class="tbl bctbl">
          <thead><tr><th><input type="checkbox" id="biSelAll" class="selcb" title="Mark all shown" onchange="biSelAll(this.checked)"> Item</th><th class="right">Size</th><th class="right">Landing ₹</th><th class="right">Opening</th><th class="right">Receipt</th><th class="right">Closing</th>
            <th class="right">Consumption</th>
            <th class="right">Sale</th>
            <th class="right" title="Sale − Consumption · + green = sold more than the stock that moved · − red = stock gone with no sale">Variance</th>
            <th class="right" title="variance qty in bottles × Landing ₹ · + green = money gained">Variance ₹</th></tr></thead>
          <tbody>${body}</tbody>
        </table></div></div>`;
      // card looks — every number from the SAME barRow/biAmt engine; Opening/Closing stay editable
      const cardRow=(t)=>{ const idx=tallyItems.indexOf(t); const R=barRow(t); const iv=R.iv; const A=biAmt(t,R);
        const vcls=R.varv>0?'p':(R.varv<0?'n':'z'); const va=Math.round(A.varv);
        const sizeTxt=R.u==='pcs' ? ((iv.sizePcs!=null&&iv.sizePcs!=='')?iv.sizePcs+' pcs':'pcs') : (Math.round(sizeOf(t.name)*1000)+' ml');
        return `<div class="bvrow">
          <div class="who"><b>${esc(t.name)}</b><span>${esc(t.category)} · ${sizeTxt}</span></div>
          <div class="st"><i>Opening</i><input class="cell-input" value="${iv.openBL!=null?iv.openBL:''}" placeholder="0" title="${R.u==='pcs'?'pieces':'bottle.loose 2.35 — or 12+12'}" onchange="invSetTNum(${idx},'openBL',this.value);bcPaint(${idx})"></div>
          <div class="st"><i>Receipt</i><b>${R.recBtl}</b></div>
          <div class="st"><i>Closing</i><input class="cell-input" value="${iv.closeBL!=null?iv.closeBL:''}" placeholder="0" title="${R.u==='pcs'?'pieces — or 12+12':'physical · 12+12 = 24'}" onchange="invSetTNum(${idx},'closeBL',this.value);bcPaint(${idx})"></div>
          <div class="st"><i>Cons.</i><b>${fmt(R.cons)}</b></div>
          <div class="st"><i>Sale</i><b>${fmt(R.sale)}</b></div>
          <div class="vchip ${vcls}" title="variance qty (${R.u})">${R.varv>0?'+':''}${fmt(R.varv)}<i>${R.u}</i></div>
          <div class="vamt ${vcls}" title="variance amount ₹">${va?('₹ '+fmt(va)):'—'}<i>amount</i></div>
        </div>`; };
      const cardsHtml=Object.keys(groups).sort().map(cat=>{
        const rows=groups[cat].map(cardRow).join('');
        return `<div class="bvgrp"><div class="bvglabel">${esc(cat)} <span class="u">· ${invUnit(cat)}</span></div>${rows}</div>`;
      }).join('') || '<div class="center muted" style="padding:26px">No items match this filter.</div>';
      return `<div class="bv ${lookB==='velvet'?'bvvelvet':'bvglass'}">${chipBar}<div class="bvwrap">${cardsHtml}</div></div>`;
    })()}
    <div id="bcFoot">${_BB.foot}</div>
    </div>${rawNamesDatalist()}`;
};
// Beverage Control clone PAGES — identical full page, each its own data store (seed = copy of the page it was created from)
function registerBevPage(p){
  VIEWS['bev_'+p.id]=()=>VIEWS.barinv();
  AFTER['bev_'+p.id]=()=>{ if(AFTER.barinv) AFTER.barinv(); };
  if(typeof TITLES!=='undefined') TITLES['bev_'+p.id]=[p.name,''];
  if(typeof NAV!=='undefined'){ const g=NAV.find(x=>x.items&&x.items.some(it=>it.id==='barinv'));
    if(g && !g.items.some(it=>it.id==='bev_'+p.id)) g.items.push({id:'bev_'+p.id, label:p.name, ico:(typeof ICO!=='undefined'?ICO.clone:'📑')}); }
}
bevPages.forEach(registerBevPage);
function createBevPage(){
  const n=bevPages.length+1;
  const p={ id:String(Date.now()), name:'Beverage Control Clone'+(n>1?' '+n:'') };
  bevStores[p.id]=JSON.parse(JSON.stringify(activeInv())); bsv('inv2_'+p.id, bevStores[p.id]);   // seed = copy of current page
  bevPages.push(p); bsv('bevpages',bevPages); registerBevPage(p);
  closeModal(); renderShell(); go('bev_'+p.id); toast('Clone page created',p.name,'ok');
}
function delBevPage(id){
  const p=bevPages.find(x=>x.id===id); if(!p) return;
  confirmAsk(`Delete the page "<strong>${esc(p.name)}</strong>"?`, ()=>{
    closeModal();
    bevPages=bevPages.filter(x=>x.id!==id); bsv('bevpages',bevPages);
    delete VIEWS['bev_'+id]; delete AFTER['bev_'+id]; delete bevStores[id];
    try{ localStorage.removeItem((typeof CO_PREFIX!=='undefined'?CO_PREFIX:'tg2_')+'inv2_'+id); }catch(e){}
    if(typeof NAV!=='undefined') NAV.forEach(g=>{ if(g.items) g.items=g.items.filter(it=>it.id!=='bev_'+id); });
    renderShell();
    if(location.hash==='#bev_'+id) go('barinv'); else route();
  });
}
AFTER.barinv = () => {
  if(typeof Chart==='undefined') return;
  const look=pref.barLook||'crown'; if(look==='def') return;
  const D=biRoyalData();
  const catsS=Object.entries(D.byCatSale).sort((a,b)=>b[1]-a[1]);
  const catsC=Object.entries(D.byCatCons).sort((a,b)=>b[1]-a[1]);
  const topS=D.rows.slice().sort((a,b)=>b.A.sale-a.A.sale).slice(0,10);
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#3a2f1c','#2a2620'];
  const mk=(id,cfgc)=>{ const el=$('#'+id); if(el) CHARTS.push(new Chart(el,cfgc)); };
  const noleg={plugins:{legend:{display:false}},responsive:true,maintainAspectRatio:false};
  const donut=(id,arr)=>mk(id,{type:'doughnut',data:{labels:arr.slice(0,6).map(g=>g[0]).concat(arr.length>6?['Others']:[]),
    datasets:[{data:arr.slice(0,6).map(g=>Math.round(g[1])).concat(arr.length>6?[Math.round(arr.slice(6).reduce((a,g)=>a+g[1],0))]:[]),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'62%'}});
  donut('biC1',catsS); donut('biC2',catsC);
  mk('biC3',{type:'doughnut',data:{labels:['Plus','Minus'],datasets:[{data:[Math.round(D.plus),Math.round(D.minus)],
    backgroundColor:['#4ecf9d','#d96a5c'],borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'62%'}});
  mk('biC4',{type:'bar',data:{labels:topS.map(r=>r.name.length>14?r.name.slice(0,13)+'…':r.name),
    datasets:[{data:topS.map(r=>Math.round(r.A.sale)),backgroundColor:topS.map((r,i)=>i===0?'#d8bd7f':'#3a2f1c'),borderRadius:3}]},
    options:{...noleg,scales:{x:{ticks:{color:'#8a8272',font:{size:9}},grid:{display:false}},y:{ticks:{color:'#8a8272',font:{size:9}},grid:{color:'rgba(138,130,114,.12)'}}}}});
  mk('biC5',{type:'doughnut',data:{labels:['Sale','Rest'],datasets:[{data:[Math.round(D.tot.sale),Math.max(0,Math.round(D.tot.cons-D.tot.sale))],
    backgroundColor:['#d8bd7f','#2a2620'],borderColor:'#161a23',borderWidth:2}]},
    options:{...noleg,cutout:'72%',rotation:270,circumference:180}});
};
function setBarPeriod(){ const np=setActivePeriod($('#biFrom').value, $('#biTo').value);
  _fiVer++; invalidateCalcCache(); route();
  toast(periodIsOwn()?'This page\'s period':'Period set', np.from+' → '+np.to+(periodIsOwn()?' · this clone page only':''),'ok'); }
function cloneBarInv(){
  /* say what it will actually do, with the figures (v2.81.0 — it was pressed mid-month once
     and wiped every closing; the wording alone did not make the size of it clear) */
  let nC=0, nOver=0, sumC=0;
  tallyItems.forEach(t=>{ const iv=invGet(t.name);
    if(iv.closeBL!=null&&iv.closeBL!==''){ nC++; sumC+=(+iv.closeBL||0); if(iv.openBL!=null&&iv.openBL!=='') nOver++; } });
  modal('📅 New month — this month\'s Closing becomes the Opening', `
    <div class="bevxl"><div class="k k3">
      <div class="c"><div class="l">Closings that move up</div><div class="v gold">${fmt(nC)}</div><div class="s">Σ column ${esc((Math.round(sumC*1000)/1000).toFixed(3))}</div></div>
      <div class="c"><div class="l">Openings replaced</div><div class="v ${nOver?'am':''}">${fmt(nOver)}</div><div class="s">what is in Opening now is overwritten</div></div>
      <div class="c"><div class="l">Closings cleared</div><div class="v">${fmt(nC)}</div><div class="s">ready for the new physical count</div></div>
    </div>
    <div class="w" style="border-color:color-mix(in srgb,var(--red) 45%,transparent);color:var(--red);background:color-mix(in srgb,var(--red) 7%,transparent)">
      ⚠ Do this only when THIS month is closed. In the middle of a month it empties the Closing column, and then Consumption and Variance read the whole opening stock.</div>
    <div class="muted" style="font-size:11.5px;margin-top:8px">Only the Beverage Control sheet is touched — Item Master, Bar Stock Issue and Purchase stay as they are.
      Your figures as they are now are kept, and <strong>🔄 Sheet match</strong> on this page puts your workbook's openings and closings back.</div></div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick="doCloneBarInv()">📅 Start the new month · ${fmt(nC)} closing${nC===1?'':'s'}</button>`);
}
function doCloneBarInv(){
  let n=0; const st=activeInv();
  /* keep a copy so ↩ Put the old figures back works after a Carry too (v2.81.0) */
  try{ if(st===invData) localStorage.setItem(CO_PREFIX+'invbak', JSON.stringify({at:new Date().toISOString(), why:'carry', inv:invData})); }catch(e){}
  tallyItems.forEach(t=>{ const iv=invGet(t.name); if(iv.closeBL!=null&&iv.closeBL!==''){ st[norm(t.name)]={...iv, openBL:iv.closeBL, closeBL:'', saleOverride:undefined}; n++; } });
  activeInvSave(); closeModal(); route();
  toast('New month started', `${n} closing${n===1?'':'s'} moved up to Opening · the Closing column is empty for this month's count — 🔄 Sheet match puts your workbook figures back`,'ok');
}
/* ---- Clone Pages popup: create a full duplicate page (own sheet in the nav) / delete one ---- */
function openBevClone(){
  const rows=bevPages.map(p=>`<div class="flex between items-center" style="padding:9px 0;border-bottom:1px solid var(--border-soft);gap:10px">
      <strong style="cursor:pointer" onclick="closeModal();go('bev_${p.id}')">📑 ${esc(p.name)}</strong>
      <button class="btn btn-danger btn-sm" onclick="delBevPage('${p.id}')">🗑️ Delete</button></div>`).join('');
  modal('📑 Clone Pages', `<div style="max-height:320px;overflow:auto">${rows||''}</div>`,
    `<button class="btn" onclick="closeModal()">Close</button><button class="btn btn-gold" onclick="createBevPage()">➕ Create Clone Page</button>`);
}
function clearInvCol(key){
  const lbl=key==='openBL'?'Opening':'Closing';
  modal('Clear '+lbl, `<p>Clear the <strong>${lbl}</strong> value for every item in the Bar Inventory sheet?</p>`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" style="background:var(--red);color:#fff" onclick="doClearInvCol('${key}')">Clear ${lbl}</button>`);
}
function doClearInvCol(key){ const st=activeInv(); Object.keys(st).forEach(k=>{ if(st[k]) st[k][key]=''; }); activeInvSave(); closeModal(); route(); toast('Cleared',(key==='openBL'?'Opening':'Closing')+' cleared for all items','err'); }
function exportBarInvExcel(){
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
  const aoa=[[ (cfg.company||'TRAFFIC GASTROPUB')+' — Bar Inventory' ],[ 'Period', activePeriod().from+' to '+activePeriod().to ],[],
    ['Item','Receive Name (Item Master)','Category','Unit','Size','Landing ₹','Opening','Receipt','Closing','Consumption','Sale','Variance','Var Btl','Var ml','Opening ₹','Receipt ₹','Closing ₹','Consumption ₹','Sale ₹','Variance ₹']];
  const TT={open:0,rec:0,close:0,cons:0,sale:0,varv:0};
  tallyItems.forEach(t=>{ const R=barRow(t); const iv=R.iv;
    if(!(R.sale>0||R.recBtl>0||iv.openBL!=null||iv.closeBL!=null)) return;
    const A=biAmt(t,R); TT.open+=A.open; TT.rec+=A.rec; TT.close+=A.close; TT.cons+=A.cons; TT.sale+=A.sale; TT.varv+=A.varv;
    aoa.push([t.name, R.rname||'', t.category, R.u, (R.u==='pcs'?(iv.sizePcs!=null?+iv.sizePcs||'':''):Math.round(sizeOf(t.name)*1000)), A.mrp||'', fnum(iv.openBL), R.recBtl, fnum(iv.closeBL), R.cons, R.sale, R.varv, (R.varv<0?'-':'')+R.varBtl, R.varMl==null?'':R.varMl,
      Math.round(A.open), Math.round(A.rec), Math.round(A.close), Math.round(A.cons), Math.round(A.sale), Math.round(A.varv)]); });
  aoa.push(['TOTAL AMOUNT (₹)','','','','','','','','','','','','','', Math.round(TT.open), Math.round(TT.rec), Math.round(TT.close), Math.round(TT.cons), Math.round(TT.sale), Math.round(TT.varv)]);
  const ws=XLSX.utils.aoa_to_sheet(aoa); const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Bar Inventory');
  XLSX.writeFile(wb,'bar_inventory_'+activePeriod().from+'_'+activePeriod().to+'.xlsx'); toast('Exported','Bar Inventory → Excel','ok');
}

/* ============================================================
   REPORTS — real-data reports with Excel / CSV / PDF export
   ============================================================ */
/* ============================================================
   LANDING COST FILE (v2.52.0 · editable since v2.53.0) — the client's own landing-cost
   workbook as a page of its own: Item · Category · Size · MRP · Rate · TCS · SP purpose fee ·
   Round off · Landing cost, plus ₹ per ml worked out here as landing / bottle size * ml, each line carrying its own ml.
   EVERY cell is editable, new items can be typed in, and the file's own formula fills itself in:
       TCS      = Rate × its own TCS percentage   (2 % unless the row already implies another)
       Landing  = Rate + TCS + SP fee + Round off
   — recomputed whenever Rate / TCS / SP fee / Round off is edited; a landing cost typed
   straight into its own box is kept as typed.
   The CATEGORY comes from the Beverage Control sheet: a landing name → its Item Master entry →
   the brand pointing at that entry (rawNameFor) → that brand's category; nothing matched → the
   name's own words. It is filled once and is editable from then on.
   It still changes NOTHING on its own — the rate rule stands (Purchase = the entry's own rate;
   every stock page = landOf() = Item Master rate → latest invoice rate → MRP).
   Stored per company under `landing`, seeded from LANDING_SEED, replaceable by uploading a
   newer file (same sheet layout, or any sheet whose header names the columns).
   ============================================================ */
let landingData = bls('landing', (typeof LANDING_SEED!=='undefined'?LANDING_SEED:[]).map(r=>({...r})));
let lcTab='all';   // the search text lives in iq.lc (the shared isearch store, so the box keeps focus)
let lcCatF='';     // category filter ('' = every category)
var _lcN={};       // the "add item" strip
function lcSave(){ bsv('landing', landingData); }
function lcNum(v){ return (v==null||v==='')?null:(+v||0); }
/* the file carries paise (1838.3426) and fmt() rounds to whole rupees — this keeps 2 decimals, and only
   when the number actually has them, so MRP stays 1,940 and the landing cost reads 1,838.34 (v2.52.0) */
function lcF(v){ const n=+v; if(!isFinite(n)) return '—';
  return Math.abs(n-Math.round(n))<0.005 ? Math.round(n).toLocaleString('en-IN')
    : n.toLocaleString('en-IN',{minimumFractionDigits:2, maximumFractionDigits:2}); }
function lcE(v){ if(v==null||v==='') return ''; const n=+v; return isFinite(n)?String(Math.round(n*100)/100):''; }  // what an edit box shows
function lcMine(name){ const ex=findRawExact(name); if(ex) return {r:ex, exact:true}; const f=findRaw(name); return f?{r:f, exact:false}:null; }
const LC_SIZES=[30,50,60,90,100,180,200,275,330,355,360,375,500,650,700,750,1000,2000,5000,10000,20000,30000,50000];
function lcSizeOf(name){ const u=String(name||'').toUpperCase();
  const m=u.match(/(\d{2,5})\s*ML\b/); if(m) return +m[1];
  const l=u.match(/(\d+(?:\.\d+)?)\s*(?:LTR|LITRE|L)\b/); if(l) return Math.round(+l[1]*1000); return null; }

/* ---- Category, taken from the Beverage Control sheet -------------------------------------- */
function lcCatFromGroup(g){                              // the client's own group names carry the kind
  const u=String(g||'').toUpperCase();
  if(/DRAUGHT|DRAFT|\bKEG\b/.test(u)) return 'DRAUGHT BEER';
  if(/BREEZER|ALCOPOP/.test(u)) return 'ALCOPOPS';
  if(/BEER/.test(u)) return 'BEER';
  if(/WINE|SPARKL|CHAMPAGNE/.test(u)) return 'WINE';
  if(/WHISKY|WHISKEY|SCOTCH|BOURBON|MALT/.test(u)) return 'WHISKY';
  if(/RUM/.test(u)) return 'RUM';
  if(/VODKA/.test(u)) return 'VODKA';
  if(/\bGIN\b|GIN /.test(u)) return 'GIN';
  if(/BRANDY|COGNAC/.test(u)) return 'BRANDY';
  if(/TEQUILA/.test(u)) return 'TEQUILA';
  if(/LIQ/.test(u)) return 'LIQUEUR';
  if(/BEVERAGE|CIGAR|SOFT|WATER|JUICE/.test(u)) return 'BEVERAGE & CIGARETTE';
  return '';
}
function _lcWords(name){                                 // the words that actually name a brand
  return bevTokens(name).filter(w=>!/^\d/.test(w) && w.length>2 && !BEV_FLUFF.has(w) && !BEV_PACK.has(w) && !BEV_GENERIC.has(w));
}
var _lcCatIdx=null, _lcCatKey='';
function lcCatIndex(){                                   // Item Master name → the category Beverage Control gives it, + a brand-word index
  const key=tallyItems.length+':'+rawData.length+':'+_rawIdxVer;
  if(_lcCatIdx && _lcCatKey===key) return _lcCatIdx;
  const byName=new Map(), tok={};
  const learn=(name,cat)=>{ if(!cat) return; const w=_lcWords(name); if(!w.length) return;
    const keys=[w[0]]; if(w[1]) keys.push(w[0]+' '+w[1]);
    keys.forEach(k=>{ const m=tok[k]||(tok[k]={}); m[cat]=(m[cat]||0)+1; }); };
  tallyItems.forEach(t=>{ if(!t.category) return;                        // the Beverage Control sheet itself
    const rn=rawNameFor(t.name); if(rn) byName.set(norm(rn), t.category);
    if(!byName.has(norm(t.name))) byName.set(norm(t.name), t.category);
    learn(t.name, t.category); });
  rawData.forEach(r=>{ const c=lcCatFromGroup(r.group); if(!c) return;   // then the Item Master's own groups
    if(!byName.has(norm(r.item))) byName.set(norm(r.item), c); learn(r.item, c); });
  const best={}; Object.keys(tok).forEach(k=>{ let b='',n=0;
    Object.keys(tok[k]).forEach(c=>{ if(tok[k][c]>n){ n=tok[k][c]; b=c; } }); best[k]=b; });
  _lcCatIdx={byName, tok:best}; _lcCatKey=key; return _lcCatIdx;
}
function lcGuessCat(name,size){                          // nothing of theirs matched — read the name
  const u=String(name||'').toUpperCase();
  if(/DRAUGHT|DRAFT|\bKEG\b/.test(u) || (size&&size>=5000)) return 'DRAUGHT BEER';
  if(/BREEZER|CRUISER|ALCOPOP/.test(u)) return 'ALCOPOPS';
  if(/SODA|WATER|COKE|COLA|JUICE|TONIC|RED BULL|ENERGY|CIGAR/.test(u)) return 'BEVERAGE & CIGARETTE';
  if(/TEQUILA|MEZCAL|REPOSADO|ANEJO/.test(u)) return 'TEQUILA';
  if(/LIQUEUR|LIMONCELLO|FRANGELICO|CINZANO|VERMOUTH|APEROL|CAMPARI|JAGER|BAILEY|COINTREAU|SAMBUCA|TRIPLE SEC|CURACAO|ABSINTH|ABSENTA|MARTINI|KAHLUA|MALIBU|AMARETTO|SCHNAPPS|GRAPPA|CHARTREUSE|DRAMBUIE/.test(u)) return 'LIQUEUR';
  if(/\bWINE\b|SPARKL|SPARKING|PROSECCO|CHAMPAGNE|RIOJA|TEMPRANILLO|MONTEPULCIANO|SANGIOVESE|CARMENERE|\bROSE\b|MOET|CHANDON|VERDEJO|TORRONTES|GRENACHE/.test(u)) return 'WINE';
  if(/SINGLE MALT|\bMALT\b|SCOTCH|BOURBON/.test(u)) return 'WHISKY';
  const k=bevKind(bevTokens(name));
  if(k==='LIQ') return 'LIQUEUR';
  return CATEGORIES.indexOf(k)>=0 ? k : '';
}
function lcCatOf(r){
  if(r.c) return r.c;
  const X=lcCatIndex(), mine=lcMine(r.f);
  let c=(mine && X.byName.get(norm(mine.r.item))) || X.byName.get(norm(r.f))
      || (mine && lcCatFromGroup(mine.r.group)) || lcGuessCat(r.f,r.z);
  if(!c){ const w=_lcWords(r.f); if(w.length) c=(w[1]&&X.tok[w[0]+' '+w[1]]) || X.tok[w[0]] || ''; }
  return c||'';
}
function lcCatFill(){                                    // one pass — from then on every row carries its own, editable
  let n=0; landingData.forEach(r=>{ if(!r.c){ const c=lcCatOf(r); if(c){ r.c=c; n++; } } });
  if(n) lcSave(); return n;
}
function lcCatList(){ const s=new Set(CATEGORIES); landingData.forEach(r=>{ if(r.c) s.add(r.c); }); return [...s]; }

/* ---- the file's own formula ---------------------------------------------------------------- */
/* The TCS percentage and the peg are the client's own settings for this sheet (v2.54.0):
   every line is worked out at lcTcs() % — their file mixed 1 % and 2 % — and the last column
   divides by lcPeg() ml instead of a fixed 30, the way their Excel lets them change it. */
function lcTcs(){ const v=+(pref.lcTcs); return (isFinite(v)&&v>0)?v:2; }
function lcPeg(){ const v=+(pref.lcPeg); return (isFinite(v)&&v>0)?v:30; }
function lcSetTcs(v){ const n=+evalNum(String(v==null?'':v).trim());
  pref.lcTcs=(isFinite(n)&&n>0&&n<100)?Math.round(n*100)/100:2; bsv('pref',pref); route(); }
function lcSetPeg(v){ const n=+evalNum(String(v==null?'':v).trim());   // the default for lines that carry no ml of their own
  pref.lcPeg=(isFinite(n)&&n>0)?Math.round(n*100)/100:30; bsv('pref',pref); route(); }
function lcPegOf(r){ const v=+(r&&r.p); return (isFinite(v)&&v>0)?v:lcPeg(); }   // this line's own ml, else the sheet's
function lcPegVal(r){ return (r.l!=null&&r.z)?r.l/r.z*lcPegOf(r):null; }         // Excel: landing / bottle size * ml
function lcApplyPeg(){ const p=lcPeg(); let n=0;
  landingData.forEach(r=>{ if(lcPegOf(r)!==p){ r.p=p; n++; } });
  if(n) lcSave(); route(); toast('Every line set to '+p+' ml', n?fmt(n)+' lines changed — type another figure on any line for just that one':'every line was already at '+p+' ml','ok'); }
function lcApplyPegAsk(){ const p=lcPeg(), n=landingData.filter(r=>lcPegOf(r)!==p).length;
  if(!n){ toast('Nothing to change','Every line is already worked out per '+p+' ml','ok'); return; }
  confirmAsk('Work every line out per <strong>'+p+' ml</strong>?<br><br><strong>'+fmt(n)+'</strong> lines are on another ml at the moment. Each line keeps its own figure afterwards — type in its ML box to change just that one.', lcApplyPeg); }
function lcTcsPct(r){ return (r.r&&r.t!=null) ? Math.round(r.t/r.r*10000)/100 : null; }
function lcTcsOff(r,p){ return r.r!=null && Math.abs((r.t||0)-r.r*p/100)>0.005; }   // this line is not at p %
function lcApplyTcs(silent){                                     // work every line out again at the set %
  const p=lcTcs(); let n=0;
  landingData.forEach(r=>{ if(r.r==null) return; const t=Math.round(r.r*p/100*10000)/10000;
    if(r.t!==t){ r.t=t; lcRecalc(r); n++; } });
  if(n) lcSave();
  if(!silent){ route(); toast('TCS at '+p+' %', n?fmt(n)+' lines worked out again — the landing cost follows':'every line was already at '+p+' %','ok'); }
  return n; }
function lcApplyTcsAsk(){ const p=lcTcs(), n=landingData.filter(r=>lcTcsOff(r,p)).length;
  if(!n){ toast('Nothing to change','Every line is already at '+p+' % TCS','ok'); return; }
  confirmAsk('Work TCS out at <strong>'+p+' %</strong> on every line?<br><br><strong>'+fmt(n)+'</strong> lines change and their landing cost follows (Rate + TCS + SP fee + Round off).<br><span class="muted">This price list only — no rate anywhere else in the app changes.</span>',
    function(){ lcApplyTcs(); }); }
function lcTcsMigrate(){                                        // the client asked for 2 % everywhere — done once per company
  try{ if(localStorage.getItem(CO_PREFIX+'lctcs')==='2') return 0; }catch(e){ return 0; }
  if(pref.lcTcs==null){ pref.lcTcs=2; bsv('pref',pref); }
  const n=lcApplyTcs(true);
  try{ localStorage.setItem(CO_PREFIX+'lctcs','2'); }catch(e){}
  if(n) setTimeout(function(){ toast('TCS set to 2 %', fmt(n)+' lines worked out again — change the % above the sheet any time','ok'); },400);
  return n; }
function lcPctTxt(r){ const p=lcTcsPct(r); return p==null?'':p+'%'; }
function lcRecalc(r){
  if(r.r==null && r.t==null && r.s==null && r.o==null){ delete r.l; return; }
  r.l=Math.round(((r.r||0)+(r.t||0)+(r.s||0)+(r.o||0))*10000)/10000;
  if(r.r!=null){ r.q=r.q||1; r.a=Math.round(r.r*r.q*10000)/10000; }
}
function lcSetField(i,f,v){
  const r=landingData[i]; if(!r) return;
  if(f==='f'){ const nm=String(v||'').replace(/\s+/g,' ').trim().toUpperCase();
    if(!nm){ lcPaint(i); return; }                                        // blank is ignored — ✕ removes a row
    r.f=nm; if(!r.z){ const z=lcSizeOf(nm); if(z) r.z=z; }
    lcSave(); route(); return; }
  if(f==='c'){ const c=String(v||'').trim().toUpperCase(); if(c) r.c=c; else delete r.c;
    lcSave(); lcPaintHead(); return; }
  const pct=lcTcs();                                                       // the sheet's TCS % (set above the table)
  const raw=String(v==null?'':v).trim(), n=(raw===''?null:+evalNum(raw));
  const val=(n==null||!isFinite(n))?null:Math.round(n*10000)/10000;
  if(val==null) delete r[f]; else r[f]=val;
  if(f==='r'){ if(r.r==null) delete r.t; else r.t=Math.round(r.r*pct/100*10000)/10000; }
  if(f==='r'||f==='t'||f==='s'||f==='o') lcRecalc(r);
  lcSave(); lcPaint(i); lcPaintHead();
}
function lcPaint(i){                                                       // repaint one row in place — no re-render, so nothing jumps
  const r=landingData[i]; if(!r) return;
  const set=(id,v)=>{ const e=document.getElementById(id); if(e && e.value!==v) e.value=v; };
  set('lc_r_'+i, lcE(r.r)); set('lc_t_'+i, lcE(r.t)); set('lc_l_'+i, lcE(r.l)); set('lc_z_'+i, lcE(r.z)); set('lc_p_'+i, lcE(r.p));
  const peg=lcPegVal(r), p=document.getElementById('lc_peg_'+i);
  if(p) p.innerHTML=(peg==null?'<span class="muted">—</span>':'₹ '+lcF(peg));
  const pc=document.getElementById('lc_pc_'+i); if(pc) pc.textContent=lcPctTxt(r);
}
function lcStats(){ const all=landingData.length, withL=landingData.filter(r=>r.l!=null);
  return {all, nL:withL.length, avg:withL.length?withL.reduce((a,r)=>a+r.l,0)/withL.length:0,
          nC:new Set(landingData.map(r=>r.c).filter(Boolean)).size, noC:landingData.filter(r=>!r.c).length}; }
function lcPaintHead(){ const S=lcStats(), set=(id,h)=>{ const e=document.getElementById(id); if(e) e.innerHTML=h; };
  set('lcHN', fmt(S.all)+'<small>items</small>');
  set('lcHL', fmt(S.nL)+'<small>of '+fmt(S.all)+'</small>');
  set('lcHC', fmt(S.nC)+'<small>in use</small>');
  set('lcHA', '₹ '+lcF(Math.round(S.avg))+'<small>per bottle</small>'); }
function lcDel(i){ const r=landingData[i]; if(!r) return;
  confirmAsk('Remove <strong>'+esc(r.f)+'</strong> from the Landing Cost File?<br><span class="muted">This price list only — no rate anywhere else in the app changes.</span>',
    function(){ landingData.splice(i,1); lcSave(); route(); toast('Removed', r.f, 'ok'); }); }

/* ---- ＋ Add item ---------------------------------------------------------------------------- */
function lcNewSet(f,v){
  const raw=String(v==null?'':v).trim();
  if(f==='f'||f==='c'){ _lcN[f]=raw.toUpperCase(); return; }
  const n=(raw===''?null:+evalNum(raw)), val=(n==null||!isFinite(n))?null:Math.round(n*10000)/10000;
  if(f==='tp'){ _lcN.tp=(val==null?lcTcs():val); }
  else { _lcN[f]=val; if(f==='t') _lcN.tT=(val!=null); if(f==='l') _lcN.lT=(val!=null); }
  if((f==='r'||f==='tp') && !_lcN.tT) _lcN.t = (_lcN.r==null?null:Math.round(_lcN.r*(_lcN.tp==null?lcTcs():_lcN.tp)/100*10000)/10000);
  if(f!=='l' && f!=='m' && f!=='z' && f!=='c' && !_lcN.lT){
    const has=(_lcN.r!=null||_lcN.t!=null||_lcN.s!=null||_lcN.o!=null);
    _lcN.l = has ? Math.round(((_lcN.r||0)+(_lcN.t||0)+(_lcN.s||0)+(_lcN.o||0))*10000)/10000 : null; }
  lcNewPaint();
}
function lcNewPaint(){ const set=(id,v)=>{ const e=$(id); if(e && e.value!==v) e.value=v; };
  set('#lcnT', lcE(_lcN.t)); set('#lcnL', lcE(_lcN.l));
  const h=$('#lcnSum'); if(h) h.innerHTML = _lcN.l!=null ? 'Landing <b>₹ '+lcF(_lcN.l)+'</b>' : '<span class="muted">Rate + TCS + fee + round</span>'; }
function lcNewClear(){ _lcN={tp:_lcN.tp}; ['#lcnF','#lcnC','#lcnZ','#lcnM','#lcnR','#lcnT','#lcnS','#lcnO','#lcnL'].forEach(s=>{ const e=$(s); if(e) e.value=''; });
  lcNewPaint(); const e=$('#lcnF'); if(e) e.focus(); }
function lcAdd(){
  const nm=String(_lcN.f||'').replace(/\s+/g,' ').trim().toUpperCase();
  if(!nm){ toast('Which item?','Type the item name first','err'); const e=$('#lcnF'); if(e) e.focus(); return; }
  const go=()=>{ const r={f:nm};
    ['m','r','t','s','o','z'].forEach(k=>{ if(_lcN[k]!=null) r[k]=_lcN[k]; });
    if(!r.z){ const z=lcSizeOf(nm); if(z) r.z=z; }
    r.q=1; if(r.r!=null) r.a=r.r;
    if(_lcN.lT && _lcN.l!=null) r.l=_lcN.l; else lcRecalc(r);
    const c=String(_lcN.c||'').trim().toUpperCase() || lcCatOf(r); if(c) r.c=c;
    landingData.unshift(r); lcSave(); _lcN={tp:_lcN.tp}; lcTab='all'; lcCatF=''; iq.lc=''; route();
    toast('Added to the price list', nm+(r.l!=null?' · landing ₹ '+lcF(r.l):' · no landing cost yet'),'ok');
    const e=$('#lcnF'); if(e) e.focus(); };
  const dup=landingData.find(r=>norm(r.f)===norm(nm));
  if(dup) confirmAsk('<strong>'+esc(nm)+'</strong> is already in this price list'+(dup.l!=null?' — landing <strong>₹ '+lcF(dup.l)+'</strong>':'')+'.<br><br>Add it a second time?', go);
  else go();
}

function lcRows(){
  const q=norm(iq.lc||'');
  return landingData.map((r,i)=>({i,r})).filter(x=>{
    if(q && !(norm(x.r.f).includes(q) || norm(x.r.c||'').includes(q))) return false;
    if(lcCatF && (x.r.c||'')!==lcCatF) return false;
    if(lcTab==='nol' && x.r.l!=null) return false;
    if(lcTab==='noc' && x.r.c) return false;
    return true;
  });
}
function lcSetTab(t){ lcTab=t; route(); }
var _lcQT=null;
function lcSearchType(v){ iq.lc=v; if(_lcQT) clearTimeout(_lcQT);            // the sheet is large — redraw once the typing pauses
  _lcQT=setTimeout(function(){ _lcQT=null; isearch('lc', iq.lc); }, 200); }
function lcSetCatF(v){ lcCatF=v||''; route(); }
function lcUpload(inp){
  const f=inp.files&&inp.files[0]; if(!f) return;
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page (xlsx.full.min.js)','err'); inp.value=''; return; }
  const rd=new FileReader();
  rd.onload=e=>{ try{
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
    let best=null;
    for(let si=0; si<wb.SheetNames.length && !best; si++){
      const grid=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[si]],{header:1,blankrows:false});
      for(let h=0;h<Math.min(grid.length,15);h++){
        const row=(grid[h]||[]).map(x=>norm(x));
        const c={ f:row.findIndex(x=>/(ROW LABEL|^ITEM|PRODUCT|DESCRIPTION|BRAND|NAME)/.test(x)),
                  m:row.findIndex(x=>/^MRP/.test(x)), r:row.findIndex(x=>/^RATE/.test(x)),
                  q:row.findIndex(x=>/^QTY|QUANTITY/.test(x)), a:row.findIndex(x=>/^AMOUNT/.test(x)),
                  t:row.findIndex(x=>/^TCS/.test(x)), s:row.findIndex(x=>/(SP|SPECIAL).*(PURPOSE|FEE)/.test(x)),
                  o:row.findIndex(x=>/ROUND/.test(x)), l:row.findIndex(x=>/LANDING/.test(x)) };
        if(c.f>=0 && c.l>=0){ best={grid, h, c}; break; }
      }
    }
    if(!best){ toast('Could not read it','No LANDING column with an item column was found in that file','err'); inp.value=''; return; }
    const grid=best.grid, h=best.h, c=best.c, rows=[];
    for(let i=h+1;i<grid.length;i++){
      const g=grid[i]||[]; const name=String(g[c.f]==null?'':g[c.f]).replace(/\s+/g,' ').trim();
      if(!name || /^(GRAND )?TOTAL/i.test(name)) continue;
      const o={f:name.toUpperCase()};
      [['m',c.m],['r',c.r],['q',c.q],['a',c.a],['t',c.t],['s',c.s],['o',c.o],['l',c.l]].forEach(p=>{
        const k=p[0], ix=p[1]; if(ix>=0){ const v=lcNum(g[ix]); if(v!=null) o[k]=Math.round(v*10000)/10000; } });
      let z=lcNum(g[c.l+1]);                                    // in their layout the size sits right after LANDING COST
      if(z!=null && (LC_SIZES.indexOf(z)<0 || (o.l!=null && Math.abs(z-o.l)<0.01))) z=null;   // beer rows repeat the landing value there
      if(z==null) z=lcSizeOf(name);
      if(z!=null) o.z=z;
      rows.push(o);
    }
    if(!rows.length){ toast('Nothing in it','That sheet has the columns but no item rows','err'); inp.value=''; return; }
    const withL=rows.filter(r=>r.l!=null).length;
    confirmAsk('Replace the Landing Cost File with <strong>'+esc(f.name)+'</strong>?<br><br>It has <strong>'+fmt(rows.length)+' items</strong> ('+fmt(withL)+' with a landing cost). The list now on this page ('+fmt(landingData.length)+' items) is replaced. <span class="muted">No rate anywhere else in the app changes.</span>',
      function(){ landingData=rows; lcCatFill(); lcSave(); route(); toast('Landing Cost File updated', fmt(rows.length)+' items from '+f.name,'ok'); });
  }catch(err){ toast('Could not read it', err.message,'err'); } finally { inp.value=''; } };
  rd.readAsArrayBuffer(f);
}
VIEWS.landing = () => {
  lcTcsMigrate(); lcCatFill();
  const rows=lcRows(), S=lcStats(), cats=lcCatList();
  const tabs=[['all','All',S.all],['nol','⚠ No landing ₹',S.all-S.nL],['noc','⚠ No category',S.noC]];
  const inp=(i,f,cls,extra)=>`<input class="lcin ${cls||''}" id="lc_${f}_${i}" value="${esc(lcE(landingData[i][f]))}" onchange="lcSetField(${i},'${f}',this.value)"${extra||''}>`;
  const body=rows.map((x,n)=>{
    const r=x.r, i=x.i, peg=lcPegVal(r);
    return `<tr>
      <td class="num muted lcn">${n+1}</td>
      <td class="lcnm"><input class="lcin nm" id="lc_f_${i}" value="${esc(r.f)}" title="${esc(r.f)}" onchange="lcSetField(${i},'f',this.value)"></td>
      <td><input class="lcin cat" id="lc_c_${i}" list="lcCatsDL" value="${esc(r.c||'')}" placeholder="—" onchange="lcSetField(${i},'c',this.value)"></td>
      <td class="num">${inp(i,'m','lcr')}</td>
      <td class="num">${inp(i,'r','lcr')}</td>
      <td class="num lctcs"><i id="lc_pc_${i}">${lcPctTxt(r)}</i>${inp(i,'t','lcr',' title="Rate × the TCS % set above the sheet — type another figure to keep your own"')}</td>
      <td class="num">${inp(i,'s','lcr')}</td>
      <td class="num">${inp(i,'o','lcr')}</td>
      <td class="num">${inp(i,'l','lcr land',' title="Rate + TCS + SP fee + Round off — type a figure to keep your own"')}</td>
      <td class="num">${inp(i,'z','lcr bsz',' placeholder="ml"')}</td>
      <td class="num">${inp(i,'p','lcr mlbox',' placeholder="'+lcPeg()+'" title="The ml this line is worked out per — 30, 60, 750 … blank uses the sheet figure"')}</td>
      <td class="num nowrap peg" id="lc_peg_${i}">${peg==null?'<span class="muted">—</span>':'₹ '+lcF(peg)}</td>
      <td class="center"><button class="btn rmx" onclick="lcDel(${i})" title="Remove this item">✕</button></td>
    </tr>`; }).join('')
   || `<tr><td colspan="13" class="center muted" style="padding:18px">Nothing matches — <a href="#" onclick="iq.lc='';lcTab='all';lcCatF='';route();return false" style="color:var(--gold)">show everything</a>.</td></tr>`;
  const nb=(id,ph,w,f,cls)=>`<input class="lcin nb ${cls||''}" id="${id}" placeholder="${ph}" style="width:${w}px" oninput="lcNewSet('${f}',this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();lcAdd();}if(event.key==='Escape')lcNewClear()">`;
  return `
    <div class="page-head"><div><h1>Landing Cost File</h1><p>Your landing-cost price list — every cell editable, the formula fills itself in. A reference list: it changes no rate by itself.</p></div>
      <div class="page-actions">
        <button class="btn btn-sm btn-gold" onclick="(function(){var e=$('#lcnF');if(e){e.scrollIntoView({block:'center',behavior:'smooth'});e.focus();}})()">＋ Add item</button>
        <label class="btn btn-sm" style="cursor:pointer">📂 Upload new file<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="lcUpload(this)"></label>
        <button class="btn btn-sm" onclick="expReport('landing','xlsx')" title="Download this sheet as Excel">📊 Excel</button>
        <button class="btn btn-sm" onclick="printSheet('landing')" title="Clean print — Save as PDF from the dialog">🖨 Print</button></div></div>
    <div class="card bcledger lchead">
      <div class="bh"><div class="t">Landing Cost File</div><div class="f">Landing cost <b>=</b> Rate <b>+</b> TCS <b>+</b> Special purpose fee <b>+</b> Round off</div>
        <div class="p">${fmt(S.all)} items · per bottle</div></div>
      <div class="bclh lr5">
        <div class="h c">Column</div><div class="h">Items in the file</div><div class="h">Landing ₹ given</div><div class="h">Categories</div><div class="h">Average landing ₹</div>
        <div class="k">Count</div>
        <div class="rs big" id="lcHN">${fmt(S.all)}<small>items</small></div>
        <div class="rs big${S.nL===S.all?'':' mu'}" id="lcHL">${fmt(S.nL)}<small>of ${fmt(S.all)}</small></div>
        <div class="rs big" id="lcHC">${fmt(S.nC)}<small>in use</small></div>
        <div class="rs big hi" id="lcHA">₹ ${lcF(Math.round(S.avg))}<small>per bottle</small></div>
      </div>
      <div class="muted lcnote">Type in any box and it saves at once. <strong>Rate · TCS · SP fee · Round off</strong> → the landing cost is worked out again; a landing cost you type yourself is kept. <strong>Category</strong> comes from your Beverage Control sheet. This is a price list only — Liquor Room · Bar Stock Issue · Beverage Control still value everything at <strong>your Item Master rate</strong> (then the latest invoice rate, then MRP).</div>
    </div>
    <div class="card barinv laydense lctbl">
      <div class="card-head" style="flex-wrap:wrap;gap:8px 14px"><div><h3>Price list</h3><p id="lcShown">${fmt(rows.length)} shown${iq.lc?' · matching “'+esc(iq.lc)+'”':''}</p></div>
        <div class="flex gap-8 items-center" style="flex-wrap:wrap">
          <div class="tabs" style="margin:0">${tabs.map(t=>`<div class="tab ${lcTab===t[0]?'active':''}" onclick="lcSetTab('${t[0]}')">${t[1]} (${fmt(t[2])})</div>`).join('')}</div>
          <span class="lcset" title="Every line is worked out at this percentage">TCS
            <input class="lcin pct" id="lcTcsBox" value="${lcTcs()}" onchange="lcSetTcs(this.value)">%
            <button class="btn btn-xs" onclick="lcApplyTcsAsk()" title="Work TCS out again on every line at this percentage">Apply to all</button></span>
          <span class="lcset" title="The ml used by a line that has none of its own — each line can carry its own">ML
            <input class="lcin pct" id="lcPegBox" value="${lcPeg()}" onchange="lcSetPeg(this.value)">
            <button class="btn btn-xs" onclick="lcApplyPegAsk()" title="Put this ml on every line">Apply to all</button></span>
          <select class="lcin sel" style="width:150px" onchange="lcSetCatF(this.value)"><option value="">All categories</option>${cats.map(c=>`<option value="${esc(c)}"${lcCatF===c?' selected':''}>${esc(c)}</option>`).join('')}</select>
          <div class="search lrq"><span>🔎</span><input id="searchBox" placeholder="Search item / category…" value="${esc(iq.lc||'')}" oninput="lcSearchType(this.value)" onkeydown="if(event.key==='Escape'){this.value='';lcSearchType('');}"></div>
        </div></div>
      <div class="lcadd noprint">
        <span class="lb">＋ New item</span>
        ${nb('lcnF','Item name',196,'f','nm')}
        <input class="lcin nb cat" id="lcnC" list="lcCatsDL" placeholder="Category" style="width:112px" oninput="lcNewSet('c',this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();lcAdd();}">
        ${nb('lcnZ','Size',58,'z','lcr')}${nb('lcnM','MRP',64,'m','lcr')}${nb('lcnR','Rate',74,'r','lcr')}
        <span class="tp">TCS <input class="lcin nb lcr" id="lcnTp" value="${lcTcs()}" style="width:34px" oninput="lcNewSet('tp',this.value)">%</span>
        ${nb('lcnT','TCS',60,'t','lcr')}${nb('lcnS','SP fee',62,'s','lcr')}${nb('lcnO','Round',58,'o','lcr')}${nb('lcnL','Landing',74,'l','lcr land')}
        <span class="sum" id="lcnSum"><span class="muted">Rate + TCS + fee + round</span></span>
        <button class="btn btn-sm btn-gold" id="lcnAdd" onclick="lcAdd()">＋ Add</button>
        <button class="btn btn-sm" onclick="lcNewClear()" title="Clear this row">✕</button>
      </div>
      <div class="table-wrap" style="max-height:58vh;overflow:auto"><table class="tbl">
      <thead><tr><th style="width:34px">#</th><th style="min-width:300px">Item</th><th style="width:110px">Category</th>
        <th class="right" style="width:72px">MRP ₹</th><th class="right" style="width:80px">Rate ₹</th>
        <th class="right" style="width:78px" title="Rate × the TCS % set above the sheet — each box shows the % that line is actually at">TCS ₹</th>
        <th class="right nowrap" style="width:72px">SP Fee ₹</th><th class="right" style="width:66px">Round ₹</th>
        <th class="right nowrap" style="width:88px" title="Rate + TCS + SP fee + Round off">Landing ₹</th>
        <th class="right nowrap" style="width:78px" title="The bottle size in ml">Bottle Size/ML</th>
        <th class="right nowrap lcpegth" style="width:54px" title="The ml each line is worked out per — type any figure on any line (30, 40, 750 …)">ML</th>
        <th class="right nowrap" style="width:84px" title="Landing cost ÷ Bottle Size/ML × ML — worked out here, line by line">₹ / ML</th>
        <th style="width:30px"></th></tr></thead>
      <tbody>${body}</tbody>
      </table></div>
      <datalist id="lcCatsDL">${cats.map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
    </div>`;
};

/* ============================================================
   ESTEEMED LIFTING CALCULATION (v2.56.0, renamed v2.60.1) — what to lift from BEVCO, priced at the Landing Cost File.
   One ledger box: the lines already on the order, then the live entry row (item search → category ·
   size · landing ₹ fill themselves from the Landing Cost File → qty → Enter), then the GRAND TOTAL
   ESTEEMED. Every cell of a saved line stays editable and ✕ removes it.
   Stored per company as `lifting`. It PLANS only — no stock, no rate and no sheet anywhere else in
   the app is touched by this page.
   ============================================================ */
let liftData = bls('lifting', []);
var _lf={i:-1,q:'',qty:'',hits:[],sel:0};      // the live entry row
var _lfLast='';                                // the line just added (green flash)
function lfSave(){ bsv('lifting', liftData); }
function lfLandRow(name){ const n=norm(name);  // the Landing Cost File line for this item
  for(let i=0;i<landingData.length;i++){ if(norm(landingData[i].f)===n) return landingData[i]; } return null; }
const LF_CASE={'BEER':24,'ALCOPOPS':24,'DRAUGHT BEER':1};      // the client's rule: beer & breezer 24 a case, a keg is one, everything else 12
function lfPerCat(cat){ const c=String(cat||'').toUpperCase().trim(); return LF_CASE[c]!=null?LF_CASE[c]:12; }
function lfPer(r){ const v=+(r&&r.cs); return (isFinite(v)&&v>0)?v:lfPerCat(r&&r.cat); }   // a line may carry its own pack size
function lfCases(r){ const p=lfPer(r); return p>0?Math.round((+r.qty||0)/p*100)/100:0; }
function lfGross(r){ const q=+r.qty||0, l=(r.land==null?0:+r.land||0); return q*l; }
function lfDisc(r){ const g=lfGross(r);                // a line's discount — ₹ typed, or "5%" of qty × landing
  const d=(r.dcp!=null)?g*(+r.dcp||0)/100:(+r.dc||0); return Math.min(Math.max(d,0),g); }
function lfAmt(r){ return lfGross(r)-lfDisc(r); }
function lfDiscTxt(r){ return r.dcp!=null?lcE(r.dcp)+'%':lcE(r.dc); }
function lfDiscParse(v){ const raw=String(v==null?'':v).trim().replace(/₹/g,''); if(!raw) return {};
  const pc=/%$/.test(raw), n=+evalNum(raw.replace(/%$/,'').trim());
  if(!isFinite(n)||n<=0) return {};
  return pc?{dcp:Math.round(Math.min(n,100)*100)/100}:{dc:Math.round(n*100)/100}; }
function lfByCat(){                                     // what the lifting is made of, biggest ₹ first
  const m={};
  liftData.forEach(r=>{ const c=(r.cat||'').trim()||'— no category';
    const o=m[c]||(m[c]={cat:c, amt:0, qty:0, cs:0, n:0});
    o.amt+=lfAmt(r); o.qty+=(+r.qty||0); o.cs+=lfCases(r); o.n++; });
  return Object.keys(m).map(k=>m[k]).sort((a,b)=>b.amt-a.amt||b.qty-a.qty);
}
function lfLegHtml(){
  const cats=lfByCat(), T=lfTot();
  if(!cats.length) return '<div class="none">Add a few lines and the share of each category shows here.</div>';
  const row=(x,i)=>`<i style="background:${DBVIVID[i%DBVIVID.length]}"></i>`+
    `<span class="nm">${esc(x.cat)}</span>`+
    `<span class="q">${lcF(Math.round(x.cs*100)/100)} cs · ${fmt(x.qty)} btl</span>`+
    `<span class="p">${T.a>0?(x.amt/T.a*100).toFixed(1):'0.0'}%</span>`+
    `<span class="a">₹ ${lcF(Math.round(x.amt))}</span>`;
  return cats.map(row).join('')+
    `<i class="t"></i><span class="nm t">TOTAL · ${fmt(cats.length)} categor${cats.length===1?'y':'ies'}</span>`+
    `<span class="q t">${lcF(T.cs)} cs · ${fmt(T.q)} btl</span><span class="p t">100%</span>`+
    `<span class="a t">₹ ${lcF(Math.round(T.a))}</span>`;
}
var _lfPie=null;
function lfPieDraw(){                                   // redrawn on render, refreshed in place on an edit
  const el=$('#lfPie'); if(!el || typeof Chart==='undefined') return;
  const cats=lfByCat();
  const data={labels:cats.map(x=>x.cat), datasets:[{data:cats.map(x=>Math.round(x.amt)),
    backgroundColor:cats.map((x,i)=>DBVIVID[i%DBVIVID.length]), borderColor:'rgba(0,0,0,.35)', borderWidth:2}]};
  if(_lfPie && _lfPie.canvas===el){ _lfPie.data=data; _lfPie.update('none'); return; }
  _lfPie=new Chart(el,{type:'doughnut', data:data, options:{cutout:'62%', responsive:true, maintainAspectRatio:false,
    plugins:{legend:{display:false}, tooltip:{callbacks:{label:function(c){ const t=c.dataset.data.reduce((a,b)=>a+b,0)||1;
      return ' ₹ '+lcF(c.parsed)+'  ·  '+(c.parsed/t*100).toFixed(1)+'%'; }}}}}});
  CHARTS.push(_lfPie);
}
function lfTot(list){ const L=list||liftData; let q=0,a=0,d=0,miss=0,cs=0;
  L.forEach(r=>{ q+=(+r.qty||0); a+=lfAmt(r); d+=lfDisc(r); cs+=lfCases(r); if(r.land==null) miss++; });
  return {n:L.length, q, a, d, miss, cs:Math.round(cs*100)/100}; }
function lfRows(){ const q=norm(iq.lf||'');
  return liftData.map((r,i)=>({i,r})).filter(x=> !q || norm(x.r.item).includes(q) || norm(x.r.cat||'').includes(q)); }

/* ---- the live entry row ---- */
function lfHits(q){ const n=norm(q); if(!n) return [];
  const st=[], ct=[];
  for(let i=0;i<landingData.length;i++){ const r=landingData[i], rn=norm(r.f);
    if(rn.indexOf(n)===0){ if(st.length<8) st.push(i); }
    else if(rn.indexOf(n)>=0 || norm(r.c||'').indexOf(n)>=0){ if(ct.length<8) ct.push(i); } }
  return st.concat(ct).slice(0,8); }
function lfType(v){ _lf.q=v; _lf.i=-1; _lf.sel=0; _lf.hits=lfHits(v); lfDD(); lfLive(); }
function lfDD(){ const d=$('#lfDD'); if(!d) return;
  if(!_lf.hits.length){ d.innerHTML=''; d.classList.remove('open'); return; }
  d.innerHTML=_lf.hits.map((ix,k)=>{ const r=landingData[ix];
    return `<div class="o${k===_lf.sel?' on':''}" onmousedown="event.preventDefault();lfPick(${ix})">
      <span class="nm">${esc(r.f)}</span><span class="gp">${esc(r.c||'—')}${r.z?' · '+fmt(r.z)+' ml':''}</span>
      <span class="st${r.l==null?' z':''}">${r.l==null?'no price':'₹ '+lcF(r.l)}</span></div>`; }).join('');
  d.classList.add('open'); }
function lfPick(ix){ const r=landingData[ix]; if(!r) return;
  _lf.i=ix; _lf.q=r.f; const b=$('#lfItem'); if(b) b.value=r.f;
  _lf.hits=[]; lfDD(); lfLive(); const q=$('#lfQty'); if(q){ q.focus(); q.select(); } }
function lfPicked(){ if(_lf.i>=0) return landingData[_lf.i]; return _lf.q?lfLandRow(_lf.q):null; }
function lfLive(){ const r=lfPicked(), set=(id,h)=>{ const e=$(id); if(e) e.innerHTML=h; };
  set('#lfCat', r&&r.c?`<span class="pill gray">${esc(r.c)}</span>`:'<span class="mu">—</span>');
  set('#lfSize', r&&r.z?`<b>${fmt(r.z)}</b><small>ml</small>`:'<span class="mu">—</span>');
  const land=(r&&r.l!=null)?r.l:null;
  set('#lfLand', land==null?'<span class="mu">—</span>':`<b>₹ ${lcF(land)}</b>`);
  const q=+evalNum(String(_lf.qty||'').trim())||0;
  const dd=lfDiscParse(_lf.dc), dv=(land!=null&&q>0)?lfDisc(Object.assign({qty:q,land:land},dd)):0;
  set('#lfAmt', (land!=null&&q>0)?`<b class="tot">₹ ${lcF(land*q-dv)}</b>`:'<span class="mu">—</span>');
  const pe=$('#lfPer'); if(pe && !_lf.perT && pe.value!==String(lfPerCat(r&&r.c))) pe.value=lfPerCat(r&&r.c); }
function lfQtyType(v){ _lf.qty=v; const c=$('#lfCase');
  if(c){ const p=lfPerNow(), q=+evalNum(String(v||'').trim());
    c.value=(isFinite(q)&&q>0&&p>0)?String(Math.round(q/p*100)/100):''; }
  lfLive(); }
function lfPerNow(){ const v=+evalNum(String(_lf.per||'').trim()); if(isFinite(v)&&v>0) return v;
  const r=lfPicked(); return lfPerCat(r&&r.c); }
function lfPerType(v){ _lf.per=v; _lf.perT=(String(v||'').trim()!=='');
  const c=$('#lfCase'); if(c && String(c.value||'').trim()!=='') lfCaseType(c.value); else lfLive(); }
function lfCaseType(v){ const p=lfPerNow(), n=+evalNum(String(v||'').trim());
  _lf.qty=(isFinite(n)&&n>0&&p>0)?String(Math.round(n*p*1000)/1000):'';
  const q=$('#lfQty'); if(q) q.value=_lf.qty; lfLive(); }
function lfCaseKey(e){ if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey&&String(_lf.qty||'').trim()!=='')){ e.preventDefault(); lfAdd(); } }
function lfBlur(){ setTimeout(function(){ const d=$('#lfDD'); if(d){ d.innerHTML=''; d.classList.remove('open'); }
  if(_lf.i<0 && _lf.q){ const ex=lfLandRow(_lf.q); if(ex){ _lf.i=landingData.indexOf(ex); const b=$('#lfItem'); if(b) b.value=ex.f; lfLive(); } } },150); }
function lfItemKey(e){ const k=e.key;
  if(k==='ArrowDown'||k==='ArrowUp'){ if(!_lf.hits.length) return; e.preventDefault();
    _lf.sel=(_lf.sel+(k==='ArrowDown'?1:_lf.hits.length-1))%_lf.hits.length; lfDD(); return; }
  if(k==='Enter'||k==='Tab'){ if(_lf.hits.length){ e.preventDefault(); lfPick(_lf.hits[_lf.sel]); return; }
    if(k==='Enter'){ e.preventDefault(); const q=$('#lfQty'); if(q) q.focus(); } return; }
  if(k==='Escape'){ _lf={i:-1,q:'',qty:_lf.qty,hits:[],sel:0,per:_lf.per,perT:_lf.perT,cs:_lf.cs}; const b=$('#lfItem'); if(b) b.value=''; lfDD(); lfLive(); } }
function lfQtyKey(e){ const k=e.key;
  if(k==='Enter'||(k==='Tab'&&!e.shiftKey)){ if(String(_lf.qty||'').trim()===''){ if(k==='Enter'){ e.preventDefault(); const b=$('#lfItem'); if(b) b.focus(); } return; }
    e.preventDefault(); lfAdd(); return; }
  if(k==='ArrowUp'){ e.preventDefault(); const b=$('#lfItem'); if(b) b.focus(); } }
function lfAdd(){
  const p=lfPicked();
  const nm=p?p.f:String(_lf.q||'').replace(/\s+/g,' ').trim().toUpperCase();
  if(!nm){ toast('Which item?','Search the item first — the price comes from the Landing Cost File','err'); const b=$('#lfItem'); if(b) b.focus(); return; }
  const q=+evalNum(String(_lf.qty||'').trim());
  if(!isFinite(q)||q<=0){ toast('How many?','Type the bottles to lift','err'); const e=$('#lfQty'); if(e){ e.focus(); e.select(); } return; }
  const row={ id:'lf'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), item:nm,
    cat:p?(p.c||''):'', z:p?(p.z||null):null, land:(p&&p.l!=null)?p.l:null, qty:Math.round(q*1000)/1000 };
  { const pn=lfPerNow(); if(pn>0 && pn!==lfPerCat(row.cat)) row.cs=pn; }       // a pack size typed by hand travels with the line
  Object.assign(row, lfDiscParse(_lf.dc));                                       // the discount typed in the entry row
  liftData.push(row); lfSave(); _lfLast=row.id;
  _lf={i:-1,q:'',qty:'',hits:[],sel:0,per:(_lf.perT?_lf.per:''),perT:_lf.perT,cs:''};   // a typed pack size stays for the next line
  routeQuiet();
  const b=$('#lfItem'); if(b){ b.focus(); try{ b.scrollIntoView({block:'nearest'}); }catch(e){} }
  toast('Added to the lifting', nm+' × '+fmt(row.qty)+(row.land!=null?' · ₹ '+lcF(row.land*row.qty):' — no landing price in the file, type one'), row.land!=null?'ok':'err'); }

/* ---- a saved line ---- */
function lfSetField(i,f,v){
  const r=liftData[i]; if(!r) return;
  if(f==='item'){ const nm=String(v||'').replace(/\s+/g,' ').trim().toUpperCase();
    if(!nm){ route(); return; }
    r.item=nm; const p=lfLandRow(nm);
    if(p){ r.cat=p.c||''; r.z=p.z||null; r.land=(p.l!=null?p.l:null); }
    lfSave(); routeQuiet(); return; }
  if(f==='cat'){ r.cat=String(v||'').trim().toUpperCase(); lfSave(); return; }   // nothing to work out again
  if(f==='disc'){ delete r.dc; delete r.dcp; Object.assign(r, lfDiscParse(v)); lfSave(); lfPaint(i); return; }   // ₹ or "5%"
  const raw=String(v==null?'':v).trim(), n=(raw===''?null:+evalNum(raw));
  const val=(n==null||!isFinite(n))?null:Math.round(n*10000)/10000;
  if(f==='per'){ if(val==null||val<=0) delete r.cs; else r.cs=Math.round(val*1000)/1000;   // bottles in one case — the bottles stay, the case count follows
    lfSave(); lfPaint(i); return; }
  if(f==='case'){ if(val==null||val<=0){ toast('Cases?','Type how many cases — or type the bottles in QTY','err'); lfPaint(i); return; }
    r.qty=Math.round(val*lfPer(r)*1000)/1000; lfSave(); lfPaint(i); return; }
  if(f==='qty'){ if(val==null||val<=0){ toast('Bottles?','Type a number bigger than 0 — ✕ removes the line','err'); routeQuiet(); return; } r.qty=val; }
  else if(val==null) r[f]=null; else r[f]=val;
  lfSave(); lfPaint(i); }        // in place — the page never jumps while typing
function lfPaintTot(){                                   // grand total + head, in place (v2.57.0)
  const T=lfTot(), set=(id,h)=>{ const e=document.getElementById(id); if(e) e.innerHTML=h; };
  set('lfGTq', '<b>'+fmt(T.q)+'</b>'); set('lfGTcs', '<b>'+lcF(T.cs)+'</b>'); set('lfGTa', '₹ '+lcF(Math.round(T.a)));
  set('lfGTd', T.d?'− ₹ '+lcF(Math.round(T.d)):'');
  set('lfGTavg', T.q?'₹ '+lcF(Math.round(T.a/T.q)):'');
  set('lfHN', fmt(T.n)+'<small>items</small>'); set('lfHQ', lcF(T.cs)+'<small>cases · '+fmt(T.q)+' btl</small>');
  set('lfHAvg', '₹ '+lcF(T.q?Math.round(T.a/T.q):0)+'<small>per bottle</small>');
  set('lfHTot', '₹ '+lcF(Math.round(T.a))+'<small>esteemed</small>');
  set('lfPieTot', '₹ '+lcF(Math.round(T.a)));
  const lg=document.getElementById('lfLeg'); if(lg) lg.innerHTML=lfLegHtml();
  try{ lfPieDraw(); }catch(e){} }
function lfPaint(i){ const r=liftData[i]; if(!r) return;
  const set=(id,v)=>{ const e=document.getElementById(id); if(e && e.value!==v) e.value=v; };
  set('lf_qty_'+i, lcE(r.qty)); set('lf_case_'+i, lcE(lfCases(r)));
  set('lf_per_'+i, lcE(lfPer(r))); set('lf_disc_'+i, lfDiscTxt(r));
  const a=document.getElementById('lf_amt_'+i);
  if(a) a.innerHTML=(r.land==null?'<span class="mu">no price</span>':'₹ '+lcF(lfAmt(r)));
  lfPaintTot(); }
function lfDel(i){ const r=liftData[i]; if(!r) return;
  confirmAsk('Take <strong>'+esc(r.item)+'</strong> off the lifting?<br><span class="muted">This order sheet only — nothing else in the app changes.</span>',
    function(){ liftData.splice(i,1); lfSave(); routeQuiet(); toast('Removed', r.item,'ok'); }); }
function lfClearAll(){ const T=lfTot();
  if(!T.n){ toast('Nothing to clear','The lifting is empty','err'); return; }
  confirmAsk('Clear the whole lifting?<br><br><strong>'+fmt(T.n)+' lines · '+fmt(T.q)+' bottles · ₹ '+lcF(Math.round(T.a))+'</strong> go.<br><span class="muted">This order sheet only — nothing else in the app changes.</span>',
    function(){ liftData=[]; lfSave(); routeQuiet(); toast('Lifting cleared','','ok'); }); }
function _lfAoa(){
  const T=lfTot();
  const a=[[ (cfg.company||'TRAFFIC GASTROPUB')+' — Esteemed Lifting Calculation' ], [ 'Date', new Date().toISOString().slice(0,10) ], [],
    ['#','Item','Category','Size ml','Landing ₹','Case','Per case','Qty','Discount ₹','Amount ₹']];
  liftData.forEach((r,i)=>a.push([i+1, r.item, r.cat||'', r.z==null?'':r.z, r.land==null?'':r.land, lfCases(r), lfPer(r), r.qty, Math.round(lfDisc(r)*100)/100, Math.round(lfAmt(r)*100)/100]));
  a.push(['','GRAND TOTAL ESTEEMED','','','', T.cs, '', T.q, Math.round(T.d*100)/100, Math.round(T.a*100)/100]);
  return a; }

VIEWS.lifting = () => {
  lcTcsMigrate(); lcCatFill();      // the price file settles its 2 % TCS and its categories even if that page was never opened
  (function(){ let ch=0;                  // a line still missing its category / size / price takes them from the price file
    liftData.forEach(r=>{ if(r.cat&&r.z!=null&&r.land!=null) return; const p=lfLandRow(r.item); if(!p) return;
      if(!r.cat&&p.c){ r.cat=p.c; ch++; } if(r.z==null&&p.z){ r.z=p.z; ch++; } if(r.land==null&&p.l!=null){ r.land=p.l; ch++; } });
    if(ch) lfSave(); })();
  const rows=lfRows(), T=lfTot(), TS=lfTot(rows.map(x=>x.r));
  const cell=(i,f,cls,extra)=>`<input class="lcin ${cls||''}" value="${esc(f==='qty'||f==='land'||f==='z'?lcE(liftData[i][f]):(liftData[i][f]||''))}" onchange="lfSetField(${i},'${f}',this.value)"${extra||''}>`;
  const lines=rows.map((x,n)=>{
    const r=x.r, i=x.i, amt=lfAmt(r);
    return `<div class="n${r.id===_lfLast?' new':''}">${n+1}</div>
      <div class="it${r.id===_lfLast?' new':''}"><input class="lcin nm" value="${esc(r.item)}" title="${esc(r.item)}" list="lfItemsDL" onchange="lfSetField(${i},'item',this.value)"></div>
      <div class="${r.id===_lfLast?'new':''}">${cell(i,'cat','cat',' placeholder="—"')}</div>
      <div class="r${r.id===_lfLast?' new':''}">${cell(i,'z','lcr bsz',' placeholder="ml"')}</div>
      <div class="r${r.id===_lfLast?' new':''}">${cell(i,'land','lcr land',' placeholder="₹" title="From the Landing Cost File — type another figure for this order only"')}</div>
      <div class="r cs${r.id===_lfLast?' new':''}"><span class="mul">×</span><input class="lcin per" id="lf_per_${i}" value="${esc(lcE(lfPer(r)))}" title="Bottles in one case — type your own (24, 12, 6 …). The bottles stay as they are and the case count follows; type the cases again to re-fill." onchange="lfSetField(${i},'per',this.value)"><input class="lcin lcr case" id="lf_case_${i}" value="${esc(lcE(lfCases(r)))}" title="Cases — beer &amp; breezer 24 a case, liquor 12, a keg 1" onchange="lfSetField(${i},'case',this.value)"></div>
      <div class="r${r.id===_lfLast?' new':''}"><input class="lcin lcr qty" id="lf_qty_${i}" value="${esc(lcE(r.qty))}" title="Bottles" onchange="lfSetField(${i},'qty',this.value)"></div>
      <div class="r${r.id===_lfLast?' new':''}"><input class="lcin lcr disc" id="lf_disc_${i}" value="${esc(lfDiscTxt(r))}" placeholder="—" title="Discount on this line — type ₹ (500) or a percent (5%)" onchange="lfSetField(${i},'disc',this.value)"></div>
      <div class="r amt${r.id===_lfLast?' new':''}" id="lf_amt_${i}">${r.land==null?'<span class="mu">no price</span>':'₹ '+lcF(amt)}</div>
      <div class="x${r.id===_lfLast?' new':''}"><button class="btn rmx" onclick="lfDel(${i})" title="Take this line off">✕</button></div>`; }).join('')
   || `<div class="empty">${liftData.length?'No line matches “'+esc(iq.lf||'')+'”':'Nothing on the lifting yet — search an item below and press Enter.'}</div>`;
  return `
    <div class="page-head"><div><h1>Esteemed Lifting Calculation</h1><p>What to lift from BEVCO, priced at your Landing Cost File. An order sheet only — no stock and no rate anywhere else changes.</p></div>
      <div class="page-actions">
        <button class="btn btn-sm" onclick="expReport('lifting','xlsx')" title="Download this lifting as Excel">📊 Excel</button>
        <button class="btn btn-sm" onclick="printSheet('lifting')" title="Clean print — Save as PDF from the dialog">🖨 Print</button>
        ${liftData.length?`<button class="btn btn-sm" style="color:var(--red)" onclick="lfClearAll()" title="Empty the lifting">🗑️ Clear all</button>`:''}</div></div>
    <div class="card bcledger lchead">
      <div class="bh"><div class="t">Esteemed Lifting Calculation</div><div class="f">Amount <b>=</b> Qty <b>×</b> Landing ₹ <b>−</b> Discount <span class="muted">· the landing price comes from the Landing Cost File</span></div>
        <div class="p">${fmt(T.n)} lines · ${lcF(T.cs)} cases · ${fmt(T.q)} bottles</div></div>
      <div class="bclh lr5">
        <div class="h c">Column</div><div class="h">Lines</div><div class="h">Cases · Bottles</div><div class="h">Average ₹ / bottle</div><div class="h">Grand Total Esteemed</div>
        <div class="k">Lifting</div>
        <div class="rs big" id="lfHN">${fmt(T.n)}<small>items</small></div>
        <div class="rs big" id="lfHQ">${lcF(T.cs)}<small>cases · ${fmt(T.q)} btl</small></div>
        <div class="rs big" id="lfHAvg">₹ ${lcF(T.q?Math.round(T.a/T.q):0)}<small>per bottle</small></div>
        <div class="rs big hi" id="lfHTot">₹ ${lcF(Math.round(T.a))}<small>esteemed</small></div>
      </div>
      ${T.miss?`<div class="lcnote" style="color:var(--red)">⚠ ${fmt(T.miss)} line${T.miss>1?'s have':' has'} no landing price in the Landing Cost File — type the ₹ in the line, or set it on that page.</div>`:''}
    </div>
    <div class="card bcledger lfslip">
      <div class="bh"><div class="t">Lifting Sheet</div>
        <div class="dt"><span class="search lrq" style="min-width:210px"><span>🔎</span><input id="searchBox" placeholder="Search item / category…" value="${esc(iq.lf||'')}" oninput="isearch('lf',this.value)" onkeydown="if(event.key==='Escape'){this.value='';isearch('lf','');}"></span></div>
        <div class="p">${iq.lf?fmt(rows.length)+' of '+fmt(T.n)+' shown · ₹ '+lcF(Math.round(TS.a)):fmt(T.n)+' lines'}</div></div>
      <div class="lfg">
        <div class="h c">#</div><div class="h">Item</div><div class="h">Category</div><div class="h r">Size</div>
        <div class="h r">Landing ₹</div><div class="h r" title="Beer &amp; breezer 24 bottles a case · liquor 12 · a keg 1">Case</div><div class="h r">Qty</div><div class="h r" title="₹ or % — taken off qty × landing">Discount</div><div class="h r">Amount ₹</div><div class="h c"></div>
        <div id="lfLines" style="display:contents">${lines}</div>
        <div class="lv n">→</div>
        <div class="lv it"><input class="msin" id="lfItem" autocomplete="off" placeholder="Search an item from the Landing Cost File…" value="${esc(_lf.q||'')}" oninput="lfType(this.value)" onkeydown="lfItemKey(event)" onblur="lfBlur()"><div class="msdd" id="lfDD"></div></div>
        <div class="lv" id="lfCat"><span class="mu">—</span></div>
        <div class="lv r sz" id="lfSize"><span class="mu">—</span></div>
        <div class="lv r ld" id="lfLand"><span class="mu">—</span></div>
        <div class="lv r cs"><span class="mul">×</span><input class="msin per" id="lfPer" value="${esc(_lf.per||String(lfPerCat(lfPicked()&&lfPicked().c)))}" oninput="lfPerType(this.value)" onkeydown="lfCaseKey(event)" title="Bottles in one case — beer &amp; breezer 24, liquor 12, a keg 1. Type your own for this item."><input class="msin q cse" id="lfCase" placeholder="case" value="${esc(_lf.cs||'')}" oninput="lfCaseType(this.value);_lf.cs=this.value" onkeydown="lfCaseKey(event)" title="Type the cases — the bottles fill themselves"></div>
        <div class="lv r"><input class="msin q" id="lfQty" type="number" min="0" step="1" placeholder="0" value="${esc(_lf.qty||'')}" oninput="lfQtyType(this.value)" onkeydown="lfQtyKey(event)"></div>
        <div class="lv r"><input class="msin q dsc" id="lfDisc" placeholder="₹ / %" value="${esc(_lf.dc||'')}" oninput="_lf.dc=this.value;lfLive()" onkeydown="lfCaseKey(event)" title="Discount — type ₹ (500) or a percent (5%)"></div>
        <div class="lv r am" id="lfAmt"><span class="mu">—</span></div>
        <div class="lv x"><button class="btn btn-gold" onclick="lfAdd()" title="Add this item — the next line opens by itself">＋</button></div>
        <div class="gt c">Σ</div><div class="gt">GRAND TOTAL ESTEEMED</div><div class="gt"></div><div class="gt"></div>
        <div class="gt r" id="lfGTavg">${T.q?'₹ '+lcF(Math.round(T.a/T.q)):''}</div><div class="gt r" id="lfGTcs"><b>${lcF(T.cs)}</b></div><div class="gt r" id="lfGTq"><b>${fmt(T.q)}</b></div>
        <div class="gt r dsc" id="lfGTd">${T.d?'− ₹ '+lcF(Math.round(T.d)):''}</div>
        <div class="gt r tot" id="lfGTa">₹ ${lcF(Math.round(T.a))}</div><div class="gt"></div>
      </div>
      <datalist id="lfItemsDL">${landingData.slice(0,600).map(r=>`<option value="${esc(r.f)}">`).join('')}</datalist>
    </div>
    <div class="card lfpie">
      <div class="card-head"><div><h3>❖ Category share</h3><p>How much of this lifting is whisky, vodka, beer … — share of the esteemed amount</p></div></div>
      <div class="card-body pb">
        <div class="dchart"><canvas id="lfPie"></canvas><div class="ctr"><b id="lfPieTot">₹ ${lcF(Math.round(T.a))}</b><span>Esteemed</span></div></div>
        <div class="lfleg" id="lfLeg">${lfLegHtml()}</div>
      </div>
    </div>`;
};
AFTER.lifting = () => { try{ lfPieDraw(); }catch(e){}
  const b=$('#lfItem');
  if(b && (!document.activeElement || document.activeElement===document.body) && window.scrollY<80) b.focus(); };

const REPORTS=[
  {id:'allone',  name:'All in One Report',              ico:'🗂️',
    pack:['bev','lroom','recv','mrd','cksale','stsale','top15ck','top15st','catbreak']},
  {id:'monthend',name:'Month End Report',               ico:'📅',
    pack:['recv','lroom','bev']},
  {id:'bev',     name:'Beverage Control Report',        ico:'🍾'},
  {id:'lroom',   name:'Liquor Room Report',             ico:'🏬'},
  {id:'recv',    name:'Purchase Report',          ico:'📦'},
  {id:'mrd',     name:'Bar Stock Issue Report',               ico:'🔁'},
  {id:'cksale',  name:'Cocktail Sale Report',           ico:'🍹'},
  {id:'stsale',  name:'Straight Liquor Sale Report',    ico:'🥃'},
  {id:'top15ck', name:'Top 15 Cocktails — High & Low',  ico:'🏆'},
  {id:'top15st', name:'Top 15 Straight — High & Low',   ico:'🎖️'},
  {id:'catbreak',name:'Category Breakdown Sale Report', ico:'📊'},
];
// items whose physical Closing is empty/low (real, from entered stock)
function lowStockList(){ const out=[];
  tallyItems.forEach(t=>{ const iv=invGet(t.name); if(!(iv.openBL!=null||iv.closeBL!=null)) return;   // only active items
    const u=tallyUnit(t), close=fnum(iv.closeBL);
    if(u==='pcs'){ if(close<=0) out.push({name:t.name,cat:t.category,closing:0,u,status:'OUT',sev:2});
      else if(close<6) out.push({name:t.name,cat:t.category,closing:close,u,status:'LOW',sev:1}); }
    else { const sl=sizeOf(t.name), ml=Math.round(toLitres(close,sl)*1000), sizeMl=Math.round(sl*1000);
      if(ml<=0) out.push({name:t.name,cat:t.category,closing:0,u,status:'OUT',sev:2});
      else if(ml<sizeMl) out.push({name:t.name,cat:t.category,closing:ml,u,status:'LOW',sev:1}); } });
  return out.sort((a,b)=>b.sev-a.sev||a.name.localeCompare(b.name)); }
function _rptName(id){ const r=REPORTS.find(x=>x.id===id); if(r) return r.name;
  return id==='landing' ? 'Landing Cost File' : id==='lifting' ? 'Esteemed Lifting Calculation' : id; }   // sheets with a page but no report card (v2.52.0)
function reportAoa(id){
  if(id==='landing') return _lcAoa();   // its own page, not a report card (v2.52.0)
  if(id==='lifting') return _lfAoa();   // the BEVCO lifting order sheet (v2.56.0)
  const _pk=rptPack(id);                // a PACK carries several reports under one name (v2.77.0)
  if(_pk){ const a=[[ (cfg.company||'TRAFFIC GASTROPUB')+' — '+_rptName(id) ],
      [ 'Period', period.from+' to '+period.to ], [ 'Reports', _pk.map(x=>_rptName(x)).join(' · ') ]];
    _pk.forEach((sid,k)=>{ a.push([]); a.push([ (k+1)+'. '+_rptName(sid) ]);
      reportAoa(sid).slice(3).forEach(r=>a.push(r)); });   // each one without its own 3 meta lines
    return a; }
  const meta=(cols)=>[[ (cfg.company||'TRAFFIC GASTROPUB')+' — '+_rptName(id) ],
    [ 'Period', period.from+' to '+period.to ], [], cols];
  if(id==='bev'){ const a=meta(['Item','Category','Unit','Opening','Receipt','Closing','Consumption','Sale','Variance','Sale ₹','Var ₹']);
    const T={c:0,s:0,v:0,sv:0,vv:0};
    tallyItems.forEach(t=>{ const R=barRow(t);
      if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
      const A=biAmt(t,R);
      a.push([t.name,t.category,R.u,R.iv.openBL!=null?R.iv.openBL:'',R.recBtl,R.iv.closeBL!=null?R.iv.closeBL:'',R.cons,R.sale,R.varv,Math.round(A.sale),Math.round(A.varv)]);
      T.c+=R.cons; T.s+=R.sale; T.v+=R.varv; T.sv+=A.sale; T.vv+=A.varv; });
    a.push(['TOTAL','','','','','',Math.round(T.c),Math.round(T.s),Math.round(T.v),Math.round(T.sv),Math.round(T.vv)]); return a; }
  if(id==='lroom'){ const a=meta(['Item','Group','Landing ₹','Opening','Received','Issued','Closing','Value ₹']);
    let tO=0,tR=0,tI=0,tC=0,tV=0;
    rawData.forEach(r=>{ const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is;
      if(!op&&!rv&&!is&&!cl) return; const m=landOf(r.item);
      a.push([r.item,r.group,m||'',op,rv,is,cl,Math.round(cl*m)]);
      tO+=op; tR+=rv; tI+=is; tC+=cl; tV+=cl*m; });
    a.push(['TOTAL','','',Math.round(tO*100)/100,tR,tI,Math.round(tC*100)/100,Math.round(tV)]); return a; }
  if(id==='recv'){ const a=meta(['Date','Item','Group','Qty','Landing ₹/bot','Value ₹','Invoice','Source']);
    let tq=0,tv=0, bq=0,bv=0, cq=0,cv=0;
    /* the SAME key the screen uses (rvDateKey), or the two disagree on an entry with no date yet:
       String('') sorts BEFORE every real date, so the export used to put it first while the sheet puts it last. */
    receivedStock.slice().sort((x,y)=>regDateKey(x).localeCompare(regDateKey(y))).forEach(r=>{
      const m=recvLand(r), q=fnum(r.qty), v=q*m, cash=recvSrc(r)==='cash'; tq+=q; tv+=v; if(cash){ cq+=q; cv+=v; } else { bq+=q; bv+=v; }
      a.push([r.date,r.item,r.group||'',q,m||'',Math.round(v),r.inv?String(r.inv).split('/').slice(-3).join('/'):'',cash?'Cash':'BEVCO']); });
    if(cq&&bq){ a.push(['BEVCO TOTAL','','',bq,'',Math.round(bv),'','']); a.push(['CASH TOTAL','','',cq,'',Math.round(cv),'','']); }
    a.push([cq&&bq?'GRAND TOTAL':'TOTAL','','',tq,'',Math.round(tv),'','']); return a; }
  if(id==='mrd'){ const a=meta(['Date','Source','Item','Group','Qty Issued']);
    let tq=0, qb=0, qc=0;
    mrDetail.slice().sort((x,y)=>String(x.date).localeCompare(String(y.date))).forEach(r=>{ const q=fnum(r.qty), cash=mrSrc(r)==='cash'; tq+=q; if(cash) qc+=q; else qb+=q;
      a.push([r.date,cash?'CASH':'BEVCO',r.item,r.group||'',q]); });
    if(qb>0 && qc>0){ a.push(['BEVCO TOTAL','','','',qb]); a.push(['CASH TOTAL','','','',qc]); }
    a.push(['TOTAL','','','',tq]); return a; }
  if(id==='cksale'){ const a=meta(['Cocktail','Qty Sold','Total ml','% of ml']);
    const list=cocktailSales().sort((x,y)=>y.qty-x.qty); const tot=list.reduce((s,x)=>s+x.ml,0)||1; let tq=0,tm=0;
    list.forEach(x=>{ a.push([x.c.name,x.qty,Math.round(x.ml),(x.ml/tot*100).toFixed(1)+'%']); tq+=x.qty; tm+=x.ml; });
    a.push(['TOTAL',tq,Math.round(tm),'100%']); return a; }
  if(id==='stsale'){ const a=meta(['Brand','Category','Straight ml','% share']);
    const list=brandRowsData().filter(b=>b.s>0).sort((x,y)=>y.s-x.s); const tot=list.reduce((s,b)=>s+b.s,0)||1; let tm=0;
    list.forEach(b=>{ a.push([b.t.name,b.t.category,Math.round(b.s),(b.s/tot*100).toFixed(1)+'%']); tm+=b.s; });
    a.push(['TOTAL','',Math.round(tm),'100%']); return a; }
  if(id==='top15ck'){ const a=meta(['#','Cocktail','Qty','Total ml']);
    const list=cocktailSales().sort((x,y)=>y.qty-x.qty);
    a.push(['🏆 TOP 15 — HIGH']);
    list.slice(0,15).forEach((x,i)=>a.push([i+1,x.c.name,x.qty,Math.round(x.ml)]));
    a.push(['🐢 TOP 15 — LOW']);
    list.slice().reverse().slice(0,15).forEach((x,i)=>a.push([i+1,x.c.name,x.qty,Math.round(x.ml)]));
    return a; }
  if(id==='top15st'){ const a=meta(['#','Brand','Category','Straight ml']);
    const list=brandRowsData().filter(b=>b.s>0).sort((x,y)=>y.s-x.s);
    a.push(['🏆 TOP 15 — HIGH']);
    list.slice(0,15).forEach((b,i)=>a.push([i+1,b.t.name,b.t.category,Math.round(b.s)]));
    a.push(['🐢 TOP 15 — LOW']);
    list.slice().reverse().slice(0,15).forEach((b,i)=>a.push([i+1,b.t.name,b.t.category,Math.round(b.s)]));
    return a; }
  if(id==='catbreak'){ const a=meta(['Category','Items','Cocktail ml','Straight ml','Total ml','% share']);
    const cs=categorySummary(); const tot=cs.reduce((s,c)=>s+c.c+c.s,0)||1;
    cs.forEach(c=>a.push([c.cat,c.n,Math.round(c.c),Math.round(c.s),Math.round(c.c+c.s),((c.c+c.s)/tot*100).toFixed(1)+'%']));
    a.push(['TOTAL',cs.reduce((s,c)=>s+c.n,0),Math.round(cs.reduce((s,c)=>s+c.c,0)),Math.round(cs.reduce((s,c)=>s+c.s,0)),Math.round(tot),'100%']); return a; }
  return meta(['No data']);
}
function _dlBlob(name,text,type){ const b=new Blob([text],{type:type}); const u=URL.createObjectURL(b);
  const a=document.createElement('a'); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),1500); }
function _aoaCSV(aoa){ return aoa.map(r=>r.map(c=>{ const s=String(c==null?'':c); return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; }).join(',')).join('\r\n'); }
function _lcAoa(){
  const S=lcStats();
  const a=[[ (cfg.company||'TRAFFIC GASTROPUB')+' — Landing Cost File' ], [ 'Items', S.all ], [ 'Landing ₹ given', S.nL ], [],
    ['Item','Category','MRP','Rate','TCS','TCS %','SP Fee','Round off','Landing cost','Bottle Size/ML','ML','₹ / ML']];
  const n=v=>(v==null?'':v);
  landingData.forEach(r=>{ a.push([r.f, r.c||'', n(r.m), n(r.r), n(r.t), lcTcsPct(r)==null?'':lcTcsPct(r), n(r.s), n(r.o), n(r.l), n(r.z), lcPegOf(r),
    lcPegVal(r)==null?'':Math.round(lcPegVal(r)*100)/100]); });
  return a;
}
function expReport(id,kind){ const pk=rptPack(id); const base=id+'_'+period.from+'_'+period.to;
  if(pk && kind!=='csv'){                                     // a pack → one workbook, one SHEET per report
    if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
    const wb=XLSX.utils.book_new(), used={};
    pk.forEach(sid=>{ let nm=_rptName(sid).replace(/[\\\/\?\*\[\]:]/g,' ').slice(0,28).trim()||sid;
      if(used[nm]) nm=(nm+' '+(++used[nm])).slice(0,31); else used[nm]=1;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(reportAoa(sid)), nm); });
    XLSX.writeFile(wb, base+'.xlsx'); toast('Exported',_rptName(id)+' → '+pk.length+' sheets','ok'); return; }
  const aoa=reportAoa(id);
  if(kind==='csv'){ _dlBlob(base+'.csv', _aoaCSV(aoa), 'text/csv;charset=utf-8'); toast('Exported',id+' → CSV','ok'); return; }
  if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
  const ws=XLSX.utils.aoa_to_sheet(aoa); const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,_rptName(id).slice(0,28));
  XLSX.writeFile(wb, base+'.xlsx'); toast('Exported',id+' → Excel','ok'); }
/* ---- Reports page — ONE LIST, one report open at a time (v2.77.0) --------
   The client's own layout: the reports sit one under another; clicking a name
   opens it and closes the one before. Only the OPEN report's figures are built,
   so the page costs one report instead of eleven. Two of the entries are PACKS
   (All in One · Month End) — several reports carried under one name.           */
const RPT_NUMFROM={bev:3,lroom:2,recv:3,mrd:3,cksale:1,stsale:2,top15ck:2,top15st:3,catbreak:1};
var _rptOpen='';                                            // '' = every one closed (session only, never stored)
function rptPack(id){ const r=REPORTS.find(x=>x.id===id); return (r&&r.pack&&r.pack.length)?r.pack:null; }
function rptIco(id){ const r=REPORTS.find(x=>x.id===id); return r?r.ico:'📄'; }
function rptIsTot(r){ return /TOTAL/i.test(String(r[0]||''))||(!String(r[0]||'').trim()&&/^(GRAND\s+)?TOTAL/i.test(String(r[1]||''))); }
function rptTable(id){                                      // one plain report → {n, html}
  const aoa=reportAoa(id), cols=aoa[3]||[], data=aoa.slice(4);
  const nf=RPT_NUMFROM[id]!=null?RPT_NUMFROM[id]:2;
  const head='<tr>'+cols.map(c=>`<th>${esc(String(c))}</th>`).join('')+'</tr>';
  const body=data.map(row=> row.length===1
      ? `<tr class="grp-row"><td colspan="${cols.length||1}">${esc(String(row[0]))}</td></tr>`
      : `<tr${rptIsTot(row)?' class="rpttot"':''}>`+row.map((c,i)=>`<td class="${i>=nf?'num':''}">${esc(String(c==null?'':c))}</td>`).join('')+'</tr>').join('')
    || `<tr><td colspan="${cols.length||1}" class="center muted" style="padding:12px">No data for this period</td></tr>`;
  return { n:data.length, html:`<div class="table-wrap"><table class="tbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>` };
}
function rptBody(id){                                       // a pack prints each report under its own ribbon
  const pk=rptPack(id); if(!pk) return rptTable(id);
  let n=0; const html=pk.map((sid,k)=>{ const T=rptTable(sid); n+=T.n;
    return `<div class="rptsec"><div class="rptsech"><span class="k">${k+1}</span>${rptIco(sid)} ${esc(_rptName(sid))}<span class="rn">${T.n} rows</span></div>${T.html}</div>`; }).join('');
  return { n, html };
}
function rptToggle(id){ _rptOpen=(_rptOpen===id?'':id); routeQuiet();
  if(_rptOpen) setTimeout(()=>{ const el=$('#rpt_'+id); if(el) try{ el.scrollIntoView({block:'nearest',behavior:'smooth'}); }catch(e){} },40); }
function rptPrint(id){ const pk=rptPack(id);
  if(!pk){ printSheet(id); return; }                        // one sheet, the Crown Certificate look
  _printWin(pk.map(sid=>({id:sid,name:_rptName(sid),aoa:reportAoa(sid)})), period.from+'_'+period.to, _rptName(id).toUpperCase()); }
function rptRowHtml(r){
  const open=_rptOpen===r.id, pk=rptPack(r.id), B=open?rptBody(r.id):null;
  const sub=open ? (pk?`${pk.length} reports · ${fmt(B.n)} rows in all`:`${fmt(B.n)} rows · A-Z all items`)
                 : (pk?esc(pk.map(x=>_rptName(x)).join(' · ')):'Click to open');
  return `<div class="card rptitem${open?' on':' cl'}" id="rpt_${r.id}">
    <div class="card-head rpthd" role="button" tabindex="0" onclick="rptToggle('${r.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();rptToggle('${r.id}')}">
      <div class="rl"><span class="ch">${open?'▾':'▸'}</span><div style="min-width:0"><h3>${r.ico} ${esc(r.name)}</h3><p>${sub}</p></div></div>
      <div class="flex gap-8" onclick="event.stopPropagation()">
        <button class="btn btn-sm" onclick="expReport('${r.id}','xlsx')">📊 Excel</button>
        <button class="btn btn-sm" onclick="expReport('${r.id}','csv')">⤓ CSV</button>
        <button class="btn btn-sm" onclick="rptPrint('${r.id}')">🖨 Print</button></div></div>
    ${open?B.html:''}</div>`;
}
VIEWS.reports = () => {
  const {totalC,totalS}=calcGrandTotals(); const sales=totalC+totalS;
  let consTot=0,varTot=0; tallyItems.forEach(t=>{ const R=barRow(t);
    if(R.iv.openBL!=null||R.iv.closeBL!=null||R.sale>0||R.recBtl>0){ consTot+=R.cons; varTot+=R.varv; } });
  const D=biRoyalData();
  const SER="font-family:Georgia,'Times New Roman',serif";
  const cards=REPORTS.map(rptRowHtml).join('');
  // ---- chart data + %-wise legends (so the pies are readable) ----
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#4a3a22','#3a2f1c','#2a2620'];
  const dot=c=>`<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c};margin-right:5px"></span>`;
  const lgRow=(i,name,pct)=>`<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${dot(GOLDS[i]||'#2a2620')}${esc(name)} <strong style="color:var(--text)">${pct.toFixed(1)}%</strong></div>`;
  const ckAll=cocktailSales(); const ckTot=ckAll.reduce((s,x)=>s+x.qty,0)||1;
  const ckTop=ckAll.slice().sort((a,b)=>b.qty-a.qty).slice(0,8);
  const ckLg=ckTop.map((x,i)=>lgRow(i,x.c.name,x.qty/ckTot*100)).join('');
  const stAll=brandRowsData().filter(b=>b.s>0); const stTot=stAll.reduce((s,b)=>s+b.s,0)||1;
  const stTop=stAll.slice().sort((a,b)=>b.s-a.s).slice(0,8);
  const stLg=stTop.map((b,i)=>lgRow(i,b.t.name,b.s/stTot*100)).join('');
  const csAll=categorySummary(); const csTot=csAll.reduce((s,c)=>s+c.c+c.s,0)||1;
  const csTop=csAll.slice(0,7); const csRest=csAll.slice(7).reduce((s,c)=>s+c.c+c.s,0);
  const csLg=csTop.map((c,i)=>lgRow(i,c.cat,(c.c+c.s)/csTot*100)).join('')+(csRest?lgRow(7,'Others',csRest/csTot*100):'');
  const chartCard=(id,title,lg)=>`<div class="card" style="flex:1;min-width:230px"><div class="card-head" style="padding:8px 12px"><h3 style="${SER};color:var(--gold);font-size:12.5px">${title}</h3></div>
    <div class="card-body" style="padding:8px 10px;display:flex;gap:10px;align-items:center">
      <div style="width:112px;height:112px;flex:none;position:relative"><canvas id="${id}"></canvas></div>
      <div style="flex:1;min-width:0;font-size:10.5px;color:var(--text-muted);line-height:1.85">${lg}</div></div></div>`;
  return `
    <div class="rptc">
    ${letterhead('Reports')}
    <div class="page-head" style="margin-bottom:8px"><div><h1 style="font-size:17px">Reports</h1><p style="font-size:11px">${periodBar(true)}</p></div>
      <div class="page-actions"><button class="btn btn-sm" onclick="window.print()">🖨️ Print / PDF</button></div></div>
    <div class="stat-strip" style="margin-bottom:8px">
      <div class="s"><div class="l">Total Sale</div><div class="v gold">${fmt(Math.round(sales))} <span class="muted" style="font-size:11px">ml</span></div></div>
      <div class="s"><div class="l">Cocktail</div><div class="v">${fmt(Math.round(totalC))} <span class="muted" style="font-size:11px">ml</span></div></div>
      <div class="s"><div class="l">Straight</div><div class="v">${fmt(Math.round(totalS))} <span class="muted" style="font-size:11px">ml</span></div></div>
      <div class="s"><div class="l">Consumption</div><div class="v">${fmt(Math.round(consTot))}</div></div>
      <div class="s"><div class="l">Net Variance</div><div class="v" style="color:${varTot>=0?'var(--green)':'var(--red)'}">${varTot>0?'+':''}${fmt(Math.round(varTot))}</div></div>
      <div class="s"><div class="l">Sale Value</div><div class="v gold">₹ ${fmt(Math.round(D.tot.sale))}</div></div>
    </div>
    <div class="rptcharts" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      ${chartCard('rpC1','🍹 Cocktail share — qty %',ckLg)}
      ${chartCard('rpC2','🥃 Straight share — ml %',stLg)}
      ${chartCard('rpC3','📊 Category share — ml %',csLg)}
      <div class="card" style="flex:1.1;min-width:240px"><div class="card-head" style="padding:8px 12px"><h3 style="${SER};color:var(--gold);font-size:12.5px">🏆 Top sale value — ₹</h3></div>
        <div class="card-body" style="padding:8px"><div style="height:128px;position:relative"><canvas id="rpC4"></canvas></div></div></div>
    </div>
    <div class="rpthint noprint">Reports open <b>one at a time</b> — click a name to open it. <b>🗂️ All in One</b> holds every report together; <b>📅 Month End</b> holds Purchase, Liquor Room and Beverage Control.</div>
    <div class="rptlist">${cards}</div>
    </div>`;
};
AFTER.reports = () => {
  if(typeof Chart==='undefined') return;
  const GOLDS=['#d8bd7f','#b89a5c','#8a6d3b','#6b5836','#5c4a28','#4a3a22','#3a2f1c','#2a2620'];
  const mk=(id,cfgc)=>{ const el=$('#'+id); if(el) CHARTS.push(new Chart(el,cfgc)); };
  const noleg={plugins:{legend:{display:false}},responsive:true,maintainAspectRatio:false};
  const ck=cocktailSales().sort((a,b)=>b.qty-a.qty).slice(0,8);
  mk('rpC1',{type:'pie',data:{labels:ck.map(x=>x.c.name),datasets:[{data:ck.map(x=>x.qty),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]},options:noleg});
  const st=brandRowsData().filter(b=>b.s>0).sort((a,b)=>b.s-a.s).slice(0,8);
  mk('rpC2',{type:'pie',data:{labels:st.map(b=>b.t.name),datasets:[{data:st.map(b=>Math.round(b.s)),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]},options:noleg});
  const cs=categorySummary(); const csTop=cs.slice(0,7); const csRest=cs.slice(7).reduce((s,c)=>s+c.c+c.s,0);
  mk('rpC3',{type:'doughnut',data:{labels:csTop.map(c=>c.cat).concat(csRest?['Others']:[]),
    datasets:[{data:csTop.map(c=>Math.round(c.c+c.s)).concat(csRest?[Math.round(csRest)]:[]),
    backgroundColor:GOLDS,borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'58%'}});
  const D=biRoyalData(); const topS=D.rows.slice().sort((a,b)=>b.A.sale-a.A.sale).slice(0,8).filter(r=>Math.round(r.A.sale)>0);
  mk('rpC4',{type:'bar',data:{labels:topS.map(r=>r.name.length>12?r.name.slice(0,11)+'…':r.name),
    datasets:[{data:topS.map(r=>Math.round(r.A.sale)),backgroundColor:topS.map((r,i)=>i===0?'#d8bd7f':'#3a2f1c'),borderRadius:3}]},
    options:{...noleg,scales:{x:{ticks:{color:'#8a8272',font:{size:8.5}},grid:{display:false}},y:{ticks:{color:'#8a8272',font:{size:9}},grid:{color:'rgba(138,130,114,.12)'}}}}});
};

/* ============================================================
   EXCEL-STYLE ARROW-KEY NAVIGATION — every sheet, every layout.
   ↑ ↓ move to the same column of the previous/next row; ← → move
   along the row (only when the text cursor is at the edge, so
   normal in-cell editing still works). Focus survives the route()
   re-render triggered by the committed edit (re-locates by index).
   ============================================================ */
document.addEventListener('keydown', function(e){
  const el=e.target;
  if(!(el instanceof HTMLInputElement)) return;
  if(!(el.classList.contains('cell-input')||el.classList.contains('lcin'))) return;   // .lcin = the Landing / Lifting sheets (v2.57.0)
  /* TAB walks the SHEET, not the browser's tab order (v2.73.0 — client: "all key & up down tab key").
     Native Tab lands on the row's tick box and its ✕ button, which makes a sheet impossible to type across.
     Skipped when the field's own handler already acted (the Issue Slip saves on Tab, v2.48.2). */
  if(e.key==='Tab' && !e.defaultPrevented){
    const tb=el.closest('table'); if(!tb) return;
    const cells=Array.from(tb.querySelectorAll('input.cell-input,input.lcin'));
    const ix=cells.indexOf(el); if(ix<0) return;
    const nx=cells[ix+(e.shiftKey?-1:1)]; if(!nx) return;
    e.preventDefault(); nx.focus({preventScroll:true}); if(nx.select) nx.select();
    nx.scrollIntoView({block:'nearest',behavior:'smooth'}); return; }
  const k=(e.key==='Enter')?'ArrowDown':e.key;      // Enter = commit + move down, Excel-style
  if(k!=='ArrowUp' && k!=='ArrowDown' && k!=='ArrowLeft' && k!=='ArrowRight') return;
  const len=(el.value||'').length;
  let ss=null, se=null; try{ ss=el.selectionStart; se=el.selectionEnd; }catch(err){}
  if(k==='ArrowLeft'  && ss!=null && ss>0) return;      // still editing inside the text
  if(k==='ArrowRight' && se!=null && se<len) return;
  /* A datalist box used to keep ↑/↓ for its own suggestions, which made the arrows dead on the Purchase
     register's item box and on the Issue Register's (v2.73.0 had already carved out .bctbl for exactly this
     reason). Since v2.86.0 the arrows ALWAYS walk the sheet — the suggestion list still opens while typing,
     and Alt+↓ is the browser's own way to open it — except on the Landing sheet's .lcin category box, which
     is a free-text field with a long list and no grid to walk. */
  if(el.getAttribute('list') && e.key!=='Enter' && el.classList.contains('lcin')) return;
  const grid=el.closest('.lfg');
  if(grid){ const cells=Array.from(grid.querySelectorAll('#lfLines > div'));
    const cell=el.closest('#lfLines > div'); const ix=cells.indexOf(cell); if(ix<0) return;
    let ni=(k==='ArrowDown')?ix+10:(k==='ArrowUp')?ix-10:(k==='ArrowRight')?ix+1:ix-1;   // 10 cells a line (Discount added, v2.76.0)
    let t=null;
    while(ni>=0 && ni<cells.length){ const inp=cells[ni].querySelector('input.lcin'); if(inp){ t=inp; break; }
      if(k==='ArrowDown') ni+=10; else if(k==='ArrowUp') ni-=10; else if(k==='ArrowRight') ni++; else ni--; }
    if(!t && k==='ArrowDown'){ const c=ix%10;                                   // the last line → the live entry row
      t=(c<=2)?$('#lfItem'):(c===5?$('#lfCase'):(c===7?$('#lfDisc'):$('#lfQty'))); }
    if(!t) return;
    e.preventDefault(); const keep=cells.indexOf(t.closest('#lfLines > div'));
    el.blur();
    setTimeout(function(){ let n2=t;
      if(keep>=0 && !document.body.contains(t)){ const g2=document.querySelector('.lfg'); if(!g2) return;
        const c2=Array.from(g2.querySelectorAll('#lfLines > div')); n2=c2[keep]?c2[keep].querySelector('input.lcin'):null; }
      if(n2){ n2.focus({preventScroll:true}); if(n2.select) n2.select(); n2.scrollIntoView({block:'nearest',behavior:'smooth'}); } },0);
    return; }
  const table=el.closest('table'); if(!table) return;
  const all=Array.from(table.querySelectorAll('input.cell-input,input.lcin'));
  let target=null;
  if(k==='ArrowLeft' || k==='ArrowRight'){
    const ix=all.indexOf(el); if(ix<0) return;
    target=all[ix+(k==='ArrowRight'?1:-1)]||null;
  } else {
    const td=el.closest('td'), tr=el.closest('tr'); if(!td||!tr) return;
    const colIdx=Array.from(tr.children).indexOf(td);
    const inTd=Array.from(td.querySelectorAll('input.cell-input')).indexOf(el);
    let row=tr;
    while(true){
      row=(k==='ArrowDown')?row.nextElementSibling:row.previousElementSibling;
      if(!row) break;
      const c=row.children[colIdx]; if(!c) continue;              // group rows (colspan) are skipped
      const cin=c.querySelectorAll('input.cell-input,input.lcin');
      if(cin.length){ target=cin[Math.min(Math.max(inTd,0),cin.length-1)]; break; }
    }
  }
  if(!target){                                                             // slip ↔ register (v2.49.0, the lines joined in v2.100.0)
    if(k==='ArrowUp' && el.closest('.mrtbl')){
      const kind=el.classList.contains('rvdate')?'dt':'q';
      const ln=(typeof mrSlipLineBoxes==='function') ? mrSlipLineBoxes(kind).slice(-1)[0] : null;
      const b=ln || document.getElementById(kind==='dt'?'mqDate':'msQty');
      if(b){ e.preventDefault(); b.focus({preventScroll:true}); if(b.select){ try{ b.select(); }catch(err){} } b.scrollIntoView({block:'nearest'}); } }
    return; }
  e.preventDefault();
  const tables=Array.from(document.querySelectorAll('#view table'));
  const ti=tables.indexOf(table), gIdx=all.indexOf(target);
  el.blur();                                                       // commits the edit (may route()-re-render)
  setTimeout(function(){
    const tb=Array.from(document.querySelectorAll('#view table'))[ti]; if(!tb) return;
    const a2=Array.from(tb.querySelectorAll('input.cell-input,input.lcin'));
    const nx=a2[gIdx]; if(nx){ nx.focus({preventScroll:true}); if(nx.select) nx.select(); nx.scrollIntoView({block:'nearest',behavior:'smooth'}); }
  },0);
});
/* Laptop keys everywhere (2026-07-18): PageUp / PageDown / Home / End scroll the sheet
   you are looking at — open modal first, else the tallest scrolling table on the page,
   else the window. Home/End inside a text field keep their native cursor behaviour. */
document.addEventListener('keydown', function(e){
  const k=e.key;
  const t=e.target||{};
  const inField=t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT';
  if(k==='/' && !inField){                            // "/" = jump to this page's search box
    const s=$('#msItem')||$('#mrFindBox')||$('#biFindBox')||$('#searchBox');
    if(s && s.offsetParent){ s.focus(); try{ s.select(); }catch(err){} e.preventDefault(); }
    return;
  }
  if(k==='Escape'){                                   // Esc = close the open modal (v2.49.0); inside a field it first leaves the field
    const backs=document.querySelectorAll('.modal-back'); if(!backs.length) return;
    if(inField && t.closest && t.closest('.modal-back')){ t.blur(); e.preventDefault(); return; }
    if(typeof _confirmCb!=='undefined') _confirmCb=null;
    closeModal(); e.preventDefault(); return;
  }
  if(k!=='PageDown'&&k!=='PageUp'&&k!=='Home'&&k!=='End') return;
  if((k==='Home'||k==='End') && inField) return;
  const scrolls=w=>!!(w && w.offsetParent && w.scrollHeight>w.clientHeight+20);
  let sc=null;
  const mb=document.querySelector('.modal-body');
  if(mb && scrolls(mb)) sc=mb;
  if(!sc){ const w=(t.closest?t.closest('#view .table-wrap'):null); if(scrolls(w)) sc=w; }                       // the sheet you are typing in
  if(!sc && _hoverWrap && document.contains(_hoverWrap) && scrolls(_hoverWrap)) sc=_hoverWrap;                      // else the sheet under the mouse
  const el=sc||document.scrollingElement||document.documentElement;
  const page=(sc?sc.clientHeight:window.innerHeight)*0.9;
  if(k==='PageDown') el.scrollBy({top:page,behavior:'smooth'});
  else if(k==='PageUp') el.scrollBy({top:-page,behavior:'smooth'});
  else if(k==='Home') el.scrollTo({top:0,behavior:'smooth'});
  else el.scrollTo({top:el.scrollHeight,behavior:'smooth'});
  e.preventDefault();
});
var _hoverWrap=null; document.addEventListener('mouseover', function(e){ const w=(e.target && e.target.closest) ? e.target.closest('#view .table-wrap') : null; if(w) _hoverWrap=w; }, true);

/* ============================================================
   DASHBOARD — royal rebuild (overrides bartie's old dashboard).
   Every number comes from the SAME engine: barRow / biAmt /
   brandRowsData / cocktailSales / categorySummary — no new math.
   ============================================================ */
let dbOpenCat='';
function dbCatToggle(c){ dbOpenCat=(dbOpenCat===c?'':c); route(); }
// cocktail ₹ = each recipe spirit's ml → bottles × that brand's MRP (shared key)
function ckAmt(c,qty){
  let a=0;
  (c.recipe||[]).forEach(r=>{
    const t=(typeof getTallyItem==='function'&&getTallyItem(r.spirit))||tallyItems.find(x=>norm(x.name)===norm(r.spirit));
    if(!t) return; const sl=sizeOf(t.name)||0; if(!sl) return;
    const key=rawNameFor(t.name)||t.name; const m=landOf(key);
    a+=(+r.ml||0)*qty/1000/sl*m;
  });
  return a;
}
// vivid palette + shared category-chart data (view + AFTER use the SAME source, so
// legend order always matches the slices). all = cocktail+straight ml per category,
// st = straight-only, ck = cocktail-only (recipe ml attributed to each spirit's category).
const DBVIVID=['#4f8cff','#f0a73b','#22c1a3','#e8c94b','#8b5cf6','#25c685','#38bdf8','#ec4899','#f0776d','#94a3b8'];
function dbCatData(){
  const cs=categorySummary();
  const mk=f=>cs.map(c=>({cat:c.cat,v:f(c)})).filter(x=>x.v>0.5).sort((a,b)=>b.v-a.v);
  const cap=list=>{ if(list.length<=8) return list;
    const top=list.slice(0,7); top.push({cat:'OTHERS', v:list.slice(7).reduce((s,x)=>s+x.v,0)}); return top; };
  return { all:cap(mk(c=>c.c+c.s)), st:cap(mk(c=>c.s)), ck:cap(mk(c=>c.c)) };
}
/* ---- 5 royal dashboard looks (2026-08-08) — `pref.dbLook`; every figure is passed in
   from VIEWS.dashboard (same engine), this only lays it out. Colours are theme vars. ---- */
function setDbLook(v){ pref.dbLook=v; bsv('pref',pref); route(); }
const DBLOOKS=[['def','① Classic'],['palace','② Monogram Palace'],['colonnade','③ Imperial Colonnade'],['scroll','④ Golden Scroll'],['seal','⑤ Royal Seal'],['atrium','⑥ Emerald Atrium']];
function dbLookNow(){ const v=pref.dbLook||'palace'; return DBLOOKS.some(x=>x[0]===v)?v:'palace'; }
function dbRoyalHead(look,X){
  const R2=x=>Math.round(x), M=v=>'₹ '+fmt(R2(v)), ML=v=>fmt(R2(v))+' ML';
  const sgn=v=>(v>0?'+':'')+fmt(R2(v));
  const vc=v=>v>=0?'g':'r';
  const GOLD=['#d4af37','#b3891c','#8a6d3b','#6b5836','#4f4022','#3a2f1c','#2a2620','#1f1c16'];
  const catTot=X.cats.reduce((s,c)=>s+c.v,0)||1;
  const pct=v=>(v/catTot*100);
  let _a=0; const conic='conic-gradient('+X.cats.map((c,i)=>{ const s=_a; _a+=pct(c.v); return `${GOLD[i]||'#2a2620'} ${s.toFixed(2)}% ${_a.toFixed(2)}%`; }).join(',')+')';
  const donut=(sz)=>`<div class="dbdonut" style="width:${sz}px;height:${sz}px;background:${conic}"><div class="c"><b>${fmt(R2(catTot))}</b><span>Total ML</span></div></div>`;
  const ring=(p,label)=>`<div class="dbdonut" style="width:104px;height:104px;background:conic-gradient(var(--gold) 0 ${p.toFixed(1)}%, var(--border-soft) 0 100%)"><div class="c"><b>${p.toFixed(1)}%</b><span>${esc(label)}</span></div></div>`;
  const bars=n=>X.cats.slice(0,n||6).map(c=>`<div class="bar"><div class="t"><span>${esc(c.cat)}</span><b>${fmt(R2(c.v))} ml · ${pct(c.v).toFixed(1)}%</b></div><div class="tr"><div class="fl" style="width:${pct(c.v).toFixed(1)}%"></div></div></div>`).join('')||'<div class="muted" style="font-size:11px">No consumption yet</div>';
  const legend=n=>X.cats.slice(0,n||6).map((c,i)=>`<div class="lgr2"><i style="background:${GOLD[i]||'#2a2620'}"></i><span>${esc(c.cat)}</span><b>${pct(c.v).toFixed(1)}%</b></div>`).join('');
  const ROM=['I','II','III','IV','V','VI','VII','VIII'];
  const medals=(list,val)=>list.map((x,i)=>`<div class="medal"><div class="rk">${ROM[i]||(i+1)}</div><div class="nm">${esc(x.name)}</div><b>${val(x)}</b></div>`).join('')||'<div class="muted" style="font-size:11px">No data</div>';
  const brandTbl=n=>`<div class="dwrap"><table class="dtbl"><thead><tr><th>Brand</th><th>Category</th><th>Consumption</th><th>Amount ₹</th></tr></thead><tbody>${
    X.brands.slice(0,n||5).map(b=>`<tr><td>${esc(b.name)}</td><td>${esc(b.cat)}</td><td>${fmt(R2(b.ml))} ml</td><td><b>${M(b.amt)}</b></td></tr>`).join('')||'<tr><td colspan="4" class="muted">No data</td></tr>'}</tbody></table></div>`;
  const varTbl=n=>`<div class="dwrap"><table class="dtbl"><thead><tr><th>Item</th><th>Variance</th><th>Amount ₹</th></tr></thead><tbody>${
    X.vars.slice(0,n||5).map(v=>`<tr><td>${esc(v.name)}</td><td class="${vc(v.v)}">${sgn(v.v)} ${v.u==='pcs'?'pcs':'ml'}</td><td class="${vc(v.amt)}">${M(v.amt)}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">No variance</td></tr>'}
    <tr><td><b style="color:var(--text)">NET VARIANCE</b></td><td></td><td class="${vc(X.vrT)}"><b class="${vc(X.vrT)}">${M(X.vrT)}</b></td></tr></tbody></table></div>`;
  const ckTbl=n=>`<div class="dwrap"><table class="dtbl"><thead><tr><th>Cocktail</th><th>Qty</th><th>Total ML</th><th>Amount ₹</th></tr></thead><tbody>${
    X.cks.slice(0,n||5).map(c=>`<tr><td>${esc(c.name)}</td><td>${fmt(c.qty)}</td><td>${fmt(R2(c.ml))}</td><td><b>${M(c.amt)}</b></td></tr>`).join('')||'<tr><td colspan="4" class="muted">No data</td></tr>'}</tbody></table></div>`;
  const catTbl=()=>`<div class="dwrap"><table class="dtbl"><thead><tr><th>Category</th><th>Consumption ML</th><th>% share</th></tr></thead><tbody>${
    X.cats.map(c=>`<tr><td>${esc(c.cat)}</td><td><b>${fmt(R2(c.v))}</b></td><td>${pct(c.v).toFixed(1)}%</td></tr>`).join('')||'<tr><td colspan="3" class="muted">No data</td></tr>'}
    <tr><td><b style="color:var(--text)">TOTAL</b></td><td><b>${fmt(R2(catTot))}</b></td><td>100%</td></tr></tbody></table></div>`;
  const head=`${esc(cfg.company||'Bar')}`, sub=`Beverage Control · ${activePeriod().from} → ${activePeriod().to}`;

  if(look==='palace') return `<div class="dbr dbr-palace">
    <div class="flor">✦ ✦ ✦</div><h2>${head}</h2><div class="sub">${esc(sub)}</div>
    <div class="centre">
      <div class="sidek">
        <div class="k"><i>Opening</i><b>${ML(X.ml.open)}</b><span>${M(X.amt.open)}</span></div>
        <div class="k"><i>Received</i><b>${ML(X.ml.rec)}</b><span>${M(X.amt.rec)}</span></div>
        <div class="k"><i>Consumption</i><b>${ML(X.ml.cons)}</b><span>${M(X.amt.cons)}</span></div>
      </div>
      <div class="crest"${X.amt.atOpen?` title="The bar holds ${fmt(X.amt.atOpen)} brand${X.amt.atOpen===1?'':'s'} whose Closing has not been counted this month yet, so they count at their opening — that is what is on the shelf."`:''}><i>♛</i><b>${M(X.lrVal+X.amt.hand)}</b><span>Stock in Hand</span><span class="g">room ${fmt(R2(X.lrVal))} · bar ${fmt(R2(X.amt.hand))}</span></div>
      <div class="sidek">
        <div class="k"><i>Closing</i><b>${ML(X.ml.close)}</b><span>${M(X.amt.close)}</span></div>
        <div class="k"><i>Variance</i><b class="${vc(X.ml.varv)}">${sgn(X.ml.varv)} ML</b><span class="${vc(X.amt.varv)}">${M(X.amt.varv)}</span></div>
        <div class="k"><i>Sale Value</i><b>${M(X.amt.sale)}</b><span>cocktail + straight</span></div>
      </div>
    </div>
    <div class="dsec">Category Consumption</div>${bars(6)}
    <div class="dsec">Top Movers &amp; Variance</div>
    <div class="two">${brandTbl(5)}${varTbl(4)}</div>
    <div class="band">
      <span>Top Brand <b>${esc((X.brands[0]||{}).name||'—')}</b></span>
      <span>Best Cocktail <b>${esc((X.cks[0]||{}).name||'—')}</b></span>
      <span>Variance <span class="${vc(X.vrT)}">${M(X.vrT)}</span></span>
      <span>Low Stock <b>${X.low} items</b></span>
    </div></div>`;

  if(look==='colonnade') return `<div class="dbr dbr-colonnade">
    <div class="arch"><h2>${head}</h2><small>${esc(sub)}</small></div>
    <div class="cols">
      <div class="pil"><i>Opening</i><b>${fmt(R2(X.ml.open))}</b><span>${M(X.amt.open)}</span></div>
      <div class="pil"><i>Received</i><b>${fmt(R2(X.ml.rec))}</b><span>${M(X.amt.rec)}</span></div>
      <div class="pil"><i>Consumption</i><b>${fmt(R2(X.ml.cons))}</b><span>${M(X.amt.cons)}</span></div>
      <div class="pil"><i>Closing</i><b>${fmt(R2(X.ml.close))}</b><span>${M(X.amt.close)}</span></div>
      <div class="pil"><i>Variance</i><b class="${vc(X.ml.varv)}">${sgn(X.ml.varv)}</b><span class="${vc(X.amt.varv)}">${M(X.amt.varv)}</span></div>
      <div class="pil"${X.amt.atOpen?` title="The bar holds ${fmt(X.amt.atOpen)} brand${X.amt.atOpen===1?'':'s'} whose Closing has not been counted this month yet, so they count at their opening — that is what is on the shelf."`:''}><i>Stock Value</i><b>${M(X.lrVal+X.amt.hand)}</b><span>LR + Bar</span></div>
    </div>
    <div class="body">
      <div class="dsec">The Consumption Hall</div>
      <div class="split">
        <div class="plinth">${catTbl()}</div>
        <div class="plinth" style="text-align:center">
          <div style="font-family:Georgia,serif;color:var(--gold);font-size:10px;letter-spacing:.24em;text-transform:uppercase;margin-bottom:6px">Category Share</div>
          ${donut(122)}<div style="text-align:left;margin-top:8px">${legend(6)}</div></div>
      </div>
      <div class="dsec">Cocktails of Note</div>${ckTbl(6)}
    </div></div>`;

  if(look==='scroll') return `<div class="dbr dbr-scroll">
    <div class="rib"><h2>Beverage Control</h2><small>${head} · ${esc(sub.replace('Beverage Control · ',''))}</small></div>
    <div class="scr"><h4>The Six Figures</h4><div class="fig6">
      <div class="f"><i>Consumption</i><b>${fmt(R2(X.ml.cons))}</b><span>${M(X.amt.cons)}</span></div>
      <div class="f"><i>Variance</i><b class="${vc(X.ml.varv)}">${sgn(X.ml.varv)}</b><span class="${vc(X.amt.varv)}">${M(X.amt.varv)}</span></div>
      <div class="f"><i>Liquor Room</i><b>${M(X.lrVal)}</b><span>${X.lrN} items</span></div>
      <div class="f"><i>Bar Opening</i><b>${M(X.amt.open)}</b><span>${ML(X.ml.open)}</span></div>
      <div class="f"><i>Bar Received</i><b>${M(X.amt.rec)}</b><span>${ML(X.ml.rec)}</span></div>
      <div class="f"><i>Bar Closing</i><b>${M(X.amt.close)}</b><span>${ML(X.ml.close)}</span></div>
    </div></div>
    <div class="two">
      <div class="scr"><h4>Top Brands</h4>${medals(X.brands.slice(0,5),b=>fmt(R2(b.ml))+' ml')}</div>
      <div class="scr"><h4>Top Cocktails</h4>${medals(X.cks.slice(0,5),c=>fmt(c.qty)+' · '+M(c.amt))}</div>
    </div>
    <div class="scr"><h4>Category Consumption</h4>${bars(6)}</div>
    <div class="scr"><h4>Variance Register</h4>${varTbl(5)}</div></div>`;

  if(look==='seal') return `<div class="dbr dbr-seal">
    <div class="hd"><h2>${head}</h2><div class="rule"><span>${esc(sub)}</span></div></div>
    <div class="quad">
      <div class="q"><i>Opening Stock</i><b>${ML(X.ml.open)}</b><span>${M(X.amt.open)}</span></div>
      <div class="seal"${X.amt.atOpen?` title="The bar holds ${fmt(X.amt.atOpen)} brand${X.amt.atOpen===1?'':'s'} whose Closing has not been counted this month yet, so they count at their opening — that is what is on the shelf."`:''}><i>♛</i><b>${M(X.lrVal+X.amt.hand)}</b><span>Stock in Hand</span></div>
      <div class="q"><i>Received</i><b>${ML(X.ml.rec)}</b><span>${M(X.amt.rec)}</span></div>
      <div class="q"><i>Consumption</i><b>${ML(X.ml.cons)}</b><span>${M(X.amt.cons)}</span></div>
      <div class="q"><i>Variance</i><b class="${vc(X.ml.varv)}">${sgn(X.ml.varv)} ML</b><span class="${vc(X.amt.varv)}">${M(X.amt.varv)}</span></div>
    </div>
    <div class="dsec">Consumption by Category</div>
    <div class="three">${X.cats.slice(0,3).map(c=>`<div class="q" style="text-align:center">${ring(pct(c.v),c.cat)}
      <div style="font-size:10.5px;color:var(--text-muted);margin-top:7px">${fmt(R2(c.v))} ml</div></div>`).join('')||'<div class="q muted">No data</div>'}</div>
    <div class="dsec">Liquor Room &amp; Bar</div>
    <div class="three">
      <div class="q"><i>Liquor Room Closing</i><b>${M(X.lrVal)}</b><span>across ${X.lrN} items</span></div>
      <div class="q"><i>Bar Closing</i><b>${M(X.amt.close)}</b><span>${ML(X.ml.close)}</span></div>
      <div class="q"><i>Low / Out of Stock</i><b>${X.low} items</b><span class="${X.low?'r':'g'}">${X.low?'needs attention':'all stocked ✔'}</span></div>
    </div>
    <div class="dsec">Top Movers</div>${brandTbl(5)}</div>`;

  return `<div class="dbr dbr-atrium">
    <div class="hd">
      <div style="display:flex;align-items:center;gap:12px"><div class="mono">${esc(initials(cfg.company||'TG'))}</div>
        <div><h2>Beverage Control</h2><small>${head} · ${esc(sub.replace('Beverage Control · ',''))}</small></div></div>
      <div style="text-align:right"><small>Stock in Hand</small>
        <div style="font-family:Georgia,serif;font-size:21px;color:var(--gold)" class="n"${X.amt.atOpen?` title="The bar holds ${fmt(X.amt.atOpen)} brand${X.amt.atOpen===1?'':'s'} whose Closing has not been counted this month yet, so they count at their opening — that is what is on the shelf."`:''}>${M(X.lrVal+X.amt.hand)}</div></div>
    </div>
    <div class="atr">
      <div class="p"><i>Total Consumption</i><b>${fmt(R2(X.ml.cons))}</b><span>ML · ${M(X.amt.cons)}</span>
        <div class="mini"><div>Cocktail<b>${fmt(R2(X.ckMl))} ml</b></div><div>Straight<b>${fmt(R2(X.stMl))} ml</b></div></div></div>
      <div class="p"><i>Total Variance</i><b class="${vc(X.ml.varv)}">${sgn(X.ml.varv)}</b><span class="${vc(X.amt.varv)}">ML · ${M(X.amt.varv)}</span>
        <div class="mini"><div>Plus<b class="g">${M(X.plus)}</b></div><div>Minus<b class="r">−${fmt(R2(X.minus))}</b></div></div></div>
      <div class="p"${X.amt.atOpen?` title="The bar holds ${fmt(X.amt.atOpen)} brand${X.amt.atOpen===1?'':'s'} whose Closing has not been counted this month yet, so they count at their opening — that is what is on the shelf."`:''}><i>Stock Value</i><b>${M(X.lrVal+X.amt.hand)}</b><span>Liquor Room + Bar</span>
        <div class="mini"><div>Room<b>${M(X.lrVal)}</b></div><div>Bar<b>${M(X.amt.hand)}</b></div></div></div>
    </div>
    <div class="atr">
      <div class="p"><i>Opening</i><b style="font-size:18px">${ML(X.ml.open)}</b><span>${M(X.amt.open)}</span></div>
      <div class="p"><i>Received</i><b style="font-size:18px">${ML(X.ml.rec)}</b><span>${M(X.amt.rec)}</span></div>
      <div class="p"><i>Closing</i><b style="font-size:18px">${ML(X.ml.close)}</b><span>${M(X.amt.close)}</span></div>
    </div>
    <div class="dsec">Category &amp; Movers</div>
    <div class="wide">
      <div class="p"><i>Category consumption share</i><div style="margin-top:8px">${bars(6)}</div></div>
      <div class="p"><i>Top brands &amp; variance</i><div style="margin-top:6px">${brandTbl(4)}${varTbl(3)}</div></div>
    </div></div>`;
}
/* ---- 🤖 Smart Assistant (rule-based, offline) — answers from the SAME live engine.
   Understands simple English + Bengali keywords; transcript lives in-memory only. ---- */
var _asstLog=[], _asstMs=0;
function asstRender(){
  return _asstLog.map(m=>`<div class="am ${m.w}">${m.h}</div>`).join('')
    || `<div class="am a">👋 Ask me about your numbers — try a quick button below, or type e.g. <b>top brands</b> · <b>low stock</b> · <b>variance</b> · <b>totals</b>.</div>`;
}
function asstRows(list){ return list.map(x=>`<div class="ar"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join(''); }
function asstClear(){ _asstLog=[]; const l=$('#asstLog'); if(l) l.innerHTML=asstRender(); const i=$('#asstQ'); if(i) i.focus(); }
// typo-tolerant similarity (bigram Dice) — "carlsburg" still finds CARLSBERG
// Bigrams of a string are a pure function of that string, so they are cached
// forever-safely (a renamed item is simply a different key). This is the hot
// path: one item lookup used to rebuild ~4.5k bigram arrays.
var _asstBgC=Object.create(null), _asstBgN=0;
function _asstBg(s){
  var v=_asstBgC[s]; if(v!==undefined) return v;
  var o=[]; for(var i=0;i<s.length-1;i++) o.push(s.slice(i,i+2));
  if(_asstBgN>8000){ _asstBgC=Object.create(null); _asstBgN=0; }   // bounded
  _asstBgC[s]=o; _asstBgN++; return o;
}
// Dice from two prebuilt bigram arrays. `min` (optional) prunes exactly: Dice can
// never exceed 2*min(|A|,|B|)/(|A|+|B|), so a pair that cannot reach the caller's
// threshold is dropped without counting — same results, less work.
function _asstDice(A,B,min){ return _asstMatcher(A)(B,min); }
// A matcher pre-counts ONE side's bigrams and is then run against many candidates
// (the query is compared to ~500 names, so this map was being rebuilt ~500×).
// The base count map is never mutated — consumption is tracked in a small object
// allocated only when there are hits — so the multiset intersection stays exact.
function _asstMatcher(A){
  var la=A.length, base={}, i;
  for(i=0;i<la;i++){ var k=A[i]; base[k]=(base[k]||0)+1; }
  return function(B,min){
    var lb=B.length; if(!la||!lb) return 0;
    if(min && 2*(la<lb?la:lb)/(la+lb) < min) return 0;
    var hit=0, used=null, j, key, avail, u;
    for(j=0;j<lb;j++){
      key=B[j]; avail=base[key];
      if(avail===undefined) continue;
      u=used?(used[key]||0):0;
      if(u<avail){ hit++; if(!used) used={}; used[key]=u+1; }
    }
    return 2*hit/(la+lb);
  };
}
function _asstSim(a,b,min){
  a=norm(a); b=norm(b); if(!a||!b) return 0; if(a===b) return 1;
  return _asstDice(_asstBg(a), _asstBg(b), min);
}
// command / filler words (incl. common typos + Bengali) stripped before item matching
var _ASST_STOP=['stock','stok','stcok','stocks','closing','closig','closin','close','opening','open','value','valu','price','amount','total','grand','liquor','liquore','room','beverage','bevrage','beverege','control','bar','sale','sold','sell','variance','varian','varience','consumption','ml','btl','bottle','bottles','pcs','of','the','in','er','a','and','plus','koto','kato','dam','dor','holo','ache','ase','have','how','much','many','what','is','my','show','me','top','best','brand','brands','cocktail','cocktails','low','out','help','today','purchase','purchases','received','invoice','স্টক','মোট','বিক্রি','মূল্য','দাম','কত','আছে','কম','লিকার','রুম','বার','মিলিয়ে','ক্লোজিং','ভ্যারিয়েন্স'];
function asstFindItem(q){
  const words=String(norm(q)).split(/\s+/).filter(w=>w && _ASST_STOP.indexOf(w.toLowerCase())<0 && !/^\d+$/.test(w) && w!=='+');
  const qq=words.join(' ').trim();
  if(!qq || qq.replace(/\s/g,'').length<4) return null;
  // Build the query side ONCE (it used to be rebuilt for every one of ~500 items).
  const qM=_asstMatcher(_asstBg(qq)), nW=words.length;
  const wM=words.map(w=>_asstMatcher(_asstBg(w)));
  const scored=[];
  const consider=(name,src)=>{
    const n=norm(name);                                   // was computed twice per item
    let s=(n===qq)?1:qM(_asstBg(n),.45);                  // .45 prune is exact: the gate below is >=.45
    if(n.indexOf(qq)>=0) s=Math.max(s,.9);
    if(nW){
      const nw=n.split(/\s+/);
      let acc=0;
      for(let i=0;i<nW;i++){
        let b2=0;
        for(let j=0;j<nw.length;j++){
          const v=(words[i]===nw[j])?1:wM[i](_asstBg(nw[j]),b2);  // prune against the running max — exact
          if(v>b2) b2=v;
        }
        acc+=b2;
      }
      s=Math.max(s, acc/nW*.95);
    }
    if(s>=.45) scored.push({name,src,s});
  };
  rawData.forEach(r=>consider(r.item,'raw'));
  tallyItems.forEach(t=>consider(t.name,'tally'));
  if(!scored.length) return null;
  scored.sort((a,b)=>b.s-a.s);
  const best=scored[0];
  const alts=[]; const seen={}; seen[norm(best.name)]=1;
  scored.slice(1).forEach(x=>{ if(alts.length>=3) return; if(seen[norm(x.name)]) return; if(x.s<best.s-.22) return; seen[norm(x.name)]=1; alts.push(x.name); });
  return {name:best.name, src:best.src, alts};
}
// full stock/value/sale/variance answer for ONE item (liquor room + bar sides, ₹ always shown)
function asstItemAnswer(q, f){
  const R2=x=>Math.round(x);
  const wantLR=/liquor|room|লিকার|রুম/.test(q), wantBar=/beverage|bevrage|control|\bbar\b|বার/.test(q);
  const wantTotal=/total|মোট|মিলিয়ে|\+|plus|together/.test(q);
  const wantSale=/sale|sold|বিক্রি/.test(q), wantVar=/varian|ঘাটতি|ভ্যারিয়েন্স/.test(q);
  let rawName=null, tallyT=null;
  if(f.src==='raw'){ rawName=f.name;
    tallyT=tallyItems.find(t=>norm(rawNameFor(t.name)||'')===norm(f.name))||null;
    if(!tallyT){ let b=null,bs=0; tallyItems.forEach(t=>{ const v=_asstSim(f.name,t.name,bs||.55); if(v>bs){bs=v;b=t;} }); if(bs>=.55) tallyT=b; }
  } else { tallyT=tallyItems.find(t=>t.name===f.name)||null; rawName=tallyT?(rawNameFor(tallyT.name)||null):null; }
  const rows=[];
  let lrVal=0, hasLR=false, barVal=0, hasBar=false, R=null, A=null;
  if(rawName && findRaw(rawName)){
    const op=fnum(invGet(rawName).lrOpen), rv=receivedForItem(rawName), is=issuedForItem(rawName), cl=op+rv-is;
    lrVal=cl*landOf(rawName); hasLR=true;
    if(wantLR||wantTotal||!wantBar) rows.push(['Liquor Room closing', fmt(Math.round(cl*100)/100)+' btl · ₹ '+fmt(R2(lrVal))]);
  }
  if(tallyT){
    R=barRow(tallyT); A=biAmt(tallyT,R); barVal=A.close; hasBar=true;
    const closeTxt=(R.iv.closeBL!=null&&R.iv.closeBL!=='')?String(R.iv.closeBL):'0';
    if(wantBar||wantTotal||!wantLR) rows.push(['Bar closing ('+(R.u==='pcs'?'pcs':'bottle.loose')+')', closeTxt+' · ₹ '+fmt(R2(barVal))]);
  }
  if((hasLR||hasBar) && (wantTotal||(!wantLR&&!wantBar)))
    rows.push(['Total closing value (LR + Bar)','₹ '+fmt(R2(lrVal+barVal))]);
  if(wantSale&&R) rows.push(['Sale (this period)', fmt(R.sale)+(R.u==='pcs'?' pcs':' ml')+' · ₹ '+fmt(R2(A.sale))]);
  if(wantVar&&R) rows.push(['Variance', (R.varv>0?'+':'')+fmt(R.varv)+(R.u==='pcs'?' pcs':' ml')+' · ₹ '+fmt(R2(A.varv))]);
  let out;
  if(!rows.length) out=`Found <b>${esc(f.name)}</b> but it has no stock entries yet — set its Opening/Closing in Liquor Room or Beverage Control.`;
  else out=`<b>📦 ${esc(f.name)}</b>`+asstRows(rows);
  if(f.alts && f.alts.length)
    out+=`<div style="margin-top:7px;font-size:10.5px" class="muted">Did you mean: ${f.alts.map(n=>`<button class="btn btn-sm" style="margin:2px 2px 0 0" onclick='asstAsk(${jatt(n+" stock")})'>${esc(n)}</button>`).join('')}</div>`;
  return out;
}
function asstAnswer(q){
  const s=' '+q.toLowerCase()+' ';
  const has=(...w)=>w.some(x=>s.indexOf(x)>=0);
  const R2=x=>Math.round(x);
  try{
    if(has('help','সাহায্য','ki parbe','কি পারবে'))
      return `I answer from the live data — try: <b>top brands</b> · <b>top cocktails</b> · <b>low stock</b> · <b>variance</b> · <b>totals</b> · <b>stock value</b> · <b>purchases</b>, or ask about ANY item by name, e.g. <b>kingfisher ultra total stock</b> · <b>carlsberg liquor room stock</b> (বানান একটু ভুল হলেও চলবে; বাংলাতেও লিখতে পারেন)`;
    // item-specific question? (typo-tolerant name match, runs before the generic answers)
    const f=asstFindItem(q);
    if(f) return asstItemAnswer(s, f);
    if(has('varian','ভ্যারিয়েন্স','varr','ghatti','ঘাটতি')){
      const vars=[]; let net=0;
      tallyItems.forEach(t=>{ const R=barRow(t);
        if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
        const A=biAmt(t,R); net+=A.varv; if(Math.abs(A.varv)>=1) vars.push([t.name, (A.varv>=0?'+₹ ':'−₹ ')+fmt(Math.abs(R2(A.varv)))]); });
      vars.sort((a,b)=>Math.abs(parseFloat(b[1].replace(/[^\d.]/g,'')))-Math.abs(parseFloat(a[1].replace(/[^\d.]/g,''))));
      return `<b>⚖️ Biggest variance (₹)</b>${asstRows(vars.slice(0,6))}<div class="ar"><span><b>Net variance</b></span><b>${net>=0?'+':'−'}₹ ${fmt(Math.abs(R2(net)))}</b></div>`||'No variance yet.';
    }
    if(has('low','out of','কম','শেষ')){
      const low=lowStockList();
      if(!low.length) return '🚨 Low stock — <b>all items stocked ✔</b>';
      return `<b>🚨 Low / Out of stock — ${low.length} item${low.length===1?'':'s'}</b>`+asstRows(low.slice(0,8).map(x=>[x.name, x.status+' · '+fmt(x.closing)+' '+x.u]))+(low.length>8?`<div class="ar"><span>…</span><b>+${low.length-8} more</b></div>`:'');
    }
    if(has('cocktail','ককটেল')){
      const cks=cocktailSales().sort((a,b)=>b.qty-a.qty).slice(0,6);
      return `<b>🍹 Top cocktails (qty sold)</b>`+asstRows(cks.map(x=>[x.c.name, fmt(x.qty)+' · '+fmt(R2(x.ml))+' ml']));
    }
    if(has('top','best','সেরা','বেশি')){
      const st=brandRowsData().filter(b=>b.s>0).sort((a,b)=>b.s-a.s).slice(0,6);
      const ck=cocktailSales().sort((a,b)=>b.qty-a.qty)[0];
      return `<b>🏆 Top straight brands (ml)</b>`+asstRows(st.map(b=>[b.t.name, fmt(R2(b.s))+' ml']))+(ck?`<div class="ar"><span><b>🍹 Top cocktail</b> — ${esc(ck.c.name)}</span><b>${fmt(ck.qty)} sold</b></div>`:'');
    }
    if(has('stock value','closing','liquor room','মূল্য','স্টক ভ্যালু')){
      let lrv=0; rawData.forEach(r=>{ const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is; lrv+=cl*landOf(r.item); });
      const D=biRoyalData();
      return `<b>💰 Stock value</b>`+asstRows([['Liquor Room closing','₹ '+fmt(R2(lrv))],['Bar closing (Beverage Control)','₹ '+fmt(R2(D.tot.close))],['Together','₹ '+fmt(R2(lrv+D.tot.close))]]);
    }
    if(has('purchase','received','invoice','কেনা','রিসিভ')){
      const tq=receivedStock.reduce((a,r)=>a+fnum(r.qty),0);
      const tv=receivedStock.reduce((a,r)=>a+recvVal(r),0);
      const inv=(typeof invoices!=='undefined')?invoices.length:0;
      const last=receivedStock.slice().sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];
      return `<b>📦 Purchases (this period)</b>`+asstRows([['Entries · bottles', fmt(receivedStock.length)+' · '+fmt(tq)],['Landing amount','₹ '+fmt(R2(tv))],['BEVCO invoices', fmt(inv)]])+(last?`<div class="ar"><span>Last receive — ${esc(last.item)}</span><b>${esc(last.date||'')}</b></div>`:'');
    }
    if(has('total','consum','sale','মোট','বিক্রি','আজ')){
      const {totalC,totalS}=calcGrandTotals(); const D=biRoyalData();
      return `<b>Σ This period</b>`+asstRows([['Cocktail sale', fmt(R2(totalC))+' ml'],['Straight sale', fmt(R2(totalS))+' ml'],['Total sale', fmt(R2(totalC+totalS))+' ml · ₹ '+fmt(R2(D.tot.sale))],['Consumption value','₹ '+fmt(R2(D.tot.cons))],['Variance value',(D.tot.varv>=0?'+':'−')+'₹ '+fmt(Math.abs(R2(D.tot.varv)))]]);
    }
  }catch(e){ return '⚠ Could not compute that right now — try a quick button.'; }
  return `Didn't catch that — try <b>top brands</b> · <b>top cocktails</b> · <b>low stock</b> · <b>variance</b> · <b>totals</b> · <b>stock value</b> · <b>purchases</b>`;
}
/* ---- the summary handed to the AI ----------------------------------------
   Deliberately small: totals, a few leaders, the low list, the worst variances — plus the
   offline engine's OWN answer to this very question. The model is told to use only these
   numbers, so it phrases and explains but never computes, and the whole database stays here. */
function asstFacts(q, offHtml){
  const L=[], R=x=>Math.round(x||0);
  const plain=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
  try{ L.push('Company: '+((typeof cfg!=='undefined'&&cfg.company)||'-')+' | Period: '+period.from+' to '+period.to); }catch(e){}
  try{ const g=calcGrandTotals();
    L.push('Consumption: cocktail '+R(g.totalC)+' ml, straight '+R(g.totalS)+' ml'); }catch(e){}
  try{ const D=biRoyalData().tot;
    L.push('Beverage control in rupees: opening '+R(D.open)+', receipt '+R(D.rec)+', closing '+R(D.close)
      +', consumption '+R(D.cons)+', sale '+R(D.sale)+', variance '+R(D.varv)); }catch(e){}
  try{ const t=lrTotals();
    L.push('Liquor room in rupees: opening '+R(t.opV)+', received '+R(t.rvV)+', issued '+R(t.isV)+', closing '+R(t.clV)
      +' ('+t.n+' items)'); }catch(e){}
  try{ const rows=[];
    tallyItems.forEach(t=>{ const Rw=barRow(t); if(!(Rw.sale>0)) return; const A=biAmt(t,Rw);
      rows.push([t.name, R(A.sale), R(A.varv)]); });
    rows.sort((a,b)=>b[1]-a[1]);
    if(rows.length) L.push('Top brands by sale value (name, sale Rs, variance Rs): '
      +rows.slice(0,8).map(r=>r[0]+' '+r[1]+' / '+r[2]).join('; '));
    const v=rows.slice().sort((a,b)=>Math.abs(b[2])-Math.abs(a[2]));
    if(v.length) L.push('Biggest variances (name, Rs): '+v.slice(0,8).map(r=>r[0]+' '+r[2]).join('; '));
  }catch(e){}
  try{ const low=lowStockList();
    if(low.length) L.push('Low or out of stock ('+low.length+' items): '
      +low.slice(0,12).map(x=>x.name+' '+x.status).join('; ')); }catch(e){}
  try{ L.push('Counts: '+tallyItems.length+' brands, '+rawData.length+' master items, '
      +cocktails.length+' cocktails'); }catch(e){}
  const off=plain(offHtml);
  if(off) L.push('\nThe system already calculated this answer for the question — use these exact figures:\n'+off.slice(0,1400));
  return L.join('\n');
}
/* ---- voice ---------------------------------------------------------------
   Listening needs the internet (the browser sends the audio away to be recognised) — that is
   Chrome's design, not ours. Reading the answer out loud is local and works offline. */
var _asstRec=null, _asstListening=false;
function asstLang(){ return pref.asstLang==='bn-IN' ? 'bn-IN' : 'en-US'; }
function asstMicUI(on){ const b=$('#asstMic'); if(b){ b.classList.toggle('on',!!on); b.textContent=on?'⏹':'🎤'; } }
function asstMic(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ toast('Voice not available','This browser cannot listen. Chrome or Edge can.','err'); return; }
  if(_asstListening && _asstRec){ try{ _asstRec.stop(); }catch(e){} return; }
  const r=new SR(); _asstRec=r; r.lang=asstLang(); r.interimResults=false; r.maxAlternatives=1;
  r.onstart=()=>{ _asstListening=true; asstMicUI(true); };
  r.onend=()=>{ _asstListening=false; asstMicUI(false); };
  r.onerror=e=>{ _asstListening=false; asstMicUI(false);
    const k=e&&e.error;
    if(k==='not-allowed'||k==='service-not-allowed')
      toast('Microphone blocked','Allow the microphone for this page (the icon in the address bar), then press the mic again.','err');
    else if(k==='network')
      toast('Listening needs internet','Speaking to the computer is recognised online. Type the question instead — the answers themselves work offline.','err');
    else if(k==='audio-capture')
      toast('No microphone found','Plug one in, or check the Windows sound settings.','err');
    else if(k!=='aborted' && k!=='no-speech') toast('Voice stopped',String(k||''),'err');
  };
  r.onresult=e=>{ const t=((((e.results||[])[0]||[])[0])||{}).transcript||'';
    const i=$('#asstQ'); if(i) i.value=t; if(t.trim()) asstAsk(t.trim()); };
  try{ r.start(); }catch(e){ toast('Voice','Could not start listening — '+((e&&e.message)||''),'err'); }
}
function asstSpeak(html){
  if(!pref.asstSpeak || !window.speechSynthesis) return;
  const txt=String(html).replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
  if(!txt) return;
  try{ speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(txt.slice(0,400)); u.lang=asstLang(); speechSynthesis.speak(u);
  }catch(e){}
}
function asstPaint(){
  const l=$('#asstLog'); if(l){ l.innerHTML=asstRender(); l.scrollTop=l.scrollHeight; }
  const m=$('#asstMs'); if(m) m.textContent=' · '+_asstMs+' MS';
}
async function asstAsk(q){
  q=(q!=null?q:($('#asstQ')?$('#asstQ').value:'')).trim(); if(!q) return;
  _asstLog.push({w:'u',h:esc(q)});
  const i=$('#asstQ'); if(i){ i.value=''; i.focus(); }
  const t0=performance.now();
  const off=asstAnswer(q);          // always computed — every figure in the reply comes from here
  _asstMs=Math.max(1,Math.round(performance.now()-t0));   // REAL measured time, not a decoration
  let ans=off;
  const useAI=(typeof aiOn==='function') && aiOn() && navigator.onLine;
  if(useAI){
    _asstLog.push({w:'a',h:'<span class="muted">Thinking…</span>'}); asstPaint();
    try{
      const txt=await aiAsk(q, asstFacts(q,off));
      ans=esc(txt).replace(/\n/g,'<br>')
        +'<div class="asrc">answered by '+(aiCfg().prov==='anthropic'?'Claude':'ChatGPT')+'</div>';
    }catch(e){
      ans=off+'<div class="asrc">offline answer — '+esc((e&&e.message)||'the AI did not respond')+'</div>';
    }
    _asstLog.pop();
  }
  _asstLog.push({w:'a',h:ans});
  if(_asstLog.length>40) _asstLog.splice(0,_asstLog.length-40);
  asstPaint(); asstSpeak(ans);
}
function asstQuick(k){
  const map={top:'top brands', ck:'top cocktails', low:'low stock', varr:'variance', tot:'totals', stock:'stock value', pur:'purchases'};
  asstAsk(map[k]||'help');
}
VIEWS.dashboard = () => {
  const SER="font-family:Georgia,'Times New Roman',serif";
  const R2=x=>Math.round(x);
  // ---- executive summary (₹ from biAmt engine; ML totals for ml-unit items) ----
  const D=biRoyalData();
  let consMl=0,varMl=0,openMl=0,recMl=0,closeMl=0;
  D.rows.forEach(r=>{ if(r.u==='ml'){ consMl+=r.cons; varMl+=r.varv; } });
  tallyItems.forEach(t=>{ const R=barRow(t);
    if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
    if(R.u!=='ml') return; const sl=sizeOf(t.name)||0;
    openMl+=toLitres(fnum(R.iv.openBL),sl)*1000; recMl+=R.recBtl*sl*1000; closeMl+=toLitres(fnum(R.iv.closeBL),sl)*1000; });
  // ---- straight & cocktail lists (top-15 cards) ----
  const stRows=brandRowsData().filter(b=>b.s>0);
  const cks=cocktailSales().sort((a,b)=>b.qty-a.qty);
  // ---- category charts (same data drives legend AND canvas) ----
  const CD=dbCatData();
  const totOf=list=>list.reduce((s,x)=>s+x.v,0)||1;
  const lg2=(list,tot)=>list.map((x,i)=>`<div class="lgr"><i style="background:${DBVIVID[i]}"></i><span>${esc(x.cat)}</span><b>${fmt(R2(x.v))} · ${(x.v/tot*100).toFixed(1)}%</b></div>`).join('')||'<div class="muted" style="font-size:11px">No data</div>';
  // ---- 🏆 top 15 high & low ----
  const rankBody=(list,cols)=>list.map((r,i)=>`<tr><td class="num">${i+1}</td>`+cols(r).map(c=>`<td class="${typeof c==='number'?'num':''}">${typeof c==='number'?fmt(R2(c)):esc(String(c))}</td>`).join('')+'</tr>').join('');
  const sec=(t,n)=>`<tr class="grp-row"><td colspan="${n}">${t}</td></tr>`;
  const ckHL=sec('🏆 TOP 15 — HIGH',4)+rankBody(cks.slice(0,15),r=>[r.c.name,r.qty,r.ml])
            +sec('🐢 TOP 15 — LOW',4)+rankBody(cks.slice().reverse().slice(0,15),r=>[r.c.name,r.qty,r.ml]);
  const stSorted=stRows.slice().sort((a,b)=>b.s-a.s);
  const stHL=sec('🏆 TOP 15 — HIGH',4)+rankBody(stSorted.slice(0,15),b=>[b.t.name,b.t.category,b.s])
            +sec('🐢 TOP 15 — LOW',4)+rankBody(stSorted.slice().reverse().slice(0,15),b=>[b.t.name,b.t.category,b.s]);
  // ---- 🏬 liquor room closing stock ----
  const lr=[]; rawData.forEach(r=>{ const op=fnum(invGet(r.item).lrOpen), rv=receivedForItem(r.item), is=issuedForItem(r.item), cl=op+rv-is;
    if(!cl) return; const m=landOf(r.item); lr.push({name:r.item,cl,amt:cl*m}); });
  lr.sort((a,b)=>b.amt-a.amt); const lrT=lr.reduce((s,x)=>s+x.amt,0);
  const lrBody=lr.map(x=>`<tr><td>${esc(x.name)}</td><td class="num">${fmt(Math.round(x.cl*100)/100)}</td><td class="num gold">₹ ${fmt(R2(x.amt))}</td></tr>`).join('');
  // ---- ⚖️ inventory variance (item · ±btl · ±ml · ₹) ----
  const vr=[]; tallyItems.forEach(t=>{ const R=barRow(t);
    if(!(R.sale>0||R.recBtl>0||R.iv.openBL!=null||R.iv.closeBL!=null)) return;
    if(!R.varv) return; const A=biAmt(t,R);
    vr.push({name:t.name,u:R.u,btl:R.varBtl,ml:R.varMl,v:R.varv,amt:A.varv}); });
  vr.sort((a,b)=>Math.abs(b.amt)-Math.abs(a.amt)); const vrT=vr.reduce((s,x)=>s+x.amt,0);
  const vcol=v=>v>0?'var(--green)':(v<0?'var(--red)':'var(--text-muted)');
  const vrBody=vr.map(x=>`<tr><td>${esc(x.name)}</td>
    <td class="num" style="color:${vcol(x.v)}">${x.v<0?'−':'+'}${x.btl}${x.u==='pcs'?' pcs':' btl'}</td>
    <td class="num" style="color:${vcol(x.v)}">${x.u==='pcs'?'—':fmt(x.ml)}</td>
    <td class="num" style="color:${vcol(x.v)}">${x.v>0?'+':''}${fmt(x.v)}</td>
    <td class="num" style="color:${vcol(x.amt)}">₹ ${fmt(R2(x.amt))}</td></tr>`).join('');
  // ---- data bundle for the royal looks (same figures the classic head shows) ----
  const _dbLook=dbLookNow();
  const DBX={
    ml:{open:openMl, rec:recMl, cons:consMl, close:closeMl, varv:varMl},
    amt:{open:D.tot.open, rec:D.tot.rec, cons:D.tot.cons, close:D.tot.close, varv:D.tot.varv, sale:D.tot.sale,
      hand:D.tot.hand, atOpen:D.nAtOpen},                 // hand = on the shelf now (v2.85.0)
    lrVal:lrT, lrN:lr.length, cats:CD.all,
    brands:stSorted.map(b=>{ const sl=sizeOf(b.t.name)||0; const m=landOf(rawNameFor(b.t.name)||b.t.name);
      return {name:b.t.name, cat:b.t.category, ml:b.s, amt:sl?b.s/1000/sl*m:0}; }),
    cks:cks.map(x=>({name:x.c.name, qty:x.qty, ml:x.ml, amt:ckAmt(x.c,x.qty)})),
    vars:vr, vrT:vrT,
    ckMl:cks.reduce((s,x)=>s+x.ml,0), stMl:stRows.reduce((s,b)=>s+b.s,0),
    plus:D.plus, minus:D.minus,
    low:(function(){ try{ return lowStockList().length; }catch(e){ return 0; } })()
  };
  // ---- shells ----
  const chartCard=(id,title,list)=>{ const tot=totOf(list); return `<div class="card" style="flex:1;min-width:260px"><div class="card-head" style="padding:8px 12px"><h3 style="${SER};color:var(--gold);font-size:12.5px">${title}</h3></div>
    <div class="card-body" style="padding:8px 12px;display:flex;gap:14px;align-items:center">
      <div class="dchart" style="width:128px;height:128px;flex:none"><canvas id="${id}"></canvas><div class="ctr"><b>${fmt(R2(tot))}</b><span>Total ML</span></div></div>
      <div style="flex:1;min-width:0;line-height:2.05">${lg2(list,tot)}</div></div></div>`; };
  const tcard=(ico,title,head,body,foot)=>`<div class="card"><div class="card-head" style="padding:9px 14px"><div><h3 style="font-size:13.5px">${ico} ${title}</h3></div></div>
    <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead>${head}</thead><tbody>${body||'<tr><td colspan="9" class="center muted" style="padding:12px">No data</td></tr>'}${foot||''}</tbody></table></div></div>`;
  const tot=(cells)=>`<tr style="background:var(--gold-dim);font-weight:700">${cells}</tr>`;
  return `<div class="rptc">
    ${letterhead('Dashboard')}
    <div class="page-head" style="margin-bottom:8px"><div><h1 style="font-size:18px">Dashboard</h1><p style="font-size:11px">${periodBar(true)}</p></div>
      <div class="page-actions">
        <select class="input" style="width:auto;padding:6px 9px;font-size:12px" title="Dashboard design" onchange="setDbLook(this.value)">
          ${DBLOOKS.map(o=>`<option value="${o[0]}" ${_dbLook===o[0]?'selected':''}>${o[1]}</option>`).join('')}
        </select>
        ${(function(){ let low=[]; try{ low=lowStockList(); }catch(e){} return low.length?`<button class="btn btn-sm" style="border-color:var(--red);color:var(--red)" onclick="dbLowModal()">🚨 Low stock (${low.length})</button>`:''; })()}
        <button class="btn btn-sm" style="border-color:#25d366;color:#25d366" onclick="waReport()">🟢 WhatsApp Report</button>
        <button class="btn btn-sm" onclick="window.print()">🖨️ Print</button></div></div>
    ${_dbLook!=='def' ? dbRoyalHead(_dbLook,DBX) : `
    <div class="exgrid">
      ${(function(){ const L=lrTotals(); const b=v=>fmt(Math.round(v*100)/100);
        // cocktail / straight consumption — straight from the linking engine (same numbers as the Tally Sheet)
        const GT=calcGrandTotals();
        const ckAmtT=cks.reduce((s,x)=>s+ckAmt(x.c,x.qty),0);
        const stAmtT=stRows.reduce((s,x)=>{ const sl=sizeOf(x.t.name)||0;
          return s+(sl ? x.s/1000/sl*landOf(rawNameFor(x.t.name)||x.t.name) : 0); },0);
        return [
        ['🍹','Total Cocktail Consumption', fmt(R2(GT.totalC))+' <span>ML</span>', 'Value : ₹ '+fmt(R2(ckAmtT)), '#8b5cf6'],
        ['🥃','Total Straight Consumption', fmt(R2(GT.totalS))+' <span>ML</span>', 'Value : ₹ '+fmt(R2(stAmtT)), '#4f8cff'],
        ['🏬','Liquor Room Opening', '₹ '+fmt(R2(L.opV)), fmt(R2(L.opMl))+' ML · '+b(L.op)+' btl', '#f0a73b'],
        ['📥','Liquor Room Received', '₹ '+fmt(R2(L.rvV)), fmt(R2(L.rvMl))+' ML · '+b(L.rv)+' btl', '#25c685'],
        ['📤','Liquor Room Issued', '₹ '+fmt(R2(L.isV)), fmt(R2(L.isMl))+' ML · '+b(L.is)+' btl', '#38bdf8'],
        ['🍷','Liquor Room Closing', '₹ '+fmt(R2(L.clV)), fmt(R2(L.clMl))+' ML · '+b(L.cl)+' btl', '#ec4899'],
      ].map(x=>`<div class="extile"><div class="ic" style="background:${x[4]}1f;border:1px solid ${x[4]}55">${x[0]}</div>
        <div style="min-width:0"><div class="l">${x[1]}</div><div class="v">${x[2]}</div><div class="sub">${x[3]}</div></div></div>`).join(''); })()}
    </div>
    <div class="card" style="margin-bottom:8px"><div class="card-head" style="padding:8px 14px"><h3 style="${SER};color:var(--gold);font-size:12.5px">🔗 Beverage Control Summary</h3>
      <button class="btn btn-sm" onclick="go('barinv')">View Beverage Control</button></div>
      <div class="bflow">
        ${[
          ['🍾','Opening', fmt(R2(openMl))+' ML', '₹ '+fmt(R2(D.tot.open)), '#4f8cff',''],
          ['📥','Received', fmt(R2(recMl))+' ML', '₹ '+fmt(R2(D.tot.rec)), '#25c685',''],
          ['🥃','Consumption', fmt(R2(consMl))+' ML', '₹ '+fmt(R2(D.tot.cons)), '#f0a73b',''],
          ['🌙','Closing', fmt(R2(closeMl))+' ML', '₹ '+fmt(R2(D.tot.close)), '#8b5cf6',''],
          ['⚖️','Variance', (varMl>0?'+':'')+fmt(R2(varMl))+' ML', '₹ '+fmt(R2(D.tot.varv)), varMl>=0?'#25c685':'#f0776d', varMl>=0?'var(--green)':'var(--red)'],
          ['💰','Stock Value', '₹ '+fmt(R2(D.tot.hand)), D.nAtOpen?('on the shelf now · '+fmt(D.nAtOpen)+' not counted yet'):'closing stock', '#e8c94b',''],
        ].map((s,i,arr)=>`<div class="stp"><div class="ic" style="background:${s[4]}1f;border:1px solid ${s[4]}55">${s[0]}</div>
            <div class="l">${s[1]}</div><div class="v"${s[5]?` style="color:${s[5]}"`:''}>${s[2]}</div><div class="r">${s[3]}</div></div>${i<arr.length-1?'<div class="arr">→</div>':''}`).join('')}
      </div></div>
    <div class="rptcharts" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      ${chartCard('dbC1','🧭 Category Consumption (ML)',CD.all)}
      ${chartCard('dbC2','🥃 Straight — category wise (ML)',CD.st)}
      ${chartCard('dbC3','🍹 Cocktail — category wise (ML)',CD.ck)}
    </div>`}
    <div class="card asst asstmin noprint" style="margin-bottom:8px">
      <div class="card-body">
        <div class="amhead">
          <h3>Smart Assistant</h3>
          <div class="ameta"><span class="dot" style="${navigator.onLine?'':'background:var(--red)'}"></span>${navigator.onLine?'ONLINE':'NO INTERNET'} · ${typeof aiOn==='function'&&aiOn()?(aiCfg().prov==='anthropic'?'CLAUDE':'CHATGPT'):'LOCAL ANSWERS'} · ${tallyItems.length} BRANDS · ${rawData.length} ITEMS<span id="asstMs">${_asstMs?' · '+_asstMs+' MS':''}</span>
            <button class="btn btn-sm" onclick="asstClear()" title="Clear the chat">🗑 Clear</button></div>
        </div>
        <div id="asstLog" class="alog">${asstRender()}</div>
        <div class="amin"><span class="sp">✦</span>
          <input id="asstQ" placeholder="Ask about any item or total…" onkeydown="if(event.key==='Enter')asstAsk()">
          <button class="amic" id="asstMic" onclick="asstMic()" title="Ask by voice — needs a microphone and the internet">🎤</button><button class="asend" onclick="asstAsk()" title="Ask">➤</button></div>
        <div class="amrow">${[['top','🏆','Top Brands','Best selling'],['ck','🍹','Top Cocktails','Most popular'],
            ['low','🚨','Low Stock','Running low'],['varr','⚖️','Variance','Plus / minus'],['tot','Σ','Totals','Overall'],
            ['stock','💰','Stock Value','Current value'],['pur','📦','Purchases','Recent buys']]
            .map(c=>`<button onclick="asstQuick('${c[0]}')"><b>${c[1]} ${c[2]}</b><span>${c[3]}</span></button>`).join('')}</div>
        <div class="amfoot"><span>Period <b>${esc(period.from)} → ${esc(period.to)}</b></span>
          <span>Try <b>“carlsberg stock”</b></span><span>Try <b>“negative variance”</b></span>
          <span>Bengali works — <b>“মোট বিক্রি”</b></span><span>Press <b>🎤</b> to speak</span></div>
      </div></div>
    <div class="grid-2" style="gap:10px">
      ${tcard('🏆','Top 15 Cocktails — High & Low',
        '<tr><th style="width:34px">#</th><th>Cocktail</th><th class="right">Qty</th><th class="right">ml</th></tr>', ckHL)}
      ${tcard('🎖️','Top 15 Straight — High & Low',
        '<tr><th style="width:34px">#</th><th>Brand</th><th>Category</th><th class="right">ml</th></tr>', stHL)}
      ${tcard('🏬','Liquor Room — Closing Stock',
        '<tr><th>Item</th><th class="right">Closing</th><th class="right">Amount ₹</th></tr>',
        lrBody,
        tot(`<td>TOTAL</td><td></td><td class="num gold">₹ ${fmt(R2(lrT))}</td>`))}
      ${tcard('⚖️','Inventory Variance — Item · Btl · ml · ₹',
        '<tr><th>Item</th><th class="right">± Btl/Pcs</th><th class="right">± ml</th><th class="right">Variance</th><th class="right">Amount ₹</th></tr>',
        vrBody,
        tot(`<td>TOTAL</td><td></td><td></td><td></td><td class="num" style="color:${vrT>=0?'var(--green)':'var(--red)'}">₹ ${fmt(R2(vrT))}</td>`))}
    </div>
  </div>`;
};
AFTER.dashboard = () => {
  if(typeof Chart==='undefined') return;
  if(!$('#dbC1')) return;                    // royal looks draw their own CSS charts — no canvases
  const mk=(id,cfgc)=>{ const el=$('#'+id); if(el) CHARTS.push(new Chart(el,cfgc)); };
  const noleg={plugins:{legend:{display:false}},responsive:true,maintainAspectRatio:false};
  const CD=dbCatData();   // same source as the view's legends — slice order always matches
  const donut=(id,list)=>mk(id,{type:'doughnut',data:{labels:list.map(x=>x.cat),
    datasets:[{data:list.map(x=>Math.round(x.v)),backgroundColor:DBVIVID.slice(0,list.length),
    borderColor:'#161a23',borderWidth:2}]},options:{...noleg,cutout:'66%'}});
  donut('dbC1',CD.all); donut('dbC2',CD.st); donut('dbC3',CD.ck);
};
function dbLowModal(){
  const low=lowStockList();
  const rows=low.map(x=>`<div class="flex between" style="padding:5px 0;border-bottom:1px solid var(--border-soft);font-size:12px;gap:8px">
    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(x.name)} <span class="muted" style="font-size:10px">· ${esc(x.cat)}</span></span>
    <span class="nowrap"><span class="pill ${x.status==='OUT'?'red':'amber'}" style="font-size:10px">${x.status}</span> ${fmt(x.closing)} ${x.u}</span></div>`).join('')
    ||'<p class="muted center" style="padding:12px">All stocked ✔</p>';
  modal('🚨 Low / Out of Stock', `<div style="max-height:340px;overflow:auto">${rows}</div>`,
    `<button class="btn" onclick="closeModal()">Close</button>`);
}

/* ============================================================
   MONTH CLOSE — snapshot → history, carry Closing→Opening
   (bar + liquor room), clear the month. Mappings/formulas stay.
   ============================================================ */
/* Closing report bundle — the 4 month-end sheets (Beverage Control · Liquor Room ·
   Received · MR Detail) in one download: Excel (4 sheets) / CSV / print-PDF.
   Computed live for the running month; archived inside each month snapshot at close. */
const CLOSE_RPTS=['bev','lroom','recv','mrd'];
function closingAoas(){ return CLOSE_RPTS.map(id=>({id, name:(REPORTS.find(r=>r.id===id)||{name:id}).name, aoa:reportAoa(id)})); }
var _closePack=null;
function closingReports(mid){
  if(mid){ const m=bls('months',[]).find(x=>x.id===mid); if(!m) return;
    _closePack={packs:m.aoas||null, label:m.period.from+'_'+m.period.to}; }
  else _closePack={packs:closingAoas(), label:period.from+'_'+period.to};
  modal('📊 Closing Reports', `<p style="font-size:12.5px"><strong>${esc(_closePack.label.replace('_',' → '))}</strong></p>
    <p class="muted" style="font-size:11.5px;margin-top:4px">Beverage Control · Liquor Room · Purchase · Bar Stock Issue — the whole bundle in one file:</p>`,
    `<button class="btn" onclick="closeModal()">Close</button>
     <button class="btn btn-sm" onclick="closingGo('csv')">⤓ CSV</button>
     <button class="btn btn-sm" onclick="closingGo('pdf')">🖨 PDF</button>
     <button class="btn btn-gold btn-sm" onclick="closingGo('xlsx')">📊 Excel</button>`);
}
function closingGo(kind){ if(_closePack) closingPack(_closePack.packs,_closePack.label,kind); }
function closingPack(packs,label,kind){
  if(!packs||!packs.length){ toast('No reports stored','This month was closed before closing-reports existed — restore it, then use 📊 Closing Reports live','err'); return; }
  if(kind==='xlsx'){
    if(typeof XLSX==='undefined'){ toast('Reader not loaded','Reload the page','err'); return; }
    const wb=XLSX.utils.book_new();
    packs.forEach(p=>XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(p.aoa), (p.name||p.id).replace(/Report/i,'').trim().slice(0,28)||p.id));
    XLSX.writeFile(wb,'Closing_'+label+'.xlsx'); toast('Exported','Closing bundle → Excel (4 sheets)','ok'); return; }
  if(kind==='csv'){
    const txt=packs.map(p=>_aoaCSV(p.aoa)).join('\r\n\r\n');
    _dlBlob('Closing_'+label+'.csv',txt,'text/csv;charset=utf-8'); toast('Exported','Closing bundle → CSV','ok'); return; }
  // pdf — print-friendly window (Save as PDF from the browser's print dialog)
  _printWin(packs, label, 'MONTH CLOSING REPORTS');
}
/* Serif-gold print window shared by the closing bundle AND the per-page 🖨 Print buttons */
/* Every printed sheet wears look ② "Crown Certificate" (v2.60.0 — the client picked it from a
   5-design canvas): a double gold frame with corner diamonds on EVERY page (position:fixed repeats
   per page in Chrome's print), a centred masthead, the report name in a ribbon, one centred meta
   line, a hairline table whose TOTAL rows are bold on a gold tint, and a signature foot. */
/* one printed cell: a real number goes right, grouped the Indian way, with its own decimals kept;
   anything else is text and stays left (the old rule right-aligned every column from the third on,
   which pushed CATEGORY and other words to the right edge) */
function _ptd(c){
  const e2=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  if(typeof c==='number' && isFinite(c)){
    const d=Math.min(4,(String(c).split('.')[1]||'').length);
    return '<td class="n">'+c.toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d})+'</td>'; }
  return '<td>'+e2(c)+'</td>'; }
function _printWin(packs,label,title){
  const e2=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const many=packs.length>1;
  const secs=packs.map(p=>{
    /* the column row is not always row 3 — a sheet may carry extra lines above it (the Landing Cost
       File has two), which printed an empty head and pushed the names into the first data row */
    let hi=3;
    for(let i=0;i<Math.min(6,p.aoa.length-1);i++){ const r=p.aoa[i], nx=p.aoa[i+1];
      if(Array.isArray(r)&&r.length>1&&Array.isArray(nx)&&nx.length===r.length&&r.every(c=>typeof c==='string')) hi=i; }
    const cols=p.aoa[hi]||[]; const data=p.aoa.slice(hi+1);
    const numc=[]; data.forEach(r=>{ if(r.length>1) r.forEach((c,i)=>{ if(typeof c==='number'&&isFinite(c)) numc[i]=1; }); });   // a head sits over its own column
    const body=data.map(r=> r.length===1
      ? `<tr class="g"><td colspan="${cols.length||1}">${e2(r[0])}</td></tr>`
      : `<tr${(/TOTAL/i.test(String(r[0]||''))||(!String(r[0]||'').trim()&&/^(GRAND\s+)?TOTAL/i.test(String(r[1]||''))))?' class="t"':''}>${r.map(c=>_ptd(c)).join('')}</tr>`).join('');
    return `${many?`<h2><span>${e2(p.name)}</span></h2>`:''}<table><thead><tr>${cols.map((c,i)=>`<th class="${numc[i]?'n':''}">${e2(c)}</th>`).join('')}</tr></thead><tbody>${body||'<tr><td>No data</td></tr>'}</tbody></table>`; }).join('');
  const P=(function(){ let p; try{ p=_lhParts(title); }catch(e){ p={co:'Bar',sub:'',meta:'',who:'',desig:'',title:title||'',per:''}; }
    try{ p.mob=(typeof cfg!=='undefined'&&cfg.mobile)||''; }catch(e){ p.mob=''; } return p; })();
  const w=window.open('','_blank'); if(!w){ toast('Popup blocked','Allow popups to print the PDF','err'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${e2(title)} ${e2(label)}</title><style>
    @page{margin:0}
    html,body{background:#fff}
    body{font-family:Georgia,'Times New Roman',serif;color:#14120f;margin:0;padding:13mm 14mm 14mm}
    .frm,.frm2,.dia{position:fixed;z-index:0}
    .frm{top:6mm;left:6mm;right:6mm;bottom:6mm;border:2px solid #b5832e}
    .frm2{top:7.8mm;left:7.8mm;right:7.8mm;bottom:7.8mm;border:.75px solid #d9c290}
    .dia{width:9px;height:9px;background:#b5832e;transform:rotate(45deg)}
    .d1{top:4.7mm;left:4.7mm} .d2{top:4.7mm;right:4.7mm} .d3{bottom:4.7mm;left:4.7mm} .d4{bottom:4.7mm;right:4.7mm}
    .pg{position:relative;z-index:1}
    .cr{text-align:center;font-size:12px;color:#b5832e;letter-spacing:.3em;line-height:1}
    .co{font-size:22px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;text-align:center;margin-top:2px}
    .by{text-align:center;margin:13px auto 0;max-width:300px;padding:9px 0 8px;
      border-top:1px solid #e3d4b0;border-bottom:1px solid #e3d4b0}
    .by .lb{font-size:7.5px;letter-spacing:.36em;text-transform:uppercase;color:#a08a55}
    .by .wh{display:flex;align-items:center;justify-content:center;gap:9px;margin-top:5px}
    .by .dg{font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:#8a5e12}
    .by .dm{font-size:6px;color:#c8a96a}
    .by .nm{font-size:13.5px;font-weight:700;letter-spacing:.04em;color:#14120f}
    .by .mb{font-size:9px;letter-spacing:.14em;color:#554d42;margin-top:5px}
    .lg{display:block;margin:0 auto 5px;max-height:42px;max-width:150px;object-fit:contain}
    .rib{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0 0}
    .rib i{flex:1;max-width:150px;height:1px;background:#b5832e;opacity:.55}
    .rib b{font-size:12.5px;font-weight:400;letter-spacing:.32em;text-transform:uppercase;color:#8a5e12;white-space:nowrap}
    .mt{display:flex;justify-content:center;flex-wrap:wrap;gap:8px 18px;font-size:8.5px;color:#554d42;margin:11px 0 13px}
    .mt s{text-decoration:none;color:#cdbfa4}
    .mt b{color:#14120f;font-weight:700}
    h2{font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:#8a5e12;text-align:center;margin:16px 0 7px;
      display:flex;align-items:center;gap:10px;font-weight:400}
    h2:before,h2:after{content:"";flex:1;height:1px;background:#e0d3b4}
    table{width:100%;border-collapse:collapse;font-size:9px;page-break-inside:auto}
    tr{page-break-inside:avoid} thead{display:table-header-group}
    th{padding:5px 5px 6px;text-align:left;font-size:8px;letter-spacing:.13em;text-transform:uppercase;white-space:nowrap;
      color:#14120f;font-weight:700;border-bottom:1.5px solid #14120f}
    th.n{text-align:right}
    td{border-bottom:1px solid #eae2d0;padding:3px 5px} td.n{text-align:right;font-variant-numeric:tabular-nums}
    tr.g td{background:#f6efdd;font-weight:700;border-top:1px solid #d8c9a5;letter-spacing:.06em}
    tr.t td{background:#f3e9d2;font-weight:700;font-size:10px;border-top:1.5px solid #14120f;border-bottom:1.5px solid #14120f;
      letter-spacing:.04em;padding:5px}
    .ft{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-top:26px;page-break-inside:avoid}
    .ft .nt{font-size:8px;color:#7a7063;max-width:300px;line-height:1.5}
    .ft .sg{border-top:1px solid #b5832e;padding-top:4px;min-width:150px;text-align:center;font-size:8px;
      letter-spacing:.14em;text-transform:uppercase;color:#7a7063}
    </style></head><body>
    <div class="frm"></div><div class="frm2"></div>
    <div class="dia d1"></div><div class="dia d2"></div><div class="dia d3"></div><div class="dia d4"></div>
    <div class="pg">
      ${P.logo?`<img class="lg" src="${P.logo}">`:'<div class="cr">&#10070;</div>'}
      <div class="co">${e2(P.co)}</div>
      <div class="rib"><i></i><b>${e2(title)}</b><i></i></div>
      <div class="by">
        <div class="lb">Created by</div>
        <div class="wh"><span class="dg">${e2(P.desig||'F&B Controller')}</span>${P.who?`<span class="dm">&#9670;</span><span class="nm">${e2(P.who)}</span>`:''}</div>
        ${P.mob?`<div class="mb">Mob ${e2(P.mob)}</div>`:''}
      </div>
      <div class="mt"><span>Period <b>${e2(P.per)}</b></span><s>|</s><span>Generated <b>${e2(new Date().toLocaleString())}</b></span></div>
      ${secs}
      <div class="ft"><div class="nt">Figures as they stand in the system when this sheet was printed.</div>
        <div class="sg">Authorised signature</div></div>
    </div>
    <script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
}
/* One-click clean print for a single sheet (Received / Liquor Room / MR Detail / Beverage Control) */
function printSheet(id){
  const name=_rptName(id);
  _printWin([{id, name, aoa:reportAoa(id)}], period.from+'_'+period.to, name.toUpperCase());
}
/* ── 📅 START A NEW MONTH (v2.98.0) ───────────────────────────────────────────
   Client: "side bar a akta icon koro start a new month, a click kora akta popup asbe,
   yes korla liquor room & beverage control er sob closing opening a asbe & purchase all
   clear hobe, history clear hobe, bar issue sob clear hobe, sale report put takle clear
   hobe — like fresh state hobe, sudhu last month er closing opening hobe."
   monthClose() has carried and cleared since v2.2, buried in Settings behind a one-line
   question. This is that act, asked for properly: every figure is counted BEFORE anything
   is touched, the two registers it never cleared (the BEVCO invoice register and the audit
   log) are cleared too, the Liquor Room's month-close floor is dropped (no entry is left to
   count twice), the period moves to the new month, and the snapshot it already writes into
   `months` is the one-click way back. ORDER MATTERS: the Liquor Room's closing is COMPUTED
   from the purchases and the issues, so it must be worked out BEFORE they are cleared. */
function moNextPeriod(){
  const base=String(period.to||'').slice(0,10);
  let d=new Date(base+'T00:00:00'); if(isNaN(d.getTime())) d=new Date();
  const f=new Date(d.getFullYear(), d.getMonth()+1, 1), t=new Date(d.getFullYear(), d.getMonth()+2, 0);
  const p2=x=>String(x).padStart(2,'0'), s=x=>x.getFullYear()+'-'+p2(x.getMonth()+1)+'-'+p2(x.getDate());
  return {from:s(f), to:s(t)};
}
function moCounts(){
  let bcCarry=0, bcNone=0, lrN=0, lrBtl=0;
  tallyItems.forEach(t=>{ const iv=invGet(t.name);
    const hasC=!(iv.closeBL==null||iv.closeBL===''), hasO=!(iv.openBL==null||iv.openBL==='');
    if(hasC) bcCarry++; else if(hasO) bcNone++; });
  /* the items that would carry a MINUS into the new month. A shelf cannot hold minus bottles: a negative
     closing means the records say more went out than was ever in the room — an issue typed twice, a purchase
     not entered yet, or a receive name that does not match, so the purchase landed on another item. Carrying
     it forward makes every figure of the new month wrong too, which is what the client hit (2026-12-21). */
  const lrNeg=[];
  rawData.forEach(r=>{ const c=fnum(invGet(r.item).lrOpen)+receivedForItem(r.item)-issuedForItem(r.item);
    if(c<0) lrNeg.push({item:r.item, c:Math.round(c*1000)/1000});
    if(c){ lrN++; lrBtl+=c; } });
  lrNeg.sort((a,b)=>a.c-b.c);
  const lrNegBtl=Math.round(lrNeg.reduce((a,x)=>a+x.c,0)*1000)/1000;
  let au=0; try{ au=(JSON.parse(localStorage.getItem(CO_PREFIX+'audit')||'[]')).length; }catch(e){}
  return {bcCarry, bcNone, lrN, lrBtl:Math.round(lrBtl*1000)/1000, lrNeg, lrNegBtl,
    recv:receivedStock.length, rq:receivedStock.reduce((a,r)=>a+(+r.qty||0),0),
    mr:mrDetail.length,       mq:mrDetail.reduce((a,r)=>a+(+r.qty||0),0),
    pos:posData.length,       pq:posData.reduce((a,p)=>a+(+p.qty||0),0),
    inv:(bls('invoices',[])||[]).length, audit:au, months:(bls('months',[])||[]).length};
}
function moStartModal(){
  const C=moCounts(), np=moNextPeriod();
  const card=(l,v,s,cls)=>`<div class="c"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div><div class="s">${s}</div></div>`;
  const row=(ico,what,k,unit,sub)=>`<tr><td style="width:26px">${ico}</td><td class="lrname"><strong>${what}</strong>${sub?`<div class="muted" style="font-size:10.5px">${sub}</div>`:''}</td>
      <td class="num"><strong style="color:${k?'var(--red)':'var(--text-muted)'}">${k?fmt(k):'—'}</strong><small class="muted"> ${unit}</small></td></tr>`;
  modal('📅 Start a new month', `<div class="bevxl">
    <div class="k k3">
      ${card('Beverage Control', fmt(C.bcCarry), 'closings become the new opening', 'gold')}
      ${card('Liquor Room', fmt(C.lrN), fmt(C.lrBtl)+' btl in hand become the opening', 'gold')}
      ${C.lrNeg.length
        ? card('⚠ Below zero', fmt(C.lrNeg.length), fmt(Math.abs(C.lrNegBtl))+' btl short — see below', 'red')
        : card('Period', period.from+' → '+period.to, 'left exactly where you set it')}
    </div>
    <div class="w">This is the month roll: <strong>what you counted becomes what you start with</strong>, and this month's entries are cleared so the new month is empty. Everything below is saved into 🗂 History first, and <strong>↩ Put it back</strong> undoes the whole thing.</div>
    <div class="smsec"><div class="smsh">🧹 <strong>Cleared for the new month</strong> <span class="muted">this month's entries — not your brands</span></div>
      <table class="tbl"><tbody>
        ${row('📦','Purchase entries', C.recv, 'rows', C.rq?fmt(C.rq)+' bottles in':'')}
        ${row('🧾','BEVCO invoice register', C.inv, 'invoices', 'the import history')}
        ${row('🍸','Bar Stock Issue entries', C.mr, 'rows', C.mq?fmt(C.mq)+' bottles issued':'')}
        ${row('📊','POS sale rows', C.pos, 'rows', C.pq?fmt(C.pq)+' sold — Sale, Variance and the Error Queue empty with them':'')}
        ${row('📝','Audit log', C.audit, 'lines', 'who changed what')}
      </tbody></table></div>
    ${C.lrNeg.length?`<div class="smsec" style="border-color:var(--red)">
      <div class="smsh" style="color:var(--red)">⚠ <strong>${fmt(C.lrNeg.length)} item${C.lrNeg.length===1?'':'s'} in the Liquor Room ${C.lrNeg.length===1?'is':'are'} below zero</strong> <span class="muted">more went out than was ever in the room</span></div>
      <div class="muted" style="font-size:11.5px;line-height:1.8">A shelf cannot hold minus bottles, so this is a record that needs fixing, not a stock figure — usually <strong>an issue typed twice</strong>, <strong>a purchase not entered yet</strong>, or <strong>a receive name that does not match</strong>, so the purchase landed on another item. <strong>Carry the minus forward and every figure of the new month is wrong too.</strong></div>
      <table class="tbl"><tbody>${C.lrNeg.slice(0,12).map(x=>`<tr><td class="lrname">${esc(x.item)}</td><td class="num"><strong style="color:var(--red)">${fmt(x.c)}</strong><small class="muted"> btl</small></td></tr>`).join('')}${C.lrNeg.length>12?`<tr><td colspan="2" class="muted" style="font-size:11px">… and ${fmt(C.lrNeg.length-12)} more</td></tr>`:''}</tbody></table>
      <label style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;cursor:pointer">
        <input type="checkbox" id="moCarryNeg" style="margin-top:3px">
        <span style="font-size:11.5px">Carry the minus forward anyway <span class="muted">— leave it ticked off and ${C.lrNeg.length===1?'this item starts':'these items start'} the new month at <strong>0</strong>, which is what a counted shelf would say. Either way the old figures are kept in 🗂 History and <strong>↩ Put it back</strong> restores them.</span></span></label>
      <div class="muted" style="font-size:11px;margin-top:6px">Rather fix the cause first? <strong>Cancel</strong>, then look at these items on the Liquor Room or the Issue Register.</div>
    </div>`:''}
    <div class="smsec"><div class="smsh">✔ <strong>Kept, untouched</strong></div>
      <div class="muted" style="font-size:11.5px;line-height:1.9">Every brand, category and unit · the POS aliases and cocktail recipes · the Item Master and its rates · the Landing Cost File · your company settings — and the ${fmt(C.months)} month${C.months===1?'':'s'} already in 🗂 History.${C.bcNone?` <strong>${fmt(C.bcNone)} brand${C.bcNone===1?' has':'s have'} no Closing typed</strong>, so ${C.bcNone===1?'its':'their'} Opening stays exactly as it is.`:''}</div></div>
    <div class="muted" style="font-size:11px;margin-top:8px">Not a new month — just want your workbook's figures back? <button class="btn btn-sm" onclick="closeModal();setTimeout(invFixRun,120)">🔄 Sheet match</button></div></div>`,
    `<button class="btn" onclick="closeModal()">Cancel</button>
     <button class="btn btn-danger" onclick="moStartDo(!!(document.getElementById('moCarryNeg')&&document.getElementById('moCarryNeg').checked))">📅 Yes — start the new month</button>`);
}
function moStartDo(carryNeg){
  const C=moCounts(), np=moNextPeriod(), oldP={from:period.from, to:period.to};
  const G=calcGrandTotals(), totalC=G.totalC, totalS=G.totalS;
  let D=null; try{ D=biRoyalData(); }catch(e){}
  let aoas=null; try{ aoas=closingAoas(); }catch(e){}
  let au=[]; try{ au=JSON.parse(localStorage.getItem(CO_PREFIX+'audit')||'[]'); }catch(e){}
  const months=bls('months',[]), mid='m'+Date.now();
  months.unshift({ id:mid, ts:new Date().toLocaleString(), period:{from:oldP.from, to:oldP.to},
    tot:{ml:Math.round(totalC+totalS), c:Math.round(totalC), s:Math.round(totalS),
         sale:D?Math.round(D.tot.sale):0, varv:D?Math.round(D.tot.varv):0},
    aoas:aoas,
    data:{ inv:JSON.parse(JSON.stringify(invData)), recv:receivedStock, mr:mrDetail, pos:posData,
           invoices:bls('invoices',[]), audit:au,
           lrfrom:(typeof lrFrom==='function'?lrFrom():''), period:{from:oldP.from, to:oldP.to} } });
  if(months.length>18) months.length=18;
  try{ bsv('months',months); }catch(e){ toast('Storage full','Delete an old month from 🗂 History first','err'); return; }
  /* the Liquor Room's closing is Opening + Received − Issued, so it is worked out HERE,
     while the purchases and the issues are still on the device */
  const lrNew={}; const lrZeroed=[];
  rawData.forEach(r=>{ let c=fnum(invGet(r.item).lrOpen)+receivedForItem(r.item)-issuedForItem(r.item);
    /* a shelf cannot hold minus bottles — unless they asked for the arithmetic, a negative starts at 0 and
       is NAMED afterwards. Nothing is lost: the pre-roll invData is in the snapshot above, so ↩ Put it back
       restores the minus exactly as it was. */
    if(c<0 && !carryNeg){ lrZeroed.push({item:r.item, c:Math.round(c*1000)/1000}); c=0; }
    lrNew[norm(r.item)]=c; });
  const nd=JSON.parse(JSON.stringify(invData));
  Object.keys(nd).forEach(k=>{ const e=nd[k];
    if(e.closeBL!=null && e.closeBL!=='') e.openBL=e.closeBL;
    e.closeBL=''; delete e.consOverride; delete e.varOverride; delete e.saleOverride; });
  Object.keys(lrNew).forEach(k=>{ (nd[k]=nd[k]||{}).lrOpen=lrNew[k]; });
  invData=nd; bsv('inv',invData);
  receivedStock=[]; bsv('recv',receivedStock);
  mrDetail=[];      bsv('mr',mrDetail);
  posData=[];       bsv('pos',posData);
  /* the BEVCO import history. `invoices` is a module-level array read once at load and the
     Purchase page prints invoices.length ("47 in register"), so the ARRAY is emptied, not just
     the key — writing the key alone left 47 on screen and the next save put them back (v2.99.1). */
  if(typeof invoices!=='undefined'){ invoices.length=0; bsv('invoices',invoices); } else bsv('invoices',[]);
  try{ localStorage.removeItem(CO_PREFIX+'audit'); }catch(e){}
  bsv('lrfrom','');                                        // no entry is left, so every date is right again
  /* the period is NOT moved — the client sets it themselves ("period ame nija bosabo", v2.99.0).
     It is still carried into the snapshot above, so ↩ Put it back restores whatever it was. */
  invalidateCalcCache();
  closeModal(); location.hash='#dashboard'; route();
  toast('New month started', 'openings carried · the entries cleared · the period is yours to set','ok');
  setTimeout(function(){ moDoneModal(mid, C, oldP, np, lrZeroed, !!carryNeg); }, 280);
}
function moDoneModal(mid, C, oldP, np, lrZeroed, carriedNeg){
  lrZeroed=lrZeroed||[];
  const card=(l,v,s,cls)=>`<div class="c"><div class="l">${l}</div><div class="v ${cls||''}">${v}</div><div class="s">${s}</div></div>`;
  modal('✅ The new month is open', `<div class="bevxl">
    <div class="k k3">
      ${card('Period', period.from+' → '+period.to, 'unchanged — set it when you are ready', 'gold')}
      ${card('Carried up', fmt(C.bcCarry)+' + '+fmt(C.lrN), 'Beverage Control + Liquor Room openings', 'gold')}
      ${card('Cleared', fmt(C.recv+C.mr+C.pos), 'purchase · issue · POS rows')}
    </div>
    ${(lrZeroed.length||(carriedNeg&&C.lrNeg.length))?`<div class="w" style="border-color:var(--red)">${carriedNeg
      ? `⚠ <strong>${fmt(C.lrNeg.length)} item${C.lrNeg.length===1?'':'s'} carried a minus</strong> into this month, as you chose — ${fmt(Math.abs(C.lrNegBtl))} bottles short in total. Those figures stay wrong until the cause is fixed.`
      : `ℹ <strong>${fmt(lrZeroed.length)} item${lrZeroed.length===1?'':'s'} started at 0</strong> instead of a minus (${fmt(Math.abs(lrZeroed.reduce((a,x)=>a+x.c,0)))} bottles were unaccounted for): ${lrZeroed.slice(0,6).map(x=>esc(x.item)+' '+fmt(x.c)).join(' · ')}${lrZeroed.length>6?' · +'+(lrZeroed.length-6)+' more':''}. Worth finding out why — a double issue, a missing purchase, or a receive name that does not match.`}</div>`:''}
    <div class="w">Set the period to the new month when you are ready — 🗓️ PERIOD on Beverage Control, and a clone page keeps its own. Count the bar at the end of THIS month and type it into the Closing column — until then Consumption reads the whole opening, which is normal at the start of a month.</div>
    <div class="muted" style="font-size:11.5px">Everything that was cleared is saved in 🗂 History as <strong>${esc(oldP.from)} → ${esc(oldP.to)}</strong> — its closing reports can still be downloaded from there at any time.</div></div>`,
    `<button class="btn btn-sm" onclick="closingReports('${mid}')">📊 Closing reports</button>
     <button class="btn btn-sm" onclick="closeModal();openMonths()">🗂 History</button>
     <button class="btn btn-gold" onclick="moUndo('${mid}')">↩ Put it back</button>
     <button class="btn" onclick="closeModal()">Done</button>`);
}
function moUndo(mid){
  const m=(bls('months',[])||[]).find(x=>x.id===mid);
  if(!m){ toast('Nothing to put back','That snapshot is gone','err'); return; }
  confirmAsk(`Put <strong>${esc(m.period.from)} → ${esc(m.period.to)}</strong> back exactly as it was?<br><span class="muted" style="font-size:12px">The openings go back to what they were, and every purchase, issue and POS row returns. Anything typed into the new month is replaced.</span>`,
    function(){ const d=m.data||{};
      invData=JSON.parse(JSON.stringify(d.inv||{})); bsv('inv',invData);
      receivedStock=d.recv||[]; bsv('recv',receivedStock);
      mrDetail=d.mr||[];        bsv('mr',mrDetail);
      posData=d.pos||[];        bsv('pos',posData);
      if(typeof invoices!=='undefined'){ invoices.length=0; (d.invoices||[]).forEach(v=>invoices.push(v)); bsv('invoices',invoices); }
      else bsv('invoices', d.invoices||[]);
      try{ if(d.audit && d.audit.length) localStorage.setItem(CO_PREFIX+'audit', JSON.stringify(d.audit)); }catch(e){}
      bsv('lrfrom', d.lrfrom||'');
      if(d.period){ period.from=d.period.from; period.to=d.period.to; bsv('period',period); }
      invalidateCalcCache(); closeModal(); route();
      toast('Put back', m.period.from+' → '+m.period.to+' is on the device again','ok'); },
    {title:'↩ Put the month back', ok:'↩ Put it back'});
}
function monthClose(){ return moStartModal(); }   // Settings → Month Close and the sidebar meet here
function openMonths(){
  const ms=bls('months',[]);
  const rows=ms.map(m=>`<div class="flex between items-center" style="padding:9px 0;border-bottom:1px solid var(--border-soft);gap:10px">
      <div style="min-width:0"><strong>${m.period.from} → ${m.period.to}</strong>
        <div class="muted" style="font-size:11px">closed ${esc(m.ts)} · ${fmt(m.tot.ml)} ml · ₹${fmt(m.tot.sale)} · var ₹${fmt(m.tot.varv)}</div></div>
      <div class="nowrap" style="flex:none">
        <button class="btn btn-sm" title="Closing reports — Excel / CSV / PDF" onclick='closingReports("${m.id}")'>📊</button>
        <button class="btn btn-sm" title="Export snapshot" onclick='exportMonth("${m.id}")'>⬇</button>
        <button class="btn btn-gold btn-sm" title="Restore" onclick='restoreMonth("${m.id}")'>♻</button>
        <button class="btn btn-danger btn-sm" onclick='delMonth("${m.id}")'>🗑</button>
      </div></div>`).join('')||'<p class="muted center" style="padding:14px">No closed months yet.</p>';
  modal('🗂 Month History', `<div style="max-height:340px;overflow:auto">${rows}</div>`,
    `<button class="btn" onclick="closeModal()">Close</button>`);
}
function exportMonth(id){ const m=bls('months',[]).find(x=>x.id===id); if(m) _dlText('BLIS_month_'+m.period.from+'_'+m.period.to+'.json', JSON.stringify(m)); }
function restoreMonth(id){
  const m=bls('months',[]).find(x=>x.id===id); if(!m) return;
  confirmAsk(`Restore <strong>${m.period.from} → ${m.period.to}</strong>? Current entries will be replaced by that snapshot.`, ()=>{
    invData=JSON.parse(JSON.stringify(m.data.inv||{})); bsv('inv',invData);
    receivedStock=m.data.recv||[]; bsv('recv',receivedStock);
    mrDetail=m.data.mr||[];       bsv('mr',mrDetail);
    posData=m.data.pos||[];       bsv('pos',posData);
    period={...m.period};         bsv('period',period);
    closeModal(); route(); toast('Restored',m.period.from+' → '+m.period.to,'ok');
  });
}
function delMonth(id){ confirmAsk('Delete this archived month?', ()=>{ bsv('months', bls('months',[]).filter(x=>x.id!==id)); closeModal(); openMonths(); }); }

/* ============================================================
   BARCODE SCAN (Received) — USB/Bluetooth keyboard-wedge scanner:
   focus the box, scan → +1 received today. Unknown code → map once.
   ============================================================ */
let barcodes = bls('barcodes', {});
function bcScan(code){
  code=String(code||'').trim(); if(!code) return;
  const item=barcodes[code];
  if(item && inRaw(item)){ bcAddEntry(item); return; }
  modal('📷 New barcode', `<p style="font-size:12.5px">Barcode <strong>${esc(code)}</strong> is not mapped yet. Pick its Item Master entry:</p>
    <input class="input" id="bcItem" list="rawItems" placeholder="Item name…" style="width:100%;margin-top:8px">${rawNamesDatalist()}`,
    `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-gold" onclick='bcSave(${jatt(code)})'>💾 Save &amp; add 1</button>`);
  setTimeout(()=>{ const el=$('#bcItem'); if(el) el.focus(); },60);
}
function bcSave(code){
  const item=($('#bcItem')&&$('#bcItem').value.trim()); if(!item){ toast('Pick item','Type/pick the Item Master entry','err'); return; }
  barcodes[code]=item.toUpperCase(); bsv('barcodes',barcodes); closeModal(); bcAddEntry(barcodes[code]);
}
function bcAddEntry(item){
  const today=new Date().toISOString().slice(0,10);
  const ex=receivedStock.find(r=>norm(r.item)===norm(item)&&r.date===today);
  if(ex){ ex.qty=fnum(ex.qty)+1; } else { const g=findRaw(item); receivedStock.push({date:today,item:item,qty:1,group:g?g.group:''}); }
  bsv('recv',receivedStock); route(); toast('Scanned','+1 '+item,'ok');
  setTimeout(()=>{ const b=$('#bcBox'); if(b) b.focus(); },80);
}

/* ============================================================
   🧾 BEVCO INVOICE IMPORT — upload the WBSBCL PDF; the app reads
   it (FlateDecode text extraction, no library), parses every line
   item + fees, auto-calculates the totals chain, maps items to
   Raw Data, then adds Received entries + MRPs + invoice register.
   ============================================================ */
let invoices = bls('invoices', []);
let bevMap   = bls('bevmap', {});   // BEVCO invoice name → YOUR Raw-Data name, learned once, remembered forever
async function _pdfText(buf){
  const bytes=new Uint8Array(buf); const CH=32768;
  let s=''; for(let i=0;i<bytes.length;i+=CH){ s+=String.fromCharCode.apply(null, bytes.subarray(i,Math.min(i+CH,bytes.length))); }
  let out='', prevText=null;
  /* Walk every "stream" keyword that is NOT the tail of "endstream". The old /stream\r?\n/g regex
     matched inside "endstream\r\n" too, so after the first object it locked onto garbage, failed to
     inflate, and skipped every following object — a two-page invoice lost its second page (the one
     with Special Purpose Fee, T.C.S. and the Total), and three September invoices came out ₹16,137
     short of BEVCO's own ledger (v2.35.1). */
  let pos=0;
  while(true){
    const at=s.indexOf('stream',pos); if(at<0) break;
    if(s.slice(Math.max(0,at-3),at)==='end'){ pos=at+6; continue; }
    const nl=(s[at+6]==='\r')?(s[at+7]==='\n'?2:1):(s[at+6]==='\n'?1:0);
    if(!nl){ pos=at+6; continue; }
    const m={index:at, 0:'stream'+s.slice(at+6,at+6+nl)};
    const start=at+6+nl; const end=s.indexOf('endstream',start); if(end<0) break;
    pos=end+9;
    // Prefer the exact byte count the PDF itself declares (<< /Length N >> just before "stream"):
    // trimming whitespace up to "endstream" is a guess, and the zlib checksum can legitimately
    // END in 0x0a — invoice (37) did, the guess ate that byte, and every stream failed to decode.
    let sub=null;
    { const head=s.slice(Math.max(0,m.index-400), m.index); const d=head.lastIndexOf('<<');
      const lm = d>=0 ? /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(head.slice(d)) : null;
      const n = lm ? +lm[1] : 0; if(n>0 && start+n<=end) sub=bytes.subarray(start,start+n); }
    let end2=end;                                    // strip trailing \r\n/space before "endstream" —
    while(end2>start && (bytes[end2-1]===0x0d||bytes[end2-1]===0x0a||bytes[end2-1]===0x20)) end2--;
    if(!sub) sub=bytes.subarray(start,end2);         //  the strict browser decoder rejects trailing junk
    let dec=null;
    try{ dec=await new Response(new Blob([sub]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); }
    catch(e){ // raw deflate = zlib body without its 2-byte header and 4-byte Adler trailer; then the looser form
      try{ dec=await new Response(new Blob([sub.subarray(2,Math.max(2,sub.length-4))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }
      catch(e2){ try{ dec=await new Response(new Blob([sub.subarray(2)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }catch(e3){} } }
    if(dec){
      const u=new Uint8Array(dec); let t='';
      for(let i=0;i<u.length;i+=CH){ t+=String.fromCharCode.apply(null,u.subarray(i,Math.min(i+CH,u.length))); }
      // a BEVCO PDF carries each page twice in a row (byte-identical copies) — keep one, so a
      // two-page invoice reads as page 1 → page 2, not page 1 → page 1 → page 2 (items would double)
      if(/\b(Tj|TJ|BT)\b/.test(t) && t!==prevText){ out+=t+'\n'; prevText=t; }
    }
  }
  let txt=''; const rx=/\((?:[^()\\]|\\.)*\)\s*Tj|\[(?:[^\[\]\\]|\\.)*\]\s*TJ|T\*|Td|TD|ET/g; let mm;
  while((mm=rx.exec(out))){
    const tk=mm[0];
    if(/Tj$/.test(tk)){ txt+=tk.slice(1,tk.lastIndexOf(')')).replace(/\\([()\\])/g,'$1'); }
    else if(/TJ$/.test(tk)){ const inner=tk.slice(1,tk.lastIndexOf(']')); const pr=/\((?:[^()\\]|\\.)*\)/g; let p;
      while((p=pr.exec(inner))) txt+=p[0].slice(1,-1).replace(/\\([()\\])/g,'$1'); }
    else txt+='\n';
  }
  return txt;
}
function bevcoParse(txt){
  const lines=txt.split(/\n+/).map(l=>l.trim()).filter(Boolean);
  const full=lines.join('\n');
  const num=v=>{ const n=+String(v==null?'':v).replace(/,/g,''); return isFinite(n)?n:0; };
  const inv={no:'',date:'',items:[],fees:{rebate:0,spf:0,roundGovt:0,tcsPct:2,tcs:0,roundOff:0,total:0,bots:0}};
  let m=full.match(/Invoice No\s*\n?\s*([\w\/\-]+)/); if(m) inv.no=m[1];
  m=full.match(/Dated\s*\n?\s*(\d{2}\/\d{2}\/\d{4})/); if(m){ const d=m[1].split('/'); inv.date=d[2]+'-'+d[1]+'-'+d[0]; }
  let i=lines.indexOf('Amount (Rs.)');
  if(i>=0){ i++;
    let pend=[];                                       // buffers name lines (long names wrap to 2+ lines)
    while(i<lines.length){
      const L=lines[i];
      if(/^(Less Rebate|Special Purpose Fee|Amount Chargeable|Round Off value|T\.C\.S\.)/.test(L)) break;
      if(L==='Amount (Rs.)'){ pend=[]; i++; continue; }   // a continuation page repeats the table header — start the name buffer afresh
      const isNum=/^[\d,]+\.?\d*$/.test(L);
      if(!isNum){ pend.push(L); if(pend.length>3) pend.shift(); i++; continue; }
      const cb=lines[i+2]||'';                          // numeric run: mrp, mrpVal, case-bot, alt, amount
      if(/^\d+-\d+$/.test(cb) && pend.length){
        inv.items.push({ name:pend.join(' ').replace(/\s{2,}/g,' ').replace(/\s+,/,','),
          mrp:num(L), mrpVal:num(lines[i+1]), caseBot:cb, bots:num(lines[i+3]), amount:num(lines[i+4]) });
        pend=[]; i+=5; continue;
      }
      i++;                                              // stray subtotal number
    }
  }
  m=full.match(/Less Rebate\s*:\s*\n?([\d,]+\.\d+)?/);            if(m&&m[1]) inv.fees.rebate=num(m[1]);
  m=full.match(/Special Purpose Fee\s*:\s*\n?([\d,]+\.\d+)/);     if(m) inv.fees.spf=num(m[1]);
  m=full.match(/Round Off value[^\n]*\n([\d,]+\.\d+)/);           if(m) inv.fees.roundGovt=num(m[1]);
  m=full.match(/T\.C\.S\.[\s\S]{0,30}?([\d.]+)\s*\n?%\s*\n?([\d,]+(?:\.\d+)?)/); if(m){ inv.fees.tcsPct=+m[1]; inv.fees.tcs=num(m[2]); }
  m=full.match(/Rounded Off\s*\n([\d,]+\.\d+)/);                  if(m) inv.fees.roundOff=num(m[1]);
  m=full.match(/Total:-\s*\n(\d+)\s*\n([\d,]+)/);                 if(m){ inv.fees.bots=+m[1]; inv.fees.total=num(m[2]); }
  // ---- auto-calculation chain (mirrors the BEVCO format) ----
  const base=inv.items.reduce((a,x)=>a+x.amount,0);
  const preTcs=base-(inv.fees.rebate||0)+inv.fees.spf+inv.fees.roundGovt;
  const tcs=Math.round(preTcs*(inv.fees.tcsPct||2))/100;
  const gross=Math.round((preTcs+tcs)*100)/100;
  inv.calc={ base:Math.round(base*100)/100, tcs:tcs, gross:gross,
    total:Math.round(gross), roundOff:Math.round(Math.abs(gross-Math.round(gross))*100)/100,
    bots:inv.items.reduce((a,x)=>a+x.bots,0) };
  // any fee the PDF text didn't yield cleanly → adopt the auto-calculated value
  if(!inv.fees.tcs)      inv.fees.tcs=inv.calc.tcs;
  if(!inv.fees.roundOff) inv.fees.roundOff=inv.calc.roundOff;
  if(!inv.fees.total)    inv.fees.total=inv.calc.total;
  if(!inv.fees.bots)     inv.fees.bots=inv.calc.bots;
  return inv;
}
/* ---- BEVCO name ↔ Item Master smart matching (v2.33.0) ----
   BEVCO prints the official product name ("Johnnie Walker Black Label Blended Scotch Whisky, 750 Ml.")
   while the Item Master keeps the house short name ("J.W.BLACK LABEL 750 ML"). The old strip-fuzzy
   matched 6 of the 64 names on the client's September invoices, so every other line had to be typed —
   or was left blank and became a raw BEVCO-named item under "BEVCO IMPORT". This matcher tokenises
   both sides, weights each token by how rare it is in the Item Master (IDF), tolerates spelling slips
   (HOEGAARDEN/HOEGARDEN, SMRINOFF, CARLSBARG), refuses a different bottle size or kind of drink, and is
   honest about confidence: sure (auto) · guess (amber — please check) · none (→ a NEW item is created). */
const BEV_KINDS={WHISKY:'WHISKY',SCOTCH:'WHISKY',BOURBON:'WHISKY',RUM:'RUM',VODKA:'VODKA',GIN:'GIN',BEER:'BEER',LAGER:'BEER',PILSNER:'BEER',ALE:'BEER',WITBIER:'BEER',
  WINE:'WINE',SPARKLING:'WINE',PROSECCO:'WINE',SHIRAZ:'WINE',CABERNET:'WINE',CHENIN:'WINE',CHARDONNAY:'WINE',MERLOT:'WINE',SAUVIGNON:'WINE',ZINFANDEL:'WINE',SOJU:'WINE',
  BRUT:'WINE',CHAMPAGNE:'WINE',CAVA:'WINE',MOSCATO:'WINE',RIESLING:'WINE',MALBEC:'WINE',PINOT:'WINE',GRIGIO:'WINE',SYRAH:'WINE',STOUT:'BEER',WHEAT:'BEER',   // (v2.47.0) Chandon Brut → a WINE group, not BEVCO IMPORT
  BRANDY:'BRANDY',COGNAC:'BRANDY',TEQUILA:'LIQ',LIQUEUR:'LIQ',ABSENTA:'LIQ',ABSINTHE:'LIQ'};
const BEV_FLUFF=new Set(['PREMIUM','LAGER','BLENDED','SCOTCH','ORIGINAL','TRIPLE','DISTILLED','FLAVOURED','FLAVOUR','FLAVOR','EXTRA','SUPER','FINEST','DELUXE','THE','SMOOTH','BALANCED','RECIPE','LIMITED','EDITION','GIFT','PACK','INTERNATIONAL','CONTEMPORARY','KENTUCKY','STRAIGHT','TENNESSEE','GRAIN','PREMIER','VATTED','VERY','ORDINARY','WORLD','CUP','FIFA','CLUB','SMALL','BATCH','AGED','OF','AND','IN','A','NEW','EXPERIMENTS','CITY','KING','BEERS','STRONG','SEMI','GERMAN','INDIAN','INDIA','IRISH','LONDON','DRY','SPARKLING','MALT','SINGLE','FIRE','TANGY','SELECT']);
const BEV_PACK=new Set(['CAN','BOTTLE','BTL','PET','NIP','PINT','QUART','KEG','ML']);
const BEV_GENERIC=new Set(['WHISKY','SCOTCH','BOURBON','RUM','VODKA','GIN','BEER','LAGER','PILSNER','ALE','WINE','BRANDY','COGNAC','TEQUILA','LIQUEUR']);   // the bare kind — agrees already, never discriminates; grape varieties (SHIRAZ, CHENIN) DO (v2.47.0)
const BEV_FORM=new Set(['DRAUGHT','DRAFT','KEG','CASK','BEER','LAGER','PREMIUM','STRONG','MILD','LIGHT','BLENDED','SCOTCH','WHISKY','RUM','VODKA','GIN','WINE','BRANDY','TEQUILA','LIQUEUR']);   // form / kind words — a house name's extra one of these is not a different product (v2.47.0)
function bevTokens(s){
  const u=String(s||'').toUpperCase()
    .replace(/JOHNNIE\s+WALKER/g,'J W').replace(/\bJ\.?\s*W\.?(?=[A-Z ])/g,'J W ')
    .replace(/([A-Z])(\d{2,5})\s*ML\b/g,'$1 $2 ML')                                         // GIN750ML → GIN 750 ML (v2.47.0)
    .replace(/JIM\s+BEAM\s+KENTUCKY\s+STRAIGHT\s+BOURBON/g,'JIM BEAM WHITE BOURBON')      // the white label's official name (v2.47.0)
    .replace(/WHISKEY/g,'WHISKY').replace(/\bBIER\b/g,'BEER').replace(/LIQUER\b/g,'LIQUEUR')
    .replace(/(\d)\s*(ML)\b/g,'$1 $2').replace(/\b(\d+)\s*(YO|YRS?|YEARS?|Y)\b/g,'$1 YO')
    .replace(/[’'\x60]/g,'').replace(/!/g,'I');
  return u.split(/[^A-Z0-9%]+/).filter(t=>t && t.indexOf('%')<0);
}
function bevSize(s){ const u=String(s||'').toUpperCase(); const m=u.match(/(\d{2,5})\s*ML\b/); if(m) return +m[1]; const t=u.match(/\b(\d{3,5})\s*$/); return t?+t[1]:0; }   // "… 750 ML", or a trailing bare "… 750" (house names / typed text)
function bevKind(toks){ for(const t of toks){ if(BEV_KINDS[t]) return BEV_KINDS[t]; } return ''; }
function _bevLev(a,b){ if(a===b) return 0; const m=a.length,n=b.length; if(!m||!n) return m||n;
  let prev=Array.from({length:n+1},(_,j)=>j), cur=new Array(n+1);
  for(let i=1;i<=m;i++){ cur[0]=i; for(let j=1;j<=n;j++){ cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1)); } const t=prev; prev=cur; cur=t; }
  return prev[n]; }
function _bevTokEq(a,b){ if(a===b) return true; if(/^\d/.test(a)||/^\d/.test(b)) return false;
  const L=Math.min(a.length,b.length); if(L<5) return false; const d=_bevLev(a,b); return d<=1 || (L>=7 && d<=2); }
var _bevIdx=null, _bevIdxKey='';
function bevIndex(list){                                   // list: an arbitrary [{item,group}] (no cache) — default: the Item Master (cached)
  const key=rawData.length+':'+_rawIdxVer;
  if(!list && _bevIdx && _bevIdxKey===key) return _bevIdx;
  const df={}; const items=(list||rawData).map(r=>{
    const sz=bevSize(r.item)||bevSize(r.group)||Math.round((sizeOf(r.item)||0)*1000)||0;   // the item's own stored size, so a plain group name costs nothing (v2.115.0)
    const toks=[...new Set(bevTokens(r.item).filter(t=>!BEV_PACK.has(t) && !(sz&&t===String(sz))))];
    toks.forEach(t=>df[t]=(df[t]||0)+1);
    let kind=bevKind(toks); if(!kind){ const gk=bevKind(bevTokens(r.group||'')); if(gk && gk!=='GIN' && gk!=='LIQ') kind=gk; }
    return {r, toks, sz, kind}; });
  const N=items.length; const w=t=>{ const d=df[t]||0; return d?Math.log((N+1)/(d+1))+0.15:0; };
  const ix={items, df, N, w}; if(!list){ _bevIdx=ix; _bevIdxKey=key; } return ix;
}
// → {name, group, score, sure, alt}: name='' means "nothing close enough — treat as a new item"
function bevcoMatch(name, opt){
  opt=opt||{}; const ix=bevIndex(opt.list); const szReal=bevSize(name), szB=opt.ignoreSize?0:szReal;
  const B=[...new Set(bevTokens(name).filter(t=>!BEV_PACK.has(t) && !(szReal&&t===String(szReal))))];
  const none={name:'',group:'',score:0,sure:false,alt:'',top:null};
  if(!B.length||!ix.N) return none;
  const kindB=bevKind(B);
  const scored=[];
  ix.items.forEach(it=>{
    if(szB && it.sz && it.sz!==szB) return;                                                // bottle size is law
    if(kindB && it.kind && it.kind!==kindB && !(kindB==='LIQ'||it.kind==='LIQ')) return;   // whisky is not gin
    let cw=0,cm=0, distinct=false, missDistinct=false, uniqHit=false;
    it.toks.forEach(t=>{ const wt=ix.w(t); cw+=wt; const hit=B.some(b=>_bevTokEq(t,b)); const rare=(ix.df[t]||0)<=ix.N/10 && !BEV_GENERIC.has(t) && !BEV_FORM.has(t);
      if(hit){ cm+=wt; if(rare) distinct=true; if(rare && (ix.df[t]||0)<=2 && !/^\d/.test(t)) uniqHit=true; } else if(rare) missDistinct=true; });
    if(!cw||!distinct) return;
    const recall=cm/cw;                                                                     // how much of the house name the BEVCO name explains
    let bw=0,bm=0,bMiss=false; B.forEach(b=>{ if(BEV_FLUFF.has(b)||BEV_GENERIC.has(b)) return; const wt=ix.w(b); if(!wt) return; bw+=wt; if(it.toks.some(t=>_bevTokEq(t,b))) bm+=wt; else if((ix.df[b]||0)<=ix.N/10) bMiss=true; });
    if(missDistinct && uniqHit && recall>=0.6 && !bMiss) missDistinct=false;                 // GENTLEMAN (JACK): a word only this house item has, and nothing in the BEVCO name is left unexplained — the house's extra word is a brand prefix, not another variant (v2.47.0)
    const cover=bw?bm/bw:recall;                                                            // how much of the BEVCO name the house name explains (kind words agree already — not counted, v2.47.0)
    let s=0.65*recall+0.35*cover; if(szB && !it.sz) s*=0.95; if(missDistinct) s*=0.8;      // a sibling variant (WHITE vs LEMON) is not a match
    if(recall>=0.5) scored.push({it,s,cover,missDistinct});
  });
  scored.sort((a,b)=> (Math.abs(b.s-a.s)<0.04 ? b.cover-a.cover : b.s-a.s));
  if(!scored.length) return none;
  const best=scored[0]; const second=scored.find(x=>x.it.r.item!==best.it.r.item); const gap=second?best.s-second.s:1;
  // a sibling variant (the house has WHITE RUM, the invoice says SELECT RUM) may lend its GROUP to a new item but is never offered as the item itself
  const lone=scored.filter(x=>x.it.r.item!==best.it.r.item).length===0;
  const sure=!best.missDistinct && ((best.s>=0.8 && gap>=0.12) || (best.s>=0.9 && gap>=0.06));
  const guess=!best.missDistinct && (best.s>=0.62 || (szB>=5000 && lone && best.s>=0.5));   // a lone keg of the brand at that size is offered (amber — the person confirms once, bevmap remembers) (v2.47.0)
  const out={ name:guess?best.it.r.item:'', group:best.it.r.group||'', score:Math.round(best.s*100)/100, sure, alt:(second&&second.s>=0.55)?second.it.r.item:'', top:{name:best.it.r.item, group:best.it.r.group||'', score:best.s} };
  if(opt.all){ const seen={}; out.all=[];                                                 // the ranked shortlist, for a person to choose from (v2.64.0)
    scored.forEach(x=>{ const k=x.it.r.item; if(seen[k]||out.all.length>=6) return; seen[k]=1;
      out.all.push({name:k, group:x.it.r.group||'', score:Math.round(x.s*100)/100}); }); }
  return out;
}
function bevcoMapName(name){ return bevcoMatch(name).name; }   // kept for callers of the old strip-fuzzy
// the house spelling for a brand-new BEVCO item: "Aperol, 750 Ml." → "APEROL 750 ML"
function bevcoCleanName(name){
  return String(name||'').toUpperCase().replace(/!/g,'I').replace(/,\s*(\d{2,5})\s*ML\.?\s*$/,' $1 ML').replace(/\.\s*$/,'').replace(/\s+/g,' ').trim();
}
// the Item Master group a new BEVCO item belongs in — same kind + same size as the client's own groups
// ("IMFL RUM 750 ML", "OS WHISKY 700 ML", "DRAUGHT BEER 50"); a sibling of the same brand at another size
// lends its group; only when nothing fits does it fall back to "BEVCO IMPORT"
function bevcoGuessGroup(name){
  const toks=bevTokens(name), kind=bevKind(toks), sz=bevSize(name);
  const cnt={}; rawData.forEach(r=>{ const g=String(r.group||'').trim(); if(g) cnt[g]=(cnt[g]||0)+1; });
  const groups=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
  const swapSize=g=> sz ? (/\d{2,5}\s*ML\b/i.test(g) ? g.replace(/\d{2,5}\s*ML\b/i, sz+' ML') : g+' '+sz+' ML') : g;
  if(sz>=5000){ const L=Math.round(sz/1000); const d=groups.find(g=>/DRAUGHT/i.test(g) && new RegExp('\\b'+L+'\\b').test(g)); return d || 'DRAUGHT BEER '+L; }
  if(kind){
    const isLiq=g=>{ const gt=bevTokens(g); return gt.indexOf('LIQ')>=0||gt.indexOf('LIQUEUR')>=0; };
    let ofKind=groups.filter(g=>{ const gt=bevTokens(g); if(kind==='LIQ') return isLiq(g); if(kind==='GIN') return gt.indexOf('GIN')>=0; return bevKind(gt)===kind; });
    if(kind==='GIN' && ofKind.some(g=>!isLiq(g))) ofKind=ofKind.filter(g=>!isLiq(g));   // a gin goes with the gins, not the tequila/liqueur shelf
    if(ofKind.length){ const same=ofKind.find(g=>bevSize(g)===sz); return same || swapSize(ofKind[0]); }
  }
  const sib=bevcoMatch(name,{ignoreSize:true}).top;
  if(sib && sib.score>=0.4 && sib.group){ const g=sib.group; const same=groups.find(x=>x===swapSize(g)); return same || (bevSize(g)&&sz&&bevSize(g)!==sz ? swapSize(g) : g); }
  return 'BEVCO IMPORT';
}
/* ---- many invoices in one go (v2.30.0) ----
   The picker takes a whole folder of BEVCO PDFs. They are read one after another: each gets the
   same preview + confirm as before (mapping, qty, fee check), and confirming moves straight to
   the next. An invoice whose number is already in the register is skipped, so re-selecting a
   folder never double-counts. Cancel empties the queue. */
var _bevQueue=[];
/* ---- ✅ Add all (v2.33.2) ----
   One click confirms the invoice on screen and every one still queued, exactly as an untouched
   preview would (remembered / sure matches, new items created) — EXCEPT an invoice with an amber
   "? check" line, where the run pauses on its preview so the person decides, then continues. */
var _bevAll=false, _bevAllN=0;
async function bevcoUpload(inp){
  const files=Array.from(inp.files||[]); inp.value=''; if(!files.length) return;
  _bevQueue=files; _bevAll=false; _bevAllN=0;
  toast('Reading…', files.length===1 ? 'Extracting the BEVCO invoice' : files.length+' invoices queued — check the first, then ✅ Add all does the rest', 'ok');
  bevcoNext();
}
function bevcoAddAll(){ _bevAll=true; _bevAllN=0; bevcoConfirm(); }
function bevcoCancelAll(){ _bevQueue=[]; _bevAll=false; closeModal(); }
async function bevcoNext(){
  const f=_bevQueue.shift();
  if(!f){ if(_bevAll){ _bevAll=false; toast('All invoices added', _bevAllN+' invoice'+(_bevAllN===1?'':'s')+' → Purchase · prices updated · new items in Item Master','ok'); } return; }
  let txt='';
  try{ txt=await _pdfText(await f.arrayBuffer()); }catch(e){}
  const inv=bevcoParse(txt||'');
  const dup=inv.no?invoices.find(v=>String(v.no)===String(inv.no)):null;
  const hasEntries=inv.no?receivedStock.some(r=>String(r.inv||'')===String(inv.no)):false;
  let replaced=false;
  if(dup && !hasEntries && inv.items.length){
    /* the register remembers it but the Purchase sheet holds none of its lines (Clear All, or a lost
       copy) — that is a missing invoice, not a duplicate: bring it in again (v2.35.2) */
    invoices=invoices.filter(v=>String(v.no)!==String(inv.no)); bsv('invoices',invoices);
    toast('Bringing it back', 'Invoice '+inv.no+' was in the register but the Purchase sheet had none of its lines — importing it again', 'ok');
  } else if(dup){
    const oldT=(dup.fees&&dup.fees.total)||(dup.calc&&dup.calc.total)||0, newT=inv.fees.total||inv.calc.total||0;
    if(Math.abs(oldT-newT)<0.6 || !inv.items.length){
      toast('Already in the register', 'Invoice '+inv.no+' ('+f.name+') skipped — it was added before', 'ok');
      return bevcoNext();
    }
    /* same invoice, different figures (the v2.35.1 extractor now reads a second page the old one lost):
       the earlier entries and register row go, the fresh reading is shown for confirmation */
    receivedStock=receivedStock.filter(r=>String(r.inv||'')!==String(inv.no)); bsv('recv',receivedStock);
    invoices=invoices.filter(v=>String(v.no)!==String(inv.no)); bsv('invoices',invoices);
    replaced=true;
    toast('Invoice re-read', 'Invoice '+inv.no+' was in the register at ₹'+fmt(oldT)+' — it now reads ₹'+fmt(newT)+'. The old entries were removed; confirm the new reading.', 'ok');
  }
  if(!inv.items.length){
    modal('🧾 BEVCO Invoice — '+esc(f.name), `<p style="font-size:12.5px">Could not auto-read this PDF. Open the PDF, select-all → copy, and paste the text here:</p>
      <textarea class="input" id="bevPaste" style="height:120px;font-size:11px;margin-top:8px"></textarea>`,
      `<button class="btn" onclick="bevcoCancelAll()">Cancel</button>${_bevQueue.length?`<button class="btn" onclick="closeModal();bevcoNext()">Skip this one →</button>`:''}<button class="btn btn-gold" onclick="bevcoFromPaste()">Parse</button>`);
    return;
  }
  inv._file=f.name;
  bevcoPreview(inv);
  if(_bevAll){
    if(document.querySelector('#modalBack .pill.amber')){ toast('Please check this one', 'A line needs a look — confirm it and Add all carries on', 'err'); }
    else if(replaced){ /* a changed reading of a known invoice is always shown, never confirmed blind */ }
    else bevcoConfirm();
  }
}
function bevcoFromPaste(){ const t=($('#bevPaste')&&$('#bevPaste').value)||''; closeModal();
  const inv=bevcoParse(t); if(!inv.items.length){ toast('No items found','Text did not match the BEVCO format','err'); return; } bevcoPreview(inv); }
let _bevInv=null;
/* ---- one new name lands on ALL FOUR pages (v2.74.0) --------------------------------------------
   Client: "kono new name BEVCO diye add hobe ek sange Item Master, Liquor Room, Beverage Control &
   Tally Sheet-e category-wise add hobe & add korbar somoy category jeno jigyasa kore & auto find kore."
   Item Master and the Liquor Room share rawData; the Tally Sheet and Beverage Control share tallyItems.
   Until now a BEVCO line only ever created the rawData entry, so the new product had no Beverage
   Control row — and since v2.73.0 that also means its issues had nowhere to be received. The brand is
   created in the same breath, with rawName = the item, so _receiptOwner() gives that row its bottles.
   Makes nothing twice: an existing name on either side is left exactly as it is. */
function tallyCatsList(){ const s=new Set(tallyItems.map(t=>String(t.category||'').trim()).filter(Boolean));
  if(typeof CATEGORIES!=='undefined') CATEGORIES.forEach(c=>s.add(c));
  return [...s].sort((a,b)=>a.localeCompare(b)); }
function tallyCatOpts(sel){ const cs=tallyCatsList(); if(sel && cs.indexOf(sel)<0) cs.unshift(sel);
  return cs.map(c=>`<option ${c===sel?'selected':''}>${esc(c)}</option>`).join(''); }
/* the category this product belongs in, found for them — their own group first, then the name (v2.68.0 rvGuessCat) */
function catFindFor(name, group){ try{ return _invCatFor(name, group); }catch(e){ return 'WHISKY'; } }
function newItemEverywhere(name, group, cat){
  const nm=String(name||'').trim(); if(!nm) return null;
  let g=String(group||'').trim(); if(!g){ try{ g=bevcoGuessGroup(nm)||''; }catch(e){} } if(!g) g='BEVCO IMPORT';
  const c=String(cat||'').trim()||catFindFor(nm, g);
  const out={name:nm, group:g, cat:c, madeRaw:false, madeBrand:false};
  if(!findRawExact(nm)){ rawData.push({item:nm, group:g}); rebuildRawIdx(); out.madeRaw=true; }
  if(!getTallyItem(nm)){ _invAddBrand(nm, c); out.madeBrand=true; }
  const k=norm(nm), iv=invData[k]||(invData[k]={});
  if(iv.rawName==null||iv.rawName===''){ iv.rawName=nm; out.linked=true; }
  return out;
}
/* save whatever a run of newItemEverywhere() touched */
function newItemCommit(res){
  const any=res.filter(Boolean);
  if(any.some(r=>r.madeRaw)) saveRaw();
  if(any.some(r=>r.madeBrand)){ bsv('tally',tallyItems); try{ rebuildIndexes(); }catch(e){} }
  if(any.some(r=>r.linked)) bsv('inv',invData);
  if(any.length){ try{ invalidateCalcCache(); }catch(e){} }
  return {items:any.filter(r=>r.madeRaw).length, brands:any.filter(r=>r.madeBrand).length};
}
/* ---- the invoice line's own search of the Item Master (v2.114.0) ----
   A BEVCO name that did not match offered nothing but "＋ new item", and the box was PRE-FILLED
   with the cleaned BEVCO name. A <datalist> only offers options matching what is already in the
   box, so that pre-fill left the list EMPTY and their own names could not be searched at all
   (measured on their own case: "JIM BEAM HONEY 750 ML" → 0 of 252 names offered, while a plain
   search for "JIM BEAM" finds two). Worse, bevcoMatch had meanwhile found a real candidate in
   their Item Master and the "new" state threw it away unnamed.
   So: the closest of THEIR names first, a live search as soon as they type, and "add as a new
   item" left underneath as the fallback — match first, create second.
   The list is IN FLOW: the preview table is a .table-wrap scroll box inside a .modal, and an
   absolutely positioned list is clipped by either (v2.66.0, v2.100.1). */
const BEV_SUG_MAX=7;
/* plain search of the Item Master for what a person typed — exact, starts-with, contains, then words */
function bevSearchMaster(q, max){
  const Q=String(q||'').trim(); if(!Q) return [];
  const qn=norm(Q), qu=Q.toUpperCase();
  // only a DISTINCTIVE word may pull a name in: a size or a bare kind word (750, ML, WHISKY) is
  // shared by half the list, and counting those made a name nobody keeps report "7 names match"
  const toks=bevTokens(Q).filter(t=>!BEV_PACK.has(t) && !BEV_GENERIC.has(t) && !BEV_FORM.has(t) && !BEV_FLUFF.has(t) && !/^\d+$/.test(t));
  const out=[];
  rawData.forEach(r=>{
    const it=String(r.item||''); if(!it) return;
    const up=it.toUpperCase(); let s=0;
    if(norm(it)===qn) s=100;
    else if(up.indexOf(qu)===0) s=80;
    else if(up.indexOf(qu)>=0) s=62;
    else if(toks.length){ const rt=bevTokens(it);
      const hit=toks.filter(t=>rt.some(x=>_bevTokEq(x,t))).length;
      if(hit) s=12+Math.round(28*hit/toks.length)+(hit===toks.length?14:0); }
    if(s) out.push({item:it, group:String(r.group||''), s:s});
  });
  out.sort((a,b)=> b.s-a.s || a.item.length-b.item.length || a.item.localeCompare(b.item));
  return out.slice(0, max||BEV_SUG_MAX);
}
/* what one line offers: their typing once they have typed, else what the matcher itself found */
function bevSugFind(bevName, typed){
  const clean=bevcoCleanName(bevName), t=String(typed||'').trim();
  if(t && norm(t)!==norm(clean)) return {why:'typed', q:t, hits:bevSearchMaster(t)};
  let hits=[];
  try{ const m=bevcoMatch(bevName,{all:true});
    hits=(m.all||[]).filter(a=>a&&a.name).map(a=>({item:a.name, group:a.group||''}));
    if(!hits.length && m.top && m.top.name) hits=[{item:m.top.name, group:m.top.group||''}];
  }catch(e){}
  if(!hits.length) hits=bevSearchMaster(clean);          // below even the matcher's floor — go by the plain words
  return {why:'closest', q:clean, hits:hits.slice(0,BEV_SUG_MAX)};
}
function bevSugHtml(i, r){
  const hits=r.hits||[];
  const head = r.why==='typed'
    ? (hits.length ? fmt(hits.length)+' of your Item Master names match <strong>'+esc(r.q)+'</strong>'
                   : 'No Item Master name matches <strong>'+esc(r.q)+'</strong>')
    : (hits.length ? 'Closest in your Item Master — click one if it is the same product'
                   : 'Nothing close in your Item Master');
  const rows = hits.map(h=>`<button type="button" class="o" data-n="${esc(h.item)}" onclick="bevSugPick(${i},this.getAttribute('data-n'))" title="Put this Item Master name on this invoice line">
      <span class="nm">${esc(h.item)}</span><span class="gp">${esc(h.group)}</span></button>`).join('')
    || `<div class="none">Type any part of a name to search your ${fmt(rawData.length)} Item Master names${r.why==='typed'?'':' — or leave it as it is and it is added as a new item below'}</div>`;
  return `<div class="hd">${head}</div>${rows}`;
}
/* typing repaints it; once the box holds a real Item Master name there is nothing left to choose */
function bevSugPaint(i){
  const box=$('#bevSug'+i), inp=$('#bevMap'+i); if(!box||!inp) return;
  const v=inp.value.trim();
  if(v && findRawExact(v)){ box.style.display='none'; box.innerHTML=''; return; }
  bevSugOpen(i);
}
/* focus opens it even on a line that already matched — they may want a different name */
function bevSugOpen(i){
  const box=$('#bevSug'+i), inp=$('#bevMap'+i); if(!box||!inp) return;
  const x=(_bevInv&&_bevInv.items&&_bevInv.items[i])||{name:''};
  box.style.display=''; box.innerHTML=bevSugHtml(i, bevSugFind(x.name, inp.value.trim()));
}
function bevSugPick(i, name){
  const inp=$('#bevMap'+i); if(!inp) return;
  inp.value=name; bevMapEdit(i);            // flips the pill to ✔ matched and hides the new-item row
}
function bevcoPreview(inv){
  _bevInv=inv;
  const ok=(a,b)=>Math.abs(a-b)<0.06;
  const chk=(lbl,parsed,calc)=>`<div class="flex between" style="font-size:11.5px;padding:2px 0"><span class="muted">${lbl}</span>
    <span>${fmt(parsed)} ${calc!=null?(ok(parsed,calc)?'<span style="color:var(--green)">✔</span>':`<span style="color:var(--red)" title="auto-calc says ${calc}">⚠ ${fmt(calc)}</span>`):''}</span></div>`;
  // per line: learned mapping (bevmap) → smart match → NEW item. Each state is visible: ✔ known / ? check / ＋ new
  const groupOpts=(sel)=>{ const gs=[...new Set(rawData.map(r=>String(r.group||'').trim()).filter(Boolean))].sort();
    if(sel && gs.indexOf(sel)<0) gs.unshift(sel); return gs.map(g=>`<option ${g===sel?'selected':''}>${esc(g)}</option>`).join(''); };
  let nSure=0,nGuess=0,nNew=0,nBlank=0;
  const grandP=inv.fees.total||inv.calc.total||0, factorP=(inv.calc.base>0&&grandP>0)?grandP/inv.calc.base:1;
  // pre-pass (v2.47.0): resolve every line first so two lines landing on ONE Item Master name can be flagged — BEVCO never
  // lists a product twice on an invoice; two lines on one name are two products (OLD NO. 7 + GENTLEMAN JACK) on one name
  const pre=inv.items.map(x=>{ let learned=bevMap[norm(x.name)]||''; if(learned && !findRawExact(learned)) learned='';   // a remembered name that was since deleted
    const m=learned?null:bevcoMatch(x.name); const mapped=learned||(m&&m.name)||'';
    return {learned, m, mapped, state:learned?'learned':(m&&m.sure?'sure':(mapped?'guess':'new'))}; });
  const shared={}; pre.forEach(p=>{ if(p.mapped) shared[norm(p.mapped)]=(shared[norm(p.mapped)]||0)+1; });
  let nColl=0;
  const rows=inv.items.map((x,i)=>{
    const learned=pre[i].learned, m=pre[i].m, mapped=pre[i].mapped; let state=pre[i].state;
    const coll=!!(mapped && shared[norm(mapped)]>1); if(coll && state!=='new'){ state='coll'; nColl++; }
    const others=coll?inv.items.filter((y,j)=>j!==i && norm(pre[j].mapped)===norm(mapped)).map(y=>y.name):[];
    if(state==='new') nNew++; else if(state==='guess'||state==='coll') nGuess++; else nSure++;
    const clean=bevcoCleanName(x.name), ggrp=bevcoGuessGroup(x.name);
    const landE=Math.round(x.amount*factorP/(x.bots||1)*100)/100;                       // this line's landed rate — offered, never imposed
    const blankPrice=state!=='new' && !(invGet(mapped).land!=null && invGet(mapped).land!=='');
    if(blankPrice) nBlank++;
    const priceBox=`<div id="bevPr${i}" style="margin-top:3px;${(state==='new'||blankPrice)?'':'display:none'}"><span class="muted" style="font-size:10.5px" id="bevPrL${i}">${state==='new'?'Landing ₹/bot for this new item':'<span style=\"color:var(--amber)\">No landing ₹ in Item Master yet</span> — set it'}</span>
          <input class="cell-input" id="bevLand${i}" style="width:84px;margin-left:4px" value="${landE}" title="Landing ₹ per bottle — the invoice's own landed rate is suggested; what you save here becomes the Item Master rate"></div>`;
    const sugOpen=(state==='new'||state==='guess'||state==='coll');   // a ✔ matched line needs no chooser — focusing the box still opens one
    const pill=state==='new'?`<span class="pill red" id="bevSt${i}" title="Not found in your Item Master — the closest of your own names are offered below; pick one, or leave it to be created">＋ new item — or pick one of yours below</span>`:state==='coll'?`<span class="pill amber" id="bevSt${i}" title="Two products on one name — this line and: ${esc(others.join(' · '))}. Give one of them its own Item Master name${m&&m.alt?' · maybe: '+esc(m.alt):''}">? 2 lines → one name</span>`:state==='guess'?`<span class="pill amber" id="bevSt${i}" title="Best guess — please check${m&&m.alt?' · or: '+esc(m.alt):''}">? check</span>`:`<span class="pill green" id="bevSt${i}">✔ ${state==='learned'?'remembered':'matched'}</span>`;
    return `<tr><td style="font-size:11px">${esc(x.name)} ${pill}
        <div style="margin-top:3px;display:flex;gap:6px;align-items:center"><input class="cell-input bmap ${(state==='guess'||state==='coll')?'bmap-guess':state==='new'?'bmap-new':''}" style="text-align:left;flex:1" id="bevMap${i}" value="${esc(state==='new'?clean:mapped)}" placeholder="↳ type to search your Item Master · blank = new item: ${esc(clean)}" title="Type any part of one of your own Item Master names to search them; a name that is not yours is added as a new item" oninput="bevMapEdit(${i})" onfocus="bevSugOpen(${i})"></div>
        <div class="bevsug" id="bevSug${i}"${sugOpen?'':' style="display:none"'}>${sugOpen?bevSugHtml(i, bevSugFind(x.name,'')):''}</div>
        <div id="bevNew${i}" style="margin-top:3px;${state==='new'?'':'display:none'}"><div class="muted" style="font-size:10.5px">Nothing above is the same product? Then it is added under the name above to <strong>Item Master · Liquor Room · Tally Sheet · Beverage Control</strong></div>
          <div class="bevnw"><span class="l">Item Master group</span>
          <select class="input" id="bevGrp${i}" onchange="bevGrpPick(${i})">${groupOpts(ggrp)}<option value="__new__">＋ New group…</option></select>
          <input class="cell-input" id="bevGrpNew${i}" style="display:none" placeholder="e.g. IMFL WHISKY 750 ML">
          <span class="l">Beverage Control category</span>
          <select class="input cat" id="bevCat${i}" onchange="bevCatPick(${i})" title="Which category this brand sits in on the Tally Sheet and Beverage Control — found from the name and the group, change it if it is wrong">${tallyCatOpts(catFindFor(clean, ggrp))}<option value="__new__">＋ New category…</option></select>
          <input class="cell-input" id="bevCatNew${i}" style="display:none" placeholder="e.g. BLENDED WHISKY"></div></div>${priceBox}</td>
      <td class="num">₹${fmt(x.mrp)}</td><td class="num"><input class="cell-input" style="width:44px" id="bevQty${i}" value="${x.bots}"></td>
      <td class="num muted" style="font-size:10.5px">${esc(x.caseBot)}</td><td class="num gold">₹${fmt(x.amount)}</td></tr>`; }).join('');
  const sum=[nSure?`<span style="color:var(--green)">${nSure} matched</span>`:'', nGuess?`<span style="color:var(--amber)">${nGuess} to check${nColl?' ('+nColl+' share one name)':''}</span>`:'', nNew?`<span style="color:var(--red)">${nNew} new → Item Master</span>`:''].filter(Boolean).join(' · ');
  modal('🧾 BEVCO Invoice — '+esc(inv.no||''),
    `${nNew?`<div style="border:1px solid var(--red);background:var(--red-dim);border-radius:10px;padding:8px 12px;margin-bottom:8px;font-size:12px"><strong style="color:var(--red)">⚠ ${nNew} new product${nNew>1?'s':''} on this invoice</strong> — not in your Item Master yet. The closest names already in your Item Master are listed under each red line — <strong>click one if it is the same product you already keep</strong>. Otherwise check the name (rename it the way you write it) and pick the category; on confirm ${nNew>1?'they are':'it is'} added to the <strong>Item Master · Liquor Room · Tally Sheet · Beverage Control</strong> together.</div>`:''}<div class="muted" style="font-size:11.5px;margin-bottom:8px">Dated <strong>${esc(inv.date||'—')}</strong> · ${inv.items.length} items · ${sum}<br>On confirm: items → Purchase · new names → Item Master · Liquor Room · Tally Sheet · Beverage Control automatically · <strong>prices already set in Item Master are never changed by an invoice</strong>${nBlank?' · <span style="color:var(--amber)">'+nBlank+' item'+(nBlank>1?'s have':' has')+' no landing ₹ yet — set below</span>':''}</div>
     <div class="table-wrap" style="max-height:340px;overflow:auto"><table class="tbl">
       <thead><tr><th>Item (map to Item Master)</th><th class="right">MRP/Bot</th><th class="right">Bot.</th><th class="right">Case-Bot</th><th class="right">Amount</th></tr></thead>
       <tbody>${rows}
       <tr style="background:var(--gold-dim);font-weight:700"><td>TOTAL — ${inv.items.length} items</td><td></td>
         <td class="num">${inv.calc.bots}</td><td></td><td class="num gold">₹ ${fmt(Math.round(inv.calc.base))}</td></tr>
       </tbody></table></div>
     <div style="border-top:1px solid var(--gold-dim);margin-top:10px;padding-top:8px">
       ${chk('Items amount', Math.round(inv.items.reduce((a,x)=>a+x.amount,0)*100)/100, inv.calc.base)}
       ${inv.fees.rebate?chk('Less Rebate', inv.fees.rebate,null):''}
       ${chk('Special Purpose Fee', inv.fees.spf, null)}
       ${chk('Round Off (to Govt.)', inv.fees.roundGovt, null)}
       ${chk('T.C.S. '+(inv.fees.tcsPct||2)+'%', inv.fees.tcs, inv.calc.tcs)}
       ${chk('Rounded Off', inv.fees.roundOff, inv.calc.roundOff)}
       <div class="flex between" style="font-size:13.5px;padding:4px 0"><strong>Total — Landing Amount (${inv.fees.bots||inv.calc.bots} bot.)</strong>
         <strong class="gold" style="font-size:15px">₹ ${fmt(inv.fees.total||inv.calc.total)} ${ok(inv.fees.total||inv.calc.total,inv.calc.total)?'<span style="color:var(--green);font-size:11px">✔ auto-calc matches</span>':'<span style="color:var(--red);font-size:11px">⚠ check</span>'}</strong></div>
     </div>`,
    `<button class="btn" onclick="bevcoCancelAll()">Cancel${_bevQueue.length?' all':''}</button>${_bevQueue.length?`<button class="btn" onclick="closeModal();bevcoNext()" title="Leave this invoice out and go to the next">Skip →</button>`:''}<button class="btn btn-gold" onclick="bevcoConfirm()">✅ Add to Purchase · update prices${_bevQueue.length?' · next ('+_bevQueue.length+' more)':''}</button>${_bevQueue.length?`<button class="btn btn-gold" onclick="bevcoAddAll()" title="Confirm this and every queued invoice as shown — only an invoice with a “? check” line pauses for you">✅ Add all (${_bevQueue.length+1})</button>`:''}`);
}
// typing in a mapping box: blank → the NEW-item row (name + group) shows; a name → it hides
/* the Beverage Control category re-guesses itself from the name + group, unless they picked one (v2.74.0) */
function bevCatPick(i){ const s=$('#bevCat'+i), b=$('#bevCatNew'+i); if(!s) return;
  s.dataset.touched='1';
  const isNew=s.value==='__new__'; if(b){ b.style.display=isNew?'':'none'; if(isNew) b.focus(); } }
function bevCatSuggest(i){ const s=$('#bevCat'+i); if(!s || s.dataset.touched) return;
  const nm=(($('#bevMap'+i)||{}).value||'').trim(); if(!nm) return;
  const g=bevGrpOf(i); const c=catFindFor(nm, g);
  if(c && [].slice.call(s.options).some(o=>o.value===c)) s.value=c; }
function bevGrpOf(i){ const g=$('#bevGrp'+i), gn=$('#bevGrpNew'+i);
  return (g&&g.value==='__new__') ? ((gn&&gn.value.trim().toUpperCase())||'') : ((g&&g.value.trim())||''); }
function bevCatOf(i, nm, grp){ const c=$('#bevCat'+i), cn=$('#bevCatNew'+i);
  const v=(c&&c.value==='__new__') ? ((cn&&cn.value.trim().toUpperCase())||'') : ((c&&c.value.trim())||'');
  return v||catFindFor(nm, grp); }
function bevMapEdit(i){ const inp=$('#bevMap'+i), nw=$('#bevNew'+i), st=$('#bevSt'+i); if(!inp) return;
  const v=inp.value.trim(); const known=!!(v&&findRawExact(v)); const isNew=!known;   // blank or an unknown name = a new item under that name
  if(nw) nw.style.display=isNew?'':'none';
  inp.classList.toggle('bmap-new',isNew); if(known) inp.classList.remove('bmap-guess');
  if(st){ if(known){ st.className='pill green'; st.textContent='✔ matched'; } else { st.className='pill red'; st.textContent='＋ new item — or pick one of yours below'; } }
  const pr=$('#bevPr'+i), prl=$('#bevPrL'+i);                    // the landing line follows the name (v2.114.0)
  if(pr&&prl){ if(isNew){ pr.style.display=''; prl.innerHTML='Landing ₹/bot for this new item'; }
    else { const have=(invGet(v).land!=null && invGet(v).land!=='');
           pr.style.display=have?'none':''; prl.innerHTML='<span style="color:var(--amber)">No landing ₹ in Item Master yet</span> — set it'; } }
  bevSugPaint(i);                                                // their own names, searched as they type (v2.114.0)
  if(isNew) bevCatSuggest(i); }                                  // the category follows the name they type (v2.74.0)
function bevGrpPick(i){ setTimeout(function(){ bevCatSuggest(i); },0); const s=$('#bevGrp'+i), t=$('#bevGrpNew'+i); if(!s||!t) return; t.style.display=s.value==='__new__'?'':'none'; if(s.value==='__new__') t.focus(); }
// which Item Master entry a preview line lands on — exact name wins; a typed name that is a SURE fuzzy
// match snaps to the house spelling; anything else becomes a NEW entry (the box empty → the clean BEVCO name)
function bevcoResolve(x,i){
  const typed=(($('#bevMap'+i)&&$('#bevMap'+i).value.trim())||'');
  if(typed){ const ex=findRawExact(typed); if(ex) return {name:ex.item,isNew:false};
    const m=bevcoMatch(typed); if(m.sure) return {name:m.name,isNew:false};
    return {name:typed.toUpperCase(),isNew:true}; }
  const clean=bevcoCleanName(x.name); const ex=findRawExact(clean);
  return ex?{name:ex.item,isNew:false}:{name:clean,isNew:true};
}
function bevcoConfirm(){
  const inv=_bevInv; if(!inv) return;
  // distribute the invoice-level fees (SPF + Round Off + TCS − rebate) into every bottle,
  // so Σ(qty × landing) === the invoice's grand Total (the true landed cost)
  const grand=inv.fees.total||inv.calc.total||0;
  const factor=(inv.calc.base>0 && grand>0) ? grand/inv.calc.base : 1;
  let added=0, rawAdded=0; const newNames=[]; const _bevMade=[];
  inv.items.forEach((x,i)=>{
    const R=bevcoResolve(x,i); const mapped=R.name;
    const qty=fnum(($('#bevQty'+i)&&$('#bevQty'+i).value)||x.bots)||x.bots;
    bevMap[norm(x.name)]=mapped;                       // remember this mapping for every future invoice
    if(R.isNew){                                       // NEW item → Item Master · Liquor Room · Tally Sheet · Beverage Control, at once (v2.74.0)
      const group=bevGrpOf(i)||bevcoGuessGroup(x.name)||'BEVCO IMPORT';
      const made=newItemEverywhere(mapped, group, bevCatOf(i, mapped, group));
      if(made){ _bevMade.push(made); if(made.madeRaw){ rawAdded++; newNames.push(mapped); } } }
    const g=findRawExact(mapped);
    const landE=Math.round(x.amount*factor/(x.bots||1)*10000)/10000;   // this line's landed rate, fee share included
    receivedStock.push({date:inv.date||new Date().toISOString().slice(0,10), item:mapped, qty:qty, group:g?g.group:'', inv:inv.no||'', land:landE, src:'bevco'});
    /* the Item Master rate is the client's — an invoice fills it only where it is blank (or the item is new) */
    if(invGet(mapped).mrp==null||invGet(mapped).mrp==='') invSet(mapped,'mrp',x.mrp);
    const curL=invGet(mapped).land;
    if(R.isNew || curL==null || curL===''){ const box=$('#bevLand'+i); const v=box?fnum(box.value):0; invSet(mapped,'land', v>0?v:Math.round(x.amount*factor/(x.bots||1)*100)/100); }
    added++;
  });
  bsv('bevmap',bevMap);
  const MADE=newItemCommit(_bevMade);            // Item Master + Tally Sheet saved together (v2.74.0)
  bsv('recv',receivedStock);
  invoices.unshift({no:inv.no,date:inv.date,ts:new Date().toLocaleString(),items:inv.items,fees:inv.fees,calc:inv.calc});
  if(invoices.length>100) invoices.length=100;
  bsv('invoices',invoices);
  if(_bevAll) _bevAllN++;
  closeModal(); route();
  toast('Invoice added', added+' items → Purchase · landing ₹ + MRP updated everywhere'+(MADE.items?' · '+MADE.items+' NEW in Item Master + Liquor Room'+(MADE.brands?' + '+MADE.brands+' on the Tally Sheet + Beverage Control':'')+': '+newNames.slice(0,3).join(', ')+(newNames.length>3?' …':''):''),'ok');
  if(_bevQueue.length||_bevAll) bevcoNext();           // straight on to the next invoice in the folder (Add all: an empty queue ends the run with its summary)
}
function bevcoList(){
  const ln=(lbl,val,sign)=>`<div class="flex between" style="font-size:11.5px;padding:1px 0"><span class="muted">${lbl}</span><span>${sign||''}₹ ${fmt(val)}</span></div>`;
  const rows=invoices.map((v,i)=>{
    const base=v.calc&&v.calc.base!=null?v.calc.base:v.items.reduce((a,x)=>a+x.amount,0);
    const tcs=v.fees.tcs||(v.calc&&v.calc.tcs)||0;
    const gross=(v.calc&&v.calc.gross)||0;
    const roundOff=v.fees.roundOff||(v.calc&&v.calc.roundOff)||0;
    const total=v.fees.total||(v.calc&&v.calc.total)||0;
    const bots=v.fees.bots||(v.calc&&v.calc.bots)||v.items.reduce((a,x)=>a+x.bots,0);
    return `<div style="border:1px solid var(--gold-dim);border-radius:10px;padding:10px 12px;margin-bottom:10px">
      <div class="flex between items-center" style="gap:10px;margin-bottom:6px">
        <div style="min-width:0"><strong style="font-size:12px">${esc(v.no||'—')}</strong>
          <div class="muted" style="font-size:11px">${esc(v.date||'')} · ${v.items.length} items · ${bots} bot.</div></div>
        <div class="nowrap" style="flex:none;text-align:right">
          <div class="muted" style="font-size:9.5px;letter-spacing:1.5px">LANDING AMOUNT</div>
          <strong class="gold" style="font-size:17px;font-family:Georgia,serif">₹ ${fmt(total)}</strong>
          <button class="btn btn-danger btn-sm" onclick="confirmAsk('Delete this invoice record?',()=>{ invoices.splice(${i},1); bsv('invoices',invoices); closeModal(); bevcoList(); })">🗑</button></div>
      </div>
      <div style="border-top:1px solid var(--border-soft);padding-top:5px">
        ${ln('Items amount',Math.round(base*100)/100)}
        ${v.fees.rebate?ln('Less Rebate',v.fees.rebate,'−'):''}
        ${ln('Special Purpose Fee',v.fees.spf,'+')}
        ${ln('Round Off value (to Govt.)',v.fees.roundGovt,'+')}
        ${ln('T.C.S. '+(v.fees.tcsPct||2)+'%',tcs,'+')}
        ${gross?ln('Gross',gross):''}
        ${ln('Rounded Off',roundOff,'−')}
        <div class="flex between" style="font-size:12.5px;padding:3px 0;border-top:1px solid var(--gold-dim);margin-top:3px">
          <strong>Total (Landing)</strong><strong class="gold">₹ ${fmt(total)}</strong></div>
      </div></div>`; }).join('')||'<p class="muted center" style="padding:14px">No invoices yet — upload a BEVCO PDF.</p>';
  const tot=invoices.reduce((a,v)=>a+(v.fees.total||(v.calc&&v.calc.total)||0),0);
  modal('📜 BEVCO Invoices', `<div style="max-height:340px;overflow:auto">${rows}</div>
    <div class="flex between" style="border-top:1px solid var(--gold-dim);margin-top:8px;padding-top:8px"><strong>Total purchases (landing)</strong><strong class="gold" style="font-size:15px">₹ ${fmt(tot)}</strong></div>`,
    `<button class="btn" onclick="closeModal()">Close</button>`);
}

/* ---- one-time heal (v2.34.1): purchase entries imported from BEVCO before entries carried their own landing
   rate get it back from the invoice register — the same invoice line, the same fee share — so the Purchase
   total equals the invoices' own totals again. Direct localStorage write (load time), no push needed: every
   device heals its own copy identically. Entries whose invoice line cannot be found are left as they are. */
(function(){ try{
  if(typeof invoices==='undefined' || !Array.isArray(receivedStock)) return;
  let changed=0;
  receivedStock.forEach(r=>{
    if(!r || !r.inv || (r.land!=null && r.land!=='')) return;
    const v=invoices.find(x=>String(x.no)===String(r.inv)); if(!v||!v.items) return;
    const grand=(v.fees&&v.fees.total)||(v.calc&&v.calc.total)||0, base=(v.calc&&v.calc.base)||0;
    const factor=(base>0&&grand>0)?grand/base:1;
    const want=norm(r.item);
    const hits=v.items.filter(x=>{ const m=bevMap[norm(x.name)]; return (m&&norm(m)===want) || norm(bevcoCleanName(x.name))===want || norm(x.name)===want; });
    if(hits.length!==1) return;
    const x=hits[0]; if(!(x.bots>0)) return;
    r.land=Math.round(x.amount*factor/x.bots*10000)/10000; changed++;
  });
  if(changed){ localStorage.setItem(CO_PREFIX+'recv', JSON.stringify(receivedStock)); }
}catch(e){} })();

/* ---- bring the other side's sheets into the running page, no reload (v2.36.0) ----
   Called by the merge push / auto-pull with the storage keys that changed. Re-reads exactly those keys into
   the live arrays (the same bls() reads the file start does), drops the caches that depend on them, and
   re-renders the current page quietly with the scroll kept — or, while the person is typing or has a
   modal open, waits and renders at the next quiet moment. A reload would throw the view to the top and
   the focus away: that was the "page jumps while I type" whenever the other device had saved. */
var _cloudNeedRender=false;
function cloudRefreshState(keys){
  const list=Array.isArray(keys)?keys:[]; const set={}; list.forEach(k=>{ set[k]=1; });
  const has=k=>!!set[k];
  if(has('tally'))         tallyItems=bls('tally', SEED_TALLY.map(t=>({...t})));
  if(has('alias'))         aliasTable=bls('alias', SEED_ALIAS.map(a=>({...a})));
  if(has('cocktails'))     cocktails=bls('cocktails', SEED_CKS.map(c=>({...c, recipe:(c.recipe||[]).map(x=>({...x}))})));
  if(has('cocktailAlias')) cocktailAlias=bls('cocktailAlias', SEED_CKAL.map(c=>({...c})));
  if(has('pos'))           posData=bls('pos', DEFAULT_POS);
  if(has('namemap'))       nameMapList=bls('namemap', []);
  if(has('period'))        period=bls('period', period);
  if(has('pref'))          pref=bls('pref', pref);
  if(has('cfg'))           cfg=bls('cfg', cfg);
  if(has('users'))         users=bls('users', []);
  if(has('rawdata2'))    { rawData=bls('rawdata2', _seedRaw); rebuildRawIdx(); }
  if(has('recv'))          receivedStock=bls('recv', []);
  if(has('mr'))            mrDetail=bls('mr', []);
  if(has('inv'))           invData=bls('inv', JSON.parse(JSON.stringify(_seedInv)));
  if(has('invoices'))      invoices=bls('invoices', []);
  if(has('bevmap'))        bevMap=bls('bevmap', {});
  if(has('bevpages'))      bevPages=bls('bevpages', []);
  if(has('landing'))       landingData=bls('landing', (typeof LANDING_SEED!=='undefined'?LANDING_SEED:[]).map(r=>({...r})));
  if(has('lifting'))       liftData=bls('lifting', []);
  list.forEach(k=>{ if(k.indexOf('inv2_')===0) delete bevStores[k.slice(5)]; });
  try{ invalidateCalcCache(); }catch(e){} _bevIdx=null; _bevDupCache={ver:-1,list:null};
  if(has('cfg')||has('pref')){ try{ applyAppearance(); renderShell(); }catch(e){} }
  _cloudNeedRender=true; cloudRenderIfQuiet(true);
}
var _cloudToastAt=0;
function cloudRenderIfQuiet(justArrived){
  if(!_cloudNeedRender) return;
  let busy; if(typeof _cloudBusy==='function') busy=_cloudBusy(); else { const a=document.activeElement; busy=!!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type!=='button' && a.type!=='checkbox' && a.type!=='file') || !!document.getElementById('modalBack'); }
  if(busy) return;                                                // never under someone's fingers — the next quiet moment (v2.50.0: a resting empty box is not busy)
  _cloudNeedRender=false;
  try{ _quietNext=true; route(); }catch(e){}
  try{ sbFill(); }catch(e){}
  if(justArrived!==false && Date.now()-_cloudToastAt>60000){ _cloudToastAt=Date.now(); toast('Up to date','Changes from the other side came in','ok'); }
}
document.addEventListener('focusout', ()=>{ setTimeout(()=>cloudRenderIfQuiet(false), 400); }, true);
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) setTimeout(()=>cloudRenderIfQuiet(false), 300); });
setInterval(()=>cloudRenderIfQuiet(false), 3000);   // v2.50.0: 3 s (returns at once unless something is waiting)

/* ---- Item Master catch-up to the shipped workbook list (v2.37.0 Canteen · v2.42.0 Traffic) ----
   canteenseed.js carries the Canteen RAW DATA list (CANTEEN_RAW / CANTEEN_RAW_V); realdata.js carries the Traffic
   "Liqour room cl" list (REAL_ITEMS / TRAFFIC_RAW_V). A company that already saved its Item Master would never see
   a newer list, so when the version moves this brings the stored Item Master up to it ONCE, the way "📄 Sync from
   sheet" does, but only the safe part of that plan:
     · every name in the list is present, in the list's order, with the list's group (the client's grouping);
     · a stored name that is NOT in the list:
         Canteen — BEVCO-worded (group BEVCO IMPORT / ", 750 ML." tail) and a SURE match to a list name → renamed to
           it, every reference following (purchases, issues, stock, prices, learned BEVCO map); a name the PREVIOUS
           list had and this one dropped, holding no data → removed; anything else → kept, untouched.
         Traffic (strict — the client's rule of 2026-09-19: "only the names in the Liquor Room sheet stay") — ANY
           name with a SURE match to a list name → renamed to it (references follow); a name holding purchases,
           issues or typed stock and no sure match → kept (deleting it would orphan that work — the ✕ / tick-delete
           is theirs to press); everything else → removed.
   Direct localStorage writes at load (bsv() is not for load time) + cloudMark() so the change syncs; each
   device computes the same result, so the merge on the other side is a no-op. A marker per company
   (CO_PREFIX+'rawv') makes it run once per list version; a company still on the pure seed only gets the marker. */
function _rawSeedV(){ if(typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN) return (typeof CANTEEN_RAW_V!=='undefined') ? {v:CANTEEN_RAW_V, strict:false, dropped:(typeof CANTEEN_RAW_DROPPED!=='undefined'?CANTEEN_RAW_DROPPED:[])} : null;
  if(typeof CO_IS_TRAFFIC!=='undefined' && CO_IS_TRAFFIC) return (typeof TRAFFIC_RAW_V!=='undefined') ? {v:TRAFFIC_RAW_V, strict:true, dropped:(typeof TRAFFIC_RAW_DROPPED!=='undefined'?TRAFFIC_RAW_DROPPED:[])} : null;
  return null; }
function rawSeedCatchUp(){
  const S=_rawSeedV(); if(!S) return null;
  const MK=CO_PREFIX+'rawv';
  if(localStorage.getItem(MK)===String(S.v)) return null;
  const stored=localStorage.getItem(CO_PREFIX+'rawdata2');
  if(!stored){ localStorage.setItem(MK, String(S.v)); return {added:0,renamed:[],removed:[],kept:0,keptData:[],fresh:true}; }
  const list=_seedRaw.map(x=>({item:x.item, group:x.group}));
  const listIdx=new Map(list.map(x=>[norm(x.item),x]));
  const dropped=new Set(S.dropped.map(norm));
  const before=new Set(rawData.map(r=>norm(r.item)));
  const keep=[], keptData=[], renames=[], removed=[];
  rawData.forEach(r=>{ const k=norm(r.item); if(listIdx.has(k)) return;              // in the list → the list's row replaces it
    const refs=_rawRefs(r.item);
    if(S.strict){
      const m=bevcoMatch(r.item,{list}); if(m.name && m.sure && norm(m.name)!==k){ renames.push({old:r.item, to:m.name}); return; }
      if(refs.recv||refs.mr||refs.stock){ keep.push(r); keptData.push(r.item); return; }
      removed.push(r.item); return; }
    if(!refs.any && dropped.has(k)){ removed.push(r.item); return; }
    if(refs.any && _looksBevco(r)){ const m=bevcoMatch(r.item,{list}); if(m.name && m.sure && norm(m.name)!==k){ renames.push({old:r.item, to:m.name}); return; } }
    keep.push(r); });
  renames.forEach(rn=>rawMoveRefs(rn.old, rn.to));
  const newRaw=list.slice(); keep.forEach(r=>newRaw.push({item:r.item, group:r.group||'(ungrouped)'}));
  rawData.length=0; newRaw.forEach(r=>rawData.push(r)); rebuildRawIdx(); _bevIdx=null; _bevDupCache={ver:-1,list:null};
  const added=list.filter(x=>!before.has(norm(x.item))).length;
  const w=(k,v)=>{ try{ localStorage.setItem(CO_PREFIX+k, JSON.stringify(v)); }catch(e){} try{ cloudMark(k); }catch(e){} };
  w('rawdata2', rawData);
  if(renames.length){ w('recv',receivedStock); w('mr',mrDetail); w('inv',invData); w('bevmap',bevMap); }
  localStorage.setItem(MK, String(S.v));
  return {added, renamed:renames, removed, kept:keep.length, keptData, fresh:false};
}
/* A brand row created by a catch-up. The category is the workbook's own group when the app knows it
   (Canteen keeps the Excel group names as categories), else a guess from the name (v2.73.0). */
function _invCatFor(name, group){
  const known=c=>!!c && (tallyItems.some(t=>t.category===c) || (typeof CATEGORIES!=='undefined'&&CATEGORIES.includes(c)));
  if(known(group)) return group;
  let g=String(group||'').toUpperCase();
  if(/^IMFL BEER|^BEER|BEER \d/.test(g)) return known('BEER')?'BEER':'BEER';
  if(/DRA+UGHT/.test(g)) return 'DRAUGHT BEER';
  if(/BREEEZER|BREEZER|ALCOPOP/.test(g)) return known('LAB')?'LAB':'ALCOPOPS';
  if(/WINE/.test(g)) return known('RED WINE')?'RED WINE':'WINE';
  try{ if(typeof rvGuessCat==='function'){ const c=rvGuessCat(name); if(c) return c; } }catch(e){}
  const t=String(name||'').toUpperCase();
  if(/VODKA/.test(t)) return 'VODKA'; if(/\bGIN\b/.test(t)) return 'GIN'; if(/\bRUM\b/.test(t)) return 'RUM';
  if(/TEQUILA/.test(t)) return 'TEQUILA'; if(/BRANDY|COGNAC/.test(t)) return known('BRANDY / COGNAC')?'BRANDY / COGNAC':'BRANDY';
  if(/BEER|LAGER/.test(t)) return 'BEER';
  return known('WHISKY')?'WHISKY':'WHISKY'; }
function _invAddBrand(name, cat){
  if(getTallyItem(name)) return false;               // never a second row with the same name
  const c=cat||'WHISKY';
  /* the UNIT follows the category, exactly as invUnit() decides it everywhere else — CAT_DEFAULTS
     spells the pcs kinds 'Bottle'/'Pcs', and the company seeds all write 'pcs' (v2.74.0) */
  const u=invUnit(c);
  const d=(typeof CAT_DEFAULTS!=='undefined'&&CAT_DEFAULTS[c])||null;
  tallyItems.push({name, category:c, posQty:0, unit:u, pegMl:((d&&d.peg)||(u==='pcs'?1:30)), cocktailMl:0, straightMl:0, bogo:0}); return true; }
/* ---- Beverage Control rows + opening figures from the Traffic workbook (v2.42.0, all rows since v2.43.0) ----
   TRAFFIC_BAR = every brand row of the main sheet: a brand the Tally Sheet does not know is created in the mapped
   category (the workbook's own group → app category) so Beverage Control shows the same rows as the Excel page;
   a row with `o` (OPENING BAL) → invData[brand].openBL; TRAFFIC_LR_OPEN (Liquor Room OPENING QTY) → invData[item].lrOpen.
   Openings fill BLANKS only — a figure the client has typed is never overwritten (counted as kept).
   Once per TRAFFIC_INV_V per company (CO_PREFIX+'invv'); a Start-Fresh company gets its figures back this way too. */
function _invSeedPlan(){                                     // which workbook this company follows (v2.73.0)
  if(typeof CO_IS_CANTEEN!=='undefined' && CO_IS_CANTEEN)
    return (typeof CANTEEN_INV_V!=='undefined') ? {v:CANTEEN_INV_V, bar:(typeof CANTEEN_BAR!=='undefined'?CANTEEN_BAR:[]), lr:[], fillAll:true, exact:true,   // the workbook IS the figure (v2.79.0)
      prev:(typeof CANTEEN_INV!=='undefined'?CANTEEN_INV:{})} : null;   // what the OLD seed put there
  if(typeof CO_IS_TRAFFIC!=='undefined' && CO_IS_TRAFFIC)
    return (typeof TRAFFIC_INV_V!=='undefined') ? {v:TRAFFIC_INV_V, bar:(typeof TRAFFIC_BAR!=='undefined'?TRAFFIC_BAR:[]), lr:(typeof TRAFFIC_LR_OPEN!=='undefined'?TRAFFIC_LR_OPEN:[]), fillAll:false,
      exact:true, lrExact:true,
      /* v2.83.0 — they emptied the OPENING column of their own sheet and asked for the CLOSING to
         become the opening, so TRAFFIC_BAR now carries the closing in `o` and no `cl` at all.
         `carry` only changes the WORDING — an empty closing column at the start of a month is
         normal, but it is exactly what alarmed them in v2.81.0, so it must be named. */
      carry:true} : null;                  // their September sheet IS the figure, bar page and Liquor Room both (v2.82.0)
  return null; }
function invSeedCatchUp(){
  const P=_invSeedPlan(); if(!P) return null;
  const MK=CO_PREFIX+'invv';
  if(localStorage.getItem(MK)===String(P.v)) return null;
  const blank=v=>v==null||v==='';
  const w=(k,v)=>{ try{ localStorage.setItem(CO_PREFIX+k, JSON.stringify(v)); }catch(e){} try{ cloudMark(k); }catch(e){} };
  let bar=0, lr=0, keptBar=0, keptLr=0; const brandsAdded=[];
  let cls=0, keptCl=0; let REP=null;
  const lrRows=[], lrOutside=[]; let lrSame=0, lrClr=0, sumLr=0;      // the Liquor Room sheet (v2.82.0)

  /* ---- EXACT (v2.79.0): the workbook IS the figure, brand by brand ----------------
     The client asked twice for the app to match their sheet, item by item. So every brand the
     sheet lists takes the sheet's OPENING BAL and CLOSING BAL, and a figure the app holds where
     the sheet is BLANK is cleared. A brand the sheet does not list is left alone — the sheet says
     nothing about it — but it is reported by name so the ∑ can still be explained. The whole
     previous `inv` is kept under `invbak` first, so this is never one-way.                       */
  if(P.exact){
    try{ localStorage.setItem(CO_PREFIX+'invbak', JSON.stringify({at:new Date().toISOString(), v:P.v, inv:invData})); }catch(e){}
    const rows=[], onSheet={}; let same=0, sumO=0, sumC=0;
    P.bar.forEach(x=>{
      if(!getTallyItem(x.b)){ _invAddBrand(x.b, x.c); brandsAdded.push(x.b); }
      const k=norm(x.b); onSheet[k]=1; const iv=invData[k]||(invData[k]={});
      const wasO=blank(iv.openBL)?'':iv.openBL, wasC=blank(iv.closeBL)?'':iv.closeBL;
      const nowO=(x.o==null?'':x.o), nowC=(x.cl==null?'':x.cl);
      const dO=String(wasO)!==String(nowO), dC=String(wasC)!==String(nowC);
      if(dO) iv.openBL=nowO;
      if(dC) iv.closeBL=nowC;
      if(dO||dC) rows.push({b:x.b, c:x.c, wasO:wasO, nowO:nowO, wasC:wasC, nowC:nowC, dO:dO, dC:dC});
      else same++;
      if(nowO!=='') sumO+=(+nowO||0);
      if(nowC!=='') sumC+=(+nowC||0);
    });
    /* ---- the Liquor Room sheet, the same way (v2.82.0) ----
       Traffic's workbook carries a second page, 'Liqour room cl' — the store room. Its OPENING QTY
       is this page's opening; Received · Issued · Closing stay the app's own figures over every date
       (v2.72.0), so only the opening is taken. An item the sheet does not list is left alone and named. */
    const onLr={};
    if(P.lrExact && P.lr && P.lr.length){
      P.lr.forEach(x=>{
        const k=norm(x.f); onLr[k]=1; const iv=invData[k]||(invData[k]={});
        const was=blank(iv.lrOpen)?'':iv.lrOpen, now=(x.o==null?'':x.o);
        if(String(was)!==String(now)){ iv.lrOpen=now; if(now==='') lrClr++; lrRows.push({b:x.f, wasO:was, nowO:now}); }
        else lrSame++;
        if(now!=='') sumLr+=(+now||0); });
      rawData.forEach(r=>{ const k=norm(r.item); if(onLr[k]) return; const iv=invData[k]; if(!iv) return;
        const o=blank(iv.lrOpen)?'':iv.lrOpen; if(o!=='') lrOutside.push({b:r.item, o:o}); });
      lr=lrRows.length-lrClr;
    }
    bar=rows.filter(r=>r.dO&&r.nowO!=='').length;  cls=rows.filter(r=>r.dC&&r.nowC!=='').length;
    const clrO=rows.filter(r=>r.dO&&r.nowO==='').length, clrC=rows.filter(r=>r.dC&&r.nowC==='').length;
    /* brands the sheet never mentions that still carry a figure — named, never touched */
    const outside=[];
    tallyItems.forEach(t=>{ const k=norm(t.name); if(onSheet[k]) return; const iv=invData[k]; if(!iv) return;
      const o=blank(iv.openBL)?'':iv.openBL, c=blank(iv.closeBL)?'':iv.closeBL;
      if(o!==''||c!=='') outside.push({b:t.name, o:o, c:c}); });
    REP={at:Date.now(), v:P.v, n:P.bar.length, same:same, rows:rows, added:brandsAdded.slice(), carry:!!P.carry,
         outside:outside, setO:bar, setC:cls, clrO:clrO, clrC:clrC,
         sumO:Math.round(sumO*1000)/1000, sumC:Math.round(sumC*1000)/1000,
         lrN:(P.lrExact&&P.lr?P.lr.length:0), lrRows:lrRows, lrSame:lrSame, lrSet:lr, lrClr:lrClr,
         lrOutside:lrOutside, sumLr:Math.round(sumLr*1000)/1000};
    try{ localStorage.setItem(CO_PREFIX+'invfix', JSON.stringify(REP)); }catch(e){}
  } else {
    P.bar.forEach(x=>{
      if(!getTallyItem(x.b)) { _invAddBrand(x.b, x.c); brandsAdded.push(x.b); }
      const k=norm(x.b); const iv=invData[k]||(invData[k]={});
      const was=(P.prev&&P.prev[k])||{};                 // a value still equal to the OLD seed was never typed
      const free=(cur,old)=>blank(cur)||(old!=null&&String(cur)===String(old));
      if(x.o!=null){ if(free(iv.openBL, was.openBL)){ iv.openBL=x.o; bar++; } else keptBar++; }
      if(x.cl!=null){ if(free(iv.closeBL, was.closeBL)){ iv.closeBL=x.cl; cls++; } else keptCl++; } });
  }
  /* every Item Master name needs a row, or its issues have nowhere to be received (v2.73.0) */
  if(P.fillAll){ const claimed={}; tallyItems.forEach(t=>{ claimed[norm(rawNameFor(t.name)||t.name)]=1; });
    rawData.forEach(r=>{ const k=norm(r.item); if(claimed[k]) return; claimed[k]=1;
      const have=getTallyItem(r.item);
      if(have){ /* the brand is already there under this very name, pointed at something else —
                   repoint it here when what it points at is not one of their items anyway */
        const rn=rawNameFor(have.name); if(rn && !findRawExact(rn)){ const hk=norm(have.name); const hv=invData[hk]||(invData[hk]={}); hv.rawName=r.item; }
        return; }
      _invAddBrand(r.item, _invCatFor(r.item, r.group)); brandsAdded.push(r.item);
      const iv=invData[k]||(invData[k]={}); if(blank(iv.rawName)) iv.rawName=r.item; }); }
  if(!P.lrExact) P.lr.forEach(x=>{
    const k=norm(x.f); const iv=invData[k]||(invData[k]={});
    if(x.o!=null && blank(iv.lrOpen)){ iv.lrOpen=x.o; lr++; } else if(x.o!=null) keptLr++; });
  if(bar||cls||lr||brandsAdded.length||lrRows.length||(REP&&REP.rows.length)) w('inv', invData);
  if(brandsAdded.length){ w('tally', tallyItems); try{ rebuildIndexes(); }catch(e){} }
  try{ invalidateCalcCache(); }catch(e){}
  localStorage.setItem(MK, String(P.v));
  return {bar, cls, lr, keptBar, keptCl, keptLr, brandsAdded, exact:!!(P.exact), rep:REP};
}
/* ---- the report: what was set, brand by brand, and how to undo it (v2.79.0) ---- */
/* Put the workbook's openings & closings back, whenever they ask (v2.81.0). The automatic pass
   runs once per CANTEEN_INV_V; this is the same pass on demand — after a 🧬 Carry, a wrong
   typing session, or simply a newer save of their Excel. */
function invFixRun(){
  const P=_invSeedPlan();
  if(!P||!P.bar||!P.bar.length){ toast('No workbook figures','This company has no sheet figures in the app yet — use 📥 From Excel','err'); return; }
  const what=P.carry
    ? fmt(P.bar.length)+' brands are gone through one by one: the sheet\u2019s CLOSING becomes the opening here, and the closing column is left empty for this month\u2019s count.'+
      ((P.lrExact&&P.lr&&P.lr.length)?' Your <strong>Liquor Room</strong> openings come from its own sheet page as well ('+fmt(P.lr.length)+' items).':'')
    : P.exact
    ? fmt(P.bar.length)+' brands are gone through one by one: the sheet\u2019s opening and closing go in, and a figure the sheet leaves blank is cleared.'+
      ((P.lrExact&&P.lr&&P.lr.length)?' Your <strong>Liquor Room</strong> openings are matched to its own sheet page as well ('+fmt(P.lr.length)+' items).':'')
    : fmt(P.bar.length)+' brands are gone through one by one: the sheet\u2019s opening fills anything still blank.';
  confirmAsk((P.carry?'Start from your <strong>Liquor Inventory workbook</strong>\u2019s closing again?':'Match every opening and closing to your <strong>Liquor Inventory workbook</strong> again?')+'<br>' +
    '<span class="muted" style="font-size:11.5px">' + what + ' Your figures as they are now are kept first, so this can be put back.</span>', ()=>{
    try{ localStorage.removeItem(CO_PREFIX+'invv'); }catch(e){}
    let R=null; try{ R=invSeedCatchUp(); }catch(e){ toast('Could not do it', e.message, 'err'); return; }
    try{ invalidateCalcCache(); }catch(e){}
    route();
    const x=R&&R.rep;
    if(x){ toast(x.carry?'Your closing is now the opening':'Matched to your sheet', x.carry
        ? fmt(x.setO)+' opening'+(x.setO===1?'':'s')+' from your sheet\u2019s closing · closing column empty for this month'+(x.lrN?' · Liquor Room '+fmt(x.lrSet):'')
        : fmt(x.setO)+' opening'+(x.setO===1?'':'s')+' · '+fmt(x.setC)+' closing'+(x.setC===1?'':'s')+' · '+fmt(x.clrO+x.clrC)+' cleared'+(x.lrN?' · Liquor Room '+fmt(x.lrSet):''),'ok'); setTimeout(()=>{ try{ invFixModal(); }catch(e){} }, 250); }
    else toast('Done', R?('nothing left to change'):'nothing to change','ok');
  }, {title:'🔄 Match my sheet again', ok:'🔄 Match my sheet'});
}
function invFixRead(){ try{ return JSON.parse(localStorage.getItem(CO_PREFIX+'invfix')||'null'); }catch(e){ return null; } }
function invFixHide(){ try{ localStorage.removeItem(CO_PREFIX+'invfix'); }catch(e){} try{ route(); }catch(e){} }
function invFixNoteHtml(){
  const R=invFixRead(); if(!R) return '';
  const n=(R.rows&&R.rows.length)||0;
  return `<span class="invfixnote"><button class="btn btn-sm" onclick="invFixModal()" title="Every brand was matched to your September sheet — see exactly what was set">${R.carry?'📋 Opening carried from your sheet\u2019s closing':'📋 Opening &amp; Closing from your sheet'}${n?' · '+fmt(n)+' changed':''}</button><button class="btn btn-sm x" title="Hide this note" onclick="invFixHide()">✕</button></span>`;
}
function invFixModal(){
  const R=invFixRead();
  if(!R){ toast('Nothing to show','No sheet match has been run on this device','err'); return; }
  const money=v=>fmt(Math.round(v||0));
  const num=v=>(v===''||v==null)?'<span class="muted">—</span>':esc(String(v));
  const arrow=(was,now,ch)=>!ch?`<td class="num muted">${was===''?'—':esc(String(was))}</td>`
    :`<td class="num">${was===''?'<span class="muted">—</span>':'<s class="muted">'+esc(String(was))+'</s>'} <strong class="gold">${now===''?'cleared':esc(String(now))}</strong></td>`;
  let D=null; try{ D=biRoyalData(); }catch(e){}
  const appO=D?D.qty.raw.open:0, appC=D?D.qty.raw.close:0;
  const okO=Math.abs(appO-R.sumO)<0.005, okC=Math.abs(appC-R.sumC)<0.005;
  const rows=R.rows||[];
  const body=`<div class="bevxl invfix">
    <div class="h">${R.carry
      ? `Your sheet's <strong>CLOSING</strong> is now the <strong>opening</strong> — the new month starts from the stock you counted.
         <strong>${fmt(R.n)}</strong> brands gone through: <strong class="gold">${fmt(R.setO)}</strong> opening${R.setO===1?'':'s'} put in,
         <strong>${fmt(R.clrO)}</strong> cleared where your sheet has no closing, and the <strong>Closing column is empty</strong> for this month's count.`
      : `Every brand of your September sheet was gone through one by one —
         <strong>${fmt(R.n)}</strong> rows: <strong class="gold">${fmt(R.setO)}</strong> opening${R.setO===1?'':'s'} and
         <strong class="gold">${fmt(R.setC)}</strong> closing${R.setC===1?'':'s'} put in,
         <strong>${fmt(R.clrO+R.clrC)}</strong> figure${R.clrO+R.clrC===1?'':'s'} the sheet leaves blank cleared,
         <strong>${fmt(R.same)}</strong> already matched`}${R.added&&R.added.length?`, <strong>${fmt(R.added.length)}</strong> brand${R.added.length===1?'':'s'} added`:''}.</div>
    <div class="k k3">
      <div class="c"><div class="l">Σ Opening — ${R.carry?'your sheet\u2019s closing':'Excel total row'}</div><div class="v gold">${esc(R.sumO.toFixed(3))}</div>
        <div class="s">${okO?'✔ the sheet matches this page':'this page reads '+esc(appO.toFixed(3))}</div></div>
      <div class="c"><div class="l">Σ Closing — ${R.carry?'this month\u2019s count':'Excel total row'}</div><div class="v gold">${R.carry&&!R.sumC?'<span class="muted">empty</span>':esc(R.sumC.toFixed(3))}</div>
        <div class="s">${R.carry&&!R.sumC?'count the bar, then type it in — Consumption reads the whole opening until you do':(okC?'✔ the sheet matches this page':'this page reads '+esc(appC.toFixed(3)))}</div></div>
      <div class="c"><div class="l">Brands gone through</div><div class="v">${fmt(R.n)}</div>
        <div class="s">${fmt(rows.length)} changed · ${fmt(R.same)} were already right</div></div>
    </div>
    ${(R.outside&&R.outside.length)?`<div class="w">⚠ ${fmt(R.outside.length)} brand${R.outside.length===1?' carries':'s carry'} a figure but ${R.outside.length===1?'is':'are'} <strong>not on your September sheet</strong>, so ${R.outside.length===1?'it was':'they were'} left exactly as ${R.outside.length===1?'it is':'they are'} —
      that is the whole difference between this page and your Excel total:
      ${R.outside.slice(0,12).map(o=>`${esc(o.b)} <span class="muted">(${o.o!==''?'op '+esc(String(o.o)):''}${o.o!==''&&o.c!==''?' · ':''}${o.c!==''?'cl '+esc(String(o.c)):''})</span>`).join(' · ')}${R.outside.length>12?` … and ${fmt(R.outside.length-12)} more`:''}</div>`:''}
    <div class="table-wrap" style="max-height:330px">
      <table class="tbl"><thead><tr><th>#</th><th>Item</th><th>Category</th><th class="num">Opening</th><th class="num">Closing</th></tr></thead><tbody>
      ${rows.map((r,i)=>`<tr><td class="num muted">${i+1}</td><td>${esc(r.b)}</td><td class="muted">${esc(r.c||'')}</td>
         ${arrow(r.wasO, r.nowO, r.dO)}${arrow(r.wasC, r.nowC, r.dC)}</tr>`).join('')
       || `<tr><td colspan="5" class="center muted" style="padding:14px">Nothing had to change — every figure already matched your sheet.</td></tr>`}
      </tbody></table></div>
    ${(R.lrN)?`<div class="h" style="margin-top:12px">🏬 <strong>Liquor Room</strong> — ${fmt(R.lrN)} item${R.lrN===1?'':'s'} of your sheet gone through:
      <strong class="gold">${fmt(R.lrSet)}</strong> opening${R.lrSet===1?'':'s'} put in, <strong>${fmt(R.lrClr)}</strong> cleared where your sheet is blank,
      <strong>${fmt(R.lrSame)}</strong> already right. <span class="muted">Σ Opening <strong>${esc(String(R.sumLr))}</strong> bottles — your sheet's own total row.
      Received · Issued · Closing stay this page's own figures over every date.</span></div>
    ${(R.lrOutside&&R.lrOutside.length)?`<div class="w">⚠ ${fmt(R.lrOutside.length)} item${R.lrOutside.length===1?' carries':'s carry'} a Liquor Room opening but ${R.lrOutside.length===1?'is':'are'} <strong>not on your sheet</strong>, so ${R.lrOutside.length===1?'it was':'they were'} left exactly as ${R.lrOutside.length===1?'it is':'they are'}:
      ${R.lrOutside.slice(0,12).map(o=>`${esc(o.b)} <span class="muted">(${esc(String(o.o))})</span>`).join(' · ')}${R.lrOutside.length>12?` … and ${fmt(R.lrOutside.length-12)} more`:''}</div>`:''}
    <div class="table-wrap" style="max-height:230px"><table class="tbl"><thead><tr><th>#</th><th>Item</th><th class="num">Opening bottles</th></tr></thead><tbody>
      ${(R.lrRows||[]).map((r,i)=>`<tr><td class="num muted">${i+1}</td><td>${esc(r.b)}</td>${arrow(r.wasO, r.nowO, true)}</tr>`).join('')
       || `<tr><td colspan="3" class="center muted" style="padding:12px">Every Liquor Room opening already matched your sheet.</td></tr>`}
    </tbody></table></div>`:''}
    <div class="muted" style="font-size:10.5px;margin-top:6px">Receipt is not read from the Excel — on this page it is always what the Bar Stock Issue holds for the period.</div>
  </div>`;
  const back=(function(){ try{ return !!JSON.parse(localStorage.getItem(CO_PREFIX+'invbak')||'null'); }catch(e){ return false; } })();
  modal('📋 Opening &amp; Closing — matched to your September sheet', body,
    `${back?'<button class="btn" onclick="invFixRestore()" title="Put every opening and closing back to what it was before this match">↩ Put the old figures back</button>':''}
     <button class="btn btn-gold" onclick="closeModal()">Close</button>`);
  const ms=document.querySelectorAll('.modal-back'); const m=ms.length&&ms[ms.length-1].querySelector('.modal'); if(m) m.classList.add('xwide');
}
function invFixRestore(){
  let B=null; try{ B=JSON.parse(localStorage.getItem(CO_PREFIX+'invbak')||'null'); }catch(e){}
  if(!B||!B.inv){ toast('Nothing to put back','No earlier copy was kept on this device','err'); return; }
  confirmAsk('Put every opening and closing back to what it was before the sheet was matched?<br><span class="muted" style="font-size:11.5px">The figures from your Excel go away again.</span>', ()=>{
    invData=B.inv;
    try{ localStorage.setItem(CO_PREFIX+'inv', JSON.stringify(invData)); cloudMark('inv'); }catch(e){}
    try{ localStorage.removeItem(CO_PREFIX+'invfix'); }catch(e){}
    try{ invalidateCalcCache(); }catch(e){}
    closeModal(); route();
    toast('Put back','The openings and closings are as they were before the match','ok');
  });
}
/* When to run them. A device that was away (the PC closed overnight) would otherwise migrate its STALE copy at
   load, mark rawdata2/inv/bevmap dirty, and its next merge push would lay that stale copy over what the other
   side typed since (non-list keys: the pushing side wins). So on a cloud-connected, clean device the run waits
   for the first cloud check — nothing newer, or the auto-pull has brought the newest copy in (in place, via
   cloudRefreshState) — and only then migrates. A device with no cloud, or one already holding unpushed work,
   runs at once. Safety net: 90 s (offline, or the check never answers). */
var _rawCatchPending=false;
function _rawCatchDue(){ try{ const S=_rawSeedV(); if(S && localStorage.getItem(CO_PREFIX+'rawv')!==String(S.v)) return true;
  const P=_invSeedPlan(); if(P && localStorage.getItem(CO_PREFIX+'invv')!==String(P.v)) return true;
  if(catTidyDue()) return true; }catch(e){} return false; }
function _rawCatchRun(){
  if(!_rawCatchPending) return; _rawCatchPending=false;
  let R=null, I=null, C=null; try{ R=rawSeedCatchUp(); }catch(e){} try{ I=invSeedCatchUp(); }catch(e){}
  try{ C=catTidyAuto(); }catch(e){}                        // last: it reads the names the two above have just put in
  const rawDid=R&&!R.fresh&&(R.added||R.renamed.length||R.removed.length);
  const invDid=I&&(I.bar||I.lr||I.brandsAdded.length||(I.rep&&I.rep.rows.length));
  if(!rawDid && !invDid && !C) return;
  const n=(c,w)=>c+' '+w+(c===1?'':'s');
  const say=()=>{ try{ _cloudNeedRender=true; cloudRenderIfQuiet(false); }catch(e){}
    try{ if(C){ toast('Category names tidied', n(C.nCat,'brand')+' re-filed · '+n(C.nGrp,'Item Master row')+' regrouped — one set of names on every page now', 'ok');
      if(!invDid) setTimeout(()=>{ try{ catTidyReport(C); }catch(e){} }, 900); } }catch(e){}
    try{ if(rawDid) toast('Item Master updated from your September sheet', n(R.added,'new name')+' · '+n(R.renamed.length,'name')+' renamed to yours · '+n(R.removed.length,'extra name')+' removed'+(R.keptData.length?' · '+n(R.keptData.length,'name')+' with purchases / issues / stock kept for you to decide':'')+' · your groups applied', 'ok'); }catch(e){}
    try{ if(I && I.exact && I.rep){ const R=I.rep;
      toast(R.carry?'Your sheet\u2019s closing is now the opening':'Opening & Closing matched to your September sheet',
        (R.carry ? n(R.setO,'opening')+' carried over · the Closing column is empty for this month\u2019s count'
                 : n(R.setO,'opening')+' · '+n(R.setC,'closing')+' put in · '+n(R.clrO+R.clrC,'figure')+' cleared where your sheet is blank')
        +(R.added.length?' · '+n(R.added.length,'brand')+' added':'')+(R.lrN?' · Liquor Room '+n(R.lrSet,'opening'):'')+' — tap to see every line', 'ok');
      setTimeout(()=>{ try{ invFixModal(); }catch(e){} }, 900); return; } }catch(e){}
    try{ if(invDid){ if(I.bar||I.lr) toast('Opening stock filled from your September sheet', n(I.lr,'Liquor Room opening')+' · '+n(I.bar,'Beverage Control opening')+(I.keptBar+I.keptLr?' · '+n(I.keptBar+I.keptLr,'figure')+' already set — left as they were':'')+(I.brandsAdded.length?' · '+n(I.brandsAdded.length,'brand')+' added to Beverage Control':''), 'ok');
      else toast('Beverage Control now lists every brand of your September sheet', n(I.brandsAdded.length,'brand')+' added (openings already in place)', 'ok'); } }catch(e){} };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=>setTimeout(say, 1200)); else setTimeout(say, 50);
}
(function(){ try{
  if(!_rawCatchDue()) return;
  _rawCatchPending=true;
  if(!cloudOn() || cloudDirty()){ _rawCatchRun(); return; }
  const orig=cloudCheck;                                     // function declaration → rebinding the name is what the 2.5 s call and cloudWatch() pick up
  cloudCheck=async function(){ try{ return await orig.apply(this, arguments); }
    finally{ if(_rawCatchPending && !document.querySelector('.cloudnew[data-kind="new"]')) setTimeout(_rawCatchRun, 300); } };   // a NEWER-DATA banner = not yet brought in → wait for the next check (a sign-in banner must not hold it back — v2.51.0)
  setTimeout(_rawCatchRun, 90000);
}catch(e){} })();
/* the lookup cache follows every save (v2.68.0): bsv() calls invalidateCalcCache() for every key,
   and cloudRefreshState / the in-place editors call it too, so one wrapper covers them all. */
if(typeof invalidateCalcCache==='function'){ const _ic0=invalidateCalcCache;
  window.invalidateCalcCache=function(){ _fiVer++; return _ic0.apply(this,arguments); }; }
