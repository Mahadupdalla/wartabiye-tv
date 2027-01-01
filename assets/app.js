/*! © 2026 Wartabiye TV. All Rights Reserved. This code, design, text and branding are the property of Wartabiye TV; copying, reuse or redistribution without written permission is prohibited. */
/* Wartabiye TV public site. Reads data/lite/, data/story/<id>.json and, as a last resort, data/news.json + data/news-parts/ (articles), data/site.json (settings), data/pages.json (About, policies)
   and data/ads.json (approved adverts) from this GitHub Pages site. No accounts and no tracking of its own; Google AdSense (assets/ads.js) loads only after a publisher ID is saved in /admin/.
   Visitor preferences (language, theme, text size, saved articles) stay in the visitor's own browser (localStorage). */
(function(){
  'use strict';
  var I18N=window.WT_I18N, TAX=window.WT_TAX;
  var CATS=['Siyaasadda','Amniga','Bulshada','Dhaqaalaha','Adduunka','Ciyaaraha'];
  var DAYS=['Axad','Isniin','Talaado','Arbaco','Khamiis','Jimce','Sabti'];
  var MONTHS=['Janaayo','Febraayo','Maarso','Abriil','Maajo','Juun','Luulyo','Ogost','Sebtembar','Oktoobar','Nofembar','Desembar'];
  var $=function(id){return document.getElementById(id)};
  var LANGS={so:{name:'Soomaali',code:'SO',flag:'img/flags/so.svg',dir:'ltr',loc:'so',i:0},en:{name:'English',code:'EN',flag:'img/flags/gb.svg',dir:'ltr',loc:'en-GB',i:1},
    ar:{name:'العربية',code:'AR',flag:'img/flags/sa.png',dir:'rtl',loc:'ar-u-nu-latn',i:2},fr:{name:'Français',code:'FR',flag:'img/flags/fr.svg',dir:'ltr',loc:'fr-FR',i:3},
    nl:{name:'Nederlands',code:'NL',flag:'img/flags/nl.svg',dir:'ltr',loc:'nl-NL',i:4},it:{name:'Italiano',code:'IT',flag:'img/flags/it.svg',dir:'ltr',loc:'it-IT',i:5},
    de:{name:'Deutsch',code:'DE',flag:'img/flags/de.svg',dir:'ltr',loc:'de-DE',i:6},tr:{name:'Türkçe',code:'TR',flag:'img/flags/tr.svg',dir:'ltr',loc:'tr-TR',i:7},
    es:{name:'Español',code:'ES',flag:'img/flags/es.png',dir:'ltr',loc:'es-ES',i:8},
    zh:{name:'中文',code:'中文',flag:'img/flags/cn.svg',dir:'ltr',loc:'zh-CN',i:9},ru:{name:'Русский',code:'RU',flag:'img/flags/ru.svg',dir:'ltr',loc:'ru-RU',i:10}};
  var CATN={en:{Siyaasadda:'Politics',Amniga:'Security',Bulshada:'Society',Dhaqaalaha:'Economy',Adduunka:'World',Ciyaaraha:'Sport',Aragtida:'Opinion',Wararka:'News',Teknolojiyadda:'Technology'},
    ar:{Siyaasadda:'السياسة',Amniga:'الأمن',Bulshada:'المجتمع',Dhaqaalaha:'الاقتصاد',Adduunka:'العالم',Ciyaaraha:'الرياضة',Aragtida:'رأي',Wararka:'الأخبار',Teknolojiyadda:'التكنولوجيا'},
    fr:{Siyaasadda:'Politique',Amniga:'Sécurité',Bulshada:'Société',Dhaqaalaha:'Économie',Adduunka:'Monde',Ciyaaraha:'Sport',Aragtida:'Opinion',Wararka:'Actualités',Teknolojiyadda:'Technologie'},
    nl:{Siyaasadda:'Politiek',Amniga:'Veiligheid',Bulshada:'Samenleving',Dhaqaalaha:'Economie',Adduunka:'Wereld',Ciyaaraha:'Sport',Aragtida:'Opinie',Wararka:'Nieuws',Teknolojiyadda:'Technologie'},
    it:{Siyaasadda:'Politica',Amniga:'Sicurezza',Bulshada:'Società',Dhaqaalaha:'Economia',Adduunka:'Mondo',Ciyaaraha:'Sport',Aragtida:'Opinione',Wararka:'Notizie',Teknolojiyadda:'Tecnologia'},
    de:{Siyaasadda:'Politik',Amniga:'Sicherheit',Bulshada:'Gesellschaft',Dhaqaalaha:'Wirtschaft',Adduunka:'Welt',Ciyaaraha:'Sport',Aragtida:'Meinung',Wararka:'Nachrichten',Teknolojiyadda:'Technologie'},
    tr:{Siyaasadda:'Siyaset',Amniga:'Güvenlik',Bulshada:'Toplum',Dhaqaalaha:'Ekonomi',Adduunka:'Dünya',Ciyaaraha:'Spor',Aragtida:'Görüş',Wararka:'Haberler',Teknolojiyadda:'Teknoloji'},
    es:{Siyaasadda:'Política',Amniga:'Seguridad',Bulshada:'Sociedad',Dhaqaalaha:'Economía',Adduunka:'Mundo',Ciyaaraha:'Deportes',Aragtida:'Opinión',Wararka:'Noticias',Teknolojiyadda:'Tecnología'},
    zh:{'Siyaasadda': '政治', 'Amniga': '安全', 'Bulshada': '社会', 'Dhaqaalaha': '经济', 'Adduunka': '国际', 'Ciyaaraha': '体育', 'Aragtida': '观点', 'Wararka': '新闻', 'Teknolojiyadda': '科技'},
    ru:{'Siyaasadda': 'Политика', 'Amniga': 'Безопасность', 'Bulshada': 'Общество', 'Dhaqaalaha': 'Экономика', 'Adduunka': 'Мир', 'Ciyaaraha': 'Спорт', 'Aragtida': 'Мнение', 'Wararka': 'Новости', 'Teknolojiyadda': 'Технологии'}};
  var LS={lang:'wartabiye-lang',theme:'wartabiye-theme',fs:'wartabiye-fs',saved:'wartabiye-saved',sent:'wartabiye-sent'};
  function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  var PARAMS=new URLSearchParams(location.search);
  // The reader's own choice (saved when they pick a language) always wins, on every page and after every refresh (owner's
  // report of 17 Nov 2026: on a translated page such as en/war/<id>.html the page's language used to override it, so a
  // refresh "changed the language by itself"). Order: ?lang= in the link, the saved choice, the page's language, English.
  var L=(function(){var u=PARAMS.get('lang');if(LANGS[u])return u;var s=lsGet(LS.lang);if(LANGS[s])return s;if(LANGS[window.WARTABIYE_LANG])return window.WARTABIYE_LANG;return /bot|crawl|spider|slurp|google|facebookexternalhit|preview|lighthouse/i.test(navigator.userAgent||'')?'so':'en'})();
  // a link with ?lang= (and a first visit that lands on a translated page) also becomes the saved choice, so the next page
  // and every refresh stay in that language instead of falling back to Somali.
  // Owner's request of 18 Dec 2026: a new visitor with no saved choice starts in English; they can switch from the menu
  // (search-engine and link-preview bots still get the page's own language, so Somali pages stay Somali for them)
  if(LANGS[PARAMS.get('lang')]||(!LANGS[lsGet(LS.lang)]&&L!=='so'))lsSet(LS.lang,L);
  function tr(k){var D=I18N[L]||I18N.so;return D[k]!=null&&D[k]!==''?D[k]:I18N.so[k]}
  // (1 Jan 2027, faster pages on phones) the page loads the interface words of the reader's language only
  // (assets/min/i18n-<l>.min.js, tools/build_i18n_split.js); a reader who switches language gets that file first.
  // WT_I18N_SRC is set by the small loader script of the page; without it every language is already on the page.
  var uiP={};
  function needUI(l){if(I18N[l]||!window.WT_I18N_SRC)return Promise.resolve();if(uiP[l])return uiP[l];
    return uiP[l]=new Promise(function(ok,no){var sc=document.createElement('script');sc.src=String(window.WT_I18N_SRC).replace('{l}',l);
      sc.onload=function(){if(I18N[l])ok();else{delete uiP[l];no(new Error('i18n '+l))}};sc.onerror=function(){delete uiP[l];no(new Error('i18n '+l))};
      document.head.appendChild(sc)})}
  function trf(k,o){return String(tr(k)).replace(/\{(\w+)\}/g,function(_,x){return o[x]!=null?o[x]:''})}
  function taxName(kind,key){var t=TAX[kind]&&TAX[kind][key];return t?(t[LANGS[L].i]||t[0]):key}
  function catName(k){if(L==='so'||!k)return k;var o=SITE&&SITE[L];if(o&&Array.isArray(o.categories)){var m=o.categories.find(function(c){return c&&c.so===k&&c.name});if(m)return m.name}return CATN[L]&&CATN[L][k]||k}
  // Chinese and Russian (owner, 20 Dec 2026: "the article disappears, only the photo stays"): an article page that has no
  // translation in these two newer languages yet shows its English text with a short note, instead of only the photo
  var FB_LANGS={zh:1,ru:1},FBK=null;
  function trOf(it){var x=L!=='so'&&it&&it[L];if(x&&typeof x==='object'&&typeof x.title==='string'&&x.title.trim())return x;return FBK&&it&&FBK.it===it?FBK.t:null}
  function F(it,f){var x=trOf(it);if(x)return typeof x[f]==='string'?x[f]:'';return typeof it[f]==='string'?it[f]:''}
  function isSo(it){return L!=='so'&&!trOf(it)}
  function soAttr(e,on){if(on){e.lang='so';e.dir='ltr'}else{e.removeAttribute('lang');e.removeAttribute('dir')}return e}
  // article text: **bold** becomes <strong>, everything else stays plain text (never HTML)
  function rich(e,t){String(t).split(/\*\*(.+?)\*\*/).forEach(function(x,i){if(!x)return;if(i%2){var b=document.createElement('strong');b.textContent=x;e.append(b)}else e.append(x)});return e}
  function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
  function tEl(tag,cls,it,f){return soAttr(el(tag,cls,F(it,f)),isSo(it))}
  function soBadge(it){return isSo(it)?el('span','olang',tr('somaliOnly')):null}
  function svg(path,cls){var s='<svg viewBox="0 0 24 24" aria-hidden="true"'+(cls?' class="'+cls+'"':'')+'><path d="'+path+'"/></svg>';return s}
  function safeUrl(u){return typeof u==='string'&&/^https?:\/\//.test(u)?u:null}
  function safeLink(u){u=String(u||'');return /^(#|https?:\/\/|mailto:|tel:)/.test(u)||/^(war\/[\w-]+\.html|(qayb\/)?[\w-]+\/)$/.test(u)?u:'#hoyga'}
  function imgUrl(u){if(typeof u!=='string'||!u)return null;u=u.replace(/^\//,'');if(/^(img\/|https:\/\/)/.test(u))return u;return null}
  function slug(c){return String(c||'').toLowerCase()}
  // Every link is a real address (war/<id>.html, soomaaliya/, qayb/siyaasadda/ …) that search engines can follow; the click
  // handler below (realNav) keeps the fast in-page navigation for visitors by turning a click into the matching #route.
  // topic pages (wararka/<topic>/, wararka/, wararka-maanta/) and the "Mowduucyada" links of an article page, written by
  // tools/build_pages.py for Somali Google searches: kept when the app draws the page again; data-tn = the text in every language
  var PRE_TOPICS=(function(){var t=document.querySelector('#story .topics');return t?t.cloneNode(true):null})();
  var PRE_TOPICPAGE=window.WARTABIYE_ROUTE==='mowduuc'&&document.getElementById('pageView')?document.getElementById('pageView').innerHTML:'';
  function tnText(e){var j;try{j=JSON.parse(e.getAttribute('data-tn'))}catch(x){return}var t=j[L]||(L!=='so'&&j.en)||j.so;if(!t)return;
    var n=e.firstChild;if(n&&n.nodeType===3)n.nodeValue=t;else e.prepend(t);soAttr(e,L!=='so'&&!j[L]&&!j.en)}
  var TOPIC_LABEL={so:'Mowduucyada',en:'Topics',ar:'المواضيع',fr:'Sujets',nl:'Onderwerpen',it:'Argomenti',de:'Themen',tr:'Konular',es:'Temas'};
  function topicsNav(){if(!PRE_TOPICS)return null;var t=PRE_TOPICS.cloneNode(true);var b=t.querySelector('b');if(b)b.textContent=TOPIC_LABEL[L]||TOPIC_LABEL.en;
    t.setAttribute('aria-label',TOPIC_LABEL[L]||TOPIC_LABEL.en);t.querySelectorAll('[data-tn]').forEach(tnText);return t}
  // the photo labels of a prerendered (Somali) topic page, in the reader's language (29 Dec 2026)
  function illusLang(V){var so=(window.WT_I18N||{}).so||{};V.querySelectorAll('span.illus').forEach(function(sp){if(!sp.dataset.so)sp.dataset.so=sp.textContent;var o=sp.dataset.so;
    if(L==='so'){sp.textContent=o;return}if(o===so.illus)sp.textContent=tr('illus');else if(o===so.aiIllus)sp.textContent=tr('aiIllus');
    else if(so.catGraphic&&o.indexOf(so.catGraphic)===0){var c=o.split(' · ')[1]||'';sp.textContent=tr('catGraphic')+(c?' · '+catName(c):'')}})}
  function topicLang(){var V=$('pageView');if(!V.querySelector('.topicpage')&&PRE_TOPICPAGE)V.innerHTML=PRE_TOPICPAGE;
    V.querySelectorAll('[data-tn]').forEach(tnText);illusLang(V);var hp=V.querySelector('.hubhead p');if(hp)hp.hidden=L!=='so';
    if(!loaded)return;var by={};ALL.forEach(function(x){by[x._id]=x});
    V.querySelectorAll('a[href^="war/"]').forEach(function(a){var m=/^war\/([\w-]+)\.html$/.exec(a.getAttribute('href')||'');var it=m&&by[m[1]];
      var box=a.classList.contains('card')?a:a.parentNode,h=a.classList.contains('card')?a.querySelector('h3'):a,p=a.classList.contains('card')?a.querySelector('.cb>p'):null;
      if(!h)return;if(!h.dataset.so){h.dataset.so=h.textContent;if(p)p.dataset.so=p.textContent}
      if(L==='so'||!it){h.textContent=h.dataset.so;if(p)p.textContent=p.dataset.so;box.hidden=false;return}
      var x=trOf(it);if(x){h.textContent=x.title;if(p)p.textContent=x.summary||'';box.hidden=false}else box.hidden=true});
    V.querySelectorAll('.secblock').forEach(function(sb){var l=sb.querySelectorAll('a[href^="war/"]');if(!l.length)return;
      sb.hidden=[].every.call(l,function(a){return (a.classList.contains('card')?a:a.parentNode).hidden})})}
  var ROUTES=['soomaaliya','bariga-afrika','caalamka','ciyaaraha','wararka-tooska','muuqaal','toos','ciyaaraha-toos','xayeysiimaha','nala-shaqee','xiriir','nagu-saabsan','anshaxa','saxitaannada','asturnaanta','siyaasadda-xayeysiiska','shuruudaha'];
  function R(h){h=String(h||'');if(h==='#hoyga')return './';var m=/^#war-([\w-]+)$/.exec(h);if(m)return 'war/'+m[1]+'.html';m=/^#qayb-([\w-]+)$/.exec(h);if(m)return 'qayb/'+m[1]+'/';if(h.charAt(0)==='#'&&ROUTES.indexOf(h.slice(1))>=0)return h.slice(1)+'/';return h}
  function href(it){return 'war/'+encodeURIComponent(it._id)+'.html'}
  // the link that is shared: the article in the language the reader is reading it in (<lang>/war/<id>.html), so the
  // person who gets it on WhatsApp reads the same language (owner's report, 30 Dec 2026); Somali: war/<id>.html
  function articleUrl(it){try{return new URL((L!=='so'&&trOf(it)?L+'/':'')+'war/'+encodeURIComponent(it._id)+'.html',document.baseURI).href}catch(e){return location.href}}

  // ---------- dates (Mogadishu time) ----------
  function parts(d){
    try{var p={};new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Mogadishu',weekday:'short',day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(d).forEach(function(x){p[x.type]=x.value});
      return {wd:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday),d:+p.day,m:+p.month-1,y:+p.year,t:(p.hour==='24'?'00':p.hour)+':'+p.minute}}
    catch(e){return {wd:d.getDay(),d:d.getDate(),m:d.getMonth(),y:d.getFullYear(),t:''}}
  }
  function ymd(d){var p=parts(d);return p.y+'-'+String(p.m+1).padStart(2,'0')+'-'+String(p.d).padStart(2,'0')}
  function fmt(d,o){try{return new Intl.DateTimeFormat(LANGS[L].loc,Object.assign({timeZone:'Africa/Mogadishu'},o)).format(d)}catch(e){return d.toDateString()}}
  function fullDate(d){if(L!=='so')return fmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'});var p=parts(d);return DAYS[p.wd]+', '+p.d+' '+MONTHS[p.m]+' '+p.y}
  function dayMonthYear(d){if(L!=='so')return fmt(d,{day:'numeric',month:'long',year:'numeric'});var p=parts(d);return p.d+' '+MONTHS[p.m]+' '+p.y}
  function dayMonth(d){if(L!=='so')return fmt(d,{day:'numeric',month:'long'});var p=parts(d);return p.d+' '+MONTHS[p.m]}
  function ago(iso){
    var d=new Date(iso);if(isNaN(d))return '';
    var m=Math.round((Date.now()-d.getTime())/60000);if(m<2)return tr('now');
    var h=Math.round(m/60),dd=Math.round(h/24);
    if(L!=='so'){try{var rf=new Intl.RelativeTimeFormat(LANGS[L].loc,{numeric:'always'});if(m<60)return rf.format(-m,'minute');if(h<24)return rf.format(-h,'hour');if(dd<7)return rf.format(-dd,'day')}catch(e){}return dayMonthYear(d)}
    if(m<60)return m+' daqiiqo kahor';if(h<24)return h+' saac kahor';if(dd<7)return dd+' maalin kahor';return dayMonthYear(d);
  }

  // relative times ("17 min ago") are recalculated every minute from the publisher's time, never frozen at load time
  setInterval(function(){if(document.hidden)return;var e=document.querySelectorAll('[data-ago]');for(var i=0;i<e.length;i++){var t=ago(e[i].getAttribute('data-ago'));if(t&&e[i].textContent!==t)e[i].textContent=t}},60000);

  // ---------- state ----------
  var ALL=[],items=[],HIDDEN=0,SITE=null,PAGES=null,ADS=[],loaded=false,loadError='',query='';
  // data/news-lite.json (lists, cards, ticker: no article texts) loads first so the pages show the news at once;
  // the full data/news.json (every text in every language) loads only when an article is opened in the page
  var FULL=false,fullP=null;
  // Since 17 Nov 2026 the lists come in two small parts (tools/build_news.py): data/lite/so.json (Somali, every page) and
  // data/lite/<lang>.json (one language's titles and summaries, only for a reader of that language, cached by the
  // browser per publication "ver"). An article's full text comes from data/story/<id>.json (a few KB), not data/news.json.
  var SPLIT=false,VER='',LT={},ltP={},storyP={},pendL=null;
  // Faster first page on phones (22 Dec 2026): the page first loads data/lite/top/so.json (and data/lite/top/<lang>.json),
  // only the stories the home, section and article pages show (the last 8 days and the 60 newest of each section), about a
  // sixth of the full list. PART is true while only that part is loaded; CNTS holds the counts of the full list that come
  // with it (categories, sections, total), so menus and notes stay right. The full list (data/lite/so.json) is loaded only
  // when a reader opens search, a category, the archive, a topic or their saved stories (needAll), and then stays.
  var PART=false,ALLD=false,allP=null,LTF={},CNTS={};
  // A reader in another language than the page's own HTML (a refresh after choosing Arabic, for example): the page's
  // Somali stories are hidden (html.wt-wait, set before the first paint by the small script in <head>) until the same
  // stories are shown in the reader's language, so a refresh never shows another language first. The files for that
  // language (and the article) are asked for at once, with the publication "ver" of the reader's last visit (browser cache).
  var PAGE_L=window.WARTABIYE_LANG||'so',EV=lsGet('wartabiye-ver')||'',EARLY={};
  function early(u){return fetch(u+(EV?'?v='+encodeURIComponent(EV):'')).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).catch(function(){return null})}
  // (the small script in <head> may already have asked for it, with the publication's "ver": window.WT_LANGP)
  if(L!=='so')EARLY[L]=window.WT_LANGP&&WT_LANGP.l===L?WT_LANGP.p.catch(function(){return null}):early('data/lite/top/'+L+'.json');
  if(window.WARTABIYE_STORY&&L!==PAGE_L){if(window.WT_STORYP)EARLY.story=WT_STORYP.catch(function(){return null});else if(EV)EARLY.story=early('data/story/'+encodeURIComponent(window.WARTABIYE_STORY)+'.json')}
  function unwait(){document.documentElement.classList.remove('wt-wait')}
  // (7 Dec 2026, readers on phones: "the news gets mixed"): on a slow connection the stories used to be shown after 15 s
  // in the page's own language (Somali) under menus already in the reader's language. They now stay hidden (spinner)
  // until they are shown in the reader's language; the 60 s timer is only a safety net if the page cannot finish loading.
  function wait(){document.documentElement.classList.add('wt-wait')}
  if(L===PAGE_L)unwait();else setTimeout(unwait,60000);
  // which hub an article belongs to: explicit "section" or derived from the category (old articles have no section)
  // In a language other than Somali, only articles that have a real translation in that language are listed.
  // Untranslated articles are never mixed into the lists in Somali; a notice says how many are waiting and offers to switch.
  function syncItems(){items=L==='so'?ALL.slice():ALL.filter(function(x){return trOf(x)||x._preview});HIDDEN=ALL.length-items.length;
    if(PART&&L!=='so'&&CNTS.so&&CNTS[L])HIDDEN=Math.max(0,CNTS.so.n-CNTS[L].n)}
  // counts of the full list while only its newest part is loaded (data/lite/top/*.json), else counted from the stories
  function fullCnt(){return PART&&CNTS[L]?CNTS[L]:null}
  function catCount(k){var c=fullCnt();return c?(c.cnt&&c.cnt[k])||0:items.filter(function(x){return x.category===k}).length}
  function trGap(){if(L==='so'||!HIDDEN||!loaded)return null;var d=el('div','trgap');d.setAttribute('role','note');
    d.append(el('span',null,trf('trHidden',{n:HIDDEN})));var b=el('button',null,tr('readSo'));b.type='button';b.lang='so';b.addEventListener('click',function(){setLang('so')});d.append(b);return d}
  function section(it){if(it.section==='sports'||it.section==='world'||it.section==='somalia')return it.section;if(it.category==='Ciyaaraha')return 'sports';if(it.category==='Adduunka')return 'world';return 'somalia'}
  // owner's rule (29 Nov 2026): sports stories never appear on the homepage (headlines, lists, blocks, ticker, trending,
  // sidebars, footer, LIVE News teaser); they are only on the Sports page (#ciyaaraha), its category page and in search.
  function noSport(list){return list.filter(function(x){return section(x)!=='sports'})}
  function tags(it){return Array.isArray(it.tags)?it.tags:(typeof it.tags==='string'&&it.tags?[it.tags]:[])}
  // ---------- one mixed homepage feed (owner's decision, 8 November 2026) ----------
  // Somalia, East Africa, Africa, Europe, Asia, the Americas, the Middle East, business, technology and sport in ONE feed,
  // ranked by importance and freshness and never grouped by continent or section. Rank = hours since publication, minus a
  // bonus for a breaking or important story; a story without a verified time ranks a little lower.
  // A light mixing pass then avoids more than two stories in a row from the same section (regional / world / sports),
  // looking at most 3 places ahead, so freshness stays the main order.
  // The bonus fades over the first 12 hours (full when new, none at 12 h), so a morning breaking story no longer outranks
  // the evening's fresh news for the rest of the day (owner's report, 19 Nov 2026: "all is old news").
  function rankScore(it,now){var t=new Date(it.publishedAt).getTime();var h=isNaN(t)?1e4:Math.max(0,(now-t)/36e5);
    var fade=Math.max(0,1-h/12);if(isBreaking(it))h-=6*fade;if(it.important)h-=3*fade;if(it.timeVerified===false)h+=2;return h}
  // "War Degdeg ah" pinned on top (owner's decision, 13 Dec 2026): a breaking story stays FIRST on the home feed for its first
  // 3 hours (newest breaking first); after that it returns to the fading bonus above, so old breaking news never blocks fresh news.
  var PIN_BREAK_MS=3*3600e3;
  function pinBreak(it,now){if(!isBreaking(it))return false;var t=new Date(it.publishedAt).getTime();return now-t<PIN_BREAK_MS}
  // a story the owner pinned ("pinned": true in data/news/<id>.json, 15 Dec 2026) stays FIRST on the home feed and in the top
  // tile until the owner removes the pin; it never expires on its own
  function isPinned(it){return !!(it&&it.pinned===true&&!it.sponsored)}
  // War toos ah: a live page (tools/live_blog.py) is FIRST on the home feed while it is live (newest update first); it
  // drops back to the normal ranking when the editor ends it or after 24 hours without an update
  function mixFeed(list){var lv=list.filter(isLive).sort(function(a,b){return liveAt(b)-liveAt(a)});
    if(lv.length)return lv.concat(mixFeedP(list.filter(function(x){return !isLive(x)})));return mixFeedP(list)}
  function mixFeedP(list){var pp=list.filter(isPinned).sort(function(a,b){return new Date(b.publishedAt)-new Date(a.publishedAt)});
    if(pp.length)return pp.concat(mixFeed1(list.filter(function(x){return !isPinned(x)})));return mixFeed1(list)}
  function mixFeed1(list){var now=Date.now();var pin=list.filter(function(x){return pinBreak(x,now)}).sort(function(a,b){return new Date(b.publishedAt)-new Date(a.publishedAt)});
    if(pin.length)return pin.concat(mixFeed0(list.filter(function(x){return !pinBreak(x,now)})));return mixFeed0(list)}
  function mixFeed0(list){var now=Date.now();var q=list.map(function(x,i){return {x:x,s:rankScore(x,now),i:i}}).sort(function(a,b){return a.s-b.s||a.i-b.i}).map(function(o){return o.x});
    var out=[];while(q.length){var k=0,n=out.length;if(n>=2&&section(out[n-1])===section(out[n-2])){var s0=section(out[n-1]);for(var i=1;i<q.length&&i<4;i++){if(section(q[i])!==s0){k=section(q[0])===s0?i:0;break}}}
      out.push(q.splice(k,1)[0])}return out}
  var BREAK_MS=12*3600e3;
  // an editor's homepage pick (data/site.json "featured", "war ugu sarreeya") stays on top for 6 hours after the story was published,
  // then the story returns to the normal ranking so newer news can reach the top tiles (picks never expired before: 19 Nov 2026)
  var PICK_MS=6*3600e3;
  function pickLive(it){if(!it)return false;var t=new Date(it.publishedAt).getTime();return !isNaN(t)&&Date.now()-t<PICK_MS}
  function isBreaking(it){if(!it.breaking)return false;var d=new Date(it.publishedAt);return !isNaN(d)&&Date.now()-d.getTime()<BREAK_MS}
  // ---------- War toos ah: live updates page for big events (tools/live_blog.py, owner's request 22 Dec 2026) ----------
  // "live" in the article: {active, startedAt, lastAt, endedAt, updates:[{id, at, title, text, image, imageAlt, imageCredit, <lang>:{title, text}}]}
  // (the lists carry only {active, startedAt, lastAt, n}). LIVE = active and updated in the last 24 hours.
  var LIVE_STALE=24*3600e3,LIVE_POLL=+window.WT_LIVE_POLL||60e3;
  function liveAt(it){var v=it&&it.live;var t=new Date(v&&(v.lastAt||v.startedAt)||it&&it.publishedAt).getTime();return isNaN(t)?0:t}
  function isLive(it){var v=it&&it.live;if(!v||typeof v!=='object'||v.active===false||it.sponsored)return false;var t=liveAt(it);return !!t&&Date.now()-t<LIVE_STALE}
  function liveTag(){return el('span','cat red lvtag',tr('liveBadge'))}
  function luTxt(u,f){if(L==='so')return typeof u[f]==='string'?u[f].trim():'';var t=u[L];if(t&&typeof t==='object'&&typeof t.text==='string'&&t.text.trim())return typeof t[f]==='string'?t[f].trim():'';return null}
  function liveBlock(it,fresh){var v=it&&it.live;if(!v||typeof v!=='object'||!Array.isArray(v.updates))return null;
    var on=isLive(it),s=el('section','liveblog'+(on?' on':''));s.setAttribute('data-live-id',it._id||it.id);s.setAttribute('aria-label',tr('liveTitle'));
    var hd=el('div','lbhead');if(on)hd.append(liveTag());hd.append(el('h2',null,tr('liveTitle')));s.append(hd,el('p','lbnote',on?tr('liveAuto'):tr('liveEnded')));
    var ups=v.updates.filter(function(u){return u&&u.id&&luTxt(u,'text')}),miss=v.updates.length-ups.length;
    if(ups.length){var lt=el('p','lblast');lt.setAttribute('aria-live','polite');var d0=new Date(ups[0].at);lt.textContent=trf('liveLast',{t:eat(d0)+' (EAT) · '+ago(ups[0].at)});s.append(lt)}
    if(L!=='so'&&miss>0&&tr('liveNotTr'))s.append(el('p','trnote',trf('liveNotTr',{n:miss})));
    if(!ups.length){s.append(el('p','empty',tr('liveNone')));return s}
    var ol=el('ol','lntl lbl');
    ups.forEach(function(u){var nw=!!(fresh&&fresh[u.id]);var li=el('li','lnitem lbu brk'+(nw?' new':''));li.id=u.id;var d=new Date(u.at);
      var t=el('time');t.dateTime=u.at;t.append(el('b',null,isNaN(d)?'--:--':eat(d)),el('span',null,ago(u.at)));
      var tx=el('div','lntx');if(nw){var tg=el('p','lntags');tg.append(el('span','lnnew',tr('lnNew')));tx.append(tg)}
      var ti=luTxt(u,'title');if(ti)tx.append(el('h3',null,ti));
      String(luTxt(u,'text')).split(/\n+/).forEach(function(p){p=p.trim();if(p)tx.append(rich(el('p','lubody'),p))});
      var iu=imgUrl(u.image);if(iu){var fg=el('figure','lbimg');var im=el('img');im.src=imgUrl(u.thumb)&&innerWidth<=640?imgUrl(u.thumb):iu;im.loading='lazy';im.decoding='async';
        var ia=L!=='so'&&u[L]&&typeof u[L].imageAlt==='string'?u[L].imageAlt:'';im.alt=ia||(L==='so'?u.imageAlt:'')||ti||'';fg.append(im);if(u.imageCredit)fg.append(el('figcaption',null,tr('photo')+': '+u.imageCredit));tx.append(fg)}
      li.append(t,tx);ol.append(li)});
    s.append(ol);return s}
  // the open live page asks for its own small file (data/story/<id>.json) every minute and puts new updates on top,
  // without reloading the page or moving the reader; it stops when the reader leaves the page or the coverage ends
  var LW={id:null,t:0};
  function liveWatch(it){clearTimeout(LW.t);LW.id=null;if(!it||!isLive(it)||it._preview)return;LW.id=it._id;LW.t=setTimeout(livePoll,LIVE_POLL)}
  function livePoll(){var id=LW.id;if(!id)return;var sel='.liveblog[data-live-id="'+id.replace(/"/g,'')+'"]';if(!$('story').querySelector(sel)){LW.id=null;return}
    if(document.hidden){LW.t=setTimeout(livePoll,LIVE_POLL);return}
    getJSON('data/story/'+encodeURIComponent(id)+'.json').then(function(o){if(LW.id!==id||!o||!o.live||typeof o.title!=='string')return;
      var cur=$('story').querySelector(sel);if(!cur)return;var had={};[].forEach.call(cur.querySelectorAll('li.lbu'),function(x){had[x.id]=1});
      var fresh={},n=0;(o.live.updates||[]).forEach(function(u){if(u&&u.id&&!had[u.id]&&luTxt(u,'text')){fresh[u.id]=1;n++}});
      o=Object.assign({},o);o._id=o._id||o.id;ALL=ALL.map(function(x){return x._id===id?o:x});syncItems();
      var nb=liveBlock(o,fresh);if(nb)cur.replaceWith(nb);if(!isLive(o))LW.id=null})
      .catch(function(){}).then(function(){if(LW.id===id){clearTimeout(LW.t);LW.t=setTimeout(livePoll,LIVE_POLL)}})}
  // partner content (21 Dec 2026): sponsorKind "notice" = OGEYSIIS, "partner" = ISKAASHI, otherwise XAYEYSIIS
  function sponLabel(it){return it.sponsorKind==='notice'?tr('noticeLabel'):it.sponsorKind==='partner'?tr('partnerLabel'):tr('sponsored')}
  function catTag(it){if(it.sponsored)return el('span','cat spon',sponLabel(it));if(isLive(it))return liveTag();if(isBreaking(it))return el('span','cat red',tr('breaking'));
    var s=section(it);if(s==='sports'||s==='world')return el('span','cat',tr(s));
    return it.category?el('span','cat',catName(it.category)):null}
  function whenText(it){var d=new Date(it.publishedAt);if(isNaN(d))return tr('timeUnknown');if(it.timeVerified===false)return dayMonth(d)+' · '+tr('timeUnverified');return ago(it.publishedAt)}
  // Cards, lists and articles never show another media outlet's name, logo or link (owner's rule of 23 Nov 2026, which
  // replaces the source note of 19 Nov): every article is published under the WARTABIYE TV identity only. The outlets a
  // story was researched from stay in the article file and in /admin/; "credit" (tools/attribution.py, data/news.json)
  // carries only the type, and a name only for an official statement by an institution that is not a media outlet.
  // article byline on EVERY article: "Warkaan waxaa daabacay Wartabiye TV", the brand name in bold and linked to the About page
  // (nagu-saabsan: who we are, editorial standards, corrections, contact), the author page of NewsArticle in tools/build_pages.py.
  function ownStory(it){return !!(it&&it.by==='admin'&&(!it.source||it.source==='Wartabiye TV'))}
  function byLine(it){var t=tr('wroteBy'),k=t.indexOf('Wartabiye TV'),b=el('span','by');
    if(k<0)b.append(t);else{if(k)b.append(t.slice(0,k));var ba=el('a');ba.href='nagu-saabsan/';ba.rel='author';ba.append(el('b',null,'Wartabiye TV'));b.append(ba);if(k+12<t.length)b.append(t.slice(k+12))}return b}
  // editorial footer of every article (same as tools/build_pages.py ed_footer): WARBIXINTA / TAARIIKHDA / QAYBTA, plus
  // "Xogtan waxaa xaqiijiyay tifaftirka Wartabiye TV." only when the owner marked the story verified, and the issuing
  // institution of an official statement. Never an outlet.
  var OUTLET_RX=/\b(?:online|news|media|tv|radio|post|times|press|agency|network|daily|herald|journal|gazette|fm|channel|broadcasting|sports?|bbc|cnn|reuters|afp|associated press|al jazeera|dw|france 24|euronews|sonna)\b/i;
  function edFooter(it){
    var c=it.credit&&typeof it.credit==='object'?it.credit:{type:ownStory(it)?'original':'rewritten',sources:[]};
    var srcs=c.type==='official'?(Array.isArray(c.sources)?c.sources:[]).filter(function(x){return x&&typeof x.name==='string'&&x.name&&!OUTLET_RX.test(x.name)}):[];
    var f=el('aside','edfoot');f.append(el('p','edbrand',tr('edBrand')));var dl=el('dl');
    function row(k,v){var d=el('div');d.append(el('dt',null,k));var dd=el('dd');dd.append(v);d.append(dd);dl.append(d)}
    row(tr('edReport'),'WARTABIYE TV');var d=new Date(it.publishedAt);if(!isNaN(d)){var t=el('time',null,fullDate(d));t.dateTime=it.publishedAt;row(tr('edDate'),t)}
    var s=section(it);row(tr('edSection'),s==='world'&&(!it.category||it.category==='Adduunka')?tr('secWorld'):it.category?catName(it.category):tr('secSomalia'));f.append(dl);
    function put(p,tpl){var k=tpl.indexOf('{src}');if(k<0){p.append(tpl);return}p.append(tpl.slice(0,k));srcs.forEach(function(x,i){if(i)p.append(i===srcs.length-1?' '+tr('andWord')+' ':', ');p.append(x.name)});p.append(tpl.slice(k+5))}
    var key=c.type==='verified'?'noteVerified':c.type==='official'&&srcs.length?'noteOfficial':'';
    if(key){var p=el('p','srcnote');p.append(el('b',null,'WARTABIYE TV'),' — ');put(p,tr(key));f.append(p)}
    return f}
  function meta(it,withSrc){
    var m=el('div','meta');m.append(el('b',null,'Wartabiye TV'));var w=whenText(it);if(w){var ws=el('span','dot',w);if(it.timeVerified!==false&&tms(it))ws.setAttribute('data-ago',it.publishedAt);m.append(ws)}
    return m;
  }

  // ---------- images: real <img> (lazy, small version when available); on error the category placeholder ----------
  var broken={};
  var ICONS={Siyaasadda:'M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z',Amniga:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    Bulshada:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 3 0 6 2 6 5',
    Dhaqaalaha:'M3 20h18M6 17v-4M11 17V9M16 17v-6M4 9l5-4 4 3 7-5',Adduunka:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18',
    Ciyaaraha:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5l4 2.9-1.5 4.6h-5L8 10.4z',_:'M3 7h18v13H3zM8 3l4 4 4-4'};
  var SPORT_IC={football:ICONS.Ciyaaraha,basketball:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3v18M5.6 5.6c3 2.6 3 10.2 0 12.8M18.4 5.6c-3 2.6-3 10.2 0 12.8',
    tennis:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5 5.5c3.5 3.5 3.5 9.5 0 13M19 5.5c-3.5 3.5-3.5 9.5 0 13',formula1:'M3 16h18M5 16l2-5h7l3 5M7 16a2 2 0 1 0 0 .1M17 16a2 2 0 1 0 0 .1M14 11l2-3h3',
    motorsport:'M3 16h18M5 16l2-5h7l3 5M7 16a2 2 0 1 0 0 .1M17 16a2 2 0 1 0 0 .1',boxing:'M7 4h7a4 4 0 0 1 4 4v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2zM8 16v4h8v-4M10 9h5',
    athletics:'M13 4a2 2 0 1 0 0 .1M8 21l3-6 3 2v4M6 12l3-4 4 1 3 3 3-1',cricket:'M4 20l9-9 3 3-9 9zM14 10l5-5M17 18a2 2 0 1 0 0 .1',volleyball:ICONS.Adduunka,rugby:'M5 19C3 13 8 5 19 5c2 6-3 14-14 14zM8 16l8-8M10 10l4 4',
    swimming:'M2 18c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1M7 13l4-4 3 2 4-3M16 6a2 2 0 1 0 0 .1',cycling:'M5 17a3 3 0 1 0 0 .1M19 17a3 3 0 1 0 0 .1M5 17l4-7h6l4 7M12 10l-2-4h-2',
    baseball:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM7 5c1.5 4 1.5 10 0 14M17 5c-1.5 4-1.5 10 0 14',golf:'M8 21V3l8 4-8 4M5 21h10',handball:ICONS.Ciyaaraha,badminton:'M6 18l6-6M12 12l5-8 3 3-8 5zM5 19a1.5 1.5 0 1 0 0 .1',
    olympics:'M5 10a3 3 0 1 0 0 .1M12 10a3 3 0 1 0 0 .1M19 10a3 3 0 1 0 0 .1M8.5 14a3 3 0 1 0 0 .1M15.5 14a3 3 0 1 0 0 .1',esports:'M6 9h12a3 3 0 0 1 3 3v2a3 3 0 0 1-5 2l-1-1H9l-1 1a3 3 0 0 1-5-2v-2a3 3 0 0 1 3-3zM8 11v3M6.5 12.5h3M16 12h.1M18 13h.1',other:'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z'};
  // the credit under an article photo (tools/image_system.py "imageInfo"): "Photo: <source> | Photographer: <name> |
  // License: <licence>", source and licence linked so anyone can check them; the category graphic and AI illustrations say
  // plainly that they are not photos of the event. Older articles without imageInfo use their credit fields.
  function photoCaption(it){
    var fc=el('figcaption'),k=it.imageKind,I=it.imageInfo&&typeof it.imageInfo==='object'?it.imageInfo:null;
    if(k==='category'||k==='story-card'){fc.append(el('b',null,tr('catGraphic')+': '+(catName(it.category)||tr('news'))),' '+tr('catGraphicNote')+' · Wartabiye TV');return fc}
    if(k==='ai-illustration')fc.append(el('b',null,tr('aiIllus')),' '+tr('aiIllusNote')+' ');
    else if(k==='illustrative')fc.append(el('b',null,tr('illus')),tr('illusNote'));
    var src=I&&I.source,who=I&&(I.photographer||I.owner),lic=I?I.license:it.imageLicense,page=safeUrl(I&&I.pageUrl||it.imageSourceUrl);
    if(!I){var cr=typeof it.imageCredit==='string'&&it.imageCredit?it.imageCredit:(it.by==='admin'?'Wartabiye TV':'');var m=cr.split(' / ');if(m.length>1){who=m.slice(0,-1).join(' / ');src=m[m.length-1]}else src=cr}
    if(!src&&!who)return fc;
    function lk(t,u){if(!u)return document.createTextNode(t);var a=el('a',null,t);a.href=u;a.target='_blank';a.rel='noopener';return a}
    fc.append(tr('photo')+': ',lk(src||who,page));
    if(src&&who)fc.append(' | '+tr('photographer')+': '+who);
    if(lic&&typeof lic==='string'){fc.append(' | '+tr('licenseWord')+': ');fc.append(lk(lic,safeUrl(I&&I.licenseUrl)))}
    if(I&&I.modified)fc.append(' | '+tr('logoAdded'));
    return fc}
  // (28 Dec 2026, owner: "logadaan saar warkasta ayadoo yar geeska midig") the small Wartabiye TV logo sits in the top
  // right corner of every news photo (site.css .ph.wm). Not on our own graphics (category, story card, AI), and not on a
  // photo whose file still carries the older stamped logo badge (logoIn, tools/build_news.py), so a photo never has two.
  function wmark(it){var k=it.imageKind;return k!=='category'&&k!=='story-card'&&k!=='ai-illustration'&&!it.logoIn}
  function ph(it,cls,big,sizes){
    var s=el('span','ph s-'+section(it)+(cls?' '+cls:''));var cn=catName(it.category)||tr('news');
    // a heavy photo has a lighter 960px copy ("large", tools/make_thumbs.py): the big pictures use it instead of the original
    var LI=L!=='so'&&it[L]&&imgUrl(it[L].image);var big0=!LI&&!it.imageAnimated&&imgUrl(it.large);var full=LI||big0||imgUrl(it.image),small=LI||(big&&it.imageAnimated)?null:imgUrl(it.thumb);var iu=big?full:(small||full);var has=false;
    if(iu&&!broken[it._id]){
      var im=document.createElement('img');var hero=cls==='hero';im.loading=hero?'eager':'lazy';im.decoding='async';if(hero)im.setAttribute('fetchpriority','high');im.alt=F(it,'imageAlt')||F(it,'title');
      // the browser picks the 480px version or the full photo for the size it is shown at, so cards stay sharp on phones
      // (22 Dec 2026) a recent photo also has a 720px copy ("mid"), which a phone picks for a card instead of the original
      var mid=!LI&&!it.imageAnimated&&imgUrl(it.mid);
      if(small&&full&&small!==full){im.srcset=small+' 480w, '+(mid&&mid!==full?mid+' 720w, ':'')+full+(big0?' 960w':' 1200w');im.sizes=sizes||(big?'(max-width:1000px) 100vw, 860px':'(max-width:640px) 92vw, (max-width:1000px) 46vw, 320px')}
      var FOC={top:'50% 15%',bottom:'50% 85%',left:'20% 50%',right:'80% 50%'};if(FOC[it.imageFocus])im.style.objectPosition=FOC[it.imageFocus];
      im.addEventListener('error',function(){im.remove();s.classList.add('none');var ill=s.querySelector('.illus');if(ill)ill.remove();s.querySelector('.phc').hidden=false;s.append(el('span','illus phtag',tr('phTag')));if(!broken[it._id]){broken[it._id]=1}});
      im.src=iu;s.append(im);has=true;if(wmark(it))s.classList.add('wm');if(it.imageKind==='illustrative')s.append(el('span','illus',tr('illus')));
      else if(it.imageKind==='category'||it.imageKind==='story-card'){s.classList.add('catg');s.append(el('span','illus',tr('catGraphic')+' · '+cn))}else if(it.imageKind==='ai-illustration')s.append(el('span','illus',tr('aiIllus')));
    }else if(it.result&&it.result.home&&it.result.away&&it.result.score){
      // automatic match-result report: the result card (both crests and the final score) is its picture
      var R=it.result;s.classList.add('rescard');s.setAttribute('role','img');s.setAttribute('aria-label',F(it,'imageAlt')||F(it,'title'));
      function side(t){var b=el('span','rc-team');var u=typeof t.crest==='string'&&/^https:\/\//.test(t.crest)?t.crest:null;
        if(u){var ci=el('img','rc-crest');ci.src=u;ci.alt='';ci.loading='lazy';ci.referrerPolicy='no-referrer';ci.addEventListener('error',function(){ci.replaceWith(el('span','rc-crest none',String(t.name||'').split(/\s+/).slice(0,2).map(function(w){return w.charAt(0)}).join('').toUpperCase()))});b.append(ci)}
        else b.append(el('span','rc-crest none',String(t.name||'').split(/\s+/).slice(0,2).map(function(w){return w.charAt(0)}).join('').toUpperCase()));
        b.append(el('b',null,t.name||''));return b}
      var mid=el('span','rc-mid');mid.append(el('span','rc-score',R.score.home+' – '+R.score.away),el('span','rc-ft',tr('rcFT')));
      var top=el('span','rc-comp',R.competition||'');var row=el('span','rc-row');row.append(side(R.home),mid,side(R.away));s.append(top,row);has=true
    }else{s.classList.add('none');s.setAttribute('role','img');s.setAttribute('aria-label',cn+': '+tr('phTag'));s.append(el('span','illus phtag',tr('phTag')))}
    var c=el('span','phc');if(has)c.hidden=true;c.setAttribute('aria-hidden','true');
    var icon=section(it)==='sports'&&it.sport&&SPORT_IC[it.sport]||ICONS[it.category]||ICONS._;c.innerHTML=svg(icon);c.append(el('b',null,cn),el('i',null,tr('noImg')));s.append(c);
    return s;
  }

  // ---------- saved articles (this browser only) ----------
  function savedIds(){try{var a=JSON.parse(lsGet(LS.saved)||'[]');return Array.isArray(a)?a.filter(function(x){return typeof x==='string'}):[]}catch(e){return []}}
  function isSaved(id){return savedIds().indexOf(id)>=0}
  function toggleSaved(id){var a=savedIds();var i=a.indexOf(id);if(i>=0)a.splice(i,1);else a.unshift(id);lsSet(LS.saved,JSON.stringify(a.slice(0,200)));updSavedBadge();return i<0}
  function updSavedBadge(){var b=$('savedBadge');if(!b)return;var n=savedIds().filter(function(id){return items.some(function(x){return x._id===id})}).length;b.textContent=n;b.hidden=!n}
  var BM='M6 3h12v18l-6-4-6 4z';
  function bmBtn(it,withLabel){var b=el('button','bm');b.type='button';var on=isSaved(it._id);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',on?tr('savedBtn'):tr('save'));b.title=b.getAttribute('aria-label');b.innerHTML=svg(BM);
    if(withLabel){b.className='';b.append(on?tr('savedBtn'):tr('save'))}
    b.addEventListener('click',function(e){e.preventDefault();var now=toggleSaved(it._id);b.setAttribute('aria-pressed',String(now));b.setAttribute('aria-label',now?tr('savedBtn'):tr('save'));b.title=b.getAttribute('aria-label');if(withLabel)b.lastChild.textContent=now?tr('savedBtn'):tr('save')});return b}

  // ---------- adverts: only approved, active, inside their dates; always labelled ----------
  function adText(a,f){var t=L!=='so'&&a[L]&&typeof a[L][f]==='string'&&a[L][f].trim()?a[L][f]:a[f];return typeof t==='string'?t:''}
  function liveAds(pos){var today=ymd(new Date());return ADS.filter(function(a){return a&&a.active!==false&&Array.isArray(a.positions)&&a.positions.indexOf(pos)>=0&&(!a.start||String(a.start).slice(0,10)<=today)&&(!a.end||String(a.end).slice(0,10)>=today)})}
  function ytId(u){var m=String(u||'').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);return m?m[1]:null}
  var AD_SOUND={},AD_AUDIO=[]; // advert narrations: which advert has its sound on, and the narration players of the page
  function adSlot(pos,cls,pick){
    var list=pick?[pick]:liveAds(pos);if(!list.length)return null;var a=list[Math.floor(Math.random()*list.length)];
    var box=el('aside','adslot '+(cls||''));box.setAttribute('aria-label',tr('adLabel'));box.append(el('span','adtag',tr('adLabel')));
    // (26 Dec 2026) an advert's own video file (img/ads/<name>.mp4, published on this site) plays in the page with the
    // browser's controls, filling its box edge to edge
    var vf=typeof a.videoFile==='string'&&/^img\/ads\/[A-Za-z0-9._-]+\.mp4$/.test(a.videoFile.replace(/^\//,''))?a.videoFile.replace(/^\//,''):null;
    if(vf){var v=el('video','adfile');v.src=vf;v.controls=true;v.playsInline=true;v.setAttribute('playsinline','');
      // (26 Dec 2026, owner's request) it starts by itself, without sound (browsers only allow that muted), and repeats; the speaker button turns the sound on
      v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');v.autoplay=true;v.setAttribute('autoplay','');v.loop=true;v.preload='auto';setTimeout(function(){var pr=v.play();if(pr&&pr.catch)pr.catch(function(){})},0);var ps=imgUrl(a.poster);if(ps)v.poster=ps;
      v.setAttribute('aria-label',adText(a,'title')||a.advertiser||tr('adLabel'));var vw=el('div','advwrap');vw.append(box.querySelector('.adtag'),v);box.append(vw);
      // (26 Dec 2026, owner's request) a large sound button over the video: phones hide the small speaker in the player's controls
      var SND={so:['Shid codka','Dami codka'],en:['Sound on','Mute'],ar:['تشغيل الصوت','كتم الصوت'],fr:['Activer le son','Couper le son'],nl:['Geluid aan','Geluid uit'],it:['Attiva audio','Disattiva audio'],
        de:['Ton an','Ton aus'],tr:['Sesi aç','Sesi kapat'],es:['Activar sonido','Silenciar'],zh:['打开声音','静音'],ru:['Включить звук','Выключить звук']}[L]||['Sound on','Mute'];
      var sb=el('button','adsound');sb.type='button';
      // (27 Dec 2026, owner's request) an advert with a voiceover (voice: true) has one narration per language,
      // img/ads/<id>-<lang>.mp3 (tools/ad_voice.py); the sound button plays the one of the language on screen together with
      // the video from its start, and after a language change the new language's narration carries on
      var vo=a.voice===true&&/^[a-z0-9-]+$/.test(a.id||'')?new Audio():null;
      if(vo){vo.preload='none';vo.src='img/ads/'+a.id+'-'+(/^(so|en|ar|fr|nl|it|de|tr|es|zh|ru)$/.test(L)?L:'en')+'.mp3';AD_AUDIO.push(vo);
        vo.addEventListener('error',function(){AD_SOUND[a.id]=false;sb.remove()});
        var last=0;v.addEventListener('timeupdate',function(){if(v.currentTime<last-1&&AD_SOUND[a.id]){vo.currentTime=0;var q=vo.play();if(q&&q.catch)q.catch(function(){})}last=v.currentTime});
        v.addEventListener('pause',function(){vo.pause()});
        v.addEventListener('play',function(){if(AD_SOUND[a.id]&&vo.paused&&vo.currentTime>0){var q=vo.play();if(q&&q.catch)q.catch(function(){})}});
        var gone=setInterval(function(){if(!v.isConnected){vo.pause();clearInterval(gone)}},1000)}
      var isOn=function(){return vo?AD_SOUND[a.id]===true&&!vo.paused:!(v.muted||v.volume===0)};
      var sync=function(){var off=!isOn();sb.innerHTML=svg(off?'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6':'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12');sb.append(el('span',null,off?SND[0]:SND[1]));sb.setAttribute('aria-pressed',String(!off));sb.classList.toggle('on',!off)};
      var startVoice=function(){AD_SOUND[a.id]=true;try{v.currentTime=0;vo.currentTime=0}catch(x){}var p1=v.play();if(p1&&p1.catch)p1.catch(function(){});var p2=vo.play();if(p2&&p2.catch)p2.catch(function(){AD_SOUND[a.id]=false;sync()})};
      sb.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();
        if(vo){if(isOn()){AD_SOUND[a.id]=false;vo.pause()}else startVoice()}
        else{if(v.muted||v.volume===0){v.muted=false;v.defaultMuted=false;v.removeAttribute('muted');v.volume=1}else v.muted=true;var pr=v.play();if(pr&&pr.catch)pr.catch(function(){})}
        sync()});
      v.addEventListener('volumechange',sync);if(vo){vo.addEventListener('play',sync);vo.addEventListener('pause',sync);if(AD_SOUND[a.id])setTimeout(startVoice,0)}
      sync();vw.append(sb)}
    var vid=!vf&&pos==='video'&&ytId(a.video);
    if(vid){var b=el('button','advideo');b.type='button';b.setAttribute('aria-label',adText(a,'title')||tr('adLabel'));b.innerHTML=svg('M8 5v14l11-7z');
      b.addEventListener('click',function(){var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+vid+'?autoplay=1&rel=0';f.allow='autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;f.title=adText(a,'title')||'video';b.innerHTML='';b.append(f)},{once:true});box.append(b)}
    var link=safeUrl(a.link);var w=link?el('a'):el('div');if(link){w.href=link;w.target='_blank';w.rel='noopener sponsored'}
    var img=imgUrl(a.image);if(img&&!vid&&!vf){var im=el('img');im.src=img;im.alt=adText(a,'imageAlt')||adText(a,'title')||a.advertiser||'';im.loading='lazy';w.append(im)}
    var t=adText(a,'title'),x=adText(a,'text');if(t||x||a.advertiser){var tx=el('div','adtx');if(t)tx.append(el('b',null,t));if(x)tx.append(el('span',null,x));if(a.advertiser)tx.append(el('span',null,tr('sponsoredBy')+': '+a.advertiser));w.append(tx)}
    box.append(w);
    // (26 Dec 2026, owner's request) a shareable advert (share: true) gets share buttons; the link is its own share page
    // (xayeysiimaha/<id>/), which gives WhatsApp, Facebook and X the advert's picture and title and then opens this page
    if(a.share===true&&/^[a-z0-9-]+$/.test(a.id||'')){var su;try{su=new URL('xayeysiimaha/'+a.id+'/',document.baseURI).href}catch(e){su=null}
      if(su){var st=adText(a,'title')||a.advertiser||'',se=encodeURIComponent(su),sx=encodeURIComponent(st+' — Wartabiye TV');
        var sr=el('div','share adshare');sr.setAttribute('aria-label',tr('share'));
        var wa=el('a','wa');wa.href='https://wa.me/?text='+encodeURIComponent('*'+st+'*\n'+su);wa.target='_blank';wa.rel='noopener';wa.innerHTML=svg(WA_PATH);wa.append(tr('waShare'));wa.setAttribute('data-share','whatsapp');sr.append(wa);
        [['fb','Facebook','https://www.facebook.com/sharer/sharer.php?u='+se,FB_MONO],['x','X','https://x.com/intent/post?text='+sx+'&url='+se,'M18.2 2H21l-6.5 7.4L22 22h-6l-4.7-6.2L5.9 22H3.1l7-8L2 2h6.1l4.3 5.7zm-1 18h1.6L7 3.7H5.3z'],
         ['tg','Telegram','https://t.me/share/url?url='+se+'&text='+sx,'M21.5 3.5 2.8 10.7c-1.3.5-1.2 1.3-.2 1.6l4.8 1.5 1.8 5.6c.2.7.4.9.9.9.4 0 .6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.6zM8.9 13.4l9.3-5.9c.4-.3.8-.1.5.2l-7.9 7.2-.3 3.2z']].forEach(function(x){var b=el('a',x[0]);b.href=x[2];b.target='_blank';b.rel='noopener';b.innerHTML=svg(x[3]);b.append(x[1]);sr.append(b)});
        var sc=el('button','cp');sc.type='button';sc.innerHTML=svg('M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM4 7h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z');sc.append(tr('copy'));
        sc.addEventListener('click',function(){var done=function(){sc.lastChild.textContent=tr('copied')};try{navigator.clipboard.writeText(su).then(done,function(){})}catch(e){}});sr.append(sc);
        if(navigator.share){var sn=el('button','ns');sn.type='button';sn.innerHTML=svg('M18 8a3 3 0 1 0-2.8-4M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4');sn.append(tr('shareMore'));sn.addEventListener('click',function(){navigator.share({title:st,text:st+' — Wartabiye TV',url:su}).catch(function(){})});sr.append(sn)}
        box.append(sr)}}
    return box;
  }

  // (1 Jan 2027, owner's request) the header advert: it fills the empty space of the logo band beside the light/dark
  // and language buttons. The adverts placed "header" (Admin -> Advertising) play one after the other, without sound
  // (browsers only start a video by itself when it is muted), and start again after the last one; the speaker button
  // turns the sound on. It stops while the header is off screen, to spare the reader's battery and data.
  var HAD_KEY='',HAD_IO=null;
  var HSND={so:['Shid codka','Dami codka'],en:['Sound on','Mute'],ar:['تشغيل الصوت','كتم الصوت'],fr:['Activer le son','Couper le son'],nl:['Geluid aan','Geluid uit'],it:['Attiva audio','Disattiva audio'],
    de:['Ton an','Ton aus'],tr:['Sesi aç','Sesi kapat'],es:['Activar sonido','Silenciar'],zh:['打开声音','静音'],ru:['Включить звук','Выключить звук']};
  function adVideo(a){var f=a&&typeof a.videoFile==='string'?a.videoFile.replace(/^\//,''):'';return /^img\/ads\/[A-Za-z0-9._-]+\.mp4$/.test(f)?f:null}
  // (1 Jan 2027, owner's request) two adverts side by side, one on each side, each in its own box at its video's own
  // shape, the same size in the header and at the top of every article; no shadow, no label, no text added
  function adPair(list,cls){
    var wrap=el('div','hdads'+(list.length>1?' two':'')+(cls?' '+cls:''));var vids=[];var SND=HSND[L]||HSND.en;
    list.forEach(function(a){
      var box=el('aside','hdad');box.setAttribute('aria-label',tr('adLabel'));box.style.aspectRatio='16 / 9';
      var v=el('video','hdv');v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');v.playsInline=true;v.setAttribute('playsinline','');v.autoplay=true;v.setAttribute('autoplay','');v.loop=true;v.preload='auto';
      v.src=adVideo(a);var ps=imgUrl(a.poster);if(ps)v.poster=ps;var t=adText(a,'title')||a.advertiser||tr('adLabel');v.setAttribute('aria-label',t);v.title=t;
      v.addEventListener('loadedmetadata',function(){if(v.videoWidth&&v.videoHeight)box.style.aspectRatio=v.videoWidth+' / '+v.videoHeight});
      var sb=el('button','hdsnd');sb.type='button';
      var sync=function(){var off=v.muted||v.volume===0;sb.innerHTML=svg(off?'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6':'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12');
        sb.setAttribute('aria-label',off?SND[0]:SND[1]);sb.title=sb.getAttribute('aria-label');sb.setAttribute('aria-pressed',String(!off));sb.classList.toggle('on',!off)};
      var toggle=function(e){if(e){e.preventDefault();e.stopPropagation()}
        if(v.muted||v.volume===0){document.querySelectorAll('video.hdv').forEach(function(o){if(o!==v)o.muted=true});v.muted=false;v.defaultMuted=false;v.removeAttribute('muted');v.volume=1}else v.muted=true;var p=v.play();if(p&&p.catch)p.catch(function(){});sync()};
      v.addEventListener('click',toggle);sb.addEventListener('click',toggle);v.addEventListener('volumechange',sync);
      box.append(v,sb);wrap.append(box);vids.push(v);sync();var p=v.play();if(p&&p.catch)p.catch(function(){})});
    // a pair off screen stops, to spare the reader's battery and data; it stops watching once it leaves the page
    if('IntersectionObserver' in window){var io=new IntersectionObserver(function(en){if(!wrap.isConnected&&!en[0].isIntersecting){var st=setTimeout(function(){if(!wrap.isConnected)io.disconnect()},3000);return}
      en.forEach(function(x){vids.forEach(function(v){if(x.isIntersecting){var p=v.play();if(p&&p.catch)p.catch(function(){})}else v.pause()})})});io.observe(wrap)}
    return wrap}
  function renderHeaderAd(){
    var host=$('hctl');if(!host)return;
    var list=liveAds('header').filter(adVideo).slice(0,2);var key=L+'|'+list.map(function(a){return a.id}).join(',');
    var old=host.querySelector('.hdads');if(old&&HAD_KEY===key)return;if(old)old.remove();
    HAD_KEY=key;document.documentElement.classList.toggle('hdad-on',list.length>0);if(!list.length)return;
    host.insertBefore(adPair(list),host.firstChild)}
  function articleTopAd(){var list=liveAds('articletop').filter(adVideo).slice(0,2);return list.length?adPair(list,'atop'):null}

  // ---------- ticker ----------
  var tickPaused=false;
  function renderTicker(){
    var t=$('tick');var pool=noSport(items).filter(function(x){return !x.sponsored});
    var rest=pool.filter(function(x){return !isBreaking(x)});
    var tk=pool.filter(isBreaking).concat(mixFeed(rest)).slice(0,8).map(function(x){return {title:F(x,'title'),link:href(x),so:isSo(x)}});
    var bk=SITE&&SITE.breaking||{};if(bk.mode==='manual')tk=[];
    if(Array.isArray(bk.items))tk=bk.items.filter(function(x){return x&&x.text}).map(function(x){var o=L!=='so'&&typeof x[L]==='string'&&x[L].trim();return {title:o||x.text,link:x.link||'#hoyga',so:L!=='so'&&!o}}).concat(tk);
    t.innerHTML='';if(!tk.length){t.append(el('a',null,tr('tickLoading')));return}
    [0,1].forEach(function(k){tk.forEach(function(x){var a=soAttr(el('a',null,x.title),x.so);a.href=safeLink(x.link);if(k){a.setAttribute('aria-hidden','true');a.tabIndex=-1}t.append(a)});t.append(tickAd(k))});
  }
  // SOMTEL promo: shown in the ticker after each run of news headlines, then the headlines continue (Somali text on every language)
  var TICK_AD={brand:'SOMTEL',lead:'Dooro SOMTEL!',text:'Ku raaxayso internet degdeg ah, qiimo kuu qalma iyo adeeg la isku halleyn karo.'};
  function tickAd(copy){
    var s=el('span','tk-ad');s.lang='so';s.dir='ltr';
    var logo=el('img','tk-ad-logo');logo.src='img/somtel-logo.png';logo.alt=TICK_AD.brand;logo.width=69;logo.height=22;logo.decoding='async';
    var tx=el('span','tk-ad-tx');tx.append(el('b',null,TICK_AD.lead),document.createTextNode(' '+TICK_AD.text));
    s.append(logo,tx);if(copy)s.setAttribute('aria-hidden','true');return s;
  }

  // ---------- trending: editor's choice (data/site.json "trending"), else breaking + flagged "important" + newest per section ----------
  function trendingList(){
    var pick=[],seen={};function add(x){if(x&&!seen[x._id]&&!x.sponsored){seen[x._id]=1;pick.push(x)}}
    var ed=SITE&&Array.isArray(SITE.trending)?SITE.trending:[];var src=noSport(items);
    ed.forEach(function(f){var id=typeof f==='string'?f:f&&f.article;add(src.find(function(x){return x._id===id}))});
    var editor=pick.length>0;var now=Date.now();
    src.filter(isBreaking).forEach(add);
    src.filter(function(x){return x.important&&now-new Date(x.publishedAt).getTime()<72*3600e3}).forEach(add);
    ['somalia','world'].forEach(function(s){add(src.find(function(x){return section(x)===s}))});
    src.slice(0,6).forEach(add);
    return {list:pick.slice(0,5),editor:editor};
  }

  // ---------- sidebars + footer ----------
  // Wartabiye TV's own accounts. data/site.json (admin: Dejinta) can change them; these are the fallbacks.
  var SOC_URL={fb:'https://www.facebook.com/share/18bkUUeoJx/?mibextid=wwXIfr',yt:'https://www.youtube.com/@WarTabiye-channel',tt:'https://www.tiktok.com/@wartabiyetv'};
  var SOC_KEY={fb:'facebook',yt:'youtube',tt:'tiktok',wa:'whatsapp',tg:'telegram'};
  // Official brand marks (shapes from Simple Icons, CC0), in their own colours.
  var SOC_ICON={"fb": "<svg class=\"bi\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"11.6\" style=\"fill:#fff\"/><path style=\"fill:#0866FF\" d=\"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z\"/></svg>", "yt": "<svg class=\"bi\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path style=\"fill:#FF0000\" d=\"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z\"/><path style=\"fill:#fff\" d=\"M9.545 15.568V8.432L15.818 12z\"/></svg>", "tt": "<svg class=\"bi\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect width=\"24\" height=\"24\" rx=\"5.5\" style=\"fill:#000\"/><g transform=\"translate(5.05 5.05) scale(.58)\"><path style=\"fill:#25F4EE\" transform=\"translate(-.9 -.9)\" d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/><path style=\"fill:#FE2C55\" transform=\"translate(.9 .9)\" d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/><path style=\"fill:#fff\" d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/></g></svg>"};
  SOC_ICON.wa="<svg class=\"bi\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"12\" style=\"fill:#25D366\"/><g transform=\"translate(3.6 3.6) scale(.7)\"><path style=\"fill:#fff\" d=\"M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.1 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.1.1.7-.1 1.3z\"/></g></svg>";SOC_ICON.tg="<svg class=\"bi\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"12\" style=\"fill:#26A5E4\"/><path style=\"fill:#fff\" d=\"M5.43 11.87c3.5-1.52 5.83-2.53 7-3.01 3.33-1.39 4.02-1.63 4.48-1.64.1 0 .32.02.46.14.12.1.15.23.17.32.02.1.04.31.02.47-.18 1.9-.96 6.5-1.36 8.63-.17.9-.5 1.2-.82 1.23-.7.06-1.22-.46-1.9-.9-1.05-.7-1.65-1.13-2.68-1.8-1.18-.78-.41-1.21.26-1.91.18-.19 3.25-2.98 3.3-3.23.01-.03.02-.15-.05-.21s-.17-.04-.25-.02c-.1.02-1.8 1.14-5.06 3.35-.48.33-.91.49-1.3.48-.43-.01-1.25-.24-1.87-.44-.75-.25-1.35-.37-1.3-.79.03-.22.33-.44.9-.66z\"/></svg>";
  var SOC=[['fb','Facebook'],['yt','YouTube'],['tt','TikTok'],['wa','WhatsApp'],['tg','Telegram']];
  // WhatsApp Channel and Telegram channel (1 Jan 2027): shown only once their official link is saved in /admin/ ->
  // Website settings -> Social links (no default address); a story page then also offers "follow us" under the article.
  var SOC_OPT={wa:1,tg:1};
  var FOLLOW_CH={so:'Warka ugu horreeya ku hel taleefankaaga: ku biir kanaalkeenna',en:'Get the news first on your phone: join our channel',ar:'احصل على الأخبار أولاً على هاتفك: انضم إلى قناتنا',fr:'Recevez l’info en premier sur votre téléphone : rejoignez notre chaîne',nl:'Krijg het nieuws als eerste op je telefoon: volg ons kanaal',it:'Ricevi le notizie per primo sul telefono: unisciti al nostro canale',de:'Die Nachrichten zuerst auf dem Handy: folgen Sie unserem Kanal',tr:'Haberleri telefonunuzda ilk siz alın: kanalımıza katılın',es:'Recibe las noticias primero en tu móvil: únete a nuestro canal',zh:'第一时间在手机上获取新闻：加入我们的频道',ru:'Получайте новости первыми на телефоне: подпишитесь на наш канал'};
  function followCh(){var on=SOC.filter(function(s){return SOC_OPT[s[0]]&&socUrl(s[0])});if(!on.length)return null;
    var d=el('aside','followch');d.append(el('p',null,FOLLOW_CH[L]||FOLLOW_CH.en));var r=el('div','fchbtns');
    on.forEach(function(s){var a=el('a','fch '+s[0]);a.href=socUrl(s[0]);a.target='_blank';a.rel='noopener noreferrer';a.dataset.soc=s[0];a.innerHTML=SOC_ICON[s[0]];a.append(el('span',null,s[1]));r.append(a)});d.append(r);return d}
  var WA_PATH='M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.1 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.1.1.7-.1 1.3z';
  var FB_MONO='M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8z';
  // Footer (the header is not touched here): an icon shows only when its official link is set in /admin/ -> Website settings
  // and its footer switch is on; the email is the contact email set there, as a mailto: link, and is hidden while none is set.
  var MAIL_RE=/^[^\s@<>()"',;:\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
  function renderFooter(){
    var S=SITE||{},F=S.footer&&typeof S.footer==='object'?S.footer:{},on=F.icons&&typeof F.icons==='object'?F.icons:{},so=S.social||{};
    var box=document.querySelector('footer .fsoc');
    if(box){var n=0;box.querySelectorAll('a[data-soc]').forEach(function(a){var k=SOC_KEY[a.dataset.soc],u=/^https:\/\//.test(so[k]||'')?so[k]:null;var show=!!u&&on[k]!==false;a.hidden=!show;if(u)a.href=u;if(show)n++});box.hidden=!n}
    var m=$('fmail');if(m){var e=String(S.contact&&S.contact.email||'').trim();var ok=MAIL_RE.test(e)&&F.showEmail!==false;m.hidden=!ok;
      if(ok){m.href='mailto:'+e;m.lastChild.textContent=e;m.title=e;m.setAttribute('aria-label',tr('fEmail')+': '+e)}else{m.removeAttribute('href')}}
  }
  function socUrl(k){var s=SITE&&SITE.social||{};return safeUrl(s[SOC_KEY[k]])||SOC_URL[k]}
  function head(t,cls,allHref){var h=el('div','blockhead'+(cls?' '+cls:''));h.append(el('h2',null,t));if(allHref){var a=el('a','all',tr('seeAll')+' →');a.href=R(allHref);h.append(a)}return h}
  function box(t,cls){var d=el('div');d.append(head(t,cls));return d}
  function sideFollow(){var f=box(tr('follow'));var fl=el('div','follow');SOC.forEach(function(s){if(!socUrl(s[0]))return;var a=el('a',s[0]);a.dataset.soc=s[0];a.href=socUrl(s[0]);a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Wartabiye TV · '+s[1]);a.innerHTML=SOC_ICON[s[0]];a.append(el('span',null,s[1]));fl.append(a)});f.append(fl);return f}
  function sideTrending(){var T=trendingList();if(!T.list.length)return null;var d=box(tr('trending'),'red');var ol=el('ol','trend');
    T.list.forEach(function(it){var li=el('li');var w=el('div');var a=tEl('a',null,it,'title');a.href=href(it);w.append(a,meta(it));li.append(w);ol.append(li)});
    d.append(ol,el('p','trend-note',T.editor?tr('trendingNote'):tr('trendingAuto')));return d}
  function sideLatest(list){if(!list.length||!sec('sidebarLatest'))return null;var l=box(tr('latestShort'));var mi=el('div','mini');
    list.slice(0,5).forEach(function(it){var a=el('a');a.href=href(it);var tx=el('span');tx.append(tEl('h4',null,it,'title'),meta(it));a.append(ph(it,null,false,'120px'),tx);mi.append(a)});l.append(mi);return l}
  function sideCats(){var c=box(tr('categories'));var cl=el('div','cats');
    CATS.forEach(function(k){var n=catCount(k);if(!n)return;var a=el('a');a.href=R('#qayb-'+slug(k));a.append(catName(k),el('span',null,String(n)));cl.append(a)});c.append(cl);return c}
  function fillSide(S,parts){S.innerHTML='';parts.forEach(function(p){if(p)S.append(p)})}
  function renderSidebars(){
    document.querySelectorAll('[data-side]').forEach(function(S){fillSide(S,[pollToday(),sideFollow(),sideTrending(),adSlot('sidebar'),sideLatest(noSport(items)),adSlot('video'),sideCats()])});
    var ft=$('ftrend');ft.innerHTML='';noSport(items).slice(0,3).forEach(function(it){var a=el('a');a.href=href(it);a.append(tEl('span',null,it,'title'),el('small',null,ago(it.publishedAt)));ft.append(a)});
    var fc=$('fcats');fc.innerHTML='';CATS.forEach(function(k){var n=catCount(k);if(!n)return;var a=el('a');a.href=R('#qayb-'+slug(k));a.append(catName(k),el('span',null,String(n)));fc.append(a)});
    updSavedBadge();
  }

  // ---------- cards ----------
  function row(it){
    var r=el('article','row');
    var pa=el('a');pa.href=href(it);pa.tabIndex=-1;pa.setAttribute('aria-hidden','true');var p=ph(it);var ct=catTag(it);if(ct)p.append(ct);pa.append(p);
    var tx=el('div','tx');var h=el('h3');var a=tEl('a',null,it,'title');a.href=href(it);h.append(a);var mt=meta(it,true);var sb=soBadge(it);if(sb)mt.append(sb);tx.append(h,mt);
    if(F(it,'summary'))tx.append(tEl('p',null,it,'summary'));
    var mo=el('div','more');var rd=el('a',null,tr('readMore'));rd.href=href(it);mo.append(rd);
    mo.append(bmBtn(it));tx.append(mo);r.append(pa,tx);return r;
  }
  function card(it,lead){
    var a=el('a','card'+(lead?' lead':''));a.href=href(it);var p=ph(it,null,lead);
    // a section's lead card is the first big picture on a phone: it loads first (24 Dec 2026)
    var im0=lead&&p.querySelector('img');if(im0){im0.loading='eager';im0.setAttribute('fetchpriority','high')}var ct=catTag(it);if(ct)p.append(ct);
    var cb=el('div','cb');cb.append(tEl('h3',null,it,'title'));if(F(it,'summary'))cb.append(tEl('p',null,it,'summary'));var mt=meta(it,true);var sb=soBadge(it);if(sb)mt.append(sb);cb.append(mt);
    a.append(p,cb);return a;
  }
  function cardsGrid(list,withLead,cls){var g=el('div','cards'+(cls?' '+cls:''));list.forEach(function(it,i){g.append(card(it,withLead&&i===0))});return g}
  // Each main page (Home, East Africa, World, Sports) holds at most the 50 newest stories, newest first by the PUBLISHER's
  // time ("publishedAt"), never by import time. The first 20 are drawn at once (fast on mobile, images load lazily),
  // "Load more" draws the rest of the 50; older stories stay on their own pages and in the archive (advanced search).
  var PAGE_MAX=50,PAGE_FIRST=20;
  function tms(x){var t=new Date(x.publishedAt).getTime();return isNaN(t)?0:t}
  // Today's news never drops off (owner's request, 20 Dec 2026): every story of the last 24 hours, and every story of the
  // newest publishing day (Somalia time, UTC+3) even when nothing new came today, stays on its page however many there are;
  // the 50-story limit only trims older days, which stay reachable through "Older news" (advanced search) and the archive.
  var EAT_MS=3*3600e3;
  function keepFrom(list){var top=0;list.forEach(function(x){var t=tms(x);if(t>top)top=t});if(!top)return Infinity;
    var day=Math.floor((top+EAT_MS)/864e5)*864e5-EAT_MS;return Math.min(day,Date.now()-864e5)}
  function capOf(list,min){var from=keepFrom(list);var n=0;list.forEach(function(x){if(tms(x)>=from)n++});return Math.max(min==null?PAGE_MAX:min,n)}
  function newestFirst(list){return list.map(function(x,i){return {x:x,t:tms(x),i:i}}).sort(function(a,b){return b.t-a.t||a.i-b.i}).map(function(o){return o.x})}
  function pager(box,list,draw,archive,first){var n=0;var more=el('div','loadmore');
    function step(){var next=list.slice(n,n+(n?PAGE_FIRST:first||PAGE_FIRST));n+=next.length;draw(next);more.innerHTML='';
      if(n<list.length){var b=el('button','btn primary',tr('loadMore'));b.type='button';b.addEventListener('click',step);more.append(b)}
      else if(archive){var a=el('a','btn primary',tr('olderNews'));a.href=archive;more.append(a)}}
    step();box.after(more);return more}

  // ---------- HOME ----------
  function leadOf(list){return list.find(function(x){return imgUrl(x.image)&&!broken[x._id]&&!x.sponsored})||list[0]}
  function renderHome(cat){
    if(!loaded&&cat&&window.WARTABIYE_ROUTE==='qayb-'+cat&&$('list').querySelector('article'))return;  // category page: its list is already in the HTML
    var list=cat||query?items:noSport(items);
    if(cat)list=list.filter(function(x){return slug(x.category)===cat});
    if(query)list=list.filter(function(x){return matches(x,query)});
    var M=$('mosaic'),LI=$('list');
    var showMosaic=!cat&&!query&&list.length>0&&sec('featured');
    M.hidden=!showMosaic&&loaded;
    var rest=list;
    if(showMosaic){
      var fe=(SITE&&Array.isArray(SITE.featured)?SITE.featured:[]).map(function(f){var id=typeof f==='string'?f:f&&f.article;return list.find(function(x){return x._id===id})}).filter(pickLive);
      var pinTop=list.filter(isPinned);fe=pinTop.concat(fe.filter(function(x){return pinTop.indexOf(x)<0}));
      // the featured tiles: editor's picks (data/site.json "featured") first, then the top of the mixed feed from the last 72 hours
      // (all sections and regions together); older stories only top them up when there are fewer than five fresh ones.
      var now=Date.now();function fresh(x){var t=new Date(x.publishedAt).getTime();return !isNaN(t)&&now-t<72*3600e3}
      var ranked=mixFeed(list.filter(function(x){return !x.sponsored}));var rf=ranked.filter(fresh);
      var pool=rf.length>=5?rf:rf.concat(ranked.filter(function(x){return rf.indexOf(x)<0}));
      var lead=fe[0]||leadOf(pool);var others=fe.slice(1).concat(pool.filter(function(x){return fe.indexOf(x)<0&&x!==lead}));
      // the same five stories already on screen (the page's own HTML, or the last drawing) are not drawn again: the top
      // photo stays where it is instead of being replaced by a new copy (faster first view on phones, 22 Dec 2026)
      var sig=[lead].concat(others.slice(0,4)).map(href).join(' ')+' '+L;
      if(!M.dataset.sig&&L===PAGE_L&&M.querySelector('a.tile.big img'))M.dataset.sig=[].map.call(M.querySelectorAll('a.tile'),function(a){return a.getAttribute('href')}).join(' ')+' '+PAGE_L;
      if(M.dataset.sig!==sig){M.innerHTML='';M.dataset.sig=sig;
      [lead].concat(others.slice(0,4)).forEach(function(it,i){
        var a=el('a','tile'+(i===0?' big':''));a.href=href(it);var inn=el('span','in');var ct=catTag(it);if(ct)inn.append(ct);
        inn.append(tEl(i===0?'h2':'h3',null,it,'title'));if(i===0){if(F(it,'summary'))inn.append(tEl('p',null,it,'summary'));inn.append(meta(it))}
        a.append(ph(it,i===0?'hero':null,i===0),inn);M.append(a);
      })}
      var inMosaic=[lead].concat(others.slice(0,4));
      // below the headlines every story stays in its own section (owner's decision, 8 Nov 2026 evening):
      // Somalia & East Africa first in the list, then World News and Sports blocks; newest first in each
      rest=list.filter(function(x){return inMosaic.indexOf(x)<0&&(cat||query||section(x)==='somalia')});
    }
    var catSo=cat?CATS.find(function(k){return slug(k)===cat}):null;
    var home=!cat&&!query;
    var mh=$('mosaicHead');if(mh)mh.hidden=M.hidden;  // (24 Dec 2026) the heading follows its tiles: hiding it before the stories had loaded moved the page up and down (layout shift)
    $('listTitle').textContent=query?tr('searchResults'):(catSo?catName(catSo):home&&showMosaic?tr('eaBlock'):tr('latest'));
    var lt=$('listAll');if(lt){lt.hidden=!(home&&showMosaic);lt.textContent=tr('seeAll')+' →'}
    LI.innerHTML='';var gap=trGap();if(gap)LI.append(gap);
    var oldMore=LI.nextElementSibling;if(oldMore&&oldMore.classList.contains('loadmore'))oldMore.remove();
    var shown=[];if(sec('latest')||cat||query){
      // newest first by the publisher's time. Home: the Somalia & East Africa section shows its 6 newest (its page has the rest);
      // a category or search list shows up to 50 with "load more"
      var nf=newestFirst(rest);shown=nf.slice(0,capOf(nf,home?6:PAGE_MAX));var k=0;
      pager(LI,shown,function(part){part.forEach(function(it){LI.append(row(it));if(home&&k===3){var ad=adSlot('card');if(ad)LI.append(ad)}k++})},
        !home&&rest.length>shown.length?'#raadi'+(cat&&catSo?'?c='+encodeURIComponent(catSo):''):null,home?6:0)}
    var em=$('empty');em.hidden=!loaded||rest.length>0||(showMosaic&&list.length>0);
    if(loadError){em.hidden=false;em.textContent=tr('loadError').replace('{e}',loadError)}else em.textContent=em.hidden?'':(cat||query)&&!list.length?tr('noMatch'):tr('noNews');
    var lu=window.WARTABIYE_LAST_OK;$('updated').textContent=lu&&ago(lu)?tr('updated')+ago(lu):'';
    // ad slots + section blocks on the homepage only
    var top=$('adTop');top.innerHTML='';var mob=$('adMob');mob.innerHTML='';var B=$('blocks');B.innerHTML='';
    if(home&&loaded){
      var at=adSlot('home','ad-home');if(at)top.append(at);var am=adSlot('mobile','ad-mobile');if(am)mob.append(am);
      var sp=adSlot('spotlight');if(sp){var sd=el('section','secblock');sd.append(head(tr('adLabel')),sp);B.append(sd)}
      // separate sections with headings: World News and Sports (Somalia & East Africa is the list above), then LIVE News.
      // Stories already in the headlines are not repeated; each section is newest first and holds only its own stories.
      // Soomaaliya (owner's request, 10 Nov 2026): every Somalia story of the Somalia page (up to 50, newest first) is also
      // reachable on the homepage: 6 cards, "load more" 6 at a time, "see all" opens #soomaaliya. Stories already in the
      // headlines or in the regional list above are not repeated.
      var soA=newestFirst(items.filter(function(x){return inHub(x,'soomaaliya')&&!x.sponsored}));var soL=soA.slice(0,capOf(soA)).filter(function(x){return shown.indexOf(x)<0&&(!showMosaic||inMosaic.indexOf(x)<0)});
      if(soL.length){var ss0=el('section','secblock is-soomaaliya');ss0.setAttribute('aria-label',tr('somaliaNav'));var sg=cardsGrid([]);ss0.append(head(tr('somaliaNav'),'red','#soomaaliya'),sg);
        var sm=el('div','loadmore');var sn=0;(function more(){soL.slice(sn,sn+6).forEach(function(it){sg.append(card(it))});sn+=6;sm.innerHTML='';
          if(sn<soL.length){var b=el('button','btn primary',tr('loadMore'));b.type='button';b.addEventListener('click',more);sm.append(b)}})();
        ss0.append(sm);B.append(ss0)}
      [['world','worldBlock','navy','#caalamka']].forEach(function(b){
        // 6 cards, then "load more" 6 at a time through all of today's stories of the section (and its 50 newest)
        var wa=newestFirst(items.filter(function(x){return section(x)===b[0]&&!x.sponsored}));
        var l=wa.slice(0,capOf(wa)).filter(function(x){return shown.indexOf(x)<0&&(!showMosaic||inMosaic.indexOf(x)<0)});if(!l.length)return;
        var s=el('section','secblock is-'+b[0]);s.setAttribute('aria-label',tr(b[1]));var g=cardsGrid([]);s.append(head(tr(b[1]),b[2],b[3]),g);
        var wm=el('div','loadmore');var wn=0;(function more(){l.slice(wn,wn+6).forEach(function(it){g.append(card(it))});wn+=6;wm.innerHTML='';
          if(wn<l.length){var bt=el('button','btn primary',tr('loadMore'));bt.type='button';bt.addEventListener('click',more);wm.append(bt)}})();
        s.append(wm);B.append(s)});
      var lnb=liveNewsTeaser(true);if(lnb)B.append(lnb);
      if(window.WT_MEDIA)WT_MEDIA.homeStrip(B);
    }
  }
  function matches(x,q){var t=x[L]&&typeof x[L]==='object'?x[L]:{};return [x.title,x.summary,x.body,t.title,t.summary,catName(x.category),x.source,x.sport&&taxName('sport',x.sport),x.region&&taxName('region',x.region),x.competition&&taxName('competition',x.competition)].join(' ').toLowerCase().indexOf(q)>=0}

  // ---------- ARTICLE ----------
  function readMinutes(it){var w=[F(it,'title'),F(it,'summary'),F(it,'body')].join(' ').split(/\s+/).filter(Boolean).length;return Math.max(1,Math.round(w/200))}
  // a story is only offered under an article when it has its own photo (owner's rule: no news without a photo)
  function hasPhoto(x){return !!imgUrl(x.image)&&!broken[x._id]}
  // "Warar la xiriira": the closest stories by sport/competition/region/section/category/tags and shared title words
  function relatedOf(it,n){
    var kw={};F(it,'title').toLowerCase().split(/[^\p{L}\p{N}]+/u).forEach(function(w){if(w.length>4)kw[w]=1});
    return items.filter(function(x){return x!==it&&!x.sponsored&&hasPhoto(x)}).map(function(x){var s=0;
      if(section(x)===section(it))s+=3;if(x.category===it.category)s+=2;if(it.sport&&x.sport===it.sport)s+=4;if(it.competition&&x.competition===it.competition)s+=3;if(it.region&&x.region===it.region)s+=3;
      if(it.country&&x.country===it.country)s+=1;
      tags(it).forEach(function(t){if(tags(x).indexOf(t)>=0)s+=1});
      F(x,'title').toLowerCase().split(/[^\p{L}\p{N}]+/u).forEach(function(w){if(kw[w])s+=2});
      var age=Math.abs(new Date(x.publishedAt)-new Date(it.publishedAt))/864e5;s-=Math.min(2,age/7);return {x:x,s:s}})
      .filter(function(o){return o.s>2}).sort(function(a,b){return b.s-a.s}).slice(0,n||3).map(function(o){return o.x});
  }
  // "Ugu akhriska badan": the most-read articles of the last 7 days, from our own visitor counter (workers/admin GET /top,
  // article ids only). Loaded once per page; until it arrives, or when it cannot be reached, the newest stories are shown
  // under the heading "Ugu dambeeyay" instead, so the heading never claims what the numbers do not say.
  var TOP=null,topAsked=false;
  function loadTop(){if(topAsked)return;topAsked=true;
    var sc=document.querySelector('script[src*="stats"][data-endpoint]');var end=sc&&sc.getAttribute('data-endpoint');if(!end||!/^https:\/\//.test(end)||!window.fetch)return;
    fetch(end.replace(/\/+$/,'')+'/top',{mode:'cors',credentials:'omit'}).then(function(r){return r.ok?r.json():null}).then(function(j){
      if(!j||!Array.isArray(j.ids))return;TOP=j.ids.filter(function(x){return typeof x==='string'});
      var box=document.querySelector('#story .mostread');if(box&&box.dataset.id)box.replaceWith(mostReadBox(box.dataset.id,box.dataset.skip.split(' ')))}).catch(function(){})}
  function mostReadBox(id,skip){
    var ok=function(x){return x&&x._id!==id&&skip.indexOf(x._id)<0&&!x.sponsored&&hasPhoto(x)};var list=[],real=0;
    if(TOP){var byId={};items.forEach(function(x){byId[x._id]=x});TOP.forEach(function(k){var x=byId[k];if(list.length<5&&ok(x)&&list.indexOf(x)<0)list.push(x)});real=list.length}
    if(real<3){list=[];real=0}
    newestFirst(items).forEach(function(x){if(list.length<5&&ok(x)&&list.indexOf(x)<0)list.push(x)});
    var sec0=el('section','mostread');sec0.dataset.id=id;sec0.dataset.skip=skip.join(' ');if(!list.length){sec0.hidden=true;return sec0}
    sec0.append(head(real?tr('mostRead'):tr('latestShort'),'red'));var ol=el('ol','mrlist');
    list.forEach(function(x,i){var li=el('li');var a=el('a');a.href=href(x);var n=el('b','mrn',String(i+1));n.setAttribute('aria-hidden','true');
      var tx=el('span','mrt');tx.append(tEl('h4',null,x,'title'),meta(x));a.append(n,ph(x,null,false,'120px'),tx);li.append(a);ol.append(li)});
    sec0.append(ol);return sec0}
  function fsGet(){var v=parseInt(lsGet(LS.fs),10);return v>=15&&v<=24?v:0}
  function fsApply(){var v=fsGet();document.documentElement.style.setProperty('--fs-article',v?v+'px':'')}
  function renderStory(id){
    // the article is already in the page's HTML (war/<id>.html): keep it on screen until the news has loaded, so nothing jumps
    var it=loaded?ALL.find(function(x){return x._id===id}):null;
    if((!it||it._lite)&&id===window.WARTABIYE_STORY&&$('story').querySelector('h1')&&(!loaded||!FULL)){if(loaded)needStory(id);return}
    var wait=!!(it&&it._lite)||(!it&&loaded&&!FULL);if(wait){needStory(id);it=null}
    var A=$('story');A.innerHTML='';fillSide($('storySide'),[]);
    if(!it){A.append(el('p','empty',loaded&&!wait?tr('notFound'):tr('loadingStory')));var b0=el('a','back',tr('back'));b0.href='./';A.append(b0);return}
    setTitle(F(it,'title'));
    // tells assets/stats.js which article (and category) is shown, for the visitor statistics; previews are not counted
    try{window.dispatchEvent(new CustomEvent('wt:view',{detail:{id:id,category:it.category||'',section:it.section||'',preview:!!it._preview}}))}catch(e){}
    if(it._preview)A.append(el('div','pvbar','MUUQAAL HORE (preview) · '+(it.published===false?'Qabyo: warkan bogga weli kama muuqdo.':'Warkan waa la daabacay.')+' Luqadda ka beddel midigta sare si aad u eegto turjumaad kasta.'));
    var cr=el('nav','crumbs');cr.setAttribute('aria-label','breadcrumb');var h0=el('a',null,tr('home'));h0.href='./';cr.append(h0,el('span',null,tr('sep')));
    var s=section(it);{var hs=el('a',null,tr(s==='sports'?'sports':s==='world'?'world':'eastAfrica'));hs.href=s==='sports'?'ciyaaraha/':s==='world'?'caalamka/':it.country==='so'?'soomaaliya/':'bariga-afrika/';if(s==='somalia'&&it.country==='so')hs.textContent=tr('somaliaNav');cr.append(hs,el('span',null,tr('sep')))}
    if(it.category&&!(s!=='somalia'&&catName(it.category)===tr(s==='sports'?'sports':'world'))){var c0=el('a',null,catName(it.category));c0.href=R('#qayb-'+slug(it.category));cr.append(c0)}
    A.append(cr);
    // (1 Jan 2027, owner's request) an advert at the top of every article, playing by itself while the reader reads
    if(!it._preview){var atop=articleTopAd();if(atop)A.append(atop)}
    var ct=catTag(it);if(ct)A.append(ct);
    if(it.sponsored)A.append(el('p','spon-note',sponLabel(it)+(it.sponsor?' · '+tr('sponsoredBy')+': '+it.sponsor:'')));
    FBK=null;var tx=trOf(it),fb=null;
    if(L!=='so'&&!tx&&!it._preview&&FB_LANGS[L]){var e0=it.en;if(e0&&typeof e0==='object'&&typeof e0.title==='string'&&e0.title.trim()&&typeof e0.body==='string'&&e0.body.trim()){fb=e0;FBK={it:it,t:e0}}}
    if(L!=='so'&&!tx&&!fb&&!it._preview){
      // no translation in the chosen language: say so plainly and offer the languages this article does exist in. No Somali text is shown here.
      setTitle(tr('trNoneTitle'));var un=el('section','trnone');un.setAttribute('role','status');
      un.append(el('h1',null,tr('trNoneTitle')),el('p',null,tr('trNoneText')));var bs=el('div','trnone-btns');
      Object.keys(LANGS).forEach(function(l){if(l===L)return;var ok=l==='so'||(it[l]&&typeof it[l]==='object'&&typeof it[l].title==='string'&&it[l].title.trim());if(!ok)return;
        var b=el('button',l==='so'?'pri':null,LANGS[l].name);b.type='button';b.lang=l;if(LANGS[l].dir==='rtl')b.dir='rtl';b.addEventListener('click',function(){setLang(l)});bs.append(b)});
      un.append(bs);A.append(un);var fg0=el('figure','figure');fg0.append(ph(it,'hero',true));A.append(fg0);
      var bk0=el('a','back',tr('back'));bk0.href='./';A.append(bk0);
      fillSide($('storySide'),[sideTrending(),sideLatest(items.filter(function(x){return x!==it})),sideFollow()]);return}
    // small inline notice: shown only when the text on screen really is a machine translation (manual translations get none)
    if(fb){var fn=el('p','trnote');fn.setAttribute('role','note');fn.append(el('span',null,tr('trFallback')),' ');
      var rs1=el('button',null,tr('readSo'));rs1.type='button';rs1.lang='so';rs1.addEventListener('click',function(){setLang('so')});fn.append(rs1);A.append(fn)}
    else if(L!=='so'&&(!tx||tx.status!=='manual')){var nt=el('p','trnote');nt.setAttribute('role','note');
      if(tx){nt.title=tr('autoTr');nt.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h9M8.5 3v2M11 5c-.6 3.6-3 6.6-6.5 8.2M6.5 8.6c1.2 2 3 3.6 5.2 4.6M13 21l4.5-10L22 21M14.6 17.5h5.8"/></svg>';
        nt.append(el('span',null,tr('autoTrS')),' ');
        var rs=el('button',null,tr('readSo'));rs.type='button';rs.lang='so';rs.addEventListener('click',function(){setLang('so')});nt.append(rs)}
      else nt.append(el('span',null,tr('noTr')));A.append(nt)}
    A.append(tEl('h1',null,it,'title'));
    var body=F(it,'body').trim(),sum=F(it,'summary').trim();
    if(body&&sum)A.append(tEl('p','lede',it,'summary'));
    var by=el('div','byline');var lg=el('img');lg.src='img/logo-160.webp';lg.alt='';lg.width=36;lg.height=36;by.append(lg);
    var m=el('div','meta');m.append(byLine(it));var d=new Date(it.publishedAt);
    if(!isNaN(d)){if(it.timeVerified===false)m.append(el('span','dot',fullDate(d)+' · '+tr('timeUnverifiedLong')));else{var tm=el('time','dot',fullDate(d)+(parts(d).t?' · '+parts(d).t:''));tm.dateTime=it.publishedAt;m.append(tm,el('span','dot',ago(it.publishedAt)))}}
    m.append(el('span','dot',trf('readTime',{n:readMinutes(it)})));by.append(m);
    var rt=el('div','rtools');rt.setAttribute('role','group');rt.setAttribute('aria-label',tr('textSize'));
    var sm=el('button',null,'A−');sm.type='button';sm.setAttribute('aria-label',tr('smaller'));sm.title=tr('smaller');
    var lgB=el('button',null,'A+');lgB.type='button';lgB.setAttribute('aria-label',tr('larger'));lgB.title=tr('larger');
    function step(k){var cur=fsGet()||(innerWidth<=640?17:18);var v=Math.max(15,Math.min(24,cur+k));lsSet(LS.fs,String(v));fsApply()}
    sm.addEventListener('click',function(){step(-1)});lgB.addEventListener('click',function(){step(1)});
    rt.append(sm,lgB,bmBtn(it,true));by.append(rt);A.append(by);
    // "Dhageyso Warbixinta": the article read aloud in the language on screen (assets/listen.js + workers/tts). Only for
    // published articles that exist in this language (a missing translation returned above, so nothing is read in another one)
    if(window.WTListen&&WTListen.enabled&&!it._preview){var lp=WTListen.player({id:id,lang:L,title:F(it,'title'),image:imgUrl(it.image),
      chars:[F(it,'title'),body&&sum?sum:'',body||sum].join(' ').length});if(lp)A.append(lp)}
    // share: the article's own page on Wartabiye TV
    var url=articleUrl(it),title=F(it,'title'),enc=encodeURIComponent(url),txt=encodeURIComponent(title+' — Wartabiye TV');
    var sh=el('div','share');sh.setAttribute('aria-label',tr('share'));
    // WhatsApp first (owner's request, 22 Dec 2026): Somali readers share news mostly on WhatsApp, so a big green button
    // sits above the share row and again under the text; on a phone a small sticky one follows while the reader is in the text.
    // The message is the title in bold, then the article's own Wartabiye TV link.
    var waHref='https://wa.me/?text='+encodeURIComponent('*'+title+'*\n'+url);
    function waBtn(cls){var a=el('a',cls);a.href=waHref;a.target='_blank';a.rel='noopener';a.innerHTML=svg(WA_PATH);a.append(el('span',null,tr('waShare')));
      a.setAttribute('data-share','whatsapp');return a}
    var waTop=waBtn('wabig');
    function sbtn(cls,label,u,path){var a=el('a',cls);a.href=u;a.target='_blank';a.rel='noopener';a.innerHTML=svg(path);a.append(label);sh.append(a)}
    sbtn('fb','Facebook','https://www.facebook.com/sharer/sharer.php?u='+enc,FB_MONO);
    sbtn('x','X','https://x.com/intent/post?text='+txt+'&url='+enc,'M18.2 2H21l-6.5 7.4L22 22h-6l-4.7-6.2L5.9 22H3.1l7-8L2 2h6.1l4.3 5.7zm-1 18h1.6L7 3.7H5.3z');
    sbtn('tg','Telegram','https://t.me/share/url?url='+enc+'&text='+txt,'M21.5 3.5 2.8 10.7c-1.3.5-1.2 1.3-.2 1.6l4.8 1.5 1.8 5.6c.2.7.4.9.9.9.4 0 .6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.6zM8.9 13.4l9.3-5.9c.4-.3.8-.1.5.2l-7.9 7.2-.3 3.2z');
    sbtn('li','LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url='+enc,'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6c.5-1 1.8-1.9 3.7-1.9 4 0 4.7 2.6 4.7 6V21h-4v-5.1c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V21h-4z');
    var cp=el('button','cp');cp.type='button';cp.innerHTML=svg('M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM4 7h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z');cp.append(tr('copy'));
    cp.addEventListener('click',function(){var done=function(){cp.lastChild.textContent=tr('copied')};try{navigator.clipboard.writeText(url).then(done,function(){})}catch(e){}});sh.append(cp);
    if(navigator.share){var ns=el('button','ns');ns.type='button';ns.innerHTML=svg('M18 8a3 3 0 1 0-2.8-4M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4');ns.append(tr('shareMore'));ns.addEventListener('click',function(){navigator.share({title:title,url:url}).catch(function(){})});sh.append(ns)}
    A.append(waTop,sh);
    // a translated article has its own page (<lang>/war/<id>.html) only once the site has built it: until then (or when
    // the site does not build one for an older story) the share links point to the article's main page in this language,
    // so a link shared on WhatsApp never opens "Page not found" (owner's report, 30 Dec 2026)
    if(L!=='so'&&trOf(it)&&!it._preview&&window.fetch){fetch(url,{method:'HEAD',cache:'no-store'}).then(function(r){if(r.ok)return;
      var u2;try{u2=new URL('/war/'+encodeURIComponent(it._id)+'.html?lang='+L,location.origin).href}catch(e){return}
      var e2=encodeURIComponent(u2);url=u2;waHref='https://wa.me/?text='+encodeURIComponent('*'+title+'*\n'+u2);
      A.querySelectorAll('a[data-share=whatsapp]').forEach(function(x){x.href=waHref});
      sh.querySelectorAll('a').forEach(function(x){x.href=x.href.split(enc).join(e2)});enc=e2}).catch(function(){})}
    // imageSize 'small' (set per article in data/news/<id>.json): a smaller portrait photo, centred under the title
    var fig=el('figure','figure'+(it.imageSize==='small'?' small':''));fig.append(ph(it,'hero',true));
    if(imgUrl(it.image)){var fc=photoCaption(it);if(fc.childNodes.length)fig.append(fc)}
    else if(it.result&&it.result.score){var fr=el('figcaption');fr.append((F(it,'imageAlt')||'')+(it.result.provider?' · '+it.result.provider:''));fig.append(fr)}
    else{var fn=el('figcaption');fn.append(tr('noImg')+'.');fig.append(fn)}
    A.append(fig);
    var lb=liveBlock(it);if(lb)A.append(lb);liveWatch(it);
    var bd=soAttr(el('div','body'),isSo(it));var txt2=(body||sum||F(it,'title'));
    txt2.split(/\n+/).forEach(function(p){p=p.trim();if(!p)return;if(/^##\s+/.test(p))bd.append(el('h2','sub',p.replace(/^##\s+/,'')));else if(/^>\s*/.test(p)){var bq=el('blockquote','quote');bq.append(rich(el('p'),p.replace(/^>\s*/,'')));bd.append(bq)}else bd.append(rich(el('p'),p))});A.append(bd);
    // photo gallery under the text, like a social media post (owner's request, 15 Dec 2026): "gallery" = [{image, thumb, alt}],
    // the alt text of each photo per language in "<lang>.galleryAlts"; a click opens the full photo
    var gal=Array.isArray(it.gallery)?it.gallery:[];if(gal.length){var gx=trOf(it),galt=gx&&Array.isArray(gx.galleryAlts)?gx.galleryAlts:null;
      var gsec=el('section','gallery');var gt=F(it,'galleryTitle');if(gt)gsec.append(el('h2','sub',gt));var gg=el('div','ggrid');
      gal.forEach(function(g,gi){var gu=imgUrl(g&&g.image);if(!gu)return;var ga=el('a','gpic');ga.href=gu;ga.target='_blank';ga.rel='noopener';
        var gim=el('img');gim.src=imgUrl(g.thumb)||gu;gim.loading='lazy';gim.decoding='async';gim.alt=(galt&&typeof galt[gi]==='string'&&galt[gi])||g.alt||'';ga.append(gim);gg.append(ga)});
      gsec.append(gg);A.append(gsec)}
    // an official document attached as proof: page images (click for full size) and the original PDF
    var dcm=it.document;if(dcm&&typeof dcm==='object'){var dsec=el('section','docproof');var dt=F(it,'docTitle')||it.docTitle||'';if(dt)dsec.append(el('h2','sub',dt));
      (Array.isArray(dcm.pages)?dcm.pages:[]).forEach(function(pg,pi){var pu=imgUrl(pg);if(!pu)return;var pa=el('a','docpage');pa.href=pu;pa.target='_blank';pa.rel='noopener';var pim=el('img');pim.src=pu;pim.loading='lazy';pim.alt=(dt?dt+' · ':'')+(pi+1);pa.append(pim);dsec.append(pa)});
      var pdf=imgUrl(dcm.pdf);if(pdf){var pl=el('a','docpdf','PDF ↓');pl.href=pdf;pl.target='_blank';pl.rel='noopener';pl.setAttribute('download','');dsec.append(pl)}
      if(dsec.childNodes.length)A.append(dsec)}
    if(id===window.WARTABIYE_STORY){var tpn=topicsNav();if(tpn)A.append(tpn)}
    var waEnd=waBtn('wabig end');A.append(waEnd);
    // the Jobs page under every article (owner's request, 28 Dec 2026): job seekers create a profile, employers post a job
    if(!it._preview){var jp=el('a','jobspromo');jp.href=R('shaqooyin/')+'#samee-profile';var jt=el('span','jpt');jt.append(el('b',null,tr('jobsPromoT')),el('span',null,tr('jobsPromoS')));
      jp.append(el('span','jpi','💼'),jt,el('span','jpb',tr('jobsPromoB')));A.append(jp)}
    // sticky button on phones: shown once the top button has scrolled away, hidden again when the bottom one is on screen
    var waFab=waBtn('wafab');waFab.setAttribute('aria-hidden','true');waFab.tabIndex=-1;A.append(waFab);
    // (a scroll check, not an IntersectionObserver: a fast fling can jump the top button from below the screen to above it in one step)
    var waTick=0;function waChk(){waTick=0;if(!waFab.isConnected){removeEventListener('scroll',waOn);removeEventListener('resize',waOn);return}
      var h=innerHeight;waFab.classList.toggle('on',waTop.getBoundingClientRect().bottom<0&&waEnd.getBoundingClientRect().top>h)}
    function waOn(){if(!waTick)waTick=requestAnimationFrame(waChk)}
    addEventListener('scroll',waOn,{passive:true});addEventListener('resize',waOn);waOn();
    A.append(pollForStory(it._id||it.id));
    A.append(edFooter(it));
    var fch=followCh();if(fch)A.append(fch);
    A.append(tipBox());
    var ad=adSlot('article');if(ad){ad.style.marginTop='24px';A.append(ad)}
    // previous / next in the same section
    var sl=items.filter(function(x){return section(x)===s});var i=sl.indexOf(it);
    if(sl.length>1){var pg=el('nav','pager');pg.setAttribute('aria-label',tr('prev')+' / '+tr('next'));
      var nw=sl[i-1],old=sl[i+1];if(old){var pa=el('a','pv');pa.href=href(old);pa.append(el('small',null,'← '+tr('prev')),tEl('b',null,old,'title'));pg.append(pa)}else pg.append(el('span'));
      if(nw){var na=el('a','nx');na.href=href(nw);na.append(el('small',null,tr('next')+' →'),tEl('b',null,nw,'title'));pg.append(na)}A.append(pg)}
    // "Warar la xiriira" (6 stories on the same topic, with photos) and "Ugu akhriska badan" (5 most read), so a reader
    // who finishes one article finds the next one right away. Links stay in the language on screen.
    var rel=relatedOf(it,6);if(rel.length<6)rel=rel.concat(newestFirst(items.filter(function(x){return x!==it&&rel.indexOf(x)<0&&section(x)===s&&!x.sponsored&&hasPhoto(x)})).slice(0,6-rel.length));
    if(rel.length){var r=el('section','related');r.append(head(tr('related')));var g=el('div','rgrid');
      rel.forEach(function(x){var a=el('a');a.href=href(x);var c=catTag(x);a.append(ph(x));if(c)a.append(c);a.append(tEl('h4',null,x,'title'),meta(x));g.append(a)});r.append(g);A.append(r)}
    if(!it._preview){A.append(mostReadBox(it._id,rel.map(function(x){return x._id})));loadTop()}
    var bk=el('a','back',tr('back'));bk.href='./';A.append(bk);
    fillSide($('storySide'),[sideTrending(),adSlot('sidebar'),sideLatest(items.filter(function(x){return x!==it})),sideFollow()]);
  }

  // ---------- HUBS: Sport and World ----------
  function hashParams(h){var i=h.indexOf('?');var o={};if(i>=0)new URLSearchParams(h.slice(i+1)).forEach(function(v,k){o[k]=v});return o}
  function hubHash(base,o){var q=new URLSearchParams();Object.keys(o).forEach(function(k){if(o[k])q.set(k,o[k])});var s=q.toString();return '#'+base+(s?'?'+s:'')}
  function chip(label,on,hrefTo,count,icon){var a=el('a','chip');a.href=hrefTo;a.setAttribute('aria-pressed',String(!!on));a.setAttribute('role','button');if(icon)a.innerHTML=svg(icon);a.append(label);if(count!=null)a.append(el('small',null,String(count)));return a}
  function chipRow(labelTxt,nodes){var w=el('div');var k=el('label','k',labelTxt);var r=el('div','chips');nodes.forEach(function(n){r.append(n)});w.append(k,r);return w}
  var DECO={sports:'M100 10a90 90 0 1 0 0 180 90 90 0 0 0 0-180zM100 55l43 31-16 50H73L57 86zM100 10v45M143 86l42-14M127 136l26 38M73 136l-26 38M57 86L15 72',
    world:'M100 10a90 90 0 1 0 0 180 90 90 0 0 0 0-180zM10 100h180M100 10c40 40 40 140 0 180M100 10c-40 40-40 140 0 180M24 55h152M24 145h152'};
  DECO.somalia=DECO.world;DECO.soomaaliya=DECO.world;
  // text keys of the three news hubs: Sports (#ciyaaraha), World News (#caalamka), Somalia & East Africa (#bariga-afrika)
  var HUBK={sports:{t:'sportsTitle',s:'sportsSub',l:'latestSports',n:'noSports'},world:{t:'worldTitle',s:'worldSub',l:'latestWorld',n:'noWorld'},somalia:{t:'eaTitle',s:'eaSub',l:'latestEA',n:'noEA'},soomaaliya:{t:'soTitle',s:'soSub',l:'latestSo',n:'noSo'}};
  // the Somalia page (#soomaaliya, owner's decision of 9 Nov 2026): the Somalia stories of the regional feed ("country": "so")
  function inHub(x,kind){return kind==='soomaaliya'?section(x)==='somalia'&&x.country==='so':section(x)===kind}
  // Regions inside the Somalia page (1 Jan 2027, owner: "in the Somalia page, no new menu"): one button per federal member
  // state, Banaadir and SSC-Khaatumo (#soomaaliya?g=puntland). A story belongs to a region when its Somali title or summary
  // names the region or one of its main towns; a story may name two regions. Region names are proper names: the same in
  // every language except where a language writes them in its own script.
  var SO_REG=[
    ['banaadir',/muqdisho|banaadir|mogadishu|xamar\b/,{so:'Banaadir',en:'Banadir',ar:'بنادر',zh:'贝纳迪尔',ru:'Бенадир'}],
    ['somaliland',/somaliland|hargeys|hargeis|berbera|burco|boorama|ceerigaabo/,{so:'Somaliland',ar:'صوماليلاند',zh:'索马里兰',ru:'Сомалиленд'}],
    ['puntland',/puntland|garoowe|garowe|boosaaso|bosaso|qardho/,{so:'Puntland',ar:'بونتلاند',zh:'邦特兰',ru:'Пунтленд'}],
    ['galmudug',/galmudug|dhuusamareeb|cadaado|galgaduud|mudug|hobyo|gaalkacyo/,{so:'Galmudug',ar:'غلمدغ',zh:'加勒穆杜格',ru:'Галмудуг'}],
    ['hirshabeelle',/hirshabeelle|jowhar|beledweyne|beled weyne|hiiraan|shabeellaha dhexe/,{so:'Hirshabeelle',ar:'هيرشبيلي',zh:'希尔谢贝利',ru:'Хиршабелле'}],
    ['koonfur-galbeed',/koonfur galbeed|baydhabo|baidoa|bakool|shabeellaha hoose|afgooye|diinsoor|xudur/,{so:'Koonfur Galbeed',en:'South West',ar:'جنوب الغرب',fr:'Sud-Ouest',nl:'Zuidwest',it:'Sud-Ovest',de:'Südwest',tr:'Güney Batı',es:'Suroeste',zh:'西南州',ru:'Юго-Запад'}],
    ['jubbaland',/jubbaland|jubaland|kismaayo|kismayo|gedo\b|doolow|beled xaawo|garbahaarey|bardheere/,{so:'Jubbaland',ar:'جوبالاند',zh:'朱巴兰',ru:'Джубаленд'}],
    ['ssc-khaatumo',/\bssc\b|khaatumo|laascaanood|las anod/,{so:'SSC-Khaatumo',ar:'إس إس سي-خاتمة',zh:'SSC-卡图莫',ru:'SSC-Хаатумо'}]];
  var SO_REG_UI={so:['Gobollada','Dhammaan'],en:['Regions','All'],ar:['الولايات','الكل'],fr:['Régions','Toutes'],nl:['Regio’s','Alle'],it:['Regioni','Tutte'],de:['Regionen','Alle'],tr:['Bölgeler','Tümü'],es:['Regiones','Todas'],zh:['地区','全部'],ru:['Регионы','Все']};
  function soRegName(r){return r[2][L]||r[2].en||r[2].so}
  function soRegOf(x,key){var r=SO_REG.filter(function(g){return g[0]===key})[0];if(!r)return true;
    return r[1].test(((x.title||'')+' '+(x.summary||'')).toLowerCase())}
  function hubHead(kind){var h=el('section','hubhead '+kind);var w=el('div','wrap');var t=el('h1');t.append(tr(HUBK[kind].t));
    w.append(t);h.innerHTML='<svg class="deco" viewBox="0 0 200 200" aria-hidden="true"><path d="'+DECO[kind]+'"/></svg>';h.append(w);return h}
  // One unified feed per hub (owner's decision, 2026-11-01): no leagues, sports, regions or topic filters. Newest first.
  function renderHub(kind,h){
    if(!loaded&&h===window.WARTABIYE_ROUTE&&$('pageView').querySelector('.hubhead'))return;
    var V=$('pageView');V.innerHTML='';var P=hashParams(h);
    setTitle(tr(HUBK[kind].t));
    var all=newestFirst(items.filter(function(x){return inHub(x,kind)}));
    var reg=kind==='soomaaliya'&&SO_REG.some(function(r){return r[0]===P.g})?P.g:'',regRow=null;
    if(kind==='soomaaliya'){var ui=SO_REG_UI[L]||SO_REG_UI.en;
      regRow=chipRow(ui[0],[chip(ui[1],!reg,hubHash('soomaaliya',{}))].concat(SO_REG.map(function(r){
        var n=all.filter(function(x){return soRegOf(x,r[0])}).length;return n||reg===r[0]?chip(soRegName(r),reg===r[0],hubHash('soomaaliya',{g:r[0]}),n):null}).filter(Boolean)));
      regRow.className='soreg';if(reg){all=all.filter(function(x){return soRegOf(x,reg)});setTitle(tr(HUBK[kind].t)+' · '+soRegName(SO_REG.filter(function(r){return r[0]===reg})[0]))}}
    var list=all.slice(0,capOf(all));
    var lay=el('div','wrap layout');var main=el('div');var side=el('aside','sidebar');lay.append(main,side);
    function draw(){main.innerHTML='';var q='';var l=list;var hidden=L==='so'||reg?0:PART&&CNTS.so&&CNTS[L]?Math.max(0,(CNTS.so.hub[kind]||0)-(CNTS[L].hub[kind]||0)):ALL.filter(function(x){return inHub(x,kind)&&items.indexOf(x)<0}).length;if(hidden){var gp=trGap();if(gp){gp.firstChild.textContent=trf('trHidden',{n:hidden});main.append(gp)}}
      if(regRow){main.append(regRow);var pc=reg&&regRow.querySelector('[aria-pressed=true]');if(pc)requestAnimationFrame(function(){var y=scrollY;try{pc.scrollIntoView({block:'nearest',inline:'center'})}catch(e){}if(scrollY!==y)scrollTo(0,y)})}
      if(!l.length){main.append(head(tr(HUBK[kind].l)),el('p','empty',loaded?(q?tr('noMatch'):tr(HUBK[kind].n)):tr('loadingStory')));return}
      var lead=l[0];var rest=l.slice(1);
      main.append(head(tr(HUBK[kind].l)),cardsGrid([lead],true,'one'));
      // Ciyaaraha: live scores and the latest final results right under the lead story (assets/media.js scoreStrip)
      if(kind==='sports'&&window.WT_MEDIA&&WT_MEDIA.scoreStrip){var sh=el('div');main.append(sh);WT_MEDIA.scoreStrip(sh)}
      if(rest.length){var s2=el('section','secblock');var g=cardsGrid([]);s2.append(g);main.append(s2);
        var fc=fullCnt();pager(s2,rest,function(part){part.forEach(function(it){g.append(card(it))})},all.length>list.length||(fc&&fc.hub&&fc.hub[kind]||0)>list.length?'#raadi?s='+kind:null)}}
    draw();
    fillSide(side,[kind==='soomaaliya'?tipBox():null,adSlot('sidebar'),sideLatest(items.filter(function(x){return !inHub(x,kind)})),sideFollow()]);
    V.append(hubHead(kind),lay);
  }

  // ---------- LIVE NEWS (#wararka-tooska) ----------
  // A near-real-time timeline of the stories Wartabiye TV published in the last 24 hours, newest first, with the publisher's
  // own time in Africa/Nairobi time. While the page is open it reloads data/news.json every minute and marks new updates.
  // It says plainly when updates are delayed or there is no live coverage. A live video is shown only during a verified
  // live broadcast (assets/media.js liveState: YouTube API check or the admin's on-air switch); never a recorded video.
  var LN_DAY=24*3600e3,LN_DELAY=90*60e3,LN_NONE=6*3600e3,lnTimer=null,lnSeen=null;
  function eat(d){return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Nairobi',hour:'2-digit',minute:'2-digit',hour12:false}).format(d)}
  function lnList(){var now=Date.now();return items.filter(function(x){var t=new Date(x.publishedAt).getTime();return !x.sponsored&&!isNaN(t)&&now-t<LN_DAY&&t<=now+5*60e3})}
  function lnSecTag(it){var s=section(it);return el('span','lnsec s-'+s,tr(s==='sports'?'sports':s==='world'?'world':'eastAfrica'))}
  function lnItem(it,isNew){var li=el('li','lnitem'+(isBreaking(it)?' brk':'')+(isNew?' new':''));var d=new Date(it.publishedAt);
    var t=el('time');t.dateTime=it.publishedAt;t.append(el('b',null,it.timeVerified===false?'--:--':eat(d)),el('span',null,it.timeVerified===false?tr('timeUnverified'):ago(it.publishedAt)));
    var tx=el('div','lntx');var tg=el('p','lntags');if(isNew)tg.append(el('span','lnnew',tr('lnNew')));if(isBreaking(it))tg.append(el('span','cat red',tr('breaking')));tg.append(lnSecTag(it));tx.append(tg);
    var h=el('h3');var a=tEl('a',null,it,'title');a.href=href(it);h.append(a);tx.append(h);if(F(it,'summary'))tx.append(tEl('p',null,it,'summary'));tx.append(meta(it));
    li.append(t,tx);return li}
  function liveNewsTeaser(home){var l=lnList();if(home)l=noSport(l);l=l.slice(0,5);if(!l.length)return null;var s=el('section','secblock lnteaser');s.setAttribute('aria-label',tr('liveNewsNav'));
    s.append(head(tr('liveNewsNav'),'red','#wararka-tooska'));var ol=el('ol','lntl compact');l.forEach(function(it){ol.append(lnItem(it,false))});s.append(ol);return s}
  // LIVE updates written inside Wartabiye TV (tools/live_updates.py, every 5 minutes): a headline and two or three sentences
  // in our own words from the official newsroom feeds, with the PUBLISHER's time. Read from branch live-data (assets/media.js
  // liveFeed); the sources' names, links and times are kept in that file and in /admin/, not on the public timeline.
  var LU_REG=[['','wireAll'],['somalia','wireSomalia'],['eastafrica','wireEastAfrica'],['africa','wireAfrica'],['world','wireWorld']];
  function luT(u,f){var t=L!=='so'&&u[L]&&typeof u[L][f]==='string'&&u[L][f].trim();return t?{t:t,so:false}:{t:(u.so&&u.so[f])||'',so:L!=='so'}}
  function luOk(u,now){var t=new Date(u&&u.publishedAt).getTime();return !!(u&&u.id&&u.so&&u.so.title&&u.so.text)&&!isNaN(t)&&t<=now+5*60e3&&now-t<LN_DAY}
  function luItem(u,isNew){var li=el('li','lnitem lu'+(u.breaking?' brk':'')+(isNew?' new':''));li.id=u.id;var d=new Date(u.publishedAt);
    var t=el('time');t.dateTime=u.publishedAt;t.append(el('b',null,eat(d)),el('span',null,ago(u.publishedAt)));t.lastChild.setAttribute('data-ago',u.publishedAt);
    var tx=el('div','lntx');var tg=el('p','lntags');if(isNew)tg.append(el('span','lnnew',tr('lnNew')));if(u.breaking)tg.append(el('span','cat red',tr('breaking')));
    var rg=LU_REG.filter(function(r){return r[0]===u.region})[0];tg.append(el('span','lnsec s-'+(u.region==='world'?'world':'somalia'),tr(rg?rg[1]:'wireWorld')));
    if(u._n>1){var sb=el('button','lnstory',trf('luStory',{n:u._n}));sb.type='button';sb.setAttribute('data-story',u.story||u.id);tg.append(sb)}tx.append(tg);
    var h=luT(u,'title'),b=luT(u,'text');tx.append(soAttr(el('h3',null,h.t),h.so),soAttr(el('p','lubody',b.t),b.so));
    var m=el('div','meta');m.append(el('b',null,'Wartabiye TV'));if(u.corroborated>1)m.append(el('span','dot',trf('luCorrob',{n:u.corroborated})));tx.append(m);
    li.append(t,tx);return li}
  function renderLiveNews(){
    var V=$('pageView');V.innerHTML='';setTitle(tr('liveNewsNav'));
    var hh=el('section','hubhead livenews');var w=el('div','wrap');var h1=el('h1');h1.append(tr('lnTitle'));w.append(h1);
    hh.innerHTML='<svg class="deco" viewBox="0 0 200 200" aria-hidden="true"><path d="M100 30a70 70 0 1 0 0 140 70 70 0 0 0 0-140zM100 60v40l28 18M30 100H10M190 100h-20"/></svg>';hh.append(w);
    var lay=el('div','wrap layout');var main=el('div');var side=el('aside','sidebar');lay.append(main,side);V.append(hh,lay);
    // no public source-monitoring status here (owner's decision, 8 Nov 2026): check times, delays and errors are shown only
    // in /admin/ (Ilaha degdegga ah) and in the GitHub Actions logs
    // LIVE News is written news only (owner's decision, 9 Nov 2026 16:18): no video players or channel buttons here.
    // A status line (red LIVE only while new updates are arriving), a ticker of the newest headlines, then the timeline.
    var bar=el('div','lnbar');bar.setAttribute('role','status');bar.setAttribute('aria-live','polite');var tick=el('div','lntick');tick.hidden=true;
    // ONE timeline inside the site (owner's request, 9 Nov 2026: real content, not links to other websites): the LIVE updates
    // Wartabiye TV writes from the official newsroom feeds, and Wartabiye TV's own published stories, newest first.
    var tl=el('ol','lntl');var reg='';var chips=el('div','wirechips');
    LU_REG.forEach(function(r){var b=el('button','chip',tr(r[1]));b.type='button';b.setAttribute('aria-pressed',String(r[0]===reg));b.addEventListener('click',function(){reg=r[0];story='';[].forEach.call(chips.children,function(c){c.setAttribute('aria-pressed','false')});b.setAttribute('aria-pressed','true');draw([])});chips.append(b)});
    var sbar=el('div','lnback');sbar.hidden=true;main.append(bar,tick,head(tr('luTitle'),'red'),el('p','vnote',tr('luNote')),chips,sbar,tl);
    tl.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.lnstory');if(!b)return;story=b.getAttribute('data-story');draw([]);sbar.scrollIntoView({block:'start'})});
    fillSide(side,[sideTrending(),adSlot('sidebar'),sideFollow()]);
    var LU=null;
    function regOf(it){var s=section(it);if(s==='world')return 'world';if(s==='somalia')return it.region==='somalia'||!it.region?'somalia':'eastafrica';return 'sports'}
    function fits(r){return !reg||r===reg||(reg==='africa'&&(r==='eastafrica'||r==='somalia'))||(reg==='eastafrica'&&r==='somalia')}
    // red LIVE only when the newest update is under 60 minutes old AND the page's last data check succeeded in the last
    // 3 minutes; otherwise the time of the latest update, without a LIVE sign. Nothing here is a timer or made up.
    var lastOk=0,newest=0,active=0,story='';
    function drawBar(){bar.innerHTML='';var now=Date.now();var on=active&&now-active<60*60e3&&now-lastOk<3*60e3;
      var ob=h1.querySelector('.onair');if(ob)ob.remove();
      if(on){var b=el('span','onair lnon');b.append(el('i'),document.createTextNode(tr('lnLiveOn')));bar.append(b)}
      if(newest)bar.append(el('span','lnupd',trf('lnUpdated',{t:eat(new Date(newest))})));}
    function drawTick(l){tick.innerHTML='';l=l.slice(0,8);if(!l.length){tick.hidden=true;return}tick.hidden=false;var tr0=el('div','wttrack');var inner=el('div','wtinner');
      l.concat(l).forEach(function(x,i){var a=el('a');var t=x.u?luT(x.u,'title').t:F(x.a,'title');a.href=x.u?'#wararka-tooska?u='+x.u.id:href(x.a);
        if(x.u)a.addEventListener('click',function(e){var g=document.getElementById(x.u.id);if(g){e.preventDefault();g.scrollIntoView({block:'center',behavior:'smooth'})}});
        if(i>=l.length){a.setAttribute('aria-hidden','true');a.tabIndex=-1}a.append(el('b',null,eat(new Date(x.t))),document.createTextNode(' '+t));inner.append(a)});
      tr0.append(inner);tick.append(el('span','wtlab',tr('lnTick')),tr0)}
    function draw(added){var now=Date.now();tl.innerHTML='';
      var ups=(LU&&Array.isArray(LU.items)?LU.items:[]).filter(function(u){return luOk(u,now)}).map(function(u){return {t:new Date(u.publishedAt).getTime(),u:u,id:u.id,r:u.region}});
      var own=lnList().map(function(it){return {t:new Date(it.publishedAt).getTime(),a:it,id:it._id,r:regOf(it)}});
      var cnt={};ups.forEach(function(x){var k=x.u.story||x.u.id;cnt[k]=(cnt[k]||0)+1});ups.forEach(function(x){x.u._n=cnt[x.u.story||x.u.id]});
      var all=ups.concat(own).sort(function(a,b){return b.t-a.t});newest=all.length?all[0].t:0;
      // active coverage: the newest written LIVE update or breaking story (not a routine article)
      active=all.filter(function(x){return x.u||isBreaking(x.a)}).reduce(function(m,x){return Math.max(m,x.t)},0);drawTick(all);drawBar();
      var l=all.filter(function(x){return story?(x.u&&(x.u.story||x.u.id)===story):fits(x.r)});
      sbar.innerHTML='';sbar.hidden=!story;if(story){var bb=el('button','chip',tr('luAll'));bb.type='button';bb.addEventListener('click',function(){story='';draw([])});sbar.append(bb)}
      if(!lnSeen){lnSeen={};l.forEach(function(x){lnSeen[x.id]=1})}
      var fresh={};(added||[]).forEach(function(id){fresh[id]=1});
      if(!l.length)tl.append(el('li','empty',loaded&&LU!==null?tr('luEmpty'):tr('loadingStory')));
      l.slice(0,80).forEach(function(x){tl.append(x.u?luItem(x.u,!!fresh[x.id]):lnItem(x.a,!!fresh[x.id]))});
      var hid=(location.hash.split('?')[1]||'').match(/(?:^|&)u=([\w-]+)/);if(hid&&!draw.jumped){var tgt=document.getElementById(hid[1]);if(tgt){draw.jumped=1;tgt.scrollIntoView({block:'center'})}}}
    function loadLU(){if(!window.WT_MEDIA||!WT_MEDIA.liveFeed){LU={items:[]};return Promise.resolve([])}
      return WT_MEDIA.liveFeed('live-updates.json',20000).then(function(d){var before={};(LU&&LU.items||[]).forEach(function(u){before[u.id]=1});var first=LU===null;LU=d&&Array.isArray(d.items)?d:{items:[]};
        return first?[]:LU.items.filter(function(u){return !before[u.id]}).map(function(u){return u.id})}).catch(function(){if(LU===null)LU={items:[]};return []})}
    draw();loadLU().then(function(){lastOk=Date.now();draw()});
    if(lnTimer)clearInterval(lnTimer);
    lnTimer=setInterval(function(){
      if((location.hash||'').slice(1).split('?')[0]!=='wararka-tooska'&&window.WARTABIYE_ROUTE!=='wararka-tooska'){clearInterval(lnTimer);lnTimer=null;return}
      // every 30 seconds: new stories and LIVE updates appear at the top without reloading the page
      var ok=true;Promise.all([reloadNews().catch(function(){ok=false;return []}),loadLU()]).then(function(r){if(ok)lastOk=Date.now();draw(r[0].concat(r[1]))})},30000);
  }
  // reload data/news.json (LIVE News page): returns the ids of stories that were not there before; refreshes the ticker
  function reloadNews(){return getNews().then(function(j){return needLang(L).then(function(){return j},function(){return j})}).then(function(j){var before={};ALL.forEach(function(x){before[x._id]=1});
    var fr=keepTexts(newsList(j));if(j.top&&j.since){var sn={};fr.forEach(function(x){sn[x._id]=1});fr=fr.concat(ALL.filter(function(x){return !sn[x._id]&&String(x.publishedAt||'')<j.since}))}ALL=fr;
    if(j.lastRunAt)window.WARTABIYE_LAST_RUN=j.lastRunAt;window.WARTABIYE_LAST_OK=j.lastSuccessAt||j.lastRunAt||null;syncItems();renderTicker();
    return items.filter(function(x){return !before[x._id]}).map(function(x){return x._id})})}

  // ---------- VIDEO NEWS (#muuqaal), LIVE TV (#toos), LIVE SPORTS (#ciyaaraha-toos): assets/media.js ----------
  function mediaCore(){return {$:$,el:el,tr:tr,trf:trf,lang:function(){return L},svg:svg,imgUrl:imgUrl,safeUrl:safeUrl,adText:adText,soAttr:soAttr,getJSON:getJSON,
    hashParams:hashParams,hubHash:hubHash,chip:chip,chipRow:chipRow,head:head,fillSide:fillSide,adSlot:adSlot,sideFollow:sideFollow,sideLatest:sideLatest,
    items:function(){return items},section:section,sec:sec,setTitle:setTitle,dayMonthYear:dayMonthYear,dayMonth:dayMonth,fullDate:fullDate,parts:parts,ymd:ymd,LANGS:LANGS}}
  function mediaPage(fn,h){var V=$('pageView');if(window.WT_MEDIA&&WT_MEDIA[fn])WT_MEDIA[fn](h);else{V.innerHTML='';V.append(el('p','empty wrap',tr('loadError').replace('{e}','media.js')))}}

  // ---------- ADVANCED SEARCH ----------
  function renderSearch(h){
    var V=$('pageView');V.innerHTML='';var P=hashParams(h);setTitle(tr('advSearch'));
    var w=el('div','wrap page');w.append(head(tr('advSearch')));
    var f=el('form','sform');f.setAttribute('role','search');
    function fld(lab,node){var l=el('label');l.append(lab,node);return l}
    var q=el('input');q.type='search';q.value=P.q||'';q.name='q';
    var c=el('select');c.name='c';[['',tr('any')]].concat(CATS.map(function(k){return [k,catName(k)]})).forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];if(P.c===o[0])op.selected=true;c.append(op)});
    var s=el('select');s.name='s';[['',tr('any')],['soomaaliya',tr('somaliaNav')],['somalia',tr('somalia')],['world',tr('world')],['sports',tr('sports')]].forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];if(P.s===o[0])op.selected=true;s.append(op)});
    var fd=el('input');fd.type='date';fd.name='f';fd.value=P.f||'';var td=el('input');td.type='date';td.name='to';td.value=P.to||'';
    var go=el('button',null,tr('doSearch'));go.type='submit';
    f.append(fld(tr('keyword'),q),fld(tr('category'),c),fld(tr('section'),s),fld(tr('fromDate'),fd),fld(tr('toDate'),td),go);
    var clr=el('a','clr',tr('clear'));clr.href='#raadi';
    f.addEventListener('submit',function(e){e.preventDefault();location.hash=hubHash('raadi',{q:q.value.trim(),c:c.value,s:s.value,f:fd.value,to:td.value}).slice(1)});
    w.append(f);
    var qq=(P.q||'').trim().toLowerCase();var res=items.filter(function(x){
      if(qq&&!matches(x,qq))return false;if(P.c&&x.category!==P.c)return false;if(P.s==='soomaaliya'){if(!inHub(x,'soomaaliya'))return false}else if(P.s&&section(x)!==P.s)return false;
      var d=new Date(x.publishedAt);if(isNaN(d))return !(P.f||P.to);var dd=ymd(d);if(P.f&&dd<P.f)return false;if(P.to&&dd>P.to)return false;return true});
    var info=el('div','blockhead');info.append(el('h2',null,trf('results',{n:res.length})));if(qq||P.c||P.s||P.f||P.to)info.append(clr);w.append(info);
    // the archive: every matching story, newest first by the publisher's time, 20 at a time ("Load more")
    var LI=el('div','list');w.append(LI);if(res.length)pager(LI,newestFirst(res),function(part){part.forEach(function(it){LI.append(row(it))})},null);else w.append(el('p','empty',tr('noMatch')));
    V.append(w);
  }

  // ---------- SAVED ----------
  function renderSaved(){
    var V=$('pageView');V.innerHTML='';setTitle(tr('saved'));var w=el('div','wrap page');w.append(head(tr('saved')),el('p','trend-note',tr('savedNote')));
    var ids=savedIds();var l=ids.map(function(id){return items.find(function(x){return x._id===id})}).filter(Boolean);
    if(!l.length)w.append(el('p','empty',tr('savedEmpty')));else w.append(cardsGrid(l,false,'c4'));V.append(w);
  }

  // ---------- NEWS BY DATE: Today / Week / Month / Year (owner's request, 25 Dec 2026) ----------
  // #xilli?w=day|week|month|year[&o=<periods back>][&k=<part>]. Every period is split into smaller parts, in Mogadishu
  // time (EAT): Today in blocks of 2 hours, a week (Monday to Sunday) by day, a month by week (1-7, 8-14, 15-21, 22-28, 29-31) and a
  // year by month. With no part chosen, each part shows its newest stories and a link to all of them; "Previous" and
  // "Next" move one period back or forward. Only the stories the reader's language has are listed (as everywhere else).
  var TP_MODES=['day','week','month','year'],TP_TAB={day:'tpDay',week:'tpWeek',month:'tpMonth',year:'tpYear'},
    TP_SUB={day:'tpDaySub',week:'tpWeekSub',month:'tpMonthSub',year:'tpYearSub'},TP_PARTS={day:'tpHours',week:'tpDays',month:'tpWeeks',year:'tpMonths'},
    TP_EACH={day:8,week:6,month:6,year:6};
  function tpParams(h){var P=hashParams(h);var w=TP_MODES.indexOf(P.w)>=0?P.w:'day';var o=Math.max(0,Math.min(500,parseInt(P.o,10)||0));return {w:w,o:o,k:P.k||''}}
  // the whole list is needed for a month, a year or any earlier period (the first, small list holds only the last 8 days)
  function tpNeedsAll(h){var p=tpParams(h);return p.w==='month'||p.w==='year'||p.o>0}
  function eatD(t){return new Date(t+EAT_MS)}  // read with getUTC*: the date and time in Mogadishu
  function tpRange(w,o){var now=Date.now(),d0=Math.floor((now+EAT_MS)/864e5)*864e5-EAT_MS,n=eatD(now),y=n.getUTCFullYear(),m=n.getUTCMonth(),s;
    if(w==='day'){s=d0-o*864e5;return [s,s+864e5]}
    if(w==='week'){s=d0-((eatD(d0).getUTCDay()+6)%7)*864e5-o*7*864e5;return [s,s+7*864e5]}
    if(w==='month')return [Date.UTC(y,m-o,1)-EAT_MS,Date.UTC(y,m-o+1,1)-EAT_MS];
    return [Date.UTC(y-o,0,1)-EAT_MS,Date.UTC(y-o+1,0,1)-EAT_MS]}
  function p2(n){return String(n).padStart(2,'0')}
  function tpKey(w,t,s){var e=eatD(t);if(w==='day')return 'h'+(Math.floor(e.getUTCHours()/2)*2);if(w==='week')return 'd'+Math.floor((t-s)/864e5);if(w==='month')return 'w'+(Math.floor((e.getUTCDate()-1)/7)+1);return 'm'+e.getUTCMonth()}
  function monthYear(d){if(L!=='so')return fmt(d,{month:'long',year:'numeric'});var p=parts(d);return MONTHS[p.m]+' '+p.y}
  function monthName(d){if(L!=='so')return fmt(d,{month:'long'});return MONTHS[parts(d).m]}
  function dayRange(a,b){var x=new Date(a+12*3600e3),y=new Date(b-12*3600e3);var px=parts(x),py=parts(y);
    if(px.m===py.m&&px.y===py.y&&L==='so')return px.d+'–'+py.d+' '+MONTHS[px.m]+' '+px.y;return dayMonth(x)+' – '+dayMonthYear(y)}
  // the label of one part: [short label for its button, heading of its block]
  function tpLabel(w,k,s){var n=+k.slice(1);
    if(w==='day')return [p2(n)+':00–'+p2(n+2)+':00',p2(n)+':00 – '+p2(n+1)+':59 (EAT)'];
    if(w==='week'){var d=new Date(s+n*864e5+12*3600e3);var sh=L==='so'?DAYS[parts(d).wd]+' '+parts(d).d:fmt(d,{weekday:'short',day:'numeric'});return [sh,fullDate(d)]}
    if(w==='month'){var mid=new Date(s+12*3600e3),p=parts(mid),last=new Date(Date.UTC(p.y,p.m+1,0)).getUTCDate();var a=s+(n-1)*7*864e5,b=s+Math.min(n*7,last)*864e5;
      return [trf('tpWeekN',{n:n}),trf('tpWeekN',{n:n})+' · '+dayRange(a,b)]}
    var md=new Date(Date.UTC(new Date(s+EAT_MS).getUTCFullYear(),n,15));return [monthName(md),monthYear(md)]}
  function tpTitle(w,r){var a=new Date(r[0]+12*3600e3);if(w==='day')return fullDate(a);if(w==='week')return dayRange(r[0],r[1]);if(w==='month')return monthYear(a);return String(parts(a).y)}
  // the bar at the top of every page: the current choice is marked
  function tpMark(h){var p=h!=null?tpParams(h):null;document.querySelectorAll('#tpBar [data-tp],#tpHead [data-tp]').forEach(function(a){var on=!!p&&a.dataset.tp===p.w;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})}
  // small line icons of the four choices (also in the header, index.html); always with their own size
  var TP_ICO={day:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',week:'<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h1M11.5 14h1M15.5 14h1"/>',
    month:'<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M7 13.5h10M7 16.5h10"/>',year:'<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.4 6.9 19.1l1-5.6-4.1-4 5.7-.8z"/>'};
  function tpIco(w,n){var s=n||18;return '<svg viewBox="0 0 24 24" width="'+s+'" height="'+s+'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+TP_ICO[w]+'</svg>'}
  function renderTime(h){
    var V=$('pageView');V.innerHTML='';var p=tpParams(h),w=p.w,r=tpRange(w,p.o);
    setTitle(tr(TP_TAB[w])+' · '+tr('tpLabel'));
    var pg=el('div','wrap page tpage');
    // the four choices are in the header (#tpHead) or the slim bar (#tpBar, index.html); here: the period as a big card,
    // with Previous / Next and the number of stories (premium look, owner's request 25 Dec 2026)
    var hero=el('section','tphero');hero.dataset.w=w;
    var prev=el('a','tpprev');prev.href=hubHash('xilli',{w:w,o:String(p.o+1)});prev.setAttribute('aria-label',tr('tpPrev'));prev.title=tr('tpPrev');
    var next=el('a','tpnext');next.setAttribute('aria-label',tr('tpNext'));next.title=tr('tpNext');if(p.o>0)next.href=hubHash('xilli',{w:w,o:p.o>1?String(p.o-1):''});else{next.setAttribute('aria-disabled','true');next.className+=' off'}
    var ttl=el('div','tpttl');var kk=el('span','tpkick');kk.innerHTML=tpIco(w,16);kk.append(tr(TP_TAB[w]));var stat=el('div','tpstat');
    ttl.append(kk,el('h1',null,tpTitle(w,r)),stat);  // (owner, 25 Dec 2026) no description line under the date
    hero.append(prev,ttl,next);pg.append(hero);
    if(!loaded){pg.append(el('p','empty',loadError?tr('loadError').replace('{e}',loadError):tr('mosaicLoading')+'…'));V.append(pg);return}
    if(PART&&tpNeedsAll(h)){pg.append(el('p','empty',tr('mosaicLoading')+'…'));V.append(pg);return}  // route() asked for the whole list; it draws again
    // the news list could not be read: say so (and offer a refresh) instead of "no news in this period"
    if(loadError&&!ALL.length){var er=el('p','empty',tr('loadError').replace('{e}',loadError));pg.append(er);V.append(pg);return}
    // no earlier period with stories: no "Previous"
    var oldest=Infinity;ALL.forEach(function(x){var t=tms(x);if(t&&t<oldest)oldest=t});if(!PART&&oldest>=r[0]){prev.removeAttribute('href');prev.setAttribute('aria-disabled','true');prev.className+=' off'}
    var gp=trGap();if(gp)pg.append(gp);
    var inP=newestFirst(items.filter(function(x){var t=tms(x);return t>=r[0]&&t<r[1]}));
    var G={},order=[];inP.forEach(function(x){var k=tpKey(w,tms(x),r[0]);if(!G[k]){G[k]=[];order.push(k)}G[k].push(x)});
    stat.append(el('b',null,trf('tpCount',{n:inP.length})));
    if(!inP.length){pg.append(el('p','empty',tr('tpEmpty')));V.append(pg);return}
    // the parts in calendar order (00:00 → 22:00, Monday → Sunday, week 1 → 5, January → December), as tiles with their count
    var asc=order.slice().sort(function(a,b){return (+a.slice(1))-(+b.slice(1))});var k=G[p.k]?p.k:'';
    function tile(label,on,to,n){var a=el('a','tptile'+(on?' on':''));a.href=to;if(on)a.setAttribute('aria-current','true');a.append(el('b',null,label),el('small',null,trf('tpCount',{n:n})));return a}
    var tw=el('div','tpparts');tw.append(el('span','k',tr(TP_PARTS[w])));var tl=el('div','tptiles');
    tl.append(tile(tr('tpAll'),!k,hubHash('xilli',{w:w,o:p.o?String(p.o):'',k:''}),inP.length));
    asc.forEach(function(g){tl.append(tile(tpLabel(w,g,r[0])[0],g===k,hubHash('xilli',{w:w,o:p.o?String(p.o):'',k:g}),G[g].length))});
    tw.append(tl);pg.append(tw);
    function gh(g,n,more){var hb=el('div','tpgh');hb.append(el('i'),el('h2',null,tpLabel(w,g,r[0])[1]));
      if(more){var a=el('a','tpall',tr('seeAll')+' · '+n);a.href=hubHash('xilli',{w:w,o:p.o?String(p.o):'',k:g});hb.append(a)}else hb.append(el('span','tpn',trf('tpCount',{n:n})));return hb}
    if(k){var sb=el('section','tpgroup');sb.append(gh(k,G[k].length,false));var LI=el('div','list');sb.append(LI);pg.append(sb);V.append(pg);
      pager(LI,G[k],function(part){part.forEach(function(it){LI.append(row(it))})},null);
      var top=tw.getBoundingClientRect().top+window.scrollY-90;if(window.scrollY>top)window.scrollTo(0,top);return}
    // (owner, 25 Dec 2026: "separate them, now they are mixed") every part is its own box, newest part first, with its
    // newest headlines only; a click on a box or a tile shows that part's stories alone, under its own heading
    var grid=el('div','tpgrid');
    order.forEach(function(g){var n=G[g].length,to=hubHash('xilli',{w:w,o:p.o?String(p.o):'',k:g});var bx=el('section','tpbox');
      var hd=el('a','tpbh');hd.href=to;hd.append(el('h2',null,tpLabel(w,g,r[0])[1]),el('span','tpn',trf('tpCount',{n:n})));bx.append(hd);
      var ul=el('div','tpitems');G[g].slice(0,4).forEach(function(it){var a=el('a','tpitem');a.href=href(it);var d=new Date(it.publishedAt),pt=parts(d);
        var tx=el('span','tx');tx.append(tEl('b',null,it,'title'),el('small',null,(w==='day'?'':dayMonth(d)+' · ')+pt.t));a.append(ph(it,null,false,'96px'),tx);ul.append(a)});
      bx.append(ul);var ft=el('a','tpall',tr('tpAll')+' · '+trf('tpCount',{n:n})+' →');ft.href=to;bx.append(ft);grid.append(bx)});
    pg.append(grid);V.append(pg);
  }

  // ---------- STATIC PAGES (data/pages.json, editable in /admin/) ----------
  var PAGE_ROUTES={'nagu-saabsan':'about',asturnaanta:'privacy',anshaxa:'editorial','siyaasadda-xayeysiiska':'adpolicy',saxitaannada:'corrections',shuruudaha:'terms'};
  function pageText(p){if(!p)return null;var t=p[L]&&p[L].title?p[L]:p.so;return t?{t:t,so:t===p.so&&L!=='so'}:null}
  // (7 Dec 2026) these texts are loaded only when one of these pages is opened, not on every page
  var pagesP=null;
  function needPages(){if(pagesP)return pagesP;pagesP=getJSON('data/pages.json').then(function(j){PAGES=j;route()},function(e){pagesP=null;PAGES=PAGES||{};console.error('Wartabiye: pages.json load failed',e);route()});return pagesP}
  // [words](#route) and [address](mailto:…) in these texts become links (same rule as tools/build_pages.py page_inline); nothing else is HTML
  function pageRich(e,t){var rx=/\[([^\]\n]+)\]\((#[a-z0-9-]+|mailto:[^)\s]+)\)/g,m,i=0;t=String(t);
    while((m=rx.exec(t))){if(m.index>i)e.append(t.slice(i,m.index));var a=el('a',null,m[1]);a.href=m[2];e.append(a);i=rx.lastIndex}
    if(i<t.length)e.append(t.slice(i));return e}
  function renderStatic(key){
    var V=$('pageView');V.innerHTML='';var w=el('div','wrap page');var d=el('article','doc');w.append(d);V.append(w);
    if(!PAGES&&!pagesP){needPages()}
    var x=pageText(PAGES&&PAGES[key]);if(!x){d.append(el('p','empty',loaded&&PAGES?tr('notFound'):tr('loadingStory')));return}
    var t=x.t;soAttr(d,x.so);setTitle(t.title);d.append(el('h1',null,t.title));if(t.intro)d.append(el('p','intro',t.intro));
    (t.sections||[]).forEach(function(s){if(s.h)d.append(el('h2',null,s.h));String(s.p||'').split(/\n+/).forEach(function(line){line=line.trim();if(!line)return;
      if(/^[-•] /.test(line)){var ul=d.lastChild&&d.lastChild.tagName==='UL'?d.lastChild:d.appendChild(el('ul'));ul.append(pageRich(el('li'),line.slice(2)))}else d.append(pageRich(el('p'),line))})});
    if(PAGES.updated)d.append(el('p','upd',(L==='so'?'La cusbooneysiiyay: ':L==='ar'?'آخر تحديث: ':L==='fr'?'Mis à jour : ':L==='nl'?'Laatst bijgewerkt: ':L==='it'?'Ultimo aggiornamento: ':L==='de'?'Zuletzt aktualisiert: ':L==='tr'?'Son güncelleme: ':L==='es'?'Última actualización: ':L==='zh'?'最后更新：':L==='ru'?'Последнее обновление: ':'Last updated: ')+dayMonthYear(new Date(PAGES.updated+'T12:00:00+03:00'))));
    var c=el('p');var a=el('a','btn primary',tr('contact'));a.href='#xiriir';c.append(a);c.style.marginTop='22px';d.append(c);
  }

  // ---------- FORMS (contact + advertising request): validation, honeypot, timing check; sent privately to the form service ----------
  function formCfg(){var f=SITE&&SITE.forms||{};return {key:typeof f.accessKey==='string'?f.accessKey.trim():'',endpoint:safeUrl(f.endpoint)||'https://api.web3forms.com/submit'}}
  function field(type,name,label,req,extra){
    var l=el('label');var lab=el('span',null,label);if(!req)lab.append(' ',el('small',null,tr('fOptional')));l.append(lab);
    var i=type==='textarea'?el('textarea'):type==='select'?el('select'):el('input');if(type!=='textarea'&&type!=='select')i.type=type;i.name=name;if(req)i.required=true;
    if(extra)Object.keys(extra).forEach(function(k){if(k==='options')extra.options.forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];i.append(op)});else i.setAttribute(k,extra[k])});
    var er=el('span','err');er.id='e-'+name+'-'+Math.random().toString(36).slice(2,7);i.setAttribute('aria-describedby',er.id);l.append(i,er);return l;
  }
  function buildForm(kind,fields,subjectFn,sendLabel,mail){
    var f=el('form','form');f.noValidate=true;var started=Date.now();
    fields.forEach(function(x){f.append(x)});
    var hp=el('label','hp');hp.setAttribute('aria-hidden','true');var hpi=el('input');hpi.type='checkbox';hpi.name='botcheck';hpi.tabIndex=-1;hpi.autocomplete='off';hp.append('Do not tick',hpi);f.append(hp);
    var cs=el('label','chk');var cb=el('input');cb.type='checkbox';cb.name='consent';cb.required=true;cs.append(cb,el('span',null,tr('fConsent')));var cer=el('span','err');f.append(cs,cer);
    var pv=el('p','priv');pv.innerHTML=svg('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z');pv.append(tr('fPrivate'));
    var pl=el('a',null,' '+tr('privacy')+' →');pl.href='#asturnaanta';pl.style.color='var(--link)';pv.append(pl);f.append(pv);
    var btn=el('button','send',sendLabel||tr('fSend'));btn.type='submit';var st=el('p','status');st.hidden=true;st.setAttribute('role','status');f.append(btn,st);
    var cfg=formCfg();if(!cfg.key&&mail&&mail.to){var mn=el('p','trend-note',mail.note);f.append(mn)}else if(!cfg.key){var off=el('p','status bad',tr('fOff'));off.setAttribute('role','note');f.append(off)}
    function check(){var ok=true;f.querySelectorAll('input,textarea,select').forEach(function(i){if(i.name==='botcheck')return;var er=i.type==='checkbox'?cer:document.getElementById(i.getAttribute('aria-describedby'));var v=(i.type==='checkbox'?(i.checked?'1':''):i.value.trim());var m='';
      if(i.required&&!v)m=tr('fRequired');else if(v&&i.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v))m=tr('fBadEmail');else if(v&&i.type==='tel'&&!/^\+?[0-9 ()-]{7,20}$/.test(v))m=tr('fBadPhone');
      if(i.maxLength>0&&v.length>i.maxLength)m=tr('fRequired');i.setAttribute('aria-invalid',m?'true':'false');if(er)er.textContent=m;if(m&&ok){ok=false;i.focus()}});return ok}
    f.addEventListener('submit',async function(e){e.preventDefault();st.hidden=true;if(!check())return;
      if(hpi.checked)return; // a bot ticked the hidden box: drop silently
      if(Date.now()-started<3000){st.hidden=false;st.className='status bad';st.textContent=tr('fTooFast');return}
      var last=parseInt(lsGet(LS.sent),10)||0;if(Date.now()-last<60000){st.hidden=false;st.className='status bad';st.textContent=tr('fTooFast');return}
      var cfg=formCfg();
      // no form service key yet: the request opens in the visitor's own e-mail app, addressed to the contact e-mail set in /admin/
      if(!cfg.key&&mail&&mail.to){var md={};f.querySelectorAll('input,textarea,select').forEach(function(i){if(i.name&&i.name!=='botcheck'&&i.name!=='consent'&&i.value.trim())md[i.name]=i.value.trim()});
        var lines=[].map.call(f.querySelectorAll('label'),function(l){var i=l.querySelector('input:not([type=checkbox]),textarea,select');var sp=l.querySelector('span');return i&&md[i.name]&&sp?sp.firstChild.textContent.trim()+': '+md[i.name]:null}).filter(Boolean);
        location.href='mailto:'+mail.to+'?subject='+encodeURIComponent(subjectFn(md))+'&body='+encodeURIComponent(lines.join('\n\n'));
        st.hidden=false;st.className='status ok';st.textContent=mail.opened.replace('{e}',mail.to);return}
      if(!cfg.key){st.hidden=false;st.className='status bad';st.textContent=tr('fOff');return}
      var data={access_key:cfg.key,from_name:'Wartabiye TV website',botcheck:false,form:kind,language:L,page:location.href.split('#')[0]};
      f.querySelectorAll('input,textarea,select').forEach(function(i){if(i.name&&i.name!=='botcheck'&&i.name!=='consent')data[i.name]=i.value.trim()});
      data.subject=subjectFn(data);if(data.email)data.replyto=data.email;
      btn.disabled=true;btn.textContent=tr('fSending');
      try{var r=await fetch(cfg.endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(data)});var j=await r.json().catch(function(){return {}});
        if(!r.ok||j.success===false)throw new Error(j.message||('HTTP '+r.status));
        lsSet(LS.sent,String(Date.now()));f.reset();st.hidden=false;st.className='status ok';st.textContent=tr('fSent');started=Date.now()}
      catch(err){st.hidden=false;st.className='status bad';st.textContent=tr('fError')}
      btn.disabled=false;btn.textContent=sendLabel||tr('fSend')});
    return f;
  }

  // ---------- CONTACT ----------
  // "Warka u soo dir" (1 Jan 2027, owner's pick): readers send a news tip, where it happened and a link to their photo or
  // video. It is the contact form with the topic "News tip" (#xiriir?u=war): it reaches the newsroom's email privately,
  // like every form, and nothing is published without the newsroom checking it. The boxes that lead here: under every
  // article and on the Somalia page.
  var TIP={so:['U soo dir war','Ma aragtay wax ka dhacay deegaankaaga? Noo soo dir warka, sawirka ama muuqaalka. Tifaftirayaasha Wartabiye TV ayaa hubinaya kahor inta aan la daabicin.','U soo dir warka','Meesha uu ka dhacay (magaalada / degmada)','Link-ga sawirka ama muuqaalka (Google Drive, WhatsApp, Facebook …)','Warka aad soo dirayso: maxaa dhacay, goorma?'],
    en:['Send us news','Did something happen where you live? Send us the story, a photo or a video. Wartabiye TV’s editors check everything before it is published.','Send your story','Where did it happen (town / district)','Link to your photo or video (Google Drive, WhatsApp, Facebook …)','Your story: what happened, and when?'],
    ar:['أرسل لنا خبراً','هل حدث شيء في منطقتك؟ أرسل لنا الخبر أو صورة أو فيديو. يتحقق محررو Wartabiye TV من كل شيء قبل النشر.','أرسل خبرك','مكان الحدث (المدينة / المنطقة)','رابط الصورة أو الفيديو (Google Drive أو WhatsApp أو Facebook …)','خبرك: ماذا حدث ومتى؟'],
    fr:['Envoyez-nous une info','Il s’est passé quelque chose près de chez vous ? Envoyez-nous l’info, une photo ou une vidéo. La rédaction de Wartabiye TV vérifie tout avant publication.','Envoyer votre info','Lieu (ville / district)','Lien vers votre photo ou vidéo (Google Drive, WhatsApp, Facebook …)','Votre info : que s’est-il passé, et quand ?'],
    nl:['Stuur ons nieuws','Is er iets gebeurd bij jou in de buurt? Stuur ons het verhaal, een foto of een video. De redactie van Wartabiye TV controleert alles voor publicatie.','Stuur je verhaal','Waar gebeurde het (stad / district)','Link naar je foto of video (Google Drive, WhatsApp, Facebook …)','Je verhaal: wat gebeurde er, en wanneer?'],
    it:['Inviaci una notizia','È successo qualcosa dove vivi? Inviaci la notizia, una foto o un video. La redazione di Wartabiye TV verifica tutto prima della pubblicazione.','Invia la tua notizia','Dove è successo (città / distretto)','Link alla tua foto o al video (Google Drive, WhatsApp, Facebook …)','La tua notizia: cosa è successo e quando?'],
    de:['Schicken Sie uns Nachrichten','Ist bei Ihnen etwas passiert? Schicken Sie uns die Meldung, ein Foto oder ein Video. Die Redaktion von Wartabiye TV prüft alles vor der Veröffentlichung.','Meldung senden','Wo ist es passiert (Stadt / Bezirk)','Link zu Ihrem Foto oder Video (Google Drive, WhatsApp, Facebook …)','Ihre Meldung: Was ist passiert, und wann?'],
    tr:['Bize haber gönderin','Bölgenizde bir şey mi oldu? Haberi, bir fotoğraf ya da video gönderin. Wartabiye TV editörleri yayından önce her şeyi doğrular.','Haberinizi gönderin','Nerede oldu (şehir / ilçe)','Fotoğraf veya video bağlantısı (Google Drive, WhatsApp, Facebook …)','Haberiniz: ne oldu, ne zaman?'],
    es:['Envíanos una noticia','¿Ha pasado algo donde vives? Envíanos la noticia, una foto o un vídeo. La redacción de Wartabiye TV lo verifica todo antes de publicarlo.','Envía tu noticia','Dónde ocurrió (ciudad / distrito)','Enlace a tu foto o vídeo (Google Drive, WhatsApp, Facebook …)','Tu noticia: ¿qué pasó y cuándo?'],
    zh:['向我们报料','您所在的地方发生了什么事吗？请把新闻、照片或视频发给我们。Wartabiye TV 编辑部会在发布前核实所有内容。','发送报料','发生地点（城市 / 地区）','照片或视频链接（Google Drive、WhatsApp、Facebook 等）','您的报料：发生了什么？何时发生？'],
    ru:['Пришлите нам новость','Что-то случилось там, где вы живёте? Пришлите нам новость, фото или видео. Редакция Wartabiye TV проверяет всё перед публикацией.','Отправить новость','Где это произошло (город / район)','Ссылка на фото или видео (Google Drive, WhatsApp, Facebook …)','Ваша новость: что произошло и когда?']};
  function tipT(){return TIP[L]||TIP.en}
  // ---------- BUSINESS DIRECTORY (#ganacsiyada, 1 Jan 2027, owner's pick) ----------
  // Paid listings entered in /admin/ → "Tusaha Ganacsiyada" (data/businesses.json, tools/build_businesses.py). Nothing is
  // invented: an empty directory only invites businesses to be listed. No new menu item: footer and advertising page link here.
  var BIZ_T={so:['Tusaha Ganacsiyada','Ganacsiyada, shirkadaha iyo adeegyada Soomaaliyeed: magaca, goobta iyo sida loola xiriiro.','Raadi ganacsi…','Dhammaan','Wac','Website','Ku dar ganacsigaaga','Ganacsigaagu ma ku jiraa? Ku dar tusaha oo macaamiil cusub hel.','Weli ganacsi lama diiwaangelin. Noqo kan ugu horreeya!','Ganacsi ku habboon lama helin.','XAYEYSIIS'],
    en:['Business Directory','Somali businesses, companies and services: name, location and how to reach them.','Search businesses…','All','Call','Website','List your business','Is your business here? Add it to the directory and reach new customers.','No businesses listed yet. Be the first!','No matching business found.','ADVERTISEMENT'],
    ar:['دليل الأعمال','الشركات والخدمات الصومالية: الاسم والموقع وطريقة التواصل.','ابحث عن نشاط تجاري…','الكل','اتصل','الموقع','أضف نشاطك التجاري','هل نشاطك التجاري مدرج؟ أضفه إلى الدليل واكسب عملاء جدداً.','لا توجد أنشطة تجارية مدرجة بعد. كن الأول!','لم يُعثر على نشاط مطابق.','إعلان'],
    fr:['Annuaire des entreprises','Entreprises, sociétés et services somaliens : nom, lieu et contact.','Rechercher une entreprise…','Tout','Appeler','Site web','Inscrire votre entreprise','Votre entreprise y figure-t-elle ? Ajoutez-la à l’annuaire et trouvez de nouveaux clients.','Aucune entreprise inscrite pour l’instant. Soyez la première !','Aucune entreprise correspondante.','PUBLICITÉ'],
    nl:['Bedrijvengids','Somalische bedrijven en diensten: naam, locatie en contact.','Zoek een bedrijf…','Alle','Bellen','Website','Vermeld je bedrijf','Staat jouw bedrijf erin? Voeg het toe aan de gids en bereik nieuwe klanten.','Nog geen bedrijven vermeld. Wees de eerste!','Geen passend bedrijf gevonden.','ADVERTENTIE'],
    it:['Elenco delle attività','Attività, aziende e servizi somali: nome, luogo e contatti.','Cerca un’attività…','Tutte','Chiama','Sito web','Inserisci la tua attività','La tua attività è qui? Aggiungila all’elenco e trova nuovi clienti.','Nessuna attività ancora inserita. Sii il primo!','Nessuna attività corrispondente.','PUBBLICITÀ'],
    de:['Branchenverzeichnis','Somalische Unternehmen und Dienstleistungen: Name, Ort und Kontakt.','Unternehmen suchen…','Alle','Anrufen','Website','Ihr Unternehmen eintragen','Ist Ihr Unternehmen dabei? Tragen Sie es ein und gewinnen Sie neue Kunden.','Noch keine Unternehmen eingetragen. Seien Sie die Ersten!','Kein passendes Unternehmen gefunden.','ANZEIGE'],
    tr:['İşletme Rehberi','Somali işletmeleri, şirketleri ve hizmetleri: ad, konum ve iletişim.','İşletme ara…','Tümü','Ara','Web sitesi','İşletmenizi ekleyin','İşletmeniz burada mı? Rehbere ekleyin, yeni müşterilere ulaşın.','Henüz kayıtlı işletme yok. İlk siz olun!','Uygun işletme bulunamadı.','REKLAM'],
    es:['Directorio de empresas','Empresas, comercios y servicios somalíes: nombre, lugar y contacto.','Buscar una empresa…','Todas','Llamar','Sitio web','Añade tu empresa','¿Está tu empresa aquí? Añádela al directorio y llega a nuevos clientes.','Aún no hay empresas. ¡Sé la primera!','No se encontró ninguna empresa.','PUBLICIDAD'],
    zh:['商业名录','索马里企业、公司和服务：名称、地点和联系方式。','搜索商家…','全部','致电','网站','添加您的企业','您的企业在这里吗？加入名录，接触新客户。','目前还没有商家入驻。成为第一个吧！','未找到相符的商家。','广告'],
    ru:['Каталог компаний','Сомалийские компании и услуги: название, место и контакты.','Поиск компании…','Все','Позвонить','Сайт','Добавить компанию','Вашей компании здесь нет? Добавьте её в каталог и найдите новых клиентов.','Пока нет ни одной компании. Станьте первыми!','Подходящих компаний не найдено.','РЕКЛАМА']};
  var BIZ_CAT={hotel:['Hoteello','Hotels','فنادق','Hôtels','Hotels','Hotel','Hotels','Oteller','Hoteles','酒店','Гостиницы'],
    restaurant:['Maqaayado','Restaurants','مطاعم','Restaurants','Restaurants','Ristoranti','Restaurants','Restoranlar','Restaurantes','餐厅','Рестораны'],
    shop:['Dukaamo','Shops','متاجر','Commerces','Winkels','Negozi','Geschäfte','Mağazalar','Tiendas','商店','Магазины'],
    health:['Caafimaad','Health','صحة','Santé','Gezondheid','Salute','Gesundheit','Sağlık','Salud','医疗','Здоровье'],
    education:['Waxbarasho','Education','تعليم','Éducation','Onderwijs','Istruzione','Bildung','Eğitim','Educación','教育','Образование'],
    travel:['Safar','Travel','سفر','Voyages','Reizen','Viaggi','Reisen','Seyahat','Viajes','旅行','Путешествия'],
    money:['Xawaalad & bangi','Money transfer & banks','تحويل الأموال والبنوك','Transfert d’argent et banques','Geldoverboekingen en banken','Rimesse e banche','Geldtransfer & Banken','Para transferi ve bankalar','Envíos de dinero y bancos','汇款与银行','Денежные переводы и банки'],
    telecom:['Isgaarsiin','Telecom','اتصالات','Télécoms','Telecom','Telecomunicazioni','Telekommunikation','Telekom','Telecomunicaciones','电信','Связь'],
    realestate:['Guryo & dhul','Real estate','عقارات','Immobilier','Vastgoed','Immobiliare','Immobilien','Emlak','Inmobiliaria','房地产','Недвижимость'],
    transport:['Gaadiid','Transport','نقل','Transport','Vervoer','Trasporti','Transport','Ulaşım','Transporte','交通运输','Транспорт'],
    construction:['Dhismo','Construction','بناء','Construction','Bouw','Edilizia','Bau','İnşaat','Construcción','建筑','Строительство'],
    services:['Adeegyo','Services','خدمات','Services','Diensten','Servizi','Dienstleistungen','Hizmetler','Servicios','服务','Услуги'],
    other:['Kale','Other','أخرى','Autres','Overig','Altro','Sonstiges','Diğer','Otros','其他','Другое']};
  function bizCat(k){var a=BIZ_CAT[k]||BIZ_CAT.other;return a[(LANGS[L]||{}).i||0]||a[1]}
  var bizP=null;
  function renderBiz(){var T=BIZ_T[L]||BIZ_T.en,V=$('pageView');V.innerHTML='';setTitle(T[0]);var P=hashParams(location.hash);
    var hh=el('section','hubhead');var w=el('div','wrap');var h1=el('h1');h1.append(T[0]);w.append(h1,el('p','hubsub',T[1]));hh.append(w);
    var lay=el('div','wrap layout');var main=el('div','bizmain');var side=el('aside','sidebar');lay.append(main,side);V.append(hh,lay);
    var cta=el('aside','tipbox');cta.innerHTML=svg('M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4');cta.append(el('b',null,T[6]),el('p',null,T[7]));
    var ca=el('a','tipbtn',T[6]+' →');ca.href=R('#xiriir?u=ganacsi');cta.append(ca);fillSide(side,[cta,adSlot('sidebar'),sideFollow()]);
    main.append(el('p','empty',tr('loadingStory')));
    if(!bizP)bizP=fetch('data/businesses.json?t='+Math.floor(Date.now()/3e5)).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
    bizP.then(function(j){if(!main.isConnected)return;var all=(j&&Array.isArray(j.businesses))?j.businesses:[];main.innerHTML='';
      if(!all.length){main.append(el('p','empty',T[8]),cta.cloneNode(true));return}
      var cat=BIZ_CAT[P.k]?P.k:'',q='';var srch=el('input','bizq');srch.type='search';srch.placeholder=T[2];srch.setAttribute('aria-label',T[2]);
      var cats=[];all.forEach(function(b){if(cats.indexOf(b.category)<0)cats.push(b.category)});
      var row=chipRow(tr('categories'),[chip(T[3],!cat,hubHash('ganacsiyada',{}))].concat(cats.map(function(k){return chip(bizCat(k),cat===k,hubHash('ganacsiyada',{k:k}),all.filter(function(b){return b.category===k}).length)})));
      row.className='soreg';var grid=el('div','bizgrid');main.append(srch,row,grid);
      function card(b){var c=el('article','bizcard'+(b.featured?' feat':''));var top=el('div','biztop');
        if(b.logo){var im=el('img');im.src=b.logo;im.alt='';im.loading='lazy';im.width=56;im.height=56;top.append(im)}
        var tt=el('div');tt.append(el('h3',null,b.name),el('p','bizmeta',bizCat(b.category)+(b.city?' · '+b.city:'')));top.append(tt);c.append(top);
        var ds=(b.desc&&(b.desc[L]||b.desc.so))||'';if(ds)c.append(el('p','bizdesc',ds));
        var ac=el('div','bizact');function btn(cls,txt,href){var a=el('a','bizbtn '+cls,txt);a.href=href;if(/^https:/.test(href)){a.target='_blank';a.rel='noopener noreferrer sponsored'}ac.append(a)}
        if(b.phone)btn('call','☎ '+T[4],'tel:'+b.phone);if(b.whatsapp)btn('wa','WhatsApp','https://wa.me/'+b.whatsapp.replace(/^\+/,''));if(b.website)btn('web',T[5]+' ↗',b.website);
        if(ac.children.length)c.append(ac);c.append(el('span','bizad',T[10]));return c}
      function draw(){grid.innerHTML='';var qq=q.toLowerCase();var l=all.filter(function(b){return(!cat||b.category===cat)&&(!qq||(b.name+' '+b.city+' '+((b.desc&&(b.desc[L]||b.desc.so))||'')).toLowerCase().indexOf(qq)>=0)});
        if(!l.length){grid.append(el('p','empty',T[9]));return}l.forEach(function(b){grid.append(card(b))})}
      srch.addEventListener('input',function(){q=srch.value.trim();draw()});draw()})}
  // Daily poll (1 Jan 2027, owner's pick): data/polls.json (tools/daily_poll.py), votes counted by workers/poll. Shown
  // under its story and at the top of the homepage sidebar. One tap votes; the result shows at once. The reader's own
  // choice is remembered in this browser only; the counter knows readers only by an anonymous hash.
  var POLL_T={so:['SU’AASHA MAANTA','cod','Mahadsanid! Codkaaga waa la tiriyay.','Codbixintu way xiran tahay.','Codka lama diri karin. Isku day mar kale.','Warka'],
    en:['TODAY’S POLL','votes','Thank you! Your vote has been counted.','This poll is closed.','Your vote could not be sent. Please try again.','The story'],
    ar:['سؤال اليوم','صوت','شكراً! تم احتساب صوتك.','انتهى التصويت.','تعذّر إرسال صوتك. حاول مرة أخرى.','الخبر'],
    fr:['LE SONDAGE DU JOUR','votes','Merci ! Votre vote a été compté.','Ce sondage est clos.','Votre vote n’a pas pu être envoyé. Réessayez.','L’article'],
    nl:['POLL VAN DE DAG','stemmen','Bedankt! Je stem is geteld.','Deze poll is gesloten.','Je stem kon niet worden verstuurd. Probeer het opnieuw.','Het verhaal'],
    it:['IL SONDAGGIO DEL GIORNO','voti','Grazie! Il tuo voto è stato contato.','Questo sondaggio è chiuso.','Impossibile inviare il voto. Riprova.','La notizia'],
    de:['UMFRAGE DES TAGES','Stimmen','Danke! Ihre Stimme wurde gezählt.','Diese Umfrage ist beendet.','Ihre Stimme konnte nicht gesendet werden. Bitte erneut versuchen.','Zum Artikel'],
    tr:['GÜNÜN ANKETİ','oy','Teşekkürler! Oyunuz sayıldı.','Bu anket kapandı.','Oyunuz gönderilemedi. Lütfen tekrar deneyin.','Haber'],
    es:['LA ENCUESTA DEL DÍA','votos','¡Gracias! Tu voto se ha contado.','Esta encuesta está cerrada.','No se pudo enviar tu voto. Inténtalo de nuevo.','La noticia'],
    zh:['今日投票','票','谢谢！您的投票已计入。','本次投票已结束。','投票未能发送，请重试。','相关新闻'],
    ru:['ОПРОС ДНЯ','голосов','Спасибо! Ваш голос учтён.','Опрос завершён.','Не удалось отправить голос. Попробуйте ещё раз.','Новость']};
  var pollP=null;
  function pollsLoad(){if(!pollP)pollP=fetch('data/polls.json?t='+Math.floor(Date.now()/3e5)).then(function(r){return r.ok?r.json():null}).catch(function(){return null})
    .then(function(j){return j&&/^https:\/\/[a-z0-9.-]+$/.test(j.endpoint||'')&&Array.isArray(j.polls)?j:{polls:[]}});return pollP}
  function pollOpen(p){var t=Date.parse(p.closesAt||'');return isNaN(t)||Date.now()<t}
  function pollBox(P,p,withLink){var T=POLL_T[L]||POLL_T.en,x=p[L]||p.so,d=el('section','pollbox');d.setAttribute('aria-label',T[0]);
    d.append(el('p','pollk',T[0]),el('h3',null,x.question));var list=el('div','pollopts'),note=el('p','pollnote');note.setAttribute('role','status');d.append(list,note);
    var key='wartabiye-poll-'+p.id,mine=lsGet(key),open=pollOpen(p);
    function show(r,msg){list.innerHTML='';var tot=r.total||0;x.options.forEach(function(o,i){var n=(r.counts||[])[i]||0,pc=tot?Math.round(n*100/tot):0;
        var row=el('div','pollres'+(String(i)===mine?' mine':''));var bar=el('span','pollbar');bar.style.width=pc+'%';row.append(bar,el('b',null,pc+'%'),el('span','pollo',o));list.append(row)});
      note.textContent=(msg?msg+' ':'')+tot+' '+T[1]}
    function results(msg){fetch(P.endpoint+'/v1/results?id='+encodeURIComponent(p.id)).then(function(r){return r.json()}).then(function(r){if(r&&r.ok)show(r,msg)}).catch(function(){})}
    if(mine!=null||!open){results(open?'':T[3])}
    else x.options.forEach(function(o,i){var b=el('button','pollbtn',o);b.type='button';b.addEventListener('click',function(){
      [].forEach.call(list.querySelectorAll('button'),function(y){y.disabled=true});
      fetch(P.endpoint+'/v1/vote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,choice:i})}).then(function(r){return r.json()})
        .then(function(r){if(!r||!r.counts)throw 0;lsSet(key,String(i));mine=String(i);show(r,T[2])})
        .catch(function(){[].forEach.call(list.querySelectorAll('button'),function(y){y.disabled=false});note.textContent=T[4]})});list.append(b)});
    if(withLink&&p.story){var a=el('a','pollstory',T[5]+' →');a.href='war/'+encodeURIComponent(p.story)+'.html';d.append(a)}
    return d}
  // a place that the poll fills once data/polls.json has arrived (nothing shows when there is no poll)
  function pollSlot(pick,withLink){var s=el('div','pollslot');pollsLoad().then(function(P){var p=pick(P.polls);if(p&&s.isConnected)s.append(pollBox(P,p,withLink))});return s}
  function pollForStory(id){return pollSlot(function(l){return l.filter(function(p){return p.story===id})[0]},false)}
  function pollToday(){return pollSlot(function(l){var p=l[0];return p&&pollOpen(p)&&Date.now()-Date.parse(p.date+'T00:00:00+03:00')<2*864e5?p:null},true)}
  function tipBox(){var t=tipT(),d=el('aside','tipbox');d.innerHTML=svg('M4 5h16v11H8l-4 4zM8 9h8M8 12h5');d.append(el('b',null,t[0]),el('p',null,t[1]));
    var a=el('a','tipbtn',t[2]+' →');a.href=R('#xiriir?u=war');d.append(a);return d}
  function renderContact(){
    var V=$('pageView');V.innerHTML='';var hp0=hashParams(location.hash),tip=hp0.u==='war',biz=hp0.u==='ganacsi',T=tipT();if(biz){var BT=BIZ_T[L]||BIZ_T.en;T=[BT[6],BT[7]]}setTitle(tip||biz?T[0]:tr('contactTitle'));var w=el('div','wrap page');
    var hd=el('div','doc');hd.style.maxWidth='none';hd.append(el('h1',null,tip||biz?T[0]:tr('contactTitle')),el('p','intro',tip||biz?T[1]:tr('contactSub')));
    var g=el('div','contactgrid');
    var topics=tr('contactTopics').split('|').map(function(x){return [x,x]});
    var f=buildForm('contact',[el('div','grid2')].concat(tip?[field('text','location',T[3],true,{maxlength:'160'}),field('url','media',T[4],false,{maxlength:'500',placeholder:'https://'})]:[]).concat([field('textarea','message',tip?T[5]:tr('fMessage'),true,{rows:'6',maxlength:'4000'})]),function(d){return 'Wartabiye TV · '+(d.topic||'Fariin')+(d.location?' · '+d.location:'')+' · '+(d.name||'')});
    var g2=f.firstChild;g2.append(field('text','name',tr('fName'),true,{maxlength:'120',autocomplete:'name'}),field('email','email',tr('fEmail'),true,{maxlength:'160',autocomplete:'email'}),
      field('tel','phone',tr('fPhone'),false,{maxlength:'20',autocomplete:'tel'}),field('select','topic',tr('fSubject'),true,{options:topics}));
    if((tip&&topics[2])||(biz&&topics[3])){var sel=f.querySelector('select[name=topic]');if(sel)sel.value=topics[tip?2:3][0]}
    var side=el('div','sidebar');var s1=sideFollow();var s2=box(tr('policies'));var fl=el('div','cats');
    [['#saxitaannada','corrections'],['#anshaxa','editorial'],['#asturnaanta','privacy'],['#xayeysiimaha','advertise']].forEach(function(x){var a=el('a',null,tr(x[1]));a.href=x[0];fl.append(a)});s2.append(fl);side.append(s1,s2);
    g.append(f,side);hd.append(g);hd.append(contactInfo());w.append(hd);V.append(w);
  }
  // contact details under the form: email, city, response time, where corrections and advertising go (29 Dec 2026)
  var CINFO={"so": ["Sida kale ee nalagu heli karo", "Email", "Xarunta", "Muqdisho, Soomaaliya", "Waqtiga jawaabta", "Badanaa 1 ilaa 2 maalmood oo shaqo gudahood.", "Saxitaan", "Haddii aad aragto khalad war ku jira, dooro \"Saxitaan\" oo noo sheeg cinwaanka warka. Eeg", "Xayeysiis iyo iskaashi", "Eeg"], "en": ["Other ways to reach us", "Email", "Based in", "Mogadishu, Somalia", "Response time", "Usually within 1 to 2 working days.", "Corrections", "If you spot a mistake in a story, choose \"Correction\" and tell us the headline. See", "Advertising and partnerships", "See"], "ar": ["طرق أخرى للتواصل معنا", "البريد الإلكتروني", "المقر", "مقديشو، الصومال", "مدة الرد", "عادةً خلال يوم إلى يومي عمل.", "التصحيحات", "إذا لاحظت خطأً في خبر، اختر \"تصحيح\" واذكر لنا عنوان الخبر. راجع", "الإعلانات والشراكات", "راجع"], "fr": ["Autres moyens de nous joindre", "E-mail", "Basé à", "Mogadiscio, Somalie", "Délai de réponse", "Généralement sous 1 à 2 jours ouvrés.", "Corrections", "Si vous repérez une erreur dans un article, choisissez « Correction » et indiquez-nous le titre. Voir", "Publicité et partenariats", "Voir"], "nl": ["Andere manieren om ons te bereiken", "E-mail", "Gevestigd in", "Mogadishu, Somalië", "Reactietijd", "Meestal binnen 1 tot 2 werkdagen.", "Correcties", "Ziet u een fout in een artikel? Kies \"Correctie\" en noem de kop. Zie", "Adverteren en partnerschappen", "Zie"], "it": ["Altri modi per contattarci", "E-mail", "Sede", "Mogadiscio, Somalia", "Tempi di risposta", "Di solito entro 1-2 giorni lavorativi.", "Correzioni", "Se noti un errore in un articolo, scegli \"Correzione\" e indicaci il titolo. Vedi", "Pubblicità e collaborazioni", "Vedi"], "de": ["Weitere Kontaktmöglichkeiten", "E-Mail", "Sitz", "Mogadischu, Somalia", "Antwortzeit", "In der Regel innerhalb von 1 bis 2 Werktagen.", "Korrekturen", "Wenn Sie einen Fehler in einem Artikel entdecken, wählen Sie „Korrektur“ und nennen Sie uns die Überschrift. Siehe", "Werbung und Partnerschaften", "Siehe"], "tr": ["Bize ulaşmanın diğer yolları", "E-posta", "Merkez", "Mogadişu, Somali", "Yanıt süresi", "Genellikle 1-2 iş günü içinde.", "Düzeltmeler", "Bir haberde hata görürseniz \"Düzeltme\"yi seçin ve bize haberin başlığını yazın. Bkz.", "Reklam ve iş birlikleri", "Bkz."], "es": ["Otras formas de contactarnos", "Correo electrónico", "Sede", "Mogadiscio, Somalia", "Tiempo de respuesta", "Normalmente en 1 o 2 días laborables.", "Correcciones", "Si ves un error en una noticia, elige \"Corrección\" e indícanos el titular. Consulta", "Publicidad y colaboraciones", "Consulta"], "zh": ["其他联系方式", "电子邮件", "所在地", "索马里摩加迪沙", "回复时间", "通常在 1 至 2 个工作日内。", "更正", "如发现报道有误，请选择“更正”并告诉我们标题。参见", "广告与合作", "参见"], "ru": ["Другие способы связи", "Эл. почта", "Местонахождение", "Могадишо, Сомали", "Срок ответа", "Обычно в течение 1–2 рабочих дней.", "Исправления", "Если вы заметили ошибку в материале, выберите «Исправление» и укажите заголовок. См.", "Реклама и партнёрство", "См."]};
  function contactInfo(){var c=CINFO[L]||CINFO.en,b=el('section','doc contactinfo');b.style.maxWidth='none';b.append(el('h2',null,c[0]));
    var dl=el('dl');function row(k,v){dl.append(el('dt',null,k));var d=el('dd');if(typeof v==='string')d.textContent=v;else d.append(v);dl.append(d)}
    var mail=String(SITE&&SITE.contact&&SITE.contact.email||'').trim();if(MAIL_RE.test(mail)){var a=el('a',null,mail);a.href='mailto:'+mail;row(c[1],a)}
    row(c[2],c[3]);row(c[4],c[5]);
    function lk(txt,href,key){var s=el('span',null,txt+' ');var a=el('a',null,tr(key));a.href=R(href);s.append(a,document.createTextNode('.'));return s}
    row(c[6],lk(c[7],'#saxitaannada','corrections'));row(c[8],lk(c[9],'#xayeysiimaha','advertise'));b.append(dl);return b}

  // ---------- ADVERTISING PAGE: placement diagrams ----------
  var AD_PV={ // simple original previews of each placement; sample businesses are clearly marked as examples
    home:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="4" y="4" width="312" height="18" rx="4" fill="#037BDC"/><rect x="16" y="32" width="288" height="44" rx="6" fill="#F2060A" opacity=".9"/><text x="160" y="59" fill="#fff" font-size="13" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S}</text><rect x="16" y="86" width="170" height="80" rx="6" fill="var(--chip)"/><rect x="196" y="86" width="108" height="36" rx="6" fill="var(--chip)"/><rect x="196" y="130" width="108" height="36" rx="6" fill="var(--chip)"/>',
    sidebar:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="16" y="16" width="190" height="20" rx="4" fill="var(--chip)"/><rect x="16" y="44" width="190" height="56" rx="6" fill="var(--chip)"/><rect x="16" y="108" width="190" height="56" rx="6" fill="var(--chip)"/><rect x="218" y="16" width="86" height="148" rx="6" fill="#037BDC"/><text x="261" y="86" fill="#fff" font-size="11" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S1}</text><text x="261" y="102" fill="#fff" font-size="11" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S2}</text>',
    article:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="16" y="16" width="70" height="14" rx="3" fill="#F2060A"/><rect x="16" y="38" width="250" height="14" rx="3" fill="var(--fg)" opacity=".8"/><rect x="16" y="58" width="200" height="14" rx="3" fill="var(--fg)" opacity=".8"/><rect x="16" y="82" width="288" height="8" rx="3" fill="var(--chip)"/><rect x="16" y="96" width="288" height="8" rx="3" fill="var(--chip)"/><rect x="16" y="110" width="250" height="8" rx="3" fill="var(--chip)"/><rect x="16" y="130" width="288" height="34" rx="6" fill="var(--chip)"/>',
    card:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="16" y="14" width="288" height="40" rx="6" fill="var(--chip)"/><rect x="16" y="64" width="288" height="52" rx="6" fill="#ffffff" stroke="#BDBEC0"/><circle cx="42" cy="90" r="16" fill="#F2060A"/><text x="70" y="88" font-size="12" font-weight="800" fill="#0b1c33" font-family="Archivo,Arial">{S}</text><rect x="70" y="96" width="150" height="8" rx="3" fill="#BDBEC0"/><rect x="16" y="126" width="288" height="40" rx="6" fill="var(--chip)"/>',
    video:'<rect x="4" y="4" width="312" height="172" rx="8" fill="#0b1c33"/><circle cx="160" cy="90" r="30" fill="#F2060A"/><path d="M152 76v28l24-14z" fill="#fff"/><text x="160" y="150" fill="#fff" font-size="12" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S}</text>',
    mobile:'<rect x="110" y="4" width="100" height="172" rx="14" fill="var(--surface)" stroke="var(--line-2)" stroke-width="2"/><rect x="118" y="18" width="84" height="12" rx="3" fill="#037BDC"/><rect x="118" y="38" width="84" height="40" rx="5" fill="var(--chip)"/><rect x="118" y="86" width="84" height="40" rx="5" fill="var(--chip)"/><rect x="118" y="134" width="84" height="30" rx="5" fill="#F2060A"/><text x="160" y="153" fill="#fff" font-size="9" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S}</text>',
    spotlight:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="16" y="16" width="288" height="148" rx="8" fill="#0263b3"/><circle cx="72" cy="90" r="38" fill="#037BDC"/><path d="M58 92l10 10 20-24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><text x="126" y="80" fill="#fff" font-size="14" font-weight="900" font-family="Archivo,Arial">{S}</text><rect x="126" y="92" width="150" height="8" rx="3" fill="#ffffff55"/><rect x="126" y="108" width="110" height="8" rx="3" fill="#ffffff55"/><rect x="126" y="126" width="70" height="20" rx="5" fill="#F2060A"/>',
    campaign:'<rect x="4" y="4" width="312" height="172" rx="8" fill="var(--surface)" stroke="var(--line-2)"/><rect x="16" y="16" width="288" height="28" rx="5" fill="#F2060A" opacity=".85"/><rect x="16" y="54" width="186" height="110" rx="6" fill="var(--chip)"/><rect x="212" y="54" width="92" height="52" rx="6" fill="#037BDC"/><rect x="212" y="112" width="92" height="52" rx="6" fill="#ffffff" stroke="#BDBEC0"/><text x="160" y="35" fill="#fff" font-size="11" font-weight="800" text-anchor="middle" font-family="Archivo,Arial">{S}</text>'
  };
  // ---------- ADVERTISING PAGE (Xayeysiimaha) ----------
  // Everything visual on this page is HTML, CSS and inline SVG drawn for Wartabiye TV: no photos, no video files, no sound.
  // Every word comes from WT_ADDEMO (assets/i18n.js), so it follows the site language and mirrors in Arabic.
  function AD(){return window.WT_ADDEMO&&(window.WT_ADDEMO[L]||window.WT_ADDEMO.so)||{}}
  function ad(k){var D=window.WT_ADDEMO||{};var x=(D[L]||{})[k];return escapeXml(x!=null?x:((D.so||{})[k]||''))}
  function escapeXml(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  var ADI={ // small stroke icons used inside the demo adverts
    arr:'<svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    star:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>',
    plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    ok:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    pin:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    phone:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>',
    replay:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4.5h4.5"/></svg>'
  };
  // business icons (24px stroke drawings) used in the promo and in the category cards
  var BI={
    office:'<path d="M4 21V5l8-2v18M12 8h8v13M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2M2 21h20"/>',
    corp:'<path d="M3 8h18v12H3zM9 8V5h6v3M3 13h18M11 13v2h2v-2"/>',
    shop:'<path d="M3 9l2-5h14l2 5M4 9h16v11H4zM9 20v-6h6v6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>',
    cart:'<path d="M2 4h3l2.6 11h10.2L20 7H6.2"/><circle cx="9.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
    food:'<path d="M6 3v6a2 2 0 0 0 4 0V3M8 11v10M17 21V3c-2.5 1.5-3.5 5-3.5 8H17"/>',
    cafe:'<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c-1 1.2 1 2 0 3.5M12 3c-1 1.2 1 2 0 3.5"/>',
    hotel:'<path d="M3 19V6M3 14h18v5M21 19v-5a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="11" r="1.8"/>',
    tech:'<path d="M5 5h14v10H5zM2 19h20l-2-4H4zM10 9l-2 1.5L10 12M14 9l2 1.5-2 1.5"/>',
    estate:'<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
    school:'<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
    health:'<path d="M4 4h16v16H4zM12 8v8M8 12h8"/>',
    truck:'<path d="M2 6h11v10H2zM13 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
    fashion:'<path d="M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
    online:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    ecom:'<path d="M4 4h16v11H4zM8 20h8M12 15v5M9 8h6l-1 4h-4z"/>',
    pro:'<path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a3 3 0 0 0 5 0zM20 7l-2.5 6a3 3 0 0 0 5 0z"/>',
    sme:'<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16.5 11a2.5 2.5 0 1 0 0-5M16 14a5 5 0 0 1 5 6"/>',
    other:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5"/>',
    idea:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
    box:'<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
    hand:'<path d="M3 12l4-4 4 2 2-1 6 3M3 12l6 6 2-1 2 1 6-6M9 14l2 2M12 12l2 2"/>',
    person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
  };
  function bi(k){return '<svg class="bi" viewBox="0 0 24 24" aria-hidden="true">'+(BI[k]||'')+'</svg>'}
  var CAT_ICONS=['corp','shop','hotel','school','tech','estate','truck','ecom','pro','sme','other'];
  // original illustrations for the six demo adverts (no text inside, so nothing to translate)
  var ART={
    shop:'<svg class="ill" viewBox="0 0 250 180" aria-hidden="true"><ellipse cx="118" cy="170" rx="104" ry="7" fill="#0b1c33" opacity=".25"/>'+
      '<rect x="26" y="58" width="184" height="108" rx="6" fill="#fff"/><rect x="20" y="44" width="196" height="18" rx="5" fill="#0b1c33"/>'+
      '<path d="M18 62h200l-6 20H24z" fill="#F2060A"/><path d="M48 62h20l-2 20H46zM88 62h20v20H88zM128 62h20l2 20h-22zM168 62h20l4 20h-22z" fill="#fff"/>'+
      '<rect x="36" y="94" width="96" height="62" rx="4" fill="#e3f0fc"/><path d="M36 116h96M36 137h96" stroke="#BDBEC0" stroke-width="2"/>'+
      '<rect x="44" y="100" width="12" height="16" rx="2" fill="#F2060A"/><rect x="60" y="104" width="10" height="12" rx="2" fill="#037BDC"/><rect x="74" y="98" width="14" height="18" rx="2" fill="#0b1c33"/><rect x="92" y="102" width="12" height="14" rx="2" fill="#F2060A"/><rect x="108" y="100" width="16" height="16" rx="2" fill="#037BDC"/>'+
      '<circle cx="50" cy="129" r="6" fill="#037BDC"/><circle cx="66" cy="129" r="6" fill="#F2060A"/><rect x="78" y="121" width="16" height="16" rx="3" fill="#0b1c33"/><rect x="98" y="123" width="26" height="14" rx="3" fill="#037BDC"/>'+
      '<rect x="44" y="141" width="20" height="15" rx="2" fill="#0263b3"/><rect x="70" y="143" width="18" height="13" rx="2" fill="#F2060A"/><rect x="94" y="141" width="30" height="15" rx="2" fill="#0b1c33"/>'+
      '<rect x="144" y="94" width="56" height="72" rx="4" fill="#037BDC"/><rect x="150" y="100" width="44" height="30" rx="3" fill="#cfe6fb"/><circle cx="188" cy="140" r="3" fill="#fff"/>'+
      '<g class="bob"><path d="M196 8h40l5 44h-50z" fill="#F2060A"/><path d="M206 18v-5a10 10 0 0 1 20 0v5" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M216 26l2.5 5 5.5.8-4 3.8 1 5.4-5-2.6-5 2.6 1-5.4-4-3.8 5.5-.8z" fill="#fff"/></g>'+
      '<path class="tw" d="M14 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff"/><path class="tw t2" d="M176 18l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill="#fff"/></svg>',
    clinic:'<svg class="ill" viewBox="0 0 240 130" aria-hidden="true"><rect y="116" width="240" height="14" fill="#fff" opacity=".22"/>'+
      '<rect x="70" y="40" width="100" height="80" rx="4" fill="#fff"/><rect x="98" y="18" width="44" height="30" rx="4" fill="#fff"/><path d="M120 24v18M111 33h18" stroke="#F2060A" stroke-width="6" stroke-linecap="round"/>'+
      '<g fill="#cfe6fb"><rect x="80" y="56" width="16" height="14" rx="2"/><rect x="102" y="56" width="16" height="14" rx="2"/><rect x="124" y="56" width="16" height="14" rx="2"/><rect x="146" y="56" width="16" height="14" rx="2"/><rect x="80" y="80" width="16" height="14" rx="2"/><rect x="146" y="80" width="16" height="14" rx="2"/></g>'+
      '<rect x="106" y="90" width="28" height="30" rx="2" fill="#037BDC"/>'+
      '<path class="beat" d="M38 62c-8-10-24-2-16 12l16 14 16-14c8-14-8-22-16-12z" fill="#F2060A"/>'+
      '<path class="pulse" d="M176 70h12l6-14 8 28 6-14h24" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cafe:'<svg class="ill" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>'+
      '<linearGradient id="adCfW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a24"/><stop offset="1" stop-color="#2b1a10"/></linearGradient>'+
      '<linearGradient id="adCfT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9875b"/><stop offset="1" stop-color="#7d5231"/></linearGradient>'+
      '<radialGradient id="adCfL" cx=".72" cy=".2" r=".65"><stop offset="0" stop-color="#ffe7b8" stop-opacity=".5"/><stop offset="1" stop-color="#ffe7b8" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="400" height="200" fill="url(#adCfW)"/><rect x="250" y="14" width="124" height="98" rx="4" fill="#9fd0f5" opacity=".5"/><path d="M312 14v98M250 63h124" stroke="#3b2516" stroke-width="5"/>'+
      '<path d="M84 0v26" stroke="#1a0f08" stroke-width="2"/><path d="M66 42a18 15 0 0 1 36 0z" fill="#F2060A"/><circle cx="84" cy="44" r="5" fill="#ffe7b8"/>'+
      '<rect width="400" height="200" fill="url(#adCfL)"/><rect y="138" width="400" height="62" fill="url(#adCfT)"/><rect y="135" width="400" height="5" fill="#d9a877"/>'+
      '<ellipse cx="170" cy="152" rx="64" ry="12" fill="#f4f7fb"/><ellipse cx="170" cy="150" rx="46" ry="7" fill="#dfe6ef"/>'+
      '<path d="M128 92h84l-8 52a8 8 0 0 1-8 6h-52a8 8 0 0 1-8-6z" fill="#fff"/><path d="M211 104h10a14 14 0 0 1 0 28h-14" stroke="#fff" stroke-width="7" fill="none"/>'+
      '<path d="M131 110h78l-1.6 11h-74.8z" fill="#F2060A"/><ellipse cx="170" cy="94" rx="42" ry="7" fill="#6b3f1f"/><ellipse cx="164" cy="93" rx="16" ry="3" fill="#c98e5a" opacity=".85"/>'+
      '<g class="steam" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"><path d="M152 80c-8-10 8-16 0-28"/><path d="M172 78c-8-10 8-16 0-30"/><path d="M192 80c-8-10 8-16 0-28"/></g>'+
      '<g fill="#3b2314"><ellipse cx="262" cy="160" rx="9" ry="6" transform="rotate(-20 262 160)"/><ellipse cx="284" cy="170" rx="9" ry="6" transform="rotate(25 284 170)"/><ellipse cx="250" cy="178" rx="9" ry="6" transform="rotate(10 250 178)"/></g>'+
      '<ellipse cx="344" cy="168" rx="46" ry="8" fill="#f4f7fb" opacity=".92"/><path d="M310 158c10-24 58-24 68 0-8 8-21 10-34 10s-26-2-34-10z" fill="#e0a458"/><path d="M327 147l6 17M344 143v21M361 147l-6 17" stroke="#b97a35" stroke-width="3" stroke-linecap="round"/></svg>',
    food:'<svg class="ill" viewBox="0 0 200 90" aria-hidden="true"><ellipse cx="88" cy="82" rx="54" ry="5" fill="#0b1c33" opacity=".2"/>'+
      '<path d="M50 44c4-22 72-22 76 0z" fill="#f6d28b"/><circle cx="72" cy="34" r="6.5" fill="#2e9e5b"/><circle cx="92" cy="29" r="6.5" fill="#F2060A"/><circle cx="110" cy="35" r="5.5" fill="#2e9e5b"/><rect x="80" y="35" width="13" height="7" rx="2" fill="#a0522d"/><rect x="98" y="38" width="10" height="5" rx="2" fill="#a0522d"/>'+
      '<path d="M44 44h88a44 36 0 0 1-88 0z" fill="#fff"/><path d="M52 52h72" stroke="#037BDC" stroke-width="4" stroke-linecap="round"/>'+
      '<g class="steam" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"><path d="M78 20c-5-6 5-10 0-17"/><path d="M98 18c-5-6 5-10 0-17"/></g>'+
      '<g class="ride"><rect x="148" y="36" width="22" height="18" rx="3" fill="#fff"/><path d="M146 66h24l8-18h9" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="152" cy="70" r="8" fill="none" stroke="#fff" stroke-width="4"/><circle cx="184" cy="70" r="8" fill="none" stroke="#fff" stroke-width="4"/></g></svg>',
    bread:'<svg viewBox="0 0 80 60" aria-hidden="true"><ellipse cx="40" cy="54" rx="30" ry="3" fill="#0b1c33" opacity=".12"/><path d="M10 42c0-18 14-25 30-25s30 7 30 25v8H10z" fill="#d99a4e"/><path d="M24 25l6 10M38 21l4 12M52 23l2 12" stroke="#a8692b" stroke-width="3" stroke-linecap="round"/></svg>',
    cake:'<svg viewBox="0 0 80 60" aria-hidden="true"><ellipse cx="40" cy="54" rx="28" ry="3" fill="#0b1c33" opacity=".12"/><rect x="16" y="26" width="48" height="26" rx="3" fill="#fff8ee"/><rect x="16" y="35" width="48" height="6" fill="#F2060A"/><path d="M16 28c0-6 48-6 48 0v3H16z" fill="#ffd1dc"/><circle cx="40" cy="17" r="5.5" fill="#F2060A"/><path d="M40 12c1-4 4-6 7-6" stroke="#2e9e5b" stroke-width="2" fill="none"/></svg>',
    croissant:'<svg viewBox="0 0 80 60" aria-hidden="true"><ellipse cx="40" cy="54" rx="30" ry="3" fill="#0b1c33" opacity=".12"/><path d="M6 46c12-28 56-28 68 0-10 7-22 9-34 9s-24-2-34-9z" fill="#e0a458"/><path d="M24 34l6 16M40 30v20M56 34l-6 16" stroke="#b97a35" stroke-width="3" stroke-linecap="round"/></svg>',
    phone:'<svg class="ill" viewBox="0 0 160 200" aria-hidden="true"><g class="cwave" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="7"><path class="w1" d="M26 40a72 72 0 0 1 108 0"/><path class="w2" d="M44 58a46 46 0 0 1 72 0"/></g><circle cx="80" cy="76" r="7" fill="#fff"/>'+
      '<rect x="44" y="92" width="72" height="106" rx="12" fill="#0b1c33"/><rect x="50" y="102" width="60" height="82" rx="6" fill="#fff"/><rect x="56" y="108" width="48" height="10" rx="3" fill="#037BDC"/>'+
      '<rect x="56" y="124" width="48" height="28" rx="4" fill="#F2060A"/><path d="M76 130v16l12-8z" fill="#fff"/><rect x="56" y="158" width="36" height="6" rx="3" fill="#BDBEC0"/><rect x="56" y="168" width="24" height="6" rx="3" fill="#BDBEC0"/></svg>'
  };
  function adTag(){return '<span class="dtag">'+escapeXml(tr('adLabel'))+'</span>'}
  function demo(cls,title,size,body){return '<figure class="dm '+cls+'"><figcaption><b>'+escapeXml(title)+'</b><span class="sz" dir="ltr">'+size+'</span></figcaption>'+
    '<div class="stage"><span class="ribbon">'+escapeXml(tr('adExample'))+'</span>'+body+'</div></figure>'}
  function demoGallery(){
    var T={};tr('adTypes').forEach(function(t){T[t[0]]=t[1]});
    var banner='<div class="d-ban">'+adTag()+'<span class="shine"></span><div class="bill">'+ART.shop+'</div>'+
      '<div class="txt"><span class="k">'+ad('p4')+'</span><strong>'+ad('p1')+'</strong><p>'+ad('p2')+' · '+ad('hbSub')+'</p></div>'+
      '<span class="cta">'+ad('p5')+ADI.arr+'</span></div>';
    var side='<div class="d-side">'+adTag()+'<div class="sbart">'+ART.clinic+'</div><div class="sbin"><div class="sbtop"><span class="ic">'+ADI.plus+'</span><b>'+ad('sbBrand')+'</b></div>'+
      '<strong>'+ad('sbHead')+'</strong><ul><li>'+ADI.ok+ad('sbL1')+'</li><li>'+ADI.ok+ad('sbL2')+'</li><li>'+ADI.ok+ad('sbL3')+'</li></ul>'+
      '<span class="cta">'+ad('sbCta')+ADI.arr+'</span></div></div>';
    var post='<article class="d-post"><div class="pimg">'+ART.cafe+adTag()+'</div><div class="bd">'+
      '<span class="spon">'+escapeXml(tr('sponsoredBy'))+' <b>'+ad('spBrand')+'</b></span><strong>'+ad('spHead')+'</strong><p>'+ad('spText')+'</p>'+
      '<span class="pmore">'+ad('spMore')+ADI.arr+'</span></div></article>';
    var mob='<div class="d-mob"><div class="scr"><div class="mh"><img src="img/logo-160.webp" alt="" width="18" height="18"><b dir="ltr">WARTABIYE<span>TV</span></b></div>'+
      '<div class="ml"><span class="mlab">'+ad('news')+'</span><s></s><s class="sh"></s><u></u><s></s><s class="sh"></s></div>'+
      '<div class="mad">'+adTag()+'<div class="mart">'+ART.food+'</div><div class="mtx"><b>'+ad('mbBrand')+'</b><strong>'+ad('mbHead')+'</strong><small>'+ad('mbText')+'</small></div><span class="cta">'+ad('mbCta')+'</span></div></div></div>';
    var spot='<div class="d-spot">'+adTag()+'<span class="rib">'+ADI.star+ad('slTag')+'</span><div class="sprow"><span class="slogo">'+ART.bread+'</span>'+
      '<div><b>'+ad('slBrand')+'</b><span class="loc">'+ADI.pin+ad('slLoc')+'</span></div></div><strong>'+ad('slHead')+'</strong><p>'+ad('slText')+'</p>'+
      '<div class="prods" dir="ltr"><span>'+ART.bread+'<i>$1.50</i></span><span>'+ART.cake+'<i>$12</i></span><span>'+ART.croissant+'<i>$1</i></span></div>'+
      '<div class="spchips"><span>'+ADI.ok+ad('slF1')+'</span><span>'+ADI.ok+ad('slF2')+'</span><span>'+ADI.ok+ad('slF3')+'</span></div>'+
      '<span class="cta">'+ADI.phone+ad('slCta')+'</span></div>';
    var camp='<div class="d-camp">'+adTag()+'<span class="stripes"></span><div class="ctx"><span class="k">'+ad('cpKick')+'</span>'+
      '<div class="cbrand"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.5" r="1.2"/></svg></span><b>'+ad('cpBrand')+'</b></div><strong>'+ad('cpHead')+'</strong><p>'+ad('cpText')+'</p>'+
      '<span class="cta">'+ad('cpCta')+ADI.arr+'</span><span class="plan">'+ad('cpPlan')+'</span></div><div class="cart">'+ART.phone+'<span class="cbadge" dir="ltr">'+ad('cpBadge')+'</span>'+
      '<i class="cf c1"></i><i class="cf c2"></i><i class="cf c3"></i><i class="cf c4"></i></div></div>';
    return '<div class="adgal">'+demo('g-ban',T.home,'970 × 250',banner)+demo('g-post',T.article,'640 × 360',post)+demo('g-side',T.sidebar,'300 × 600',side)+
      demo('g-mob',T.mobile,'320 × 100',mob)+demo('g-spot',T.spotlight,'600 × 400',spot)+demo('g-camp',T.campaign,'1200 × 628',camp)+'</div>'}

  // ----- animated promo presentation (web animation, not a video file; no sound) -----
  var PROMO={i:0,t:0,playing:null,cc:false,tok:0,seen:false};var SCN_MS=4600,SCN_N=6;
  function reduceMotion(){try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}}
  function words(s){ // one animated span per word; runs of Latin words (e.g. "Wartabiye TV") stay together so their order is right inside Arabic
    var out=[];s.split(/\s+/).forEach(function(w){var lat=/^[A-Za-z0-9’'.,!?:-]+$/.test(w);if(lat&&out.length&&out[out.length-1].lat)out[out.length-1].t+=' '+w;else out.push({t:w,lat:lat})});
    return out.map(function(o,i){return '<span class="w" style="--i:'+i+'"'+(o.lat&&L==='ar'?' dir="ltr"':'')+'>'+escapeXml(o.t)+'</span>'}).join(' ')}
  function promoArt(n,D){
    if(n===0){var B=[[8,74,150,'#0263b3'],[86,56,214,'#037BDC'],[146,84,124,'#0b1c33'],[234,62,244,'#0263b3'],[300,98,176,'#037BDC'],[402,60,226,'#0b1c33'],[466,86,146,'#0263b3'],[556,78,196,'#037BDC']];
      return '<svg class="sky" viewBox="0 0 640 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><pattern id="adPw" width="14" height="16" patternUnits="userSpaceOnUse"><rect x="3" y="3" width="7" height="8" rx="1" fill="#cfe6fb" opacity=".8"/></pattern></defs>'+
        '<circle class="sun" cx="520" cy="118" r="36" fill="#F2060A" opacity=".9"/>'+
        B.map(function(b,k){return '<g class="bld" style="--i:'+k+'"><rect x="'+b[0]+'" y="'+(300-b[2])+'" width="'+b[1]+'" height="'+b[2]+'" rx="3" fill="'+b[3]+'"/><rect x="'+(b[0]+8)+'" y="'+(312-b[2])+'" width="'+(b[1]-16)+'" height="'+(b[2]-30)+'" fill="url(#adPw)"/></g>'}).join('')+'</svg>'}
    if(n===1){var s='<div class="cust"><span class="ring"></span><span class="ring r2"></span><span class="hub">'+bi('shop')+'</span>';
      for(var k=0;k<8;k++)s+='<i style="--a:'+(k*45)+'deg;--i:'+k+'"><span>'+bi('person')+'</span></i>';return s+'</div>'}
    if(n===2)return '<div class="opp"><span class="rays"></span><span class="lg"><img src="img/logo.png" alt="" width="140" height="140"></span><span class="star">'+ADI.star+'</span><span class="star s2">'+ADI.star+'</span></div>';
    if(n===3)return '<div class="shw">'+[['office',D.wCo],['box',D.wPr],['hand',D.wSv]].map(function(c,k){return '<div class="sc" style="--i:'+k+'"><span>'+bi(c[0])+'</span><b>'+escapeXml(c[1])+'</b><s></s><s class="sh"></s></div>'}).join('')+'</div>';
    if(n===4)return '<div class="bgrid">'+['office','corp','shop','cart','food','cafe','hotel','tech','estate','school','health','truck','fashion','online','idea'].map(function(k,i){return '<span style="--i:'+i+'">'+bi(k)+'</span>'}).join('')+'</div>';
    return '<div class="fin"><span class="flg"><img src="img/logo.png" alt="" width="110" height="110"></span><strong>'+words(D.v6)+'</strong><a class="pcta" href="#adForm" data-promo-cta>'+escapeXml(D.vCta)+ADI.arr+'</a></div>'}
  function buildPromo(toForm){
    var D=AD();var txt=[D.v1,D.v2,D.v3,D.v4,D.v5,D.v6];
    var box=el('div','adshow');box.setAttribute('role','region');box.setAttribute('aria-roledescription','carousel');box.setAttribute('aria-label',D.promoTitle||'Wartabiye TV');
    var screen=el('div','pscreen');
    txt.forEach(function(t,n){var sc=el('div','ps s'+(n+1));sc.innerHTML='<div class="part">'+promoArt(n,D)+'</div>'+(n<5?'<p class="ptx">'+words(t)+'</p>':'');screen.append(sc)});
    var brand=el('div','pbrand');brand.innerHTML='<img src="img/logo-160.webp" alt="" width="22" height="22"><b dir="ltr">WARTABIYE<span>TV</span></b>';screen.append(brand);
    var cc=el('p','pcc');cc.setAttribute('aria-live','polite');screen.append(cc);
    var bar=el('div','pbar');var segs=[];for(var n=0;n<SCN_N;n++){var g=el('span');g.append(el('i'));segs.push(g);bar.append(g)}
    var ctl=el('div','pctl');
    var bPlay=el('button','pb');bPlay.type='button';var bRe=el('button','pb');bRe.type='button';bRe.innerHTML=ADI.replay;bRe.setAttribute('aria-label',D.replay);bRe.title=D.replay;
    var dots=el('div','pdots');var dotB=[];for(n=0;n<SCN_N;n++){(function(n){var d=el('button');d.type='button';d.textContent=String(n+1);d.setAttribute('aria-label',(D.scene||'')+' '+(n+1));d.addEventListener('click',function(){go(n)});dotB.push(d);dots.append(d)})(n)}
    var bCC=el('button','pb cc');bCC.type='button';bCC.textContent='CC';bCC.setAttribute('aria-label',D.cc);bCC.title=D.cc;
    ctl.append(bPlay,bRe,dots,bCC);
    var note=el('p','pnote',D.promoNote);
    box.append(screen,bar,ctl);
    var scenes=screen.querySelectorAll('.ps');
    function paint(){var p=Math.min(1,PROMO.t/SCN_MS);segs.forEach(function(g,k){g.firstChild.style.width=(k<PROMO.i?100:k===PROMO.i?p*100:0)+'%'})}
    function go(n){PROMO.i=n;PROMO.t=0;scenes.forEach(function(s,k){s.classList.remove('on');s.setAttribute('aria-hidden',String(k!==n));if(k!==n)s.setAttribute('inert','');else s.removeAttribute('inert')});
      void screen.offsetWidth;scenes[n].classList.add('on');dotB.forEach(function(d,k){d.setAttribute('aria-current',k===n?'true':'false')});cc.textContent=txt[n];paint()}
    function setPlaying(v){PROMO.playing=v;box.classList.toggle('paused',!v);bPlay.innerHTML=v?ADI.pause:ADI.play;bPlay.setAttribute('aria-label',v?D.pause:D.play);bPlay.title=v?D.pause:D.play}
    function setCC(v){PROMO.cc=v;box.classList.toggle('nocc',!v);bCC.setAttribute('aria-pressed',String(v))}
    bPlay.addEventListener('click',function(){if(!PROMO.playing&&PROMO.i===SCN_N-1&&PROMO.t>=SCN_MS)go(0);setPlaying(!PROMO.playing)});
    bRe.addEventListener('click',function(){go(0);setPlaying(true)});bCC.addEventListener('click',function(){setCC(!PROMO.cc)});
    screen.addEventListener('click',function(e){var a=e.target.closest('[data-promo-cta]');if(a)toForm(e)});
    var tok=++PROMO.tok,last=0;
    function loop(now){if(tok!==PROMO.tok||!document.body.contains(box))return;var dt=last?Math.min(now-last,100):0;last=now;
      if(PROMO.playing){PROMO.t+=dt;if(PROMO.t>=SCN_MS){if(PROMO.i<SCN_N-1)go(PROMO.i+1);else{PROMO.t=SCN_MS;setPlaying(false)}}paint()}
      requestAnimationFrame(loop)}
    setCC(PROMO.cc);go(PROMO.i);var t0=PROMO.t;PROMO.t=t0;
    // autoplay once, when the presentation first comes into view (the page can be re-rendered before that, e.g. when settings load)
    setPlaying(PROMO.playing===true);if(PROMO.io){PROMO.io.disconnect();PROMO.io=null}
    if(!PROMO.seen&&!reduceMotion()){
      if('IntersectionObserver' in window){var io=PROMO.io=new IntersectionObserver(function(es){if(es[0].isIntersecting&&!PROMO.seen){PROMO.seen=true;setPlaying(true);io.disconnect()}},{threshold:.35});io.observe(box)}else{PROMO.seen=true;setPlaying(true)}}
    requestAnimationFrame(loop);
    var wrapEl=el('div','adshow-wrap');wrapEl.append(box,note);return wrapEl}

  function renderAdsPage(){
    var V=$('pageView');V.innerHTML='';setTitle(tr('adHero'));var D=AD();
    function toForm(e){if(e)e.preventDefault();var t=$('adForm');if(t){t.scrollIntoView({behavior:reduceMotion()?'auto':'smooth'});var i=t.querySelector('input');if(i)setTimeout(function(){i.focus({preventScroll:true})},500)}}
    function ctaPair(){var c=el('div','ctas');var b1=el('a','btn primary',tr('adOrder'));b1.href='#xayeysiimaha';b1.addEventListener('click',toForm);
      var b2=el('a','btn ghost',tr('adContact'));b2.href='#xiriir';c.append(b1,b2);return c}
    // 1. hero with the animated presentation
    var hero=el('section','adhero adpromo');var hw=el('div','wrap');var l=el('div','htext');l.append(el('span','kick',tr('advertise')),el('h1',null,tr('adHero')),el('p',null,tr('adHeroSub')),ctaPair());
    hw.append(l,buildPromo(toForm));hero.append(hw);
    // (26 Dec 2026, owner's request) an advert pinned to the very top of this page (Admin -> Advertising, placement "adspage")
    // every advert placed there is shown, the newest first (27 Dec 2026); narrations of the page before this one stop
    AD_AUDIO.splice(0).forEach(function(x){try{x.pause()}catch(e){}});
    var pins=liveAds('adspage').slice().sort(function(x,y){return String(y.start||'').localeCompare(String(x.start||''))});
    // (27 Dec 2026, owner's request) a premium, simpler page: one dark hero, then the adverts running now under their own
    // heading, then the facts and the form; the demo adverts of made-up businesses are gone (visitors took them for real ones)
    var P=el('div','adprem');P.append(hero);
    if(pins.length){var FT={so:['Hadda socda','Xayeysiisyada hadda socda'],en:['Now showing','Adverts running now'],ar:['يُعرض الآن','الإعلانات المعروضة الآن'],fr:['À l\'affiche','Publicités en cours'],nl:['Nu te zien','Advertenties van dit moment'],it:['In onda ora','Pubblicità in corso'],de:['Jetzt zu sehen','Aktuelle Werbung'],tr:['Şimdi yayında','Yayındaki reklamlar'],es:['En emisión','Anuncios en emisión'],zh:['正在展示','当前广告'],ru:['Сейчас в эфире','Текущая реклама']}[L]||['Now showing','Adverts running now'];
      var sh=el('section','adlive');var sw0=el('div','wrap');var hd=el('div','adlivehead');sh.setAttribute('aria-label',FT[1]);
      var pw=el('div','ad-pinwrap');pins.forEach(function(x){var pin=adSlot('adspage','ad-pin',x);if(pin)pw.append(pin)});sw0.append(pw);sh.append(sw0);P.append(sh)}
    V.append(P);
    var w=el('div','wrap page');P.append(w);
    // 2. why Wartabiye TV
    var why=el('section');why.append(head(tr('adWhy')));var wg=el('div','adwhy');
    [['adWhy1','M4 5h16v11H4zM8 20h8M12 16v4M7 9h4M7 12h7'],['adWhy2','M7 3h10v18H7zM11 18h2'],['adWhy3','M4 7h16v10H4zM8 12h8M4 7l4-4h8l4 4'],['adWhy4','M4 6h16v14H4zM4 10h16M9 3v5M15 3v5']].forEach(function(x){var d=el('div');d.innerHTML=svg(x[1]);d.append(el('b',null,tr(x[0])),el('span',null,tr(x[0]+'t')));wg.append(d)});
    why.append(wg);w.append(why);
    // 4. who can advertise
    var cs=el('section','secblock');cs.append(head(D.catTitle||''),el('p','trend-note',D.catSub||''));var cg=el('div','adcats');
    (D.cats||[]).forEach(function(c,i){var d=el('div','acat');d.style.setProperty('--i',i);var ic=el('span','aci');ic.innerHTML=bi(CAT_ICONS[i]||'other');d.append(ic,el('b',null,c[0]),el('span',null,c[1]));cg.append(d)});
    cs.append(cg);w.append(cs);
    // 5. placements: where each format appears on the page (diagrams only, no text inside)
    var op=el('section','secblock');op.append(head(tr('adOptions'),'red'),el('p','trend-note',tr('adOptionsSub')));var og=el('div','adopts');
    var prices=SITE&&SITE.adPrices||{};var showP=prices.show===true&&Array.isArray(prices.items);
    tr('adTypes').forEach(function(t,i){var c=el('article','adopt');var pv=el('div','pv');
      var art=(AD_PV[t[0]]||'').replace(/<text[^>]*>[^<]*<\/text>/g,'');
      pv.innerHTML='<svg viewBox="0 0 320 180" role="img" aria-label="'+escapeXml(t[1])+'">'+art+'</svg>';pv.append(el('span','ex',D.where||''));
      var ob=el('div','ob');ob.append(el('span','num',String(i+1).padStart(2,'0')),el('b',null,t[1]),el('span',null,t[2]));
      var pr=showP&&prices.items.find(function(p){return p&&p.type===t[0]&&p.price});ob.append(el('span','pr',pr?tr('price')+': '+pr.price+(pr.period?' / '+pr.period:''):tr('priceOnRequest')));
      c.append(pv,ob);og.append(c)});
    op.append(og);w.append(op);
    // 6. how it works
    var hs=el('section','secblock');hs.append(head(D.howTitle||''));var hg=el('ol','adsteps');
    ['h1','h2','h3'].forEach(function(k,i){var li=el('li');li.append(el('span','n',String(i+1)),el('b',null,D[k]||''),el('span',null,D[k+'t']||''));hg.append(li)});
    hs.append(hg);w.append(hs);
    // 7. call-to-action band
    var cb=el('section','adband');var ct=el('div');ct.append(el('span','k',D.p4||''),el('h2',null,D.p1||''),el('p',null,(D.p2||'')+' · '+(D.p3||'')));cb.append(ct,ctaPair());w.append(cb);
    // 8. request form (sent privately by Web3Forms to the owner's email once the key is set in /admin/; otherwise it says it is not open yet)
    var fs=el('section','secblock adformbox');fs.id='adForm';fs.append(head(tr('adFormTitle'),'red'),el('p','trend-note',tr('adFormSub')));
    var types=tr('adTypes').map(function(t){return [t[1],t[1]]});var periods=tr('aPeriodOpts').split('|').map(function(x){return [x,x]});var cats=(D.cats||[]).map(function(c){return [c[0],c[0]]});
    var g1=el('div','grid2'),g2=el('div','grid2'),g3=el('div','grid2'),g4=el('div','grid2');
    g1.append(field('text','business',tr('aBiz'),true,{maxlength:'160',autocomplete:'organization'}),field('text','name',tr('aPerson'),true,{maxlength:'120',autocomplete:'name'}));
    g2.append(field('email','email',tr('fEmail'),true,{maxlength:'160',autocomplete:'email'}),field('tel','phone',tr('fPhone'),true,{maxlength:'20',autocomplete:'tel'}));
    g3.append(field('select','category',D.fCat||'',true,{options:cats}),field('select','ad_type',tr('aType'),true,{options:types}));
    g4.append(field('select','period',tr('aPeriod'),true,{options:periods}));
    var f=buildForm('advertising',[g1,g2,g3,g4,field('textarea','message',D.fMsg||tr('aMsg'),true,{rows:'5',maxlength:'3000'})],function(d){return 'Wartabiye TV · Codsi xayeysiis · '+(d.business||'')},tr('adOrder'));
    var alt=el('a','btn ghost-dark',tr('adContact'));alt.href='#xiriir';var send=f.querySelector('.send');if(send){var row=el('div','sendrow');send.replaceWith(row);row.append(send,alt)}
    fs.append(f,el('p','trend-note',tr('adNote')));var pl=el('a',null,tr('adPolicy')+' →');pl.href='#siyaasadda-xayeysiiska';pl.style.color='var(--link)';pl.style.fontWeight='700';fs.append(pl);w.append(fs);
  }

  // ---------- NALA SHAQEE (Partner with us, 21 Dec 2026): services for embassies, organisations, institutions and businesses ----------
  function PT(){var P=window.WT_PARTNER||{};return P[L]||P.en||P.so||{}}
  var PT_SVC=['M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 9a3 3 0 010 6M18 6a7 7 0 010 12','M4 6h16v14H4zM4 10h16M9 3v5M15 3v5M8 14h3v3H8z',
    'M12 21s-7-5.5-7-11a7 7 0 0114 0c0 5.5-7 11-7 11zM12 7v6M9 10h6','M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3',
    'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18','M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
    'M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z','M4 5h16v11H4zM8 20h8M12 16v4M7 9h4M7 12h7'];
  var PT_WHO=['M5 21V4M5 4h11l-2 4 2 4H5','M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18','M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6z',
    'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14 14.3c.6-.2 1.3-.3 2-.3 3.3 0 6 2.7 6 6','M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5','M4 8h16v12H4zM9 8V5h6v3M4 13h16'];
  var PT_WHY=['M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18','M7 3h10v18H7zM11 18h2','M20 12l-8 8-9-9V3h8zM7.5 7.5h.01','M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'];
  function renderPartnerPage(){
    var V=$('pageView');V.innerHTML='';var D=PT();setTitle(D.title);
    function toForm(e){if(e)e.preventDefault();var t=$('ptForm');if(t){t.scrollIntoView({behavior:reduceMotion()?'auto':'smooth'});var i=t.querySelector('input');if(i)setTimeout(function(){i.focus({preventScroll:true})},500)}}
    function ctas(){var c=el('div','ctas');var b1=el('a','btn primary',D.cta);b1.href='#nala-shaqee';b1.addEventListener('click',toForm);var b2=el('a','btn ghost',D.contact);b2.href=R('#xiriir');c.append(b1,b2);return c}
    function icon(p){var s=el('span','aci');s.innerHTML=svg(p,'pti');return s}
    // 1. hero
    var hero=el('section','adhero pthero');var hw=el('div','wrap');var l=el('div','htext');l.append(el('span','kick',D.kick),el('h1',null,D.title),el('p',null,D.sub),ctas());
    var wy=el('div','ptwhy');(D.why||[]).forEach(function(x,i){var d=el('div');d.innerHTML=svg(PT_WHY[i]);d.append(el('b',null,x[0]),el('span',null,x[1]));wy.append(d)});
    hw.append(l,wy);hero.append(hw);V.append(hero);
    var w=el('div','wrap page');
    // 2. services
    var sv=el('section','secblock');sv.append(head(D.svcTitle,'red'),el('p','trend-note',D.svcSub));var sg=el('div','adcats ptsvc');
    (D.svc||[]).forEach(function(x,i){var d=el('div','acat');d.append(icon(PT_SVC[i]),el('b',null,x[0]),el('span',null,x[1]));
      if(i===(D.svc.length-1)){var a=el('a','ptmore',D.adsLink+' →');a.href=R('#xayeysiimaha');d.append(a)}sg.append(d)});
    sv.append(sg);w.append(sv);
    // 3. who we work with
    var wh=el('section','secblock');wh.append(head(D.whoTitle),el('p','trend-note',D.whoSub));var wg=el('div','adcats ptwho');
    (D.who||[]).forEach(function(x,i){var d=el('div','acat');d.append(icon(PT_WHO[i]),el('b',null,x[0]),el('span',null,x[1]));wg.append(d)});
    wh.append(wg);w.append(wh);
    // 4. how partner content is labelled
    var lb=el('section','secblock');lb.append(head(D.lblTitle,'red'),el('p','trend-note',D.lblSub));var lg=el('div','ptlbl');
    (D.lbl||[]).forEach(function(x){var d=el('div');d.append(el('span','cat spon',x[0]),el('span',null,x[1]));lg.append(d)});
    lb.append(lg,el('p','ptnote',D.lblNote));w.append(lb);
    // 5. how it works
    var hs=el('section','secblock');hs.append(head(D.howTitle));var hg=el('ol','adsteps');
    (D.how||[]).forEach(function(x,i){var li=el('li');li.append(el('span','n',String(i+1)),el('b',null,x[0]),el('span',null,x[1]));hg.append(li)});
    hs.append(hg);w.append(hs);
    // 6. band
    var cb=el('section','adband');var ct=el('div');ct.append(el('span','k',D.bandK),el('h2',null,D.bandH),el('p',null,D.bandP));cb.append(ct,ctas());w.append(cb);
    // 7. request form: sent privately by the site's form service, or (while its key is not set) through the visitor's e-mail app
    var fs=el('section','secblock adformbox');fs.id='ptForm';fs.append(head(D.formTitle,'red'),el('p','trend-note',D.formSub));
    var g1=el('div','grid2'),g2=el('div','grid2'),g3=el('div','grid2');
    var types=(D.who||[]).map(function(x){return [x[0],x[0]]}).concat([[D.other,D.other]]);var svcs=(D.svc||[]).map(function(x){return [x[0],x[0]]}).concat([[D.several,D.several]]);
    g1.append(field('text','organisation',D.fOrg,true,{maxlength:'160',autocomplete:'organization'}),field('select','org_type',D.fType,true,{options:types}));
    g2.append(field('text','name',D.fPerson,true,{maxlength:'120',autocomplete:'name'}),field('email','email',tr('fEmail'),true,{maxlength:'160',autocomplete:'email'}));
    g3.append(field('tel','phone',tr('fPhone'),false,{maxlength:'20',autocomplete:'tel'}),field('text','country',D.fCountry,false,{maxlength:'80',autocomplete:'country-name'}));
    var mailTo=String(SITE&&SITE.contact&&SITE.contact.email||'').trim();if(!MAIL_RE.test(mailTo))mailTo='';
    var f=buildForm('partnership',[g1,g2,g3,field('select','service',D.fService,true,{options:svcs}),field('textarea','message',D.fMsg,true,{rows:'5',maxlength:'3000'})],
      function(d){return 'Wartabiye TV · Nala Shaqee · '+(d.organisation||'')},D.send,{to:mailTo,note:D.mailNote,opened:D.mailOpen});
    fs.append(f);if(mailTo){var mp=el('p','trend-note');var ma=el('a',null,mailTo);ma.href='mailto:'+mailTo;ma.style.color='var(--link)';ma.style.fontWeight='700';mp.append(D.mailUs+' ',ma);fs.append(mp)}
    w.append(fs);V.append(w);
  }

  // ---------- routing ----------
  var DEFAULT_TITLE=(!window.WARTABIYE_STORY&&!window.WARTABIYE_ROUTE&&document.title)||'Wartabiye TV';
  var PAGE_TITLE=document.title;
  // a page opened at its own address (soomaaliya/, war/<id>.html …) keeps the title written for search engines
  function setTitle(t){if(!location.hash&&(window.WARTABIYE_ROUTE||window.WARTABIYE_STORY)&&L===(window.WARTABIYE_LANG||'so')){document.title=PAGE_TITLE;return}document.title=t?t+' | Wartabiye TV':DEFAULT_TITLE}
  var lastKey=null;
  function route(){FBK=null;
    var h=decodeURIComponent((location.hash||'').slice(1));
    if(!h&&window.WARTABIYE_STORY)h='war-'+window.WARTABIYE_STORY;
    if(!h&&window.WARTABIYE_ROUTE)h=window.WARTABIYE_ROUTE;
    var base=h.split('?')[0];
    var story=base.indexOf('war-')===0?h.slice(4):null;
    var cat=base.indexOf('qayb-')===0?base.slice(5):null;
    // public match results are off (data/site.json sections.liveSports): the old LIVE Sports address opens the Sports news page
    if(base==='ciyaaraha-toos'&&(!SITE||!sec('liveSports'))){base=h='ciyaaraha';if(SITE&&(location.hash||'').indexOf('#ciyaaraha-toos')===0)history.replaceState(null,'',location.pathname+location.search+'#ciyaaraha')}
    var page=!story&&!cat&&['ganacsiyada','ciyaaraha','caalamka','bariga-afrika','soomaaliya','wararka-tooska','muuqaal','toos','ciyaaraha-toos','raadi','kaydsan','xiriir','xayeysiimaha','nala-shaqee','ilaha-xaaladda','kaydka','mowduuc','xilli'].concat(Object.keys(PAGE_ROUTES)).indexOf(base)>=0?base:null;
    var isHome=!story&&!page;
    if(PART&&loaded&&(cat||query||['raadi','kaydsan','kaydka','mowduuc'].indexOf(base)>=0||(base==='xilli'&&tpNeedsAll(h))))needAll();
    tpMark(base==='xilli'?h:null);
    $('homeView').hidden=!isHome;$('storyView').hidden=!story;$('pageView').hidden=!page;$('barnaamijyada').hidden=!isHome||!sec('programmes');
    var navKey=story?'':cat?'qayb-'+cat:page?page:(base===''||base==='hoyga'?'hoyga':'');
    document.querySelectorAll('[data-nav]').forEach(function(a){a.classList.toggle('on',a.dataset.nav===navKey);if(a.dataset.nav===navKey)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    var key=story?'s:'+story:page?'p:'+base:'h:'+(cat||'');
    if(story)renderStory(story);
    else if(page==='muuqaal')mediaPage('renderVideos',h);else if(page==='toos')mediaPage('renderLive',h);else if(page==='ciyaaraha-toos')mediaPage('renderSports',h);else if(page==='ciyaaraha')renderHub('sports',h);else if(page==='caalamka')renderHub('world',h);else if(page==='bariga-afrika')renderHub('somalia',h);else if(page==='soomaaliya')renderHub('soomaaliya',h);else if(page==='wararka-tooska')renderLiveNews();else if(page==='ilaha-xaaladda'){if(window.WT_MEDIA&&WT_MEDIA.sourceHealth)WT_MEDIA.sourceHealth($('pageView'))}
    else if(page==='kaydka'){setTitle(document.title.split(' | ')[0]);archiveLang()}
    else if(page==='mowduuc'){topicLang();var th=$('pageView').querySelector('h1');setTitle(th?th.textContent:'')}
    else if(page==='xilli')renderTime(h);
    else if(page==='raadi')renderSearch(h);else if(page==='kaydsan')renderSaved();else if(page==='ganacsiyada')renderBiz();else if(page==='xiriir')renderContact();else if(page==='xayeysiimaha')renderAdsPage();else if(page==='nala-shaqee')renderPartnerPage();
    else if(page)renderStatic(PAGE_ROUTES[page]);
    else{setTitle(cat?catName(CATS.find(function(k){return slug(k)===cat})||cat):'');renderHome(cat);var target=h&&!cat&&h!=='hoyga'?document.getElementById(h):null;if(target)target.scrollIntoView();else if(cat||h==='hoyga')window.scrollTo(0,0)}
    if(key!==lastKey&&(story||page)){window.scrollTo(0,0)}lastKey=key;
    progress();
  }
  // the archive (kaydka/) is written in Somali for search engines; a reader in another language sees the titles that are
  // translated into that language and the day headings in that language, and the untranslated ones are left out (as in
  // every other list), with the usual "not translated yet" notice
  var ARCH=null;
  function archiveLang(){var V=$('pageView');if(!loaded)return;
    if(!ARCH){ARCH=[];V.querySelectorAll('ul.archive a[href^="war/"]').forEach(function(a){var m=/^war\/([\w-]+)\.html$/.exec(a.getAttribute('href')||'');if(m)ARCH.push({a:a,id:m[1],so:a.textContent})});
      V.querySelectorAll('.secblock .blockhead h2').forEach(function(h){h.dataset.so=h.textContent})}
    var by={};ALL.forEach(function(x){by[x._id]=x});var hidden=0;
    ARCH.forEach(function(o){var it=by[o.id],li=o.a.parentNode,x=it&&trOf(it);
      if(L==='so'||!it){o.a.textContent=it&&L==='so'?it.title:o.so;soAttr(o.a,false);li.hidden=false;return}
      if(x){o.a.textContent=x.title;soAttr(o.a,false);li.hidden=false}else{li.hidden=true;hidden++}});
    V.querySelectorAll('.secblock').forEach(function(sb){var lis=[].slice.call(sb.querySelectorAll('ul.archive li'));sb.hidden=lis.length>0&&lis.every(function(li){return li.hidden});
      var h=sb.querySelector('.blockhead h2'),f=sb.querySelector('ul.archive a'),it=f&&by[(/war\/([\w-]+)\.html/.exec(f.getAttribute('href'))||[])[1]];
      if(h)h.textContent=L==='so'||!it?h.dataset.so:fullDate(new Date(it.publishedAt))});
    var hh=V.querySelector('.hubhead h1');if(hh){if(!hh.dataset.so)hh.dataset.so=hh.textContent;hh.textContent=L==='so'?hh.dataset.so:tr('archive')}
    var hp=V.querySelector('.hubhead p');if(hp){if(!hp.dataset.so)hp.dataset.so=hp.textContent;hp.hidden=L!=='so'}
    var g=V.querySelector('.trgap');if(g)g.remove();if(L!=='so'&&hidden){var nt=trGap();if(nt){var w=V.querySelector('.hubhead+.wrap');if(w)w.prepend(nt)}}}
  window.addEventListener('hashchange',route);
  // a page brought back by the phone's Back button (kept in memory) or a tab left open while the language was changed in
  // another tab: switch it to the language the reader chose last, so two languages are never shown side by side
  function syncSaved(){var s=lsGet(LS.lang);if(LANGS[s]&&s!==(pendL||L))setLang(s)}
  window.addEventListener('pageshow',function(e){if(e.persisted)syncSaved()});
  window.addEventListener('storage',function(e){if(e.key===LS.lang)syncSaved()});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')syncSaved()});
  // a click on a real address of this site opens it in place (#route), like before; new tab, ctrl/cmd-click and the
  // archive keep the normal link
  function realNav(e){
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(!loaded)return;  // news not loaded yet: the real address already has the stories in its HTML
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||a.target||a.hasAttribute('download'))return;
    var raw=a.getAttribute('href')||'';if(!raw||/^(#|\/|[a-z][\w+.-]*:)/i.test(raw))return;  // only the site's own relative links (absolute ones, e.g. notifications, open the page)
    var u;try{u=new URL(a.href)}catch(x){return}if(u.origin!==location.origin||u.search)return;
    var rootPath=new URL('./',document.querySelector('base')?document.baseURI:location.origin+'/').pathname;
    var p=u.pathname;if(p.indexOf(rootPath)!==0)return;p=p.slice(rootPath.length);
    var h=null,m;
    if(p===''||p==='index.html')h='hoyga';
    else if((m=/^(?:[a-z]{2}\/)?war\/([\w-]+)\.html$/.exec(p)))h='war-'+m[1];
    else if((m=/^qayb\/([\w-]+)\/$/.exec(p)))h='qayb-'+m[1];
    else if((m=/^([\w-]+)\/$/.exec(p))&&ROUTES.indexOf(m[1])>=0)h=m[1];
    if(!h)return;
    e.preventDefault();if(location.hash.slice(1)===h)route();else location.hash=h;
  }
  document.addEventListener('click',realNav);

  // ---------- site settings (data/site.json) ----------
  function sec(k){return !(SITE&&SITE.sections&&SITE.sections[k]===false)}
  var NAVMAP={'#hoyga':'home','#soomaaliya':'somaliaNav','#bariga-afrika':'eastAfrica','#wararka-tooska':'liveNewsNav','#ciyaaraha':'sports','#caalamka':'world','#muuqaal':'videoNewsNav','#toos':'liveTvNav','#ciyaaraha-toos':'navLiveSports','#xayeysiimaha':'advertise','#nala-shaqee':'workWith','#nagu-saabsan':'aboutUs','#xiriir':'contact','#kaydsan':'saved','#raadi':'advSearch','games/':'gamesNav','shaqooyin/':'jobsNav'};
  var NAVSEC={'#muuqaal':'videos','#wararka-tooska':'liveNews','#toos':'live','#ciyaaraha-toos':'liveSports'};
  var NAVLIVE={'#wararka-tooska':1,'#toos':1,'#ciyaaraha-toos':1};
  function applySite(){
    if(!SITE)return;var S=SITE;var T=L!=='so'&&S[L]&&typeof S[L]==='object'?S[L]:{};
    // a language with no text of its own in data/site.json (Chinese, Russian, or a key the admin left empty) uses the site's built-in
    // translation (assets/i18n.js), so the header tagline, motto and city never stay in Somali after the visitor changes language
    function v(k,so){var t=T[k];if(L!=='so'&&typeof t==='string'&&t.trim())return {t:t,so:false};var d=L!=='so'&&I18N[L]&&I18N[L][k];if(typeof d==='string'&&d.trim())return {t:d,so:false};return {t:so,so:L!=='so'}}
    function put(id,k,so){var x=v(k,so);if(typeof x.t==='string'&&x.t.trim()&&$(id)){$(id).textContent=x.t;soAttr($(id),x.so)}}
    if(Array.isArray(S.categories)){var cs=S.categories.map(function(c){return typeof c==='string'?c:c&&c.name}).filter(Boolean);if(cs.length)CATS=cs}
    put('city','city',S.city);put('tagline','tagline',S.tagline);put('about','about',S.about);
    var mt=v('motto',S.motto);if(typeof mt.t==='string'&&mt.t.trim()){renderMotto(mt.t);soAttr($('motto'),mt.so)}
    put('tickLab','breakingLabel',S.breaking&&S.breaking.label);
    if(Array.isArray(S.nav)&&S.nav.length){var Ln=$('links');Ln.innerHTML='';S.nav.forEach(function(n){if(!n||!n.label)return;var u=safeLink(n.link);if(NAVSEC[u]&&!sec(NAVSEC[u]))return;
      var lab=n.label,so=false;if(L!=='so'){var ck=/^#qayb-/.test(u)?CATS.find(function(k){return '#qayb-'+slug(k)===u}):null;
        if(NAVMAP[u])lab=tr(NAVMAP[u]);else if(ck)lab=catName(ck);else if(u==='#barnaamijyada')lab=v('programmesTitle','').t||tr('programmes');else so=true}
      var a=soAttr(el('a',null,lab),so);a.href=R(u);if(/^#/.test(u)&&u!=='#barnaamijyada')a.dataset.nav=u.slice(1);if(u==='#xayeysiimaha'||u==='#nala-shaqee')a.className='ad-link';if(NAVLIVE[u])a.className='navlive';if(/^https?:/.test(u)){a.target='_blank';a.rel='noopener'}Ln.append(a)})}
    var nb=S.announcement||{};$('notice').hidden=!(nb.enabled&&nb.text);if(!$('notice').hidden){put('noticeLab','announcementLabel',nb.label);var nx=v('announcementText',nb.text);var nt=$('noticeText');nt.innerHTML='';soAttr(nt,nx.so);if(nb.link){var na=el('a',null,nx.t);na.href=safeLink(nb.link);nt.append(na)}else nt.textContent=nx.t}
    var bn=S.banner||{},old=document.querySelector('.logoband .promo');if(old)old.remove();
    // the Somali flag panel (style "calan") is no longer shown in the header: that space now holds the social, theme and language controls
    if(bn.enabled&&bn.style==='calan'){}
    else if(bn.enabled&&bn.title){var pr=el('a','promo');pr.href=safeLink(bn.link||'#hoyga');var bt=v('bannerTitle',bn.title);var bimg=imgUrl(String(bn.image||''));if(bimg){var bi=el('span','ph');bi.style.backgroundImage='url("'+bimg.replace(/["\\()]/g,'')+'")';bi.setAttribute('role','img');bi.setAttribute('aria-label',bt.t);pr.append(bi)}
      var bin=el('span','in');if(bn.label){var bl=v('bannerLabel',bn.label);bin.append(soAttr(el('span','soon',bl.t),bl.so))}bin.append(soAttr(el('h3',null,bt.t),bt.so));if(bn.text){var bx=v('bannerText',bn.text);bin.append(soAttr(el('p',null,bx.t),bx.so))}pr.append(bin);document.querySelector('.logoband .wrap').append(pr)}
    var pg=$('barnaamijyada');if(pg){put('progTitle','programmesTitle',S.programmesTitle);put('progSub','programmesSubtitle',S.programmesSubtitle);
      if(Array.isArray(S.programmes)&&S.programmes.length){var P=$('progs');var icons=[].map.call(P.querySelectorAll('.ic'),function(x){return x.innerHTML});if(icons.length)window.__progIcons=icons;icons=window.__progIcons||icons;P.innerHTML='';var TP=Array.isArray(T.programmes)?T.programmes:[];
        S.programmes.forEach(function(g,i){if(!g||!g.title)return;var tg=L!=='so'&&TP[i]&&TP[i].title?TP[i]:null;var so=L!=='so'&&!tg;var x=tg||g;var c=soAttr(el('div','prog'),so);var ic=el('div','ic');ic.innerHTML=icons[i%icons.length]||'';c.append(ic,el('h3',null,x.title));if(x.text)c.append(el('p',null,x.text));if(x.when)c.append(el('span','when',x.when));P.append(c)})}}
    document.querySelectorAll('[data-side]').forEach(function(x){x.hidden=!sec('sidebar')});
    document.querySelectorAll('#homeView .layout').forEach(function(x){x.classList.toggle('noside',!sec('sidebar'))});
    var ftr=$('ftrend');if(ftr)ftr.parentNode.hidden=!sec('footerLatest');
    menuX();
    // the official accounts and the email are in the footer only (not in the header or the mobile menu)
    document.querySelectorAll('a[data-soc]').forEach(function(a){a.href=socUrl(a.dataset.soc)});
    renderFooter();
  }

  // ---------- visitor's local time (owner, 25 Dec 2026) ----------
  // The top bar shows the clock of the visitor's own device and the country that device is set to, in the page's language.
  // The country comes from the device's time zone (IANA zone.tab, below) and its name from the browser (Intl.DisplayNames):
  // no location request, no network call, nothing leaves the browser. Clicking the clock opens a short list of world times.
  // A browser that gives no time zone keeps the newsroom city in the bar, as before.
  var WCZ={"Africa":"Abidjan:CI Accra:GH Addis_Ababa:ET Algiers:DZ Asmara:ER Asmera:ER Bamako:ML Bangui:CF Banjul:GM Bissau:GW Blantyre:MW Brazzaville:CG Bujumbura:BI Cairo:EG Casablanca:MA Ceuta:ES Conakry:GN Dakar:SN Dar_es_Salaam:TZ Djibouti:DJ Douala:CM El_Aaiun:EH Freetown:SL Gaborone:BW Harare:ZW Johannesburg:ZA Juba:SS Kampala:UG Khartoum:SD Kigali:RW Kinshasa:CD Lagos:NG Libreville:GA Lome:TG Luanda:AO Lubumbashi:CD Lusaka:ZM Malabo:GQ Maputo:MZ Maseru:LS Mbabane:SZ Mogadishu:SO Monrovia:LR Nairobi:KE Ndjamena:TD Niamey:NE Nouakchott:MR Ouagadougou:BF Porto-Novo:BJ Sao_Tome:ST Timbuktu:ML Tripoli:LY Tunis:TN Windhoek:NA","America":"Adak:US Anchorage:US Anguilla:AI Antigua:AG Araguaina:BR Argentina/Buenos_Aires:AR Argentina/Catamarca:AR Argentina/ComodRivadavia:AR Argentina/Cordoba:AR Argentina/Jujuy:AR Argentina/La_Rioja:AR Argentina/Mendoza:AR Argentina/Rio_Gallegos:AR Argentina/Salta:AR Argentina/San_Juan:AR Argentina/San_Luis:AR Argentina/Tucuman:AR Argentina/Ushuaia:AR Aruba:AW Asuncion:PY Atikokan:CA Atka:US Bahia:BR Bahia_Banderas:MX Barbados:BB Belem:BR Belize:BZ Blanc-Sablon:CA Boa_Vista:BR Bogota:CO Boise:US Buenos_Aires:AR Cambridge_Bay:CA Campo_Grande:BR Cancun:MX Caracas:VE Catamarca:AR Cayenne:GF Cayman:KY Chicago:US Chihuahua:MX Ciudad_Juarez:MX Coral_Harbour:CA Cordoba:AR Costa_Rica:CR Coyhaique:CL Creston:CA Cuiaba:BR Curacao:CW Danmarkshavn:GL Dawson:CA Dawson_Creek:CA Denver:US Detroit:US Dominica:DM Edmonton:CA Eirunepe:BR El_Salvador:SV Ensenada:MX Fort_Nelson:CA Fort_Wayne:US Fortaleza:BR Glace_Bay:CA Godthab:GL Goose_Bay:CA Grand_Turk:TC Grenada:GD Guadeloupe:GP Guatemala:GT Guayaquil:EC Guyana:GY Halifax:CA Havana:CU Hermosillo:MX Indiana/Indianapolis:US Indiana/Knox:US Indiana/Marengo:US Indiana/Petersburg:US Indiana/Tell_City:US Indiana/Vevay:US Indiana/Vincennes:US Indiana/Winamac:US Indianapolis:US Inuvik:CA Iqaluit:CA Jamaica:JM Jujuy:AR Juneau:US Kentucky/Louisville:US Kentucky/Monticello:US Knox_IN:US Kralendijk:BQ La_Paz:BO Lima:PE Los_Angeles:US Louisville:US Lower_Princes:SX Maceio:BR Managua:NI Manaus:BR Marigot:MF Martinique:MQ Matamoros:MX Mazatlan:MX Mendoza:AR Menominee:US Merida:MX Metlakatla:US Mexico_City:MX Miquelon:PM Moncton:CA Monterrey:MX Montevideo:UY Montreal:CA Montserrat:MS Nassau:BS New_York:US Nipigon:CA Nome:US Noronha:BR North_Dakota/Beulah:US North_Dakota/Center:US North_Dakota/New_Salem:US Nuuk:GL Ojinaga:MX Panama:PA Pangnirtung:CA Paramaribo:SR Phoenix:US Port-au-Prince:HT Port_of_Spain:TT Porto_Acre:BR Porto_Velho:BR Puerto_Rico:PR Punta_Arenas:CL Rainy_River:CA Rankin_Inlet:CA Recife:BR Regina:CA Resolute:CA Rio_Branco:BR Rosario:AR Santa_Isabel:MX Santarem:BR Santiago:CL Santo_Domingo:DO Sao_Paulo:BR Scoresbysund:GL Shiprock:US Sitka:US St_Barthelemy:BL St_Johns:CA St_Kitts:KN St_Lucia:LC St_Thomas:VI St_Vincent:VC Swift_Current:CA Tegucigalpa:HN Thule:GL Thunder_Bay:CA Tijuana:MX Toronto:CA Tortola:VG Vancouver:CA Virgin:VI Whitehorse:CA Winnipeg:CA Yakutat:US Yellowknife:CA","Antarctica":"Casey:AQ Davis:AQ DumontDUrville:AQ Macquarie:AU Mawson:AQ McMurdo:AQ Palmer:AQ Rothera:AQ South_Pole:AQ Syowa:AQ Troll:AQ Vostok:AQ","Arctic":"Longyearbyen:SJ","Asia":"Aden:YE Almaty:KZ Amman:JO Anadyr:RU Aqtau:KZ Aqtobe:KZ Ashgabat:TM Ashkhabad:TM Atyrau:KZ Baghdad:IQ Bahrain:BH Baku:AZ Bangkok:TH Barnaul:RU Beirut:LB Bishkek:KG Brunei:BN Calcutta:IN Chita:RU Choibalsan:MN Chongqing:CN Chungking:CN Colombo:LK Dacca:BD Damascus:SY Dhaka:BD Dili:TL Dubai:AE Dushanbe:TJ Famagusta:CY Gaza:PS Harbin:CN Hebron:PS Ho_Chi_Minh:VN Hong_Kong:HK Hovd:MN Irkutsk:RU Istanbul:TR Jakarta:ID Jayapura:ID Jerusalem:IL Kabul:AF Kamchatka:RU Karachi:PK Kashgar:CN Kathmandu:NP Katmandu:NP Khandyga:RU Kolkata:IN Krasnoyarsk:RU Kuala_Lumpur:MY Kuching:MY Kuwait:KW Macao:MO Macau:MO Magadan:RU Makassar:ID Manila:PH Muscat:OM Nicosia:CY Novokuznetsk:RU Novosibirsk:RU Omsk:RU Oral:KZ Phnom_Penh:KH Pontianak:ID Pyongyang:KP Qatar:QA Qostanay:KZ Qyzylorda:KZ Rangoon:MM Riyadh:SA Saigon:VN Sakhalin:RU Samarkand:UZ Seoul:KR Shanghai:CN Singapore:SG Srednekolymsk:RU Taipei:TW Tashkent:UZ Tbilisi:GE Tehran:IR Tel_Aviv:IL Thimbu:BT Thimphu:BT Tokyo:JP Tomsk:RU Ujung_Pandang:ID Ulaanbaatar:MN Ulan_Bator:MN Urumqi:CN Ust-Nera:RU Vientiane:LA Vladivostok:RU Yakutsk:RU Yangon:MM Yekaterinburg:RU Yerevan:AM","Atlantic":"Azores:PT Bermuda:BM Canary:ES Cape_Verde:CV Faeroe:FO Faroe:FO Jan_Mayen:NO Madeira:PT Reykjavik:IS South_Georgia:GS St_Helena:SH Stanley:FK","Australia":"ACT:AU Adelaide:AU Brisbane:AU Broken_Hill:AU Canberra:AU Currie:AU Darwin:AU Eucla:AU Hobart:AU LHI:AU Lindeman:AU Lord_Howe:AU Melbourne:AU NSW:AU North:AU Perth:AU Queensland:AU South:AU Sydney:AU Tasmania:AU Victoria:AU West:AU Yancowinna:AU","Brazil":"Acre:BR DeNoronha:BR East:BR West:BR","Canada":"Atlantic:CA Central:CA Eastern:CA Mountain:CA Newfoundland:CA Pacific:CA Saskatchewan:CA Yukon:CA","Chile":"Continental:CL EasterIsland:CL","Europe":"Amsterdam:NL Andorra:AD Astrakhan:RU Athens:GR Belfast:GB Belgrade:RS Berlin:DE Bratislava:SK Brussels:BE Bucharest:RO Budapest:HU Busingen:DE Chisinau:MD Copenhagen:DK Dublin:IE Gibraltar:GI Guernsey:GG Helsinki:FI Isle_of_Man:IM Istanbul:TR Jersey:JE Kaliningrad:RU Kiev:UA Kirov:RU Kyiv:UA Lisbon:PT Ljubljana:SI London:GB Luxembourg:LU Madrid:ES Malta:MT Mariehamn:AX Minsk:BY Monaco:MC Moscow:RU Nicosia:CY Oslo:NO Paris:FR Podgorica:ME Prague:CZ Riga:LV Rome:IT Samara:RU San_Marino:SM Sarajevo:BA Saratov:RU Simferopol:UA Skopje:MK Sofia:BG Stockholm:SE Tallinn:EE Tirane:AL Tiraspol:MD Ulyanovsk:RU Uzhgorod:UA Vaduz:LI Vatican:VA Vienna:AT Vilnius:LT Volgograd:RU Warsaw:PL Zagreb:HR Zaporozhye:UA Zurich:CH","Indian":"Antananarivo:MG Chagos:IO Christmas:CX Cocos:CC Comoro:KM Kerguelen:TF Mahe:SC Maldives:MV Mauritius:MU Mayotte:YT Reunion:RE","Mexico":"BajaNorte:MX BajaSur:MX General:MX","Pacific":"Apia:WS Auckland:NZ Bougainville:PG Chatham:NZ Chuuk:FM Easter:CL Efate:VU Enderbury:KI Fakaofo:TK Fiji:FJ Funafuti:TV Galapagos:EC Gambier:PF Guadalcanal:SB Guam:GU Honolulu:US Johnston:US Kanton:KI Kiritimati:KI Kosrae:FM Kwajalein:MH Majuro:MH Marquesas:PF Midway:UM Nauru:NR Niue:NU Norfolk:NF Noumea:NC Pago_Pago:AS Palau:PW Pitcairn:PN Pohnpei:FM Ponape:FM Port_Moresby:PG Rarotonga:CK Saipan:MP Samoa:AS Tahiti:PF Tarawa:KI Tongatapu:TO Truk:FM Wake:UM Wallis:WF Yap:FM","US":"Alaska:US Aleutian:US Arizona:US Central:US East-Indiana:US Eastern:US Hawaii:US Indiana-Starke:US Michigan:US Mountain:US Pacific:US Samoa:AS"},WCM=null;
  var WCT={so:{you:'Waqtigaaga',world:'Waqtiga adduunka',aria:'Waqtigaaga iyo waqtiga adduunka',all:'Dhammaan waddammada',search:'Raadi waddan…',none:'Waddan lama helin'},en:{you:'Your time',world:'World time',aria:'Your local time and world time',all:'All countries',search:'Search for a country…',none:'No country found'},
    ar:{you:'توقيتك',world:'التوقيت العالمي',aria:'توقيتك المحلي والتوقيت العالمي',all:'جميع الدول',search:'ابحث عن دولة…',none:'لم يتم العثور على دولة'},fr:{you:'Votre heure',world:'Heure dans le monde',aria:'Votre heure locale et l’heure dans le monde',all:'Tous les pays',search:'Rechercher un pays…',none:'Aucun pays trouvé'},
    nl:{you:'Uw tijd',world:'Wereldtijd',aria:'Uw lokale tijd en wereldtijd',all:'Alle landen',search:'Zoek een land…',none:'Geen land gevonden'},it:{you:'La tua ora',world:'Ora nel mondo',aria:'La tua ora locale e l’ora nel mondo',all:'Tutti i paesi',search:'Cerca un paese…',none:'Nessun paese trovato'},
    de:{you:'Ihre Uhrzeit',world:'Weltzeit',aria:'Ihre Ortszeit und Weltzeit',all:'Alle Länder',search:'Land suchen…',none:'Kein Land gefunden'},tr:{you:'Saatiniz',world:'Dünya saati',aria:'Yerel saatiniz ve dünya saati',all:'Tüm ülkeler',search:'Ülke ara…',none:'Ülke bulunamadı'},
    es:{you:'Tu hora',world:'Hora mundial',aria:'Tu hora local y la hora mundial',all:'Todos los países',search:'Buscar un país…',none:'No se encontró ningún país'},zh:{you:'您的时间',world:'世界时间',aria:'您的当地时间和世界时间',all:'所有国家',search:'搜索国家…',none:'未找到国家'},ru:{you:'Ваше время',world:'Мировое время',aria:'Ваше местное время и мировое время',all:'Все страны',search:'Найти страну…',none:'Страна не найдена'}};
  // the world list: Somalia first, then cities where much of the Somali diaspora lives; [zone, country, city name by language (_ = the rest)]
  var WCL=[['Africa/Mogadishu','SO',{so:'Muqdisho',ar:'مقديشو',fr:'Mogadiscio',it:'Mogadiscio',de:'Mogadischu',tr:'Mogadişu',es:'Mogadiscio',zh:'摩加迪沙',ru:'Могадишо',_:'Mogadishu'}],
    ['Africa/Nairobi','KE',{ar:'نيروبي',zh:'内罗毕',ru:'Найроби',_:'Nairobi'}],
    ['Asia/Dubai','AE',{so:'Dubay',ar:'دبي',fr:'Dubaï',es:'Dubái',zh:'迪拜',ru:'Дубай',_:'Dubai'}],
    ['Europe/Istanbul','TR',{so:'Istanbuul',ar:'إسطنبول',tr:'İstanbul',es:'Estambul',zh:'伊斯坦布尔',ru:'Стамбул',_:'Istanbul'}],
    ['Europe/Stockholm','SE',{so:'Istokholm',ar:'ستوكهولم',it:'Stoccolma',es:'Estocolmo',zh:'斯德哥尔摩',ru:'Стокгольм',_:'Stockholm'}],
    ['Europe/London','GB',{ar:'لندن',fr:'Londres',nl:'Londen',it:'Londra',tr:'Londra',es:'Londres',zh:'伦敦',ru:'Лондон',_:'London'}],
    ['America/Toronto','CA',{ar:'تورونتو',zh:'多伦多',ru:'Торонто',_:'Toronto'}],
    ['America/Chicago','US',{ar:'مينيابوليس',zh:'明尼阿波利斯',ru:'Миннеаполис',_:'Minneapolis'}]];
  // every country, with the time zone of its capital or largest city (IANA zone.tab); * = the country has more than one time, so the row names that city
  var WCC='AD=Europe/Andorra,AE=Asia/Dubai,AF=Asia/Kabul,AG=America/Antigua,AI=America/Anguilla,AL=Europe/Tirane,AM=Asia/Yerevan,AO=Africa/Luanda,AR=America/Argentina/Buenos_Aires,AS=Pacific/Pago_Pago,AT=Europe/Vienna,AU=Australia/Sydney*,AW=America/Aruba,AX=Europe/Mariehamn,AZ=Asia/Baku,BA=Europe/Sarajevo,BB=America/Barbados,BD=Asia/Dhaka,BE=Europe/Brussels,BF=Africa/Ouagadougou,BG=Europe/Sofia,BH=Asia/Bahrain,BI=Africa/Bujumbura,BJ=Africa/Porto-Novo,BL=America/St_Barthelemy,BM=Atlantic/Bermuda,BN=Asia/Brunei,BO=America/La_Paz,BQ=America/Kralendijk,BR=America/Sao_Paulo*,BS=America/Nassau,BT=Asia/Thimphu,BW=Africa/Gaborone,BY=Europe/Minsk,BZ=America/Belize,CA=America/Toronto*,CC=Indian/Cocos,CD=Africa/Kinshasa*,CF=Africa/Bangui,CG=Africa/Brazzaville,CH=Europe/Zurich,CI=Africa/Abidjan,CK=Pacific/Rarotonga,CL=America/Santiago*,CM=Africa/Douala,CN=Asia/Shanghai*,CO=America/Bogota,CR=America/Costa_Rica,CU=America/Havana,CV=Atlantic/Cape_Verde,CW=America/Curacao,CX=Indian/Christmas,CY=Asia/Nicosia,CZ=Europe/Prague,DE=Europe/Berlin,DJ=Africa/Djibouti,DK=Europe/Copenhagen,DM=America/Dominica,DO=America/Santo_Domingo,DZ=Africa/Algiers,EC=America/Guayaquil*,EE=Europe/Tallinn,EG=Africa/Cairo,EH=Africa/El_Aaiun,ER=Africa/Asmara,ES=Europe/Madrid*,ET=Africa/Addis_Ababa,FI=Europe/Helsinki,FJ=Pacific/Fiji,FK=Atlantic/Stanley,FM=Pacific/Pohnpei*,FO=Atlantic/Faroe,FR=Europe/Paris,GA=Africa/Libreville,GB=Europe/London,GD=America/Grenada,GE=Asia/Tbilisi,GF=America/Cayenne,GG=Europe/Guernsey,GH=Africa/Accra,GI=Europe/Gibraltar,GL=America/Nuuk*,GM=Africa/Banjul,GN=Africa/Conakry,GP=America/Guadeloupe,GQ=Africa/Malabo,GR=Europe/Athens,GS=Atlantic/South_Georgia,GT=America/Guatemala,GU=Pacific/Guam,GW=Africa/Bissau,GY=America/Guyana,HK=Asia/Hong_Kong,HN=America/Tegucigalpa,HR=Europe/Zagreb,HT=America/Port-au-Prince,HU=Europe/Budapest,ID=Asia/Jakarta*,IE=Europe/Dublin,IL=Asia/Jerusalem,IM=Europe/Isle_of_Man,IN=Asia/Kolkata,IO=Indian/Chagos,IQ=Asia/Baghdad,IR=Asia/Tehran,IS=Atlantic/Reykjavik,IT=Europe/Rome,JE=Europe/Jersey,JM=America/Jamaica,JO=Asia/Amman,JP=Asia/Tokyo,KE=Africa/Nairobi,KG=Asia/Bishkek,KH=Asia/Phnom_Penh,KI=Pacific/Tarawa*,KM=Indian/Comoro,KN=America/St_Kitts,KP=Asia/Pyongyang,KR=Asia/Seoul,KW=Asia/Kuwait,KY=America/Cayman,KZ=Asia/Almaty,LA=Asia/Vientiane,LB=Asia/Beirut,LC=America/St_Lucia,LI=Europe/Vaduz,LK=Asia/Colombo,LR=Africa/Monrovia,LS=Africa/Maseru,LT=Europe/Vilnius,LU=Europe/Luxembourg,LV=Europe/Riga,LY=Africa/Tripoli,MA=Africa/Casablanca,MC=Europe/Monaco,MD=Europe/Chisinau,ME=Europe/Podgorica,MF=America/Marigot,MG=Indian/Antananarivo,MH=Pacific/Majuro,MK=Europe/Skopje,ML=Africa/Bamako,MM=Asia/Yangon,MN=Asia/Ulaanbaatar*,MO=Asia/Macau,MP=Pacific/Saipan,MQ=America/Martinique,MR=Africa/Nouakchott,MS=America/Montserrat,MT=Europe/Malta,MU=Indian/Mauritius,MV=Indian/Maldives,MW=Africa/Blantyre,MX=America/Mexico_City*,MY=Asia/Kuala_Lumpur,MZ=Africa/Maputo,NA=Africa/Windhoek,NC=Pacific/Noumea,NE=Africa/Niamey,NF=Pacific/Norfolk,NG=Africa/Lagos,NI=America/Managua,NL=Europe/Amsterdam,NO=Europe/Oslo,NP=Asia/Kathmandu,NR=Pacific/Nauru,NU=Pacific/Niue,NZ=Pacific/Auckland*,OM=Asia/Muscat,PA=America/Panama,PE=America/Lima,PF=Pacific/Tahiti*,PG=Pacific/Port_Moresby*,PH=Asia/Manila,PK=Asia/Karachi,PL=Europe/Warsaw,PM=America/Miquelon,PN=Pacific/Pitcairn,PR=America/Puerto_Rico,PS=Asia/Gaza,PT=Europe/Lisbon*,PW=Pacific/Palau,PY=America/Asuncion,QA=Asia/Qatar,RE=Indian/Reunion,RO=Europe/Bucharest,RS=Europe/Belgrade,RU=Europe/Moscow*,RW=Africa/Kigali,SA=Asia/Riyadh,SB=Pacific/Guadalcanal,SC=Indian/Mahe,SD=Africa/Khartoum,SE=Europe/Stockholm,SG=Asia/Singapore,SH=Atlantic/St_Helena,SI=Europe/Ljubljana,SJ=Arctic/Longyearbyen,SK=Europe/Bratislava,SL=Africa/Freetown,SM=Europe/San_Marino,SN=Africa/Dakar,SO=Africa/Mogadishu,SR=America/Paramaribo,SS=Africa/Juba,ST=Africa/Sao_Tome,SV=America/El_Salvador,SX=America/Lower_Princes,SY=Asia/Damascus,SZ=Africa/Mbabane,TC=America/Grand_Turk,TD=Africa/Ndjamena,TF=Indian/Kerguelen,TG=Africa/Lome,TH=Asia/Bangkok,TJ=Asia/Dushanbe,TK=Pacific/Fakaofo,TL=Asia/Dili,TM=Asia/Ashgabat,TN=Africa/Tunis,TO=Pacific/Tongatapu,TR=Europe/Istanbul,TT=America/Port_of_Spain,TV=Pacific/Funafuti,TW=Asia/Taipei,TZ=Africa/Dar_es_Salaam,UA=Europe/Kyiv*,UG=Africa/Kampala,US=America/New_York*,UY=America/Montevideo,UZ=Asia/Tashkent,VA=Europe/Vatican,VC=America/St_Vincent,VE=America/Caracas,VG=America/Tortola,VI=America/St_Thomas,VN=Asia/Ho_Chi_Minh,VU=Pacific/Efate,WF=Pacific/Wallis,WS=Pacific/Apia,YE=Asia/Aden,YT=Indian/Mayotte,ZA=Africa/Johannesburg,ZM=Africa/Lusaka,ZW=Africa/Harare';
  var wcTz=(function(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return ''}})(),wcTimer=0;
  function wcCountry(z){if(!WCM){WCM={};Object.keys(WCZ).forEach(function(k){WCZ[k].split(' ').forEach(function(x){var i=x.lastIndexOf(':');WCM[k+'/'+x.slice(0,i)]=x.slice(i+1)})})}return WCM[z]||''}
  // Somali country names (CLDR, with the spellings Somali readers use for Holland, Ingiriiska, Iswiidhan, Imaaraadka): most browsers
  // have no Somali names of their own and would show English
  var WCSO='AD:Andora|AE:Imaaraadka Carabta|AF:Afgaanistaan|AG:Antigua & Barbuuda|AI:Anguula|AL:Albaaniya|AM:Armeeniya|AO:Angoola|AQ:Antaarktika|AR:Arjentiina|AS:Samowa Ameerika|AT:Awsteriya|AU:Awstaraaliya|AX:Jasiiradda Aland|AZ:Asarbajan|BA:Boosniya & Harsegofina|BB:Baarbadoos|BD:Bangaladhesh|BE:Biljam|BF:Burkiina Faaso|BG:Bulgaariya|BH:Baxreyn|BJ:Biniin|BL:St. Baathelemiy|BM:Barmuuda|BN:Buruneey|BO:Boliifiya|BQ:Karibiyaan Nadarlands|BR:Baraasiil|BS:Bahaamas|BT:Buutan|BW:Botuswaana|BZ:Beliis|CA:Kanada|CC:Jasiiradda Kookoos|CD:Jamhuuriyadda Dimuquraadiga Kongo|CF:Jamhuuriyadda Afrikada Dhexe|CG:Kongo|CH:Swiiserlaand|CI:Ayfori Koost|CK:Jasiiradda Kook|CL:Jili|CM:Kaameruun|CN:Shiinaha|CO:Koloombiya|CU:Kuuba|CV:Jasiiradda Kayb Faarde|CW:Kurakaaw|CX:Jasiiradda Kirismas|CY:Qubrus|CZ:Jekiya|DE:Jarmal|DJ:Jabuuti|DM:Dominika|DO:Jamhuuriyaddda Dominika|DZ:Aljeeriya|EC:Ikuwadoor|EE:Estooniya|EG:Masar|EH:Saxaraha Galbeed|ER:Eritreeya|ES:Isbeyn|ET:Itoobiya|FK:Jaziiradaha Fooklaan|FM:Mikroneesiya|FO:Jasiiradda Faroo|FR:Faransiis|GA:Gaaboon|GB:Ingiriiska|GD:Giriinaada|GE:Joorjiya|GF:Faransiis Gini|GG:Guurnsey|GH:Gaana|GM:Gambiya|GN:Gini|GP:Guadeluub|GQ:Ekuwatooriyal Gini|GR:Giriig|GS:Jasiiradda Joorjiyada Koonfureed & Sandwij|GT:Guwaatamaala|GU:Guaam|GW:Gini-Bisaaw|HK:Hong Kong|HR:Korweeshiya|HU:Hangari|ID:Indoneesiya|IE:Ayrlaand|IL:Israaʼiil|IM:Jasiiradda Isle of Man|IN:Hindiya|IO:Dhul xadeedka Badweynta Hindiya ee Ingiriiska|IQ:Ciraaq|IR:Iiraan|IS:Ayslaand|IT:Talyaani|JE:Jaarsey|JM:Jamaaika|JO:Urdun|JP:Jabaan|KG:Kirgistaan|KH:Kamboodiya|KM:Komooros|KN:St. Kitts iyo Nevis|KP:Kuuriyada Waqooyi|KR:Kuuriyada Koonfureed|KW:Kuwayt|KZ:Kasaakhistaan|LB:Lubnaan|LC:St. Lusia|LI:Liyjtensteyn|LK:Sirilaanka|LR:Laybeeriya|LS:Losooto|LT:Lituweeniya|LU:Luksemboorg|LV:Latfiya|LY:Liibya|MA:Morooko|MC:Moonako|MD:Moldofa|ME:Moontenegro|MF:St. Maartin|MG:Madagaskar|MH:Jasiiradda Maarshal|MK:Masedooniya Waqooyi|ML:Maali|MM:Mayanmar|MN:Mongooliya|MO:Makaaw|MP:Jasiiradda Waqooyiga Mariaana|MQ:Maartinik|MR:Muritaaniya|MT:Maalta|MU:Mawrishiyaas|MV:Maaldiifis|MW:Malaawi|MX:Meksiko|MY:Malaysiya|MZ:Musambiik|NA:Namiibiya|NC:Jasiiradda Niyuu Kaledooniya|NE:Nayjer|NF:Jasiiradda Noorfolk|NG:Nayjeeriya|NI:Nikaraaguwa|NL:Holland|NO:Noorweey|NP:Nebaal|NZ:Niyuusiilaand|OM:Cumaan|PA:Baanama|PE:Beeru|PF:Booliyneesiya Faransiiska|PG:Babwa Niyuu Gini|PH:Filibiin|PK:Bakistaan|PL:Booland|PM:St. Pierre iyo Miquelon|PN:Bitkairn|PR:Bueerto Riiko|PS:Dhulka Falastiiniyiinta daanta galbeed iyo marinka qasa|PT:Bortugaal|PW:Balaaw|PY:Baraguaay|QA:Qadar|RE:Riyuuniyon|RO:Rumaaniya|RS:Seerbiya|RU:Ruush|RW:Ruwanda|SA:Sacuudi Carabiya|SB:Jasiiradda Solomon|SC:Sishelis|SD:Suudaan|SE:Iswiidhan|SG:Singaboor|SH:Saynt Helena|SI:Islofeeniya|SJ:Jasiiradda Sfaldbaad & Jaan Mayen|SK:Islofaakiya|SL:Siraaliyoon|SN:Sinigaal|SO:Soomaaliya|SR:Surineym|SS:Koonfur Suudaan|ST:Sao Tome & Birincibal|SV:El Salfadoor|SX:Siint Maarteen|SY:Suuriya|SZ:Eswaatiini|TC:Turks & Kaikos Island|TD:Jaad|TF:Dhul xadeedka Koonfureed ee Faransiiska|TG:Toogo|TH:Taylaand|TK:Tokelaaw|TN:Tuniisiya|TR:Turki|TT:Tirinidaad & Tobago|TV:Tufaalu|TW:Taywaan|TZ:Tansaaniya|UA:Yukrayn|UG:Ugaanda|UM:Jasiiradaha ka baxsan Maraykanka|US:Maraykanka|UY:Uruguwaay|UZ:Usbakistan|VA:Magaalada Faatikaan|VC:St. Finsent & Girenadiins|VE:Fenisuweela|VG:Biritish Farjin Island|VI:U.S Fargin Island|VN:Fiyetnaam|VU:Fanuaatu|WF:Walis & Futuna|WS:Samoowa|YE:Yaman|ZA:Koonfur Afrika|ZM:Saambiya|ZW:Simbaabwe',WCSOM=null;
  function wcRegion(c){if(L==='so'){if(!WCSOM){WCSOM={};WCSO.split('|').forEach(function(x){var i=x.indexOf(':');WCSOM[x.slice(0,i)]=x.slice(i+1)})}if(WCSOM[c])return WCSOM[c]}
    try{return new Intl.DisplayNames([LANGS[L].loc],{type:'region'}).of(c)||''}catch(e){return ''}}
  function wcCity(z){return String(z).split('/').pop().replace(/_/g,' ')}
  // 24-hour clock in every language (the site's dates are 24-hour too); Somali uses en-GB digits so every browser shows 21:05
  var WCF={};
  function wcTime(z,d){var k=L+'|'+z;try{var f=WCF[k]||(WCF[k]=new Intl.DateTimeFormat(L==='so'?'en-GB':LANGS[L].loc,{timeZone:z,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));return f.format(d)}catch(e){return ''}}
  function wcOff(z,d){try{var p=new Intl.DateTimeFormat('en-US',{timeZone:z,timeZoneName:'shortOffset'}).formatToParts(d).filter(function(x){return x.type==='timeZoneName'})[0];return p?p.value.replace('GMT','UTC'):''}catch(e){return ''}}
  function wcPlace(){var c=wcCountry(wcTz);return (c&&wcRegion(c))||wcCity(wcTz)}
  function wcClose(){var p=$('wclockPop'),b=$('wclock');if(p&&!p.hidden){p.hidden=true;b.setAttribute('aria-expanded','false');return true}return false}
  // Happy New Year 2027 strip above the top bar (1 Jan 2027, Mahad): shown in the page language until 16 Jan 2027, then gone by itself
  var NY={so:['Happy New Year','Sannad cusub oo nabad iyo barwaaqo leh'],en:['Happy New Year','Wishing you peace and joy'],ar:['سنة جديدة سعيدة','كل عام وأنتم بخير'],
    fr:['Bonne année','Paix et joie à vous'],nl:['Gelukkig nieuwjaar','Vrede en vreugde gewenst'],it:['Buon anno','Pace e gioia a tutti voi'],de:['Frohes neues Jahr','Frieden und Freude für Sie'],
    tr:['Mutlu yıllar','Barış ve mutluluk dileriz'],es:['Feliz Año Nuevo','Les deseamos paz y alegría'],zh:['新年快乐','祝您平安喜乐'],ru:['С Новым годом','Мира и радости вам']};
  function nyBanner(){
    var top=document.querySelector('.topbar');if(!top||Date.now()>=Date.UTC(2027,0,16)||Date.now()<Date.UTC(2026,11,31,12))return;
    var T=NY[L]||NY.en,b=$('nyBar');
    if(!b){b=el('div','nybar');b.id='nyBar';b.setAttribute('role','note');
      b.innerHTML='<div class="wrap"><span class="ny-t"><span class="ny-spark" aria-hidden="true">✦</span><span class="ny-h"></span> <b class="ny-y">2027</b><span class="ny-spark" aria-hidden="true">✦</span></span><span class="ny-s"></span></div>';
      top.before(b)}
    b.lang=L;b.dir=LANGS[L].dir;b.querySelector('.ny-h').textContent=T[0];b.querySelector('.ny-s').textContent=T[1]+' · Wartabiye TV';
  }
  function wclock(){
    var bar=document.querySelector('.topbar .wrap');if(!bar||!wcTz||!wcTime(wcTz,new Date()))return;
    var T=WCT[L]||WCT.en,b=$('wclock');
    if(!b){b=el('button','wclock');b.type='button';b.id='wclock';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','wclockPop');
      b.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><b class="wct"></b><i class="wcsep" aria-hidden="true"></i><span class="wcp"></span>';
      var p=el('div','wclock-pop');p.id='wclockPop';p.hidden=true;p.setAttribute('role','dialog');
      var box=el('span','wcbox');box.append(b,p);var c=$('city');if(c){c.hidden=true;c.after(box)}else bar.prepend(box);
      b.addEventListener('click',function(e){e.stopPropagation();if(wcClose())return;p.hidden=false;b.setAttribute('aria-expanded','true');wcBuild()});
      document.addEventListener('click',function(e){if(!p.contains(e.target))wcClose()});
      document.addEventListener('keydown',function(e){if(e.key==='Escape'&&wcClose())b.focus()});
      (function tick(){wcPaint();clearTimeout(wcTimer);wcTimer=setTimeout(tick,60200-Date.now()%60000)})();
      document.addEventListener('visibilitychange',function(){if(!document.hidden)wcPaint()})}
    b.setAttribute('aria-label',T.aria);b.title=T.aria;var po=$('wclockPop');if(po&&!po.hidden)wcBuild();else wcPaint();
  }
  // the day and date at the visitor's place, in the page language (Somali day and month names from the site's own lists)
  function wcDate(z,d){try{if(L==='so'){var q={};new Intl.DateTimeFormat('en-US',{timeZone:z,weekday:'short',day:'numeric',month:'numeric'}).formatToParts(d).forEach(function(x){q[x.type]=x.value});
      return DAYS[['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(q.weekday)]+', '+q.day+' '+MONTHS[+q.month-1]}
    return new Intl.DateTimeFormat(LANGS[L].loc,{timeZone:z,weekday:'long',day:'numeric',month:'long'}).format(d)}catch(e){return ''}}
  var WCH={};
  function wcHour(z,d){try{var f=WCH[z]||(WCH[z]=new Intl.DateTimeFormat('en-GB',{timeZone:z,hour:'2-digit',hourCycle:'h23'}));return +f.format(d)}catch(e){return 12}}
  var WCSUN='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
    WCMOON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  function wcFold(t){t=String(t||'').toLowerCase();try{t=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'')}catch(e){}return t}
  function wcEn(c){try{return new Intl.DisplayNames(['en'],{type:'region'}).of(c)||''}catch(e){return ''}}
  function wcSoName(c){var l=L;L='so';var n=wcRegion(c);L=l;return n}
  // one row: day or night icon, place (and the country or city under it), time; data-z is read every minute to refresh the time
  function wcRow(z,name,sub,key,on){var li=el('li');li.dataset.z=z;li.dataset.k=wcFold(key);var ic=el('span','wci');var nmw=el('span','wcn');nmw.append(el('b',null,name));if(sub)nmw.append(el('small',null,sub));
    li.append(ic,nmw,el('span','wcv'));if(on)li.className='on';return li}
  function wcRowTime(li,d){var z=li.dataset.z,h=wcHour(z,d),day=h>=6&&h<18,ic=li.firstChild;if(ic.dataset.day!==String(day)){ic.dataset.day=String(day);ic.className='wci '+(day?'day':'night');ic.innerHTML=day?WCSUN:WCMOON}li.lastChild.textContent=wcTime(z,d)}
  // the list is built once when it opens (or the language changes); the minute tick only changes the times, so a search being typed or the scroll position stay
  function wcBuild(){
    var p=$('wclockPop');if(!p)return;var d=new Date(),T=WCT[L]||WCT.en,me=wcCountry(wcTz),now=wcTime(wcTz,d),off=wcOff(wcTz,d),q=p.querySelector('.wcs input'),qv=q?q.value:'';
    p.innerHTML='';p.setAttribute('aria-label',T.world);
    var hd=el('div','wch'),top=el('div','wch-top');top.append(el('span','wch-lab',T.you),el('span','wch-off',off));if(!off)top.lastChild.hidden=true;
    hd.append(top,el('div','wch-time',now),el('div','wch-place',wcPlace()),el('div','wch-date',wcDate(wcTz,d)));
    var sw=el('label','wcs');sw.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
    var inp=el('input');inp.type='search';inp.placeholder=T.search;inp.setAttribute('aria-label',T.search);inp.autocomplete='off';inp.spellcheck=false;inp.value=qv;sw.append(inp);
    var body=el('div','wcb');
    var fav=el('ul','wcl wcfav');WCL.forEach(function(w){var nm=w[2][L]||w[2]._,rg=wcRegion(w[1]);fav.append(wcRow(w[0],nm,rg&&rg!==nm?rg:'',[nm,w[2]._,rg,wcEn(w[1]),wcSoName(w[1])].join(' '),me===w[1]&&wcTime(w[0],d)===now))});
    var rows=WCC.split(',').map(function(x){var i=x.indexOf('='),c=x.slice(0,i),z=x.slice(i+1),many=/\*$/.test(z);z=z.replace('*','');return {c:c,z:z,many:many,n:wcRegion(c)||wcEn(c)||c}}).filter(function(r){return r.n});
    try{var col=new Intl.Collator(LANGS[L].loc);rows.sort(function(a,b){return col.compare(a.n,b.n)})}catch(e){rows.sort(function(a,b){return a.n<b.n?-1:1})}
    var all=el('ul','wcl wcall');rows.forEach(function(r){all.append(wcRow(r.z,r.n,r.many?wcCity(r.z):'',[r.n,wcEn(r.c),wcSoName(r.c),r.c,wcCity(r.z)].join(' '),me===r.c&&wcTime(r.z,d)===now))});
    var h1=el('div','wcl-h',T.world),h2=el('div','wcl-h');h2.append(el('span',null,T.all),el('span','wcl-n',String(rows.length)));
    var none=el('p','wcnone',T.none);none.hidden=true;
    body.append(h1,fav,h2,all,none);p.append(hd,sw,body);
    function filt(){var v=wcFold(inp.value.trim()),any=false;[fav,all].forEach(function(ul){var vis=0;[].forEach.call(ul.children,function(li){var ok=!v||li.dataset.k.indexOf(v)>=0;li.hidden=!ok;if(ok)vis++});ul.hidden=!vis;if(vis)any=true});
      h1.hidden=fav.hidden;h2.hidden=all.hidden;none.hidden=any}
    inp.addEventListener('input',filt);inp.addEventListener('keydown',function(e){if(e.key==='Escape'&&inp.value){e.stopPropagation();inp.value='';filt()}});
    filt();wcPaint();
  }
  function wcPaint(){
    var b=$('wclock');if(!b)return;var d=new Date(),now=wcTime(wcTz,d),off=wcOff(wcTz,d);
    b.querySelector('.wct').textContent=now;b.querySelector('.wcp').textContent=wcPlace();
    var p=$('wclockPop');if(!p||p.hidden||!p.firstChild)return;
    var x=p.querySelector('.wch-time');if(x)x.textContent=now;x=p.querySelector('.wch-date');if(x)x.textContent=wcDate(wcTz,d);x=p.querySelector('.wch-off');if(x&&off)x.textContent=off;
    [].forEach.call(p.querySelectorAll('.wcl li'),function(li){wcRowTime(li,d)});
  }



  // ---------- language ----------
  // one name in every language (owner, 21 Dec 2026): "Wartabiye TV" everywhere, so Google and AI assistants see a single brand
  var BRAND={so:['WARTABIYE','TV']};
  function renderMotto(txt){var mo=$('motto');mo.innerHTML='';String(txt).split('·').map(function(w){return w.trim()}).filter(Boolean).forEach(function(w,i){if(i)mo.append(el('i',null,'◆'));mo.append(w)})}
  function applyLang(){
    var H=document.documentElement;H.lang=L;H.dir=LANGS[L].dir;
    var md=document.querySelector('meta[name=description]');if(md&&!window.WARTABIYE_STORY)md.content=tr('desc');
    document.querySelectorAll('[data-i18n]').forEach(function(e){e.textContent=tr(e.dataset.i18n)});
    document.querySelectorAll('[data-i18n-ph]').forEach(function(e){e.placeholder=tr(e.dataset.i18nPh)});
    document.querySelectorAll('[data-i18n-aria]').forEach(function(e){e.setAttribute('aria-label',tr(e.dataset.i18nAria));if(e.title)e.title=tr(e.dataset.i18nAria)});
    // the header and footer name is WARTABIYE TV in every language; the red TV box stays
    var BN=BRAND[L]||BRAND.so;document.querySelectorAll('.brand b').forEach(function(b){var tv=b.querySelector('span');if(!tv)return;
      [].slice.call(b.childNodes).forEach(function(n){if(n!==tv)b.removeChild(n)});b.insertBefore(document.createTextNode(BN[0]),tv);tv.textContent=BN[1]});
    renderMotto(tr('motto'));$('today').textContent=fullDate(new Date());wclock();nyBanner();
    $('langFlag').src=LANGS[L].flag;$('langName').textContent=LANGS[L].name;$('langCode').textContent=LANGS[L].code;
    $('langName').lang=L;$('langMenu').querySelectorAll('[data-lang]').forEach(function(b){b.setAttribute('aria-checked',String(b.dataset.lang===L))});
    themeBtn();tickBtn();if(typeof menuX==='function'&&$('links'))try{menuX()}catch(e){}
  }
  // Switching language: the menu closes at once and the button shows the chosen language; if that language's titles are
  // not loaded yet (a small file, see SPLIT) the button pulses until they arrive, then the whole page changes in one go
  // (never a half-translated page and never an empty list while waiting). The last choice wins.
  function langBtnShow(l,busy){var lb=$('langBtn');$('langFlag').src=LANGS[l].flag;$('langName').textContent=LANGS[l].name;$('langCode').textContent=LANGS[l].code;$('langName').lang=l;
    lb.classList.toggle('busy',!!busy);if(busy)lb.setAttribute('aria-busy','true');else lb.removeAttribute('aria-busy')}
  function setLang(l){if(!LANGS[l])return;lsSet(LS.lang,l);
    // before the news has loaded the page still shows the stories of its own HTML (Somali): hide them until the same
    // stories can be shown in the chosen language (the loader below reveals the page), so a quick tap on a phone never
    // leaves English menus over Somali stories
    if(!loaded){if(l!==PAGE_L){wait();setTimeout(unwait,60000)}else unwait()}
    if(PARAMS.has('lang')){PARAMS.delete('lang');var qs=PARAMS.toString();try{history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash)}catch(e){}}
    pendL=l;
    // (7 Dec 2026, owner's phone recording): while the chosen language's titles were loading, the button already showed
    // the new language over the old language's stories, then the page re-drew and jumped. Now the stories are covered by
    // the loading spinner at once (html.wt-wait keeps their space, so nothing moves), the whole page changes in one go,
    // and the reader stays at the same place on the same page.
    var y0=window.scrollY;
    function go(){if(pendL!==l)return;pendL=null;langBtnShow(l,false);if(l===L&&loaded){unwait();return}
      L=l;syncItems();applyLang();applySite();renderAll();
      if(loaded){unwait();var ty=y0;if(Math.abs(window.scrollY-ty)>2)window.scrollTo(0,ty);requestAnimationFrame(function(){if(Math.abs(window.scrollY-ty)>2)window.scrollTo(0,ty)})}}
    if((!loaded||langReady(l))&&I18N[l]){langBtnShow(l,false);setTimeout(go,0);return}
    wait();langBtnShow(l,true);Promise.all([loaded&&!langReady(l)?needLang(l):null,needUI(l).catch(function(){})]).then(go,go)}
  var lb=$('langBtn'),lm=$('langMenu');
  function langMenu(open){lm.hidden=!open;lb.setAttribute('aria-expanded',String(open));if(open){var c=lm.querySelector('[aria-checked=true]');if(c)c.focus()}}
  lb.addEventListener('click',function(e){e.stopPropagation();langMenu(lm.hidden)});
  // the chosen language's file starts loading as soon as the finger touches it (before the tap ends)
  lm.addEventListener('pointerdown',function(e){var b=e.target.closest('[data-lang]');if(b){needUI(b.dataset.lang).catch(function(){});if(loaded&&!langReady(b.dataset.lang))needLang(b.dataset.lang).catch(function(){})}});
  lm.addEventListener('click',function(e){var b=e.target.closest('[data-lang]');if(!b)return;langMenu(false);lb.focus();setLang(b.dataset.lang)});
  lm.addEventListener('keydown',function(e){var bs=[].slice.call(lm.querySelectorAll('[data-lang]')),i=bs.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();bs[(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length].focus()}});
  document.addEventListener('click',function(e){if(!lm.hidden&&!e.target.closest('#lang'))langMenu(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(!lm.hidden){langMenu(false);lb.focus()}if(menuOpen())closeMenu(true)}});

  // ---------- theme (light / dark) ----------
  function curTheme(){return document.documentElement.dataset.theme==='dark'?'dark':'light'}
  function themeBtn(){var b=$('themeBtn');if(!b)return;var d=curTheme()==='dark';b.setAttribute('aria-pressed',String(d));b.setAttribute('aria-label',tr('theme')+': '+(d?tr('themeDark'):tr('themeLight')));b.title=b.getAttribute('aria-label');
    b.innerHTML=d?svg('M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'):svg('M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4')}
  $('themeBtn').addEventListener('click',function(){var n=curTheme()==='dark'?'light':'dark';document.documentElement.dataset.theme=n;lsSet(LS.theme,n);themeBtn()});

  // ---------- menu, search, ticker, progress, back to top ----------
  // mobile menu: X button in its top corner, a link, a tap outside, Escape or a wider screen all close it; the page behind does not scroll while it is open
  var mb=$('menuBtn'),links=$('links'),navEl=document.querySelector('nav.menu');
  var scrim=el('div','menu-scrim');scrim.setAttribute('aria-hidden','true');document.body.append(scrim);
  // MENU button: three separate lines, so they can turn into an X while the menu is open (pages built before this change are upgraded here)
  var HB='<svg viewBox="0 0 24 24" aria-hidden="true"><g class="hb-g hb-1"><path class="hb-l" d="M3 6h18"/></g><g class="hb-g hb-2"><path class="hb-l" d="M3 12h18"/></g><g class="hb-g hb-3"><path class="hb-l" d="M3 18h18"/></g></svg>';
  var mbs=mb.querySelector('svg');if(mbs&&!mbs.querySelector('.hb-l'))mbs.outerHTML=HB;
  function menuX(){var x=links.querySelector('.menu-x');if(!x){x=el('button','menu-x');x.type='button';x.innerHTML=svg('M6 6l12 12M18 6 6 18');x.addEventListener('click',function(){closeMenu(true)});links.prepend(x)}
    x.setAttribute('aria-label',tr('menuClose'));x.title=tr('menuClose')}
  function menuOpen(){return links.classList.contains('open')}
  function fitMenu(){var r={top:navEl.getBoundingClientRect().bottom};links.style.setProperty('--menu-max',Math.max(200,Math.floor(innerHeight-Math.max(0,r.top)))+'px')}
  function openMenu(){menuX();var r=navEl.getBoundingClientRect();if(r.top>1){try{window.scrollTo({top:scrollY+r.top,behavior:'instant'})}catch(e){window.scrollTo(0,scrollY+r.top)}}
    links.classList.add('open');mb.setAttribute('aria-expanded','true');scrim.classList.add('on');document.documentElement.classList.add('menu-open');fitMenu();
    var x=links.querySelector('.menu-x');if(x)x.focus({preventScroll:true})}
  function closeMenu(focusBtn){if(!menuOpen())return;links.classList.remove('open');mb.setAttribute('aria-expanded','false');scrim.classList.remove('on');document.documentElement.classList.remove('menu-open');if(focusBtn)mb.focus({preventScroll:true})}
  mb.addEventListener('click',function(){if(menuOpen())closeMenu(false);else openMenu()});
  links.addEventListener('click',function(e){if(e.target.closest('a'))closeMenu(false)});
  scrim.addEventListener('click',function(){closeMenu(false)});
  document.addEventListener('click',function(e){if(menuOpen()&&!e.target.closest('#links')&&!e.target.closest('#menuBtn'))closeMenu(false)});
  window.addEventListener('resize',function(){if(!menuOpen())return;if(innerWidth>860)closeMenu(false);else fitMenu()});
  window.addEventListener('hashchange',function(){closeMenu(false)});
  menuX();
  var sb=$('searchBtn'),sbar=$('searchBar'),q=$('q');
  sb.addEventListener('click',function(){sbar.hidden=!sbar.hidden;sb.setAttribute('aria-expanded',String(!sbar.hidden));if(!sbar.hidden){q.focus();needAll()}else{q.value='';query='';route()}});
  q.addEventListener('input',function(){query=q.value.trim().toLowerCase();var b=location.hash.split('?')[0];if(b.indexOf('#war-')===0||(b&&b!=='#hoyga'&&b.indexOf('#qayb-')!==0)){location.hash='hoyga'}else route()});
  q.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();location.hash=hubHash('raadi',{q:q.value.trim()}).slice(1)}});
  function tickBtn(){var b=$('tickBtn');if(!b)return;b.setAttribute('aria-pressed',String(tickPaused));b.setAttribute('aria-label',tr(tickPaused?'playTicker':'pauseTicker'));b.title=b.getAttribute('aria-label');b.innerHTML=tickPaused?svg('M8 5v14l11-7z'):svg('M7 5h4v14H7zM13 5h4v14h-4z')}
  $('tickBtn').addEventListener('click',function(){tickPaused=!tickPaused;$('tick').classList.toggle('paused',tickPaused);tickBtn()});
  var pb=$('progress'),tt=$('toTop');
  function progress(){var st=$('storyView');if(st.hidden){pb.style.width='0';return}var a=$('story');var r=a.getBoundingClientRect();var total=a.offsetHeight-innerHeight;var p=total>0?Math.min(1,Math.max(0,-r.top/total)):1;pb.style.width=(p*100)+'%'}
  window.addEventListener('scroll',function(){progress();tt.classList.toggle('on',scrollY>900)},{passive:true});
  tt.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'})});
  $('yr').textContent=new Date().getFullYear();

  function renderAll(){renderHeaderAd();renderTicker();renderSidebars();route();if(window.WT_MEDIA)WT_MEDIA.refreshBadge()}
  if(window.WT_MEDIA)WT_MEDIA.init(mediaCore());
  var ui0=!!I18N[L];fsApply();applyLang();renderAll();

  // ---------- load data ----------
  function getJSON(u){return fetch(u+(u.indexOf('?')<0?'?':'&')+'v='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status+' '+u);return r.json()})}
  // data/news.json is a small index since 22 Dec 2026 (tools/news_store.py): the full articles are in the files it lists
  // under "parts" (data/news-parts/<10 days>.json). Only the last-resort paths below need them.
  function fullNews(){return getJSON('data/news.json').then(function(j){if(!j||!Array.isArray(j.parts))return j;
    return Promise.all(j.parts.map(function(p){return getJSON(p).catch(function(){return null})})).then(function(ps){var by={};
      ps.forEach(function(x){((x&&x.news)||[]).forEach(function(n){if(n&&n.id)by[n.id]=n})});
      return Object.assign({},j,{news:(j.news||[]).map(function(o){return by[o.id]}).filter(Boolean)})})})}
  function newsList(j){var lite=!!(j&&j._lite);return addLangs((Array.isArray(j)?j:j.news||[]).map(function(o){o=Object.assign({},o);o._id=o._id||o.id;if(lite)o._lite=true;return o}).filter(function(o){return typeof o.title==='string'&&o.title}).sort(function(a,b){return a.publishedAt<b.publishedAt?1:-1}))}
  // the small list first; the full file only if the small one is missing (an older publication)
  // Lighter pages (7 Dec 2026): the list (data/lite/so.json, the biggest file) was downloaded again on every page a reader
  // opened. Now the page first asks for the tiny data/lite/ver.json (always fresh), then for so.json?v=<ver>: the same
  // publication comes from the browser's cache, a new one is downloaded at once. If the two do not match (GitHub Pages
  // still busy publishing), or ver.json is missing (an older publication), the list is downloaded fresh as before.
  // first the newest part (data/lite/top/so.json, 22 Dec 2026); the whole list once a reader has needed it (needAll), or
  // when the part is missing (an older publication)
  function listFile(){var all=ALLD,w=window.WT_LIST;window.WT_LIST=null;if(w&&!all)return w.catch(function(){return listFile()});return getJSON('data/lite/ver.json').then(function(v){if(!v||!v.ver)throw new Error('no ver');
      function one(u){return fetch(u+'?v='+encodeURIComponent(v.ver)).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(j){if(!j||j.ver!==v.ver)throw new Error('ver mismatch');return j})}
      return all?one('data/lite/so.json'):one('data/lite/top/so.json').catch(function(){return one('data/lite/so.json')})})
    .catch(function(){return getJSON('data/lite/so.json')})}
  function getNews(){return listFile().then(function(j){if(!j||!j.ver||!Array.isArray(j.news))throw new Error('no data/lite');j._lite=true;SPLIT=true;
      PART=!!j.top;if(PART)CNTS.so={n:j.n,cnt:j.cnt||{},hub:j.hub||{}};if(VER!==j.ver){VER=j.ver;LT={};LTF={};ltP={}}lsSet('wartabiye-ver',j.ver);return j})
    .catch(function(){SPLIT=false;return getJSON('data/news-lite.json').then(function(j){if(j&&!Array.isArray(j))j._lite=true;return j},function(){return fullNews()})})}
  // one language's titles and summaries for the lists (data/lite/<lang>.json), joined to the Somali list
  function langReady(l){return l==='so'||!SPLIT||(!!LT[l]&&(PART||!!LTF[l]))}
  function addLang(list,l){var t=LT[l];if(!t)return list;list.forEach(function(x){if(x._lite&&t[x._id]&&!x[l])x[l]=t[x._id]});return list}
  function addLangs(list){Object.keys(LT).forEach(function(l){addLang(list,l)});return list}
  function needLang(l){if(langReady(l))return Promise.resolve();if(ltP[l])return ltP[l];var v=VER,part=PART,u='data/lite/'+(part?'top/':'')+l+'.json';
    var e0=EARLY[l];delete EARLY[l];if(e0&&part){ltP[l]=e0.then(function(j){if(j&&j.ver===VER&&j.t&&PART){LT[l]=j.t;LTF[l]=false;if(j.cnt)CNTS[l]={n:j.n,cnt:j.cnt,hub:j.hub||{}};addLang(ALL,l);return}ltP[l]=null;return needLang(l)});return ltP[l]}
    ltP[l]=fetch(u+'?v='+encodeURIComponent(v)).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status+' '+u);return r.json()})
      .then(function(j){if(v!==VER||part!==PART){ltP[l]=null;return needLang(l)}LT[l]=j&&j.t||{};LTF[l]=!part;if(j&&j.cnt)CNTS[l]={n:j.n,cnt:j.cnt,hub:j.hub||{}};addLang(ALL,l)},
        // the small file is missing (an older publication): every language at once from data/news-lite.json
        function(e){ltP[l]=null;console.error('Wartabiye: language file failed',e);return getJSON('data/news-lite.json').then(function(j){var by={};(j.news||[]).forEach(function(o){by[o.id]=o});
          Object.keys(LANGS).forEach(function(k){if(k==='so')return;var t={};(j.news||[]).forEach(function(o){if(o[k]&&typeof o[k]==='object')t[o.id]=o[k]});LT[k]=t;LTF[k]=true;addLang(ALL,k)})})});
    return ltP[l]}
  // one article with its full text in every language (data/story/<id>.json); the whole data/news.json only if it is missing
  function needStory(id){if(FULL)return Promise.resolve();if(!SPLIT)return needFull();if(storyP[id])return storyP[id];
    var e0=id===window.WARTABIYE_STORY&&EARLY.story;delete EARLY.story;
    storyP[id]=(e0?e0.then(function(o){return o&&(o._v?o._v===VER:EV===VER)?o:Promise.reject(new Error('early story'))}):Promise.reject()).catch(function(){
      return fetch('data/story/'+encodeURIComponent(id)+'.json?v='+encodeURIComponent(VER)).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status+' data/story/'+id+'.json');return r.json()})})
      .then(function(o){if(!o||typeof o.title!=='string')throw new Error('bad story '+id);o=Object.assign({},o);o._id=o._id||o.id;var found=false;
        ALL=ALL.map(function(x){if(x._id===id){found=true;return o}return x});if(!found)ALL=ALL.concat([o]).sort(function(a,b){return a.publishedAt<b.publishedAt?1:-1});syncItems();
        var h=location.hash.slice(1);if(h==='war-'+id||(!h&&window.WARTABIYE_STORY===id))route()},function(e){storyP[id]=null;console.error('Wartabiye: story file failed',e);return needFull()});
    return storyP[id]}
  // the whole list (data/lite/so.json and the reader's language): search, a category, the archive, a topic, saved stories
  function needAll(){if(!PART||!loaded)return Promise.resolve();if(allP)return allP;var v=VER;
    allP=fetch('data/lite/so.json?v='+encodeURIComponent(v)).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status+' data/lite/so.json');return r.json()})
      .then(function(j){return j&&j.ver===v?j:getJSON('data/lite/so.json')})
      .then(function(j){if(!j||!j.ver||!Array.isArray(j.news))throw new Error('no data/lite/so.json');j._lite=true;
        if(VER!==j.ver){VER=j.ver;LT={};LTF={};lsSet('wartabiye-ver',j.ver)}PART=false;ALLD=true;ltP={};
        var full=keepTexts(newsList(j)),seen={};full.forEach(function(x){seen[x._id]=1});
        ALL=full.concat(ALL.filter(function(x){return !seen[x._id]&&!x._lite})).sort(function(a,b){return a.publishedAt<b.publishedAt?1:-1});
        return L==='so'?null:needLang(L).catch(function(){})})
      .then(function(){syncItems();renderSidebars();route()},function(e){allP=null;console.error('Wartabiye: full list failed',e)});
    return allP}
  // a refreshed small list keeps the article texts already loaded
  function keepTexts(l){var old={};ALL.forEach(function(x){if(!x._lite)old[x._id]=x});return l.map(function(o){var x=old[o._id];return x&&x.publishedAt===o.publishedAt?x:o})}
  function needFull(){if(fullP)return fullP;fullP=fullNews().then(function(j){var full=newsList(j),seen={};full.forEach(function(x){seen[x._id]=1});
    ALL=full.concat(ALL.filter(function(x){return !seen[x._id]&&!x._lite})).sort(function(a,b){return a.publishedAt<b.publishedAt?1:-1});FULL=true;syncItems();
    var h=location.hash.slice(1);if(/^war-/.test(h)||(!h&&window.WARTABIYE_STORY))route()},function(e){fullP=null;console.error('Wartabiye: news.json load failed',e)});return fullP}
  (async function(){
    // (24 Dec 2026) site.json and ads.json were asked for by the small script in <head> while the scripts loaded (window.WT_EJ)
    function earlyJSON(u){var e=window.WT_EJ&&WT_EJ[u];if(e){delete WT_EJ[u];return e.catch(function(){return getJSON(u)})}return getJSON(u)}
    var res=await Promise.allSettled([getNews(),earlyJSON('data/site.json'),Promise.resolve(null),earlyJSON('data/ads.json')]);
    if(res[0].status==='fulfilled'){var j=res[0].value;ALL=newsList(j);if(j.lastRunAt)window.WARTABIYE_LAST_RUN=j.lastRunAt;window.WARTABIYE_LAST_OK=j.lastSuccessAt||j.lastRunAt||null}
    else{console.error('Wartabiye: news.json load failed',res[0].reason);loadError=String(res[0].reason&&res[0].reason.message||res[0].reason)}
    if(res[1].status==='fulfilled'){SITE=res[1].value}else console.error('Wartabiye: site.json load failed',res[1].reason);
    if(res[3].status==='fulfilled'){var ad=res[3].value;ADS=Array.isArray(ad)?ad:(ad&&ad.ads)||[]}
    // admin preview link (?preview=<article id>): shows that article, even a draft, straight from data/news/<id>.json
    var pv=(PARAMS.get('preview')||'').replace(/\.json$/,'');
    if(/^[a-z0-9-]+$/i.test(pv)){try{var po=await getJSON('data/news/'+pv+'.json');po._id=po.id=pv;po._preview=true;
      ALL=ALL.filter(function(x){return x._id!==pv}).concat([po]).sort(function(a,b){return a.publishedAt<b.publishedAt?1:-1});if(location.hash.indexOf('#war-')!==0)history.replaceState(null,'',location.pathname+location.search+'#war-'+encodeURIComponent(pv))}catch(e){console.error('Wartabiye: preview load failed',e)}}
    if(!ALL.some(function(x){return x._lite}))FULL=true;
    // an article page in another language than its HTML asks for its own file now, while the language file loads
    var sid1=window.WARTABIYE_STORY;if(sid1&&!location.hash&&L!==PAGE_L&&SPLIT&&!FULL)needStory(sid1).catch(function(){});
    // a reader in another language gets that language's small file before the first render (the last choice wins)
    for(var lw=0;lw<3;lw++){var l0=pendL||L;try{await Promise.all([needLang(l0),needUI(l0).catch(function(){})])}catch(e){}if((pendL||L)===l0)break}
    if(pendL){L=pendL;pendL=null;langBtnShow(L,false);applyLang()}else if(!ui0&&I18N[L])applyLang()
    loaded=true;syncItems();applySite();renderAll();
    // an article page waits for its own small file before it shows in the reader's language
    var sid=window.WARTABIYE_STORY,sit=sid&&!location.hash&&ALL.find(function(x){return x._id===sid});
    if(sit&&sit._lite&&L!==PAGE_L)needStory(sid).then(unwait,unwait);else unwait();
  })();
})();
