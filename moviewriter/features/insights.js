'use strict';
/* =========================================================
   MOVIE WRITER feature module: insights
   1. Table read  (⌘⇧R)  speechSynthesis read-through with cast voices
   2. Insights    (⌘⇧I)  full-screen script telemetry dashboard
   ========================================================= */
(function(){
  const MW = window.MW;
  if(!MW) return;

  /* ---------------- shared helpers ---------------- */
  const $ = s => document.querySelector(s);
  const escH = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const words = s => (String(s).match(/[A-Za-z0-9'’]+/g) || []).length;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hue = n => {
    if(typeof MW.hueOf === 'function'){ try { return MW.hueOf(n); } catch(e){} }
    let h = 0; for(const c of n) h = (h * 31 + c.charCodeAt(0)) % 360; return h;
  };
  const cleanName = x => (MW.cleanChar ? MW.cleanChar(x) : String(x).toUpperCase().replace(/\s*\(.*?\)\s*/g,' ').trim());
  const textOf = b => MW.textOf(b);
  function settings(){
    const ex = MW.state.extra || (MW.state.extra = {});
    if(!ex.insights || typeof ex.insights !== 'object') ex.insights = {};
    const s = ex.insights;
    if(!s.voices) s.voices = {};
    if(s.rate == null) s.rate = 1;
    return s;
  }
  function persist(){ try { MW.scheduleSave(); } catch(e){} }
  function cmd(group, label, fn, kbd){ try { MW.addMenuItem(group, label, fn, kbd); } catch(e){ /* command bar not available */ } }
  const mainEl = () => $('#main');
  function scrollToBlock(b, smooth){
    const m = mainEl(); if(!m || !b) return;
    const r = b.getBoundingClientRect(), mr = m.getBoundingClientRect();
    const target = m.scrollTop + r.top - mr.top - mr.height * 0.38;
    if(Math.abs(r.top - (mr.top + mr.height * 0.38)) < mr.height * 0.18) return;
    m.scrollTo({top: target, behavior: smooth ? 'smooth' : 'auto'});
  }

  /* =========================================================
     ANALYSIS (pure: items = [{t, x, y, h}], unit = px per page)
     ========================================================= */
  function todOf(head){
    return MW.todOf(head);
  }
  const INHERIT_RE = /CONTINUOUS|LATER|SAME|MOMENTS|CONT'D|CONTD/;

  function analyze(items, unit, extent){
    unit = unit || MW.PAGE_H || 888;
    const n = items.length;
    const last = items[n - 1];
    const totalY = Math.max(1, extent ?? (n ? last.y + last.h : 0));
    const total = totalY / unit;                                   // pages (fractional)
    const scenes = [];
    let cur = null, realN = 0;
    const open = (i, head, opening) => {
      cur = {i, head, n: opening ? 0 : ++realN, tod: '', y0: items[i] ? items[i].y : 0, y1: 0,
        seconds: 0, dialogueSeconds: 0, dlg: 0, act: 0, speak: Object.create(null), present: new Set()};
      scenes.push(cur);
    };
    items.forEach((it, i) => {
      if(it.t === 'scene'){ open(i, it.x.trim() || '(untitled scene)'); }
      else if(!cur){ if(!it.x.trim()) return; open(i, 'OPENING', true); cur.opening = true; }
    });
    // second pass: fill scene content
    const chars = Object.create(null);
    const speeches = [];
    let si = -1, speaker = null, speech = null;
    const sceneStarts = scenes.map(s => s.i);
    items.forEach((it, i) => {
      while(si + 1 < scenes.length && sceneStarts[si + 1] <= i) si++;
      const sc = scenes[si]; if(!sc) return;
      const seconds = MW.screenSeconds(it.t,it.x);
      sc.seconds += seconds;
      if(it.t === 'dialogue') sc.dialogueSeconds += seconds;
      const w = words(it.x);
      if(it.t === 'character'){
        speaker = cleanName(it.x);
        if(!speaker){ speech = null; return; }
        const c = chars[speaker] || (chars[speaker] = {name: speaker, words: 0, lines: [], cues: 0, scenes: new Set(), mentions: new Set(), named: new Set(), first: i});
        c.cues++; c.scenes.add(si); sc.present.add(speaker);
        speech = {name: speaker, i, words: 0, text: '', scene: sc.n, si};
        speeches.push(speech);
        return;
      }
      if((it.t === 'dialogue' || it.t === 'parenthetical') && speaker && speech){
        if(it.t === 'dialogue'){
          if(it.x.trim())chars[speaker].lines.push({i,si,text:it.x});
          chars[speaker].words += w; sc.speak[speaker] = (sc.speak[speaker] || 0) + w;
          speech.words += w; speech.text += (speech.text ? ' ' : '') + it.x.trim();
        }
        sc.dlg += w; return;
      }
      speaker = null; speech = null;
      if(it.t !== 'transition') sc.act += w;
    });
    // geometry + time of day inheritance
    let prevTod = '';
    scenes.forEach((s, k) => {
      const next = scenes[k + 1];
      s.y1 = next ? items[next.i].y : totalY;
      s.pg = items[s.i] && items[s.i].pg || null;
      s.p0 = s.y0 / unit; s.p1 = s.y1 / unit; s.len = Math.max(0, s.p1 - s.p0);
      const tod = s.opening ? '' : MW.sceneTime(s.head,prevTod);
      s.tod = tod; prevTod = tod;
    });
    // action-line mentions count as presence (first token of name, whole word)
    const names = Object.keys(chars);
    const keyOf = Object.create(null);
    names.forEach(nm => { const k = nm.trim(); if(k.length >= 2) keyOf[nm] = new RegExp('(^|[^A-Za-z])' + k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g, '\\s+') + '(?![A-Za-z])', 'i'); });
    // stricter: the name written the way names are written (KEVIN or Kevin), so BABY doesn't match "the baby"
    const asName = Object.create(null), rx = x => x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g, '\\s+');
    names.forEach(nm => { const k = nm.trim(); if(k.length < 2) return;
      const title = k.toLowerCase().replace(/(^|[\s.'’-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
      asName[nm] = new RegExp('(^|[^A-Za-z])(?:' + rx(k) + '|' + rx(title) + ')(?![A-Za-z])'); });
    si = -1;
    items.forEach((it, i) => {
      while(si + 1 < scenes.length && sceneStarts[si + 1] <= i) si++;
      if(si < 0 || (it.t !== 'action' && it.t !== 'shot')) return;
      names.forEach(nm => {
        if(keyOf[nm] && keyOf[nm].test(it.x) && !chars[nm].scenes.has(si)){ chars[nm].mentions.add(si); scenes[si].present.add(nm); }
        if(asName[nm] && !chars[nm].scenes.has(si) && asName[nm].test(it.x)) chars[nm].named.add(si);
      });
    });
    const totalDlg = names.reduce((a, nm) => a + chars[nm].words, 0);
    const cast = names.map(nm => chars[nm]).sort((a, b) => (b.words - a.words) || (b.cues - a.cues));
    cast.forEach(c => { c.share = totalDlg ? c.words / totalDlg : 0; c.hue = hue(c.name); });

    // disappearances: long gaps between appearances
    const thr = Math.max(1.5, total * 0.18);
    const gaps = [];
    cast.forEach(c => {
      const pres = [...new Set([...c.scenes, ...c.mentions])].sort((a, b) => a - b);
      if(c.cues < 2 || pres.length < 2) return;
      let best = null;
      for(let k = 1; k < pres.length; k++){
        const a = scenes[pres[k - 1]], b = scenes[pres[k]];
        const g = b.p0 - a.p1;
        if(g >= thr && (!best || g > best.gap)) best = {name: c.name, hue: c.hue, gap: g, from: a, to: b, missed: pres[k] - pres[k - 1] - 1};
      }
      if(best && best.missed > 0) gaps.push(best);
    });
    gaps.sort((a, b) => b.gap - a.gap);

    // density bins
    const bin = total <= 24 ? 0.5 : 1;
    const nb = Math.max(1, Math.ceil(total / bin - 1e-6));
    const dens = Array.from({length: nb}, (_, k) => ({p0: k * bin, p1: Math.min(total, (k + 1) * bin), seconds: 0, dialogueSeconds: 0, dlg: 0, act: 0, bi: -1}));
    items.forEach((it, idx) => {
      const kb = clamp(Math.floor(it.y / unit / bin), 0, nb - 1) || 0;
      if(dens[kb].bi < 0 && it.x.trim()) dens[kb].bi = idx;
      const w = words(it.x); if(!w) return;
      const key = (it.t === 'dialogue' || it.t === 'parenthetical') ? 'dlg' : (it.t === 'action' || it.t === 'shot' || it.t === 'scene') ? 'act' : null;
      if(!key) return;
      // spread a block's words over the vertical span it occupies
      const a = it.y / unit / bin, b = Math.max(a + 1e-6, (it.y + Math.max(1, it.h)) / unit / bin);
      for(let k = Math.floor(a); k < b && k < nb; k++){
        const ov = Math.min(b, k + 1) - Math.max(a, k);
        if(ov > 0) dens[clamp(k, 0, nb - 1)][key] += w * ov / (b - a);
      }
    });

    dens.forEach(d => { d.dlg = Math.round(d.dlg); d.act = Math.round(d.act); });
    // structure markers
    const marks = [0.25, 0.5, 0.75].map((f, k) => {
      const p = total * f;
      const s = scenes.find(x => p >= x.p0 && p < x.p1) || scenes[scenes.length - 1] || null;
      return {f, p, scene: s, label: ['Quarter point', 'Midpoint', 'Three-quarter point'][k]};
    });

    const realScenes = scenes.filter(s => !s.opening);
    const avg = realScenes.length ? realScenes.reduce((a, s) => a + s.len, 0) / realScenes.length : 0;
    const totAct = scenes.reduce((a, s) => a + s.act, 0);
    const todLen = {dawn: 0, day: 0, dusk: 0, night: 0, '': 0};
    realScenes.forEach(s => { todLen[s.tod || ''] += s.len; });
    return {
      total, unit, scenes, realScenes, cast, speeches: speeches.filter(s => s.words > 0).sort((a, b) => b.words - a.words).slice(0, 8),
      gaps, dens, bin, marks, avg, totalDlg, totAct, todLen,
      longest: realScenes.slice().sort((a, b) => b.len - a.len)[0] || null,
    };
  }

  function collect(){
    const bl = MW.blocks(), metrics = MW.pageMetrics, unit = MW.PAGE_H;
    const items = bl.map(b => ({
      t: b.dataset.t === 'scene' && !MW.isSceneHeading(b) ? 'action' : b.dataset.t,
      x: textOf(b), y: metrics.start.get(b)*unit,
      h: (metrics.end.get(b)-metrics.start.get(b))*unit, pg: MW.pageOf.get(b)
    }));
    return {bl,data:analyze(items,unit,metrics.extent*unit)};

  }

  /* =========================================================
     TABLE READ
     ========================================================= */
  const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Deranged|Hysterical)\b/i;
  const TR = {on: false, playing: false, cur: null, tok: 0, timer: null, watch: null, silent: false, misses: 0, sayTok: 0};
  const hasTTS = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  let voiceCache = [];
  function allVoices(){
    if(!hasTTS) return [];
    try { const v = speechSynthesis.getVoices() || []; if(v.length) voiceCache = v; } catch(e){}
    return voiceCache;
  }
  // Rank voices: natural/neural (Edge), Premium/Enhanced (Mac), Google (Chrome) sound most human.
  function voiceScore(v){
    const n = v.name || ''; let s = 0;
    if(/natural|neural/i.test(n)) s += 6;
    if(/premium/i.test(n)) s += 5;
    if(/enhanced/i.test(n)) s += 4;
    if(/^Google\b/.test(n)) s += 3;
    if(/\b(Ava|Zoe|Evan|Nathan|Allison|Samantha|Tom|Susan|Joelle|Noelle|Serena|Daniel|Karen|Moira|Tessa|Fiona|Jamie|Matilda)\b/.test(n)) s += 1;
    if(/compact|espeak/i.test(n)) s -= 3;
    if(/^(Fred|Ralph|Kathy|Junior|Grandma|Grandpa)\b/.test(n)) s -= 2;
    return s;
  }
  const VOICE_TIP = 'For more natural voices: on a Mac, open System Settings → Accessibility → Spoken Content → System Voice → Manage Voices and download a Premium voice. Or open Movie Writer in Microsoft Edge, which has Natural voices built in.';
  function basicVoicesOnly(){ const p = voicePool(); return p.length > 0 && voiceScore(p[0]) < 3; }
  function voicePool(){
    const all = allVoices(); if(!all.length) return [];
    const lang = (document.documentElement.lang || navigator.language || 'en').slice(0, 2).toLowerCase();
    let pool = all.filter(v => (v.lang || '').toLowerCase().startsWith(lang) && !NOVELTY.test(v.name));
    if(!pool.length) pool = all.filter(v => !NOVELTY.test(v.name));
    if(!pool.length) pool = all.slice();
    // one entry per base voice name (prefer the user's locale) so cast members never share a voice
    const loc = (navigator.language || 'en-US').toLowerCase(), seen = new Map();
    pool.forEach(v => {
      const base = v.name.replace(/\s*\(.*\)$/, '').trim();
      const cur = seen.get(base);
      if(!cur || voiceScore(v) > voiceScore(cur) || (voiceScore(v) === voiceScore(cur) && (((v.lang || '').toLowerCase() === loc && (cur.lang || '').toLowerCase() !== loc) || (v.default && !cur.default)))) seen.set(base, v);
    });
    return [...seen.values()].sort((a, b) => voiceScore(b) - voiceScore(a));
  }
  if(hasTTS){ try { speechSynthesis.addEventListener('voiceschanged', () => { allVoices(); if(castPop && castPop.classList.contains('open')) renderCast(); }); } catch(e){} allVoices(); }
  function waitVoices(ms){
    return new Promise(res => {
      if(!hasTTS || allVoices().length) return res(allVoices());
      const t = setTimeout(() => res(allVoices()), ms);
      try { speechSynthesis.addEventListener('voiceschanged', function h(){ clearTimeout(t); speechSynthesis.removeEventListener('voiceschanged', h); res(allVoices()); }); } catch(e){ res([]); }
    });
  }
  const NARR = '__narrator';

  /* who sounds like a man and who like a woman. The script says so: a title (MRS. HUDSON), he and she beside
     the name, or a first name. When it does not say, the voice is picked as before. */
  const MALE = 'mr sir lord king prince duke father dad daddy grandpa grandfather brother uncle son husband groom man boy guy gentleman businessman policeman fireman doorman salesman waiter actor priest monk butler bellboy cowboy men';
  const FEMALE = 'mrs ms miss madam madame lady queen princess duchess mother mom mommy mum mama grandma grandmother sister aunt daughter wife bride woman girl gal waitress actress nun maid hostess businesswoman policewoman saleswoman cowgirl women';
  const MEN = 'aaron adam adrian al alan albert alejandro alexander alfred andre andrew angelo anthony antonio arthur austin barry ben benjamin bernard bill billy bob bobby brad bradley brandon brian bruce bruno bryan caleb carl carlos cesar chad charles charlie chris christopher chuck clarence claude clive colin connor craig curtis cyrus dan daniel danny darren dave david dean dennis derek diego dominic don donald doug douglas duncan dustin dwayne earl eddie edgar eduardo edward edwin eli elias elijah elliot eric ernest ethan eugene evan felix fernando francisco frank franklin fred frederick gabriel gary geoffrey george gerald gilbert glenn gordon graham grant greg gregory gus guy hank harold harry harvey hector henry herbert herman howard hugh hugo ian igor isaac ivan jack jackson jacob jake jamal james jared jason javier jeff jeffrey jeremy jerome jerry jim jimmy joe joel john johnny jon jonathan jorge jose joseph josh joshua juan julio justin karl keith ken kenneth kevin kurt kyle larry lawrence leo leon leonard leroy lewis liam lloyd logan louis lucas luis luke malcolm marco marcus mario mark martin marvin mason matt matthew maurice max michael miguel mike miles milton mitch mohammed nathan nathaniel ned neil nicholas nick nigel noah norman oliver omar oscar otto owen pablo patrick paul pedro percy perry pete peter phil philip phillip pierre rafael ralph ramon randall ray raymond reginald ricardo richard rick ricky rob robert roberto rodney roger roland ron ronald rory ross roy rudy rupert russell ryan samuel scott sean sebastian seth shane sherlock sidney simon stan stanley stephen steve steven stuart ted terrence theo theodore thomas tim timothy toby todd tom tommy tony travis trevor tyler vernon victor vince vincent vladimir walter warren wayne wesley will william winston xavier zachary';
  const WOMEN = 'abigail ada adriana agatha agnes aisha alexandra alexandria alice alicia alison allison alma amanda amber amelia amy ana andrea angela angelica anita ann anna annabelle anne annie april ariana audrey ava barbara beatrice becky bella bernadette bertha beryl beth betty beverly bianca bonnie brenda bridget brittany camila candace carla carmen carol caroline carolyn cassandra catherine cathy cecilia celeste celia charlotte chelsea chloe christina christine cindy claire clara clarissa claudia colleen connie constance cora courtney crystal cynthia daisy daniela danielle daphne dawn deborah debra delia della denise diana diane dolores donna dora doris dorothy edith edna eileen elaine eleanor elena elizabeth ella ellen eloise elsa emily emma erica erin esmeralda estelle esther ethel eva evelyn faith fatima faye felicia fiona flora florence frances francesca gabriela gabrielle georgia geraldine gertrude gina ginger gladys gloria grace greta gwen hannah harriet hazel heather heidi helen helena henrietta hilda holly ida imogen ingrid irene iris isabel isabella isabelle ivy jacqueline jane janet janice jean jeanette jennifer jenny jessica jill joan joanna josephine joyce juanita judith judy julia juliana julie juliet june karen kate katherine kathleen kathryn kathy katie kayla kimberly kristen kristin laura lauren leah lena lillian lily linda lisa lois lorraine louise lucia lucille lucy lydia mabel madeline maggie marcia margaret margot maria marianne marie marilyn marjorie marlene marsha martha mary matilda maureen maya megan melanie melissa mercedes michelle mildred minnie miranda miriam molly monica muriel nadia nancy naomi natalie natasha nicole nina nora norma olga olive olivia opal ophelia pamela patricia patty paula pauline pearl peggy penelope penny phoebe phyllis priscilla rachel ramona rebecca regina renee rhonda rita roberta rosa rosalie rose rosemary roxanne ruby ruth sabrina sally samantha sandra sara sarah selena serena sharon sheila shirley sofia sonia sophia sophie stella stephanie sue susan susannah suzanne sylvia sylvie tabitha tamara tammy tanya teresa thelma theresa tiffany tina ursula valerie vanessa vera veronica victoria viola violet virginia vivian wanda wendy whitney wilma yolanda yvonne zoe';
  const setOf = s => new Set(s.split(' ')), saysM = setOf(MALE), saysF = setOf(FEMALE), nameM = setOf(MEN), nameF = setOf(WOMEN);
  let sexKey = '', sexMap = new Map();
  function sexes(){
    const cast = MW.characters(), bl = MW.blocks(), k = MW.state.id + '|' + bl.length + '|' + cast.join('|');
    if(k === sexKey) return sexMap;
    sexKey = k; sexMap = new Map();
    const lines = bl.filter(b => b.dataset.t === 'action').map(textOf), spoken = bl.filter(b => b.dataset.t === 'dialogue').map(textOf);
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const finder = n => new RegExp("(?:\\b([A-Za-zÀ-ÿ]+)\\.?\\s+)?(?:\\b([A-Za-zÀ-ÿ]+)\\.?\\s+)?(?<![A-Za-zÀ-ÿ'’])" + esc(n) + "(?![A-Za-zÀ-ÿ])", 'gi');
    const find = new Map(cast.map(n => [n, finder(n)]));
    cast.forEach(n => {
      let v = 0; const own = n.toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean);
      // the cue itself: MRS. HUDSON, WAITRESS, OLD MAN
      own.forEach((w, i) => { if(saysM.has(w)) v += 12; if(saysF.has(w)) v -= 12; if(!i || saysM.has(own[0]) || saysF.has(own[0]) || own[0] === 'dr'){ if(nameM.has(w)) v += 5; if(nameF.has(w)) v -= 5; } });
      // longer cues that hold this name are someone else (MISS STAPLETON is not STAPLETON)
      const other = cast.filter(o => o !== n && o.includes(n)).map(finder);
      const strip = t => other.reduce((s, r) => s.replace(r, ' '), t);
      const before = (t, w) => { for(const m of t.matchAll(find.get(n))) for(const p of [m[1], m[2]]){ const q = (p || '').toLowerCase(); if(!q) continue;
        if(saysM.has(q) && q !== 'man' && q !== 'men' && q !== 'son') v += w; if(saysF.has(q) && q !== 'women') v -= w;
        if(/^[A-Z]/.test(p)){ if(nameM.has(q)) v += w; if(nameF.has(q)) v -= w; } } };
      let said = 0;
      for(const line of lines){
        const t = strip(line); find.get(n).lastIndex = 0; if(!find.get(n).test(t)) continue;
        before(t, 3);
        // he and she count only from the name on, up to the next person's name
        const from = t.search(new RegExp(esc(n) + '(?![A-Za-z])', 'i')); let rest = t.slice(from + n.length), cut = rest.length;
        cast.forEach(o => { if(o === n) return; const c = rest.search(new RegExp('\\b' + esc(o) + '\\b', 'i')); if(c >= 0) cut = Math.min(cut, c); });
        // how they are introduced: BARRYMORE (50s), the pale, immaculate butler
        const intro = /^\s*(?:\([^)]*\))?\s*,\s*([^.;]{0,70})/.exec(rest.slice(0, cut));
        if(intro){ const ws = intro[1].toLowerCase().split(/[^a-z]+/), at = ws.findIndex(w => (saysM.has(w) || saysF.has(w)) && !/s$|^sir$|^lord$|^lady$/.test(w)); if(at >= 0 && !ws.slice(0, at).some(w => /^(his|her|their|with|and|of|to|from|by|for|at)$/.test(w))) v += saysM.has(ws[at]) ? 4 : -4; }
        const she = /\b(she|her|hers|herself|he|his|him|himself)\b/i.exec(rest.slice(0, Math.min(cut, 220)));
        if(she && Math.abs(said) < 12){ const f = /^(she|her)/i.test(she[1]) ? -2 : 2; v += f; said += f; }
      }
      spoken.forEach(t => before(strip(t), 1));
      sexMap.set(n, v > 1 ? 'm' : v < -1 ? 'f' : '');
    });
    // REGGIE'S VOICE is Reggie
    cast.forEach(n => { const m = /^(.+)['’]S VOICE\b/.exec(n); if(m && sexMap.get(m[1])) sexMap.set(n, sexMap.get(m[1])); });
    return sexMap;
  }
  const VOICE_F = setOf('samantha karen moira tessa fiona victoria kathy allison ava susan zoe joelle noelle nicky serena kate stephanie martha catherine matilda veena tara isha sangeeta flo sandy shelley grandma princess agnes vicki zira jenny aria michelle ana emma sonia libby maisie natasha clara hazel heera neerja emily leah luna molly yan rosa linda jessa jane nancy sara cora elizabeth amber ashley monica');
  const VOICE_M = setOf('daniel fred alex aman rishi eddy reed rocko ralph grandpa tom evan nathan aaron arthur gordon lee oliver bruce jamie malcolm david mark guy christopher eric roger steffan andrew brian ryan thomas william liam connor george prabhat mitchell wayne james sam luke davis jason tony brandon jacob');
  function voiceSex(v){
    const n = (v.name || '').toLowerCase();
    if(/\bfemale\b/.test(n) || n === 'google us english') return 'f';
    if(/\bmale\b/.test(n)) return 'm';
    for(const w of n.replace(/multilingual/g, '').split(/[^a-z]+/)){ if(VOICE_F.has(w)) return 'f'; if(VOICE_M.has(w)) return 'm'; }
    return '';
  }
  // men get the men's voices in order of how much they speak, women the women's, everyone else what is left
  let castKey = '', castMap = new Map();
  function castVoice(name, pool){
    const cast = MW.characters(), sex = sexes(), k = sexKey + '#' + pool.map(v => v.voiceURI).join('|');
    if(k !== castKey){
      castKey = k; castMap = new Map(); const used = new Map();
      // the old robot voices only when there is nothing else: a good voice at another pitch beats them
      // Indian English voices (Rishi) are cast on their own only where that is the reader's English; anyone can still choose one
      const local = /^en[-_]IN/i.test(navigator.language || ''), only = (l, ok) => { const h = l.filter(ok); return h.length ? h : l; };
      const human = l => only(only(l, v => local || !/^en[-_]IN/i.test(v.lang || '')), v => !/^(Fred|Ralph|Kathy|Junior|Albert)\b/.test(v.name)), rest = human(pool.slice(1));
      const give = (n, list) => { const least = Math.min(...list.map(v => used.get(v) || 0)), voice = list.find(v => (used.get(v) || 0) === least); used.set(voice, least + 1); castMap.set(n, {voice, lap: least, sex: sex.get(n)}); };
      cast.filter(n => sex.get(n)).forEach(n => { const same = human(pool.filter(v => voiceSex(v) === sex.get(n))), free = same.filter(v => v !== pool[0]); if(same.length) give(n, free.length ? free : same); });
      cast.filter(n => !castMap.has(n)).forEach(n => give(n, rest));
    }
    return castMap.get(name);
  }
  function autoCfg(name){
    const pool = voicePool(); const s = settings();
    const narrIdx = 0; // the best-sounding voice narrates
    if(name === NARR) return {voice: pool[narrIdx] || null, pitch: 1, rate: 1};
    const cast = MW.characters();
    let k = cast.indexOf(name); if(k < 0) k = cast.length + (hue(name) % 7);
    const h = hue(name);
    let voice = null;
    const fit = pool.length > 1 ? castVoice(name, pool) : null;
    if(fit){
      // two people on one voice sit apart in pitch, still sounding like themselves
      const pitch = clamp(1 + ((h % 5) - 2) * 0.01 + [0, -0.18, 0.14, -0.28, 0.07, -0.1][fit.lap % 6], 0.6, 1.5);
      return {voice: fit.voice, pitch: +pitch.toFixed(2), rate: +clamp(0.98 + ((h >> 2) % 5 - 2) * 0.01 + [0, -0.05, 0.06, -0.08, 0.1, 0.02][fit.lap % 6], 0.8, 1.2).toFixed(2)};
    }
    if(pool.length > 1){
      const others = pool.filter((_, i) => i !== narrIdx);
      voice = others[k % others.length];
    } else voice = pool[0] || null;
    // when voices repeat, spread pitch/rate so each person still sounds distinct
    const lap = pool.length > 1 ? Math.floor(k / Math.max(1, pool.length - 1)) : k;
    const pitch = clamp(0.92 + ((h % 5) - 2) * 0.05 + (lap % 2 ? 0.22 : 0) * (lap % 4 > 1 ? -1 : 1), 0.55, 1.7);
    const rate = clamp(0.97 + ((h >> 2) % 5 - 2) * 0.03, 0.8, 1.2);
    void s;
    return {voice, pitch: +pitch.toFixed(2), rate: +rate.toFixed(2)};
  }
  function cfgFor(name){
    const a = autoCfg(name); const o = settings().voices[name];
    if(!o) return a;
    const pool = allVoices();
    const voice = o.v ? (pool.find(v => v.voiceURI === o.v) || pool.find(v => v.name === o.v) || a.voice) : a.voice;
    return {voice, pitch: o.p != null ? o.p : a.pitch, rate: o.r != null ? o.r : a.rate, custom: true};
  }

  function speakerOf(b){
    const t = b.dataset.t;
    if(t !== 'dialogue') return null;
    let p = b.previousElementSibling;
    while(p && (p.dataset.t === 'dialogue' || p.dataset.t === 'parenthetical')) p = p.previousElementSibling;
    return p && p.dataset.t === 'character' ? cleanName(textOf(p)) || null : null;
  }
  // Practice mode: the writer plays one character. Their lines are not read aloud; the read waits for them.
  function ownerOf(b){
    const t = b.dataset.t;
    if(t !== 'dialogue' && t !== 'parenthetical') return null;
    let p = b.previousElementSibling;
    while(p && (p.dataset.t === 'dialogue' || p.dataset.t === 'parenthetical')) p = p.previousElementSibling;
    return p && p.dataset.t === 'character' ? cleanName(textOf(p)) || null : null;
  }
  function isMine(b){ const me = settings().me; return !!me && ownerOf(b) === me; }
  function mapScenes(){
    const me = settings().me; TR.outside = null;
    if(!me || !settings().onlyMine) return;
    const outside = new Set(); let group = [], hasMe = false;
    const flush = () => { if(!hasMe) group.forEach(x => outside.add(x)); group = []; hasMe = false; };
    for(const b of MW.blocks()){
      if(b.dataset.t === 'scene') flush();
      group.push(b);
      if(b.dataset.t === 'character' && cleanName(textOf(b)) === me) hasMe = true;
    }
    flush();
    TR.outside = outside;
  }
  function readable(b){
    if(!b || !b.classList || !b.classList.contains('b')) return false;
    const x = textOf(b).trim(); if(!x) return false;
    const s = settings(), t = b.dataset.t;
    if(t === 'character') return false;
    if(TR.outside && TR.outside.has(b)) return false;
    if(t === 'parenthetical') return !s.skipParen;
    if(t === 'action' || t === 'shot' || t === 'transition') return !s.skipAction;
    return true;
  }
  function nextReadable(b, dir){
    let x = b ? (dir < 0 ? b.previousElementSibling : b.nextElementSibling) : null;
    while(x && !readable(x)) x = dir < 0 ? x.previousElementSibling : x.nextElementSibling;
    return x;
  }
  function spoken(b){
    let x = textOf(b).trim(); const t = b.dataset.t;
    if(t === 'scene'){
      x = x.toUpperCase()
        .replace(/^(INT\.?\/EXT\.?|INT\/EXT\.?|I\/E\.?)\s*/, 'Interior, exterior. ')
        .replace(/^INT\.?\s*/, 'Interior. ').replace(/^EXT\.?\s*/, 'Exterior. ').replace(/^EST\.?\s*/, 'Establishing. ')
        .replace(/\s+-\s+/g, '. ').replace(/#.*?#/g, '');
      x = x.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m, a, c) => a + c.toUpperCase());
    } else if(t === 'parenthetical') x = x.replace(/^\(|\)$/g, '');
    else if(t === 'transition') x = x.toLowerCase().replace(/:$/, '.');
    else if(t === 'shot') x = x.toLowerCase();
    // shouted all-caps words read badly as acronyms: soften long caps words
    x = x.replace(/\b([A-Z]{4,})\b/g, w => w.charAt(0) + w.slice(1).toLowerCase());
    return x;
  }
  function chunks(text){
    const parts = text.match(/[^.!?…]+[.!?…]*["”’)]?\s*/g) || [text];
    const out = []; let buf = '';
    parts.forEach(p => { if((buf + p).length > 180 && buf){ out.push(buf.trim()); buf = p; } else buf += p; });
    if(buf.trim()) out.push(buf.trim());
    return out.length ? out : [text];
  }

  /* ---------- transport UI ---------- */
  let bar = null, castPop = null;
  const ICON = {
    prev: '<svg viewBox="0 0 24 24"><path d="M7 6v12"/><path d="M18 6.5v11L9.5 12z" class="f"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M17 6v12"/><path d="M6 6.5v11L14.5 12z" class="f"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13L19 12z" class="f"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5.5" width="3.4" height="13" rx="1" class="f"/><rect x="13.6" y="5.5" width="3.4" height="13" rx="1" class="f"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    cast: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.7 2.2 3 4.7"/></svg>',
  };
  function buildBar(){
    if(bar) return bar;
    bar = document.createElement('div');
    bar.className = 'ins-tr glass';
    bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Table read');
    bar.innerHTML = `
      <div class="ins-tr-tag"><i></i><span>Table read</span></div>
      <div class="ins-tr-ctl">
        <button class="ins-ib" data-k="prev" title="Previous line  ⇧←">${ICON.prev}</button>
        <button class="ins-ib ins-play" data-k="play" title="Play / pause">${ICON.pause}</button>
        <button class="ins-ib" data-k="next" title="Next line  ⇧→">${ICON.next}</button>
      </div>
      <div class="ins-tr-who">
        <span class="ins-tr-av"></span>
        <div class="ins-tr-meta"><b class="ins-tr-name">—</b><em class="ins-tr-voice"></em></div>
        <div class="ins-wave" aria-hidden="true">${'<i></i>'.repeat(18)}</div>
      </div>
      <div class="ins-tr-opts">
        <label class="ins-spd" title="Speed"><span>SPD</span><select data-k="rate">
          ${[0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2].map(v => `<option value="${v}">${v}×</option>`).join('')}
        </select></label>
        <button class="ins-tg" data-k="skipAction" title="Skip action, shots and transitions">Action</button>
        <button class="ins-tg" data-k="skipParen" title="Skip parentheticals">Parens</button>
        <button class="ins-ib" data-k="cast" title="Cast voices">${ICON.cast}</button>
        <button class="ins-ib" data-k="stop" title="Stop  Esc">${ICON.close}</button>
      </div>
      <div class="ins-tr-prog"><i></i></div>
      <div class="ins-tr-silent" hidden>No voice · silent read-along</div>`;
    document.body.appendChild(bar);
    bar.addEventListener('mousedown', e => { if(!e.target.closest('select')) e.preventDefault(); });
    bar.addEventListener('click', e => {
      const k = e.target.closest('[data-k]'); if(!k) return;
      const s = settings();
      switch(k.dataset.k){
        case 'prev': step(-1); break;
        case 'next': step(1); break;
        case 'play': TR.playing ? pause() : resume(); break;
        case 'stop': stop(); break;
        case 'cast': toggleCast(); break;
        case 'skipAction': case 'skipParen':
          s[k.dataset.k] = !s[k.dataset.k]; persist(); syncBar();
          if(TR.cur && !readable(TR.cur) && TR.playing){ const nb = nextReadable(TR.cur, 1); nb ? speakBlock(nb) : finish(); }
          break;
      }
    });
    bar.querySelector('select[data-k=rate]').addEventListener('change', e => {
      settings().rate = +e.target.value; persist();
      if(TR.playing && TR.cur) speakBlock(TR.cur);
    });
    return bar;
  }
  function syncBar(){
    if(!bar) return;
    const s = settings();
    bar.querySelector('select[data-k=rate]').value = String(s.rate);
    // toggles show what is *read*: lit = included
    bar.querySelector('[data-k=skipAction]').classList.toggle('on', !s.skipAction);
    bar.querySelector('[data-k=skipParen]').classList.toggle('on', !s.skipParen);
    bar.querySelector('.ins-play').innerHTML = TR.playing ? ICON.pause : ICON.play;
    bar.classList.toggle('playing', TR.playing);
    bar.querySelector('.ins-tr-silent').hidden = !TR.silent;
  }
  function setWho(name, cfg, isNarr){
    if(!bar) return;
    const av = bar.querySelector('.ins-tr-av');
    if(isNarr){ av.style.removeProperty('--h'); av.classList.add('narr'); av.textContent = 'N'; }
    else { av.classList.remove('narr'); av.style.setProperty('--h', hue(name)); av.textContent = name.charAt(0); }
    bar.style.setProperty('--h', isNarr ? '' : hue(name));
    bar.classList.toggle('narr', !!isNarr);
    bar.querySelector('.ins-tr-name').textContent = isNarr ? 'Narrator' : name;
    bar.querySelector('.ins-tr-voice').textContent = TR.silent ? 'silent' : (cfg && cfg.voice ? cfg.voice.name.replace(/\s*\(.*\)$/, '') : 'system voice');
  }
  function setProgress(b){
    if(!bar) return;
    const bl = MW.blocks(); const i = bl.indexOf(b);
    bar.querySelector('.ins-tr-prog i').style.width = (bl.length ? (i + 1) / bl.length * 100 : 0) + '%';
  }
  let liveT = null;
  function live(on){ if(bar) bar.classList.toggle('live', on); }
  function kick(){
    if(!bar) return;
    const w = bar.querySelector('.ins-wave');
    w.style.setProperty('--amp', (0.55 + Math.random() * 0.45).toFixed(2));
    w.classList.remove('kick'); void w.offsetWidth; w.classList.add('kick');
    clearTimeout(liveT);
  }

  /* ---------- highlight ---------- */
  function mark(b){
    document.querySelectorAll('#editor .b.ins-reading').forEach(x => { if(x !== b){ x.classList.remove('ins-reading'); x.style.removeProperty('--ins-h'); } });
    if(b){ b.classList.add('ins-reading'); }
  }

  /* ---------- engine ---------- */
  // Safari drops a line that starts right after another was cut off, so give it a moment
  let cutAt = -1e9;
  function cut(){ if(!hasTTS) return; try { if(speechSynthesis.speaking || speechSynthesis.pending) cutAt = performance.now(); speechSynthesis.cancel(); } catch(e){} }
  const breath = () => Math.max(0, 150 - (performance.now() - cutAt));
  function clearTimers(){ clearTimeout(TR.timer); clearTimeout(TR.watch); clearTimeout(TR.endWatch); TR.timer = TR.watch = TR.endWatch = null; }
  function hush(){ if(TR.waitMine){ TR.waitMine.classList.remove('ins-hidden-line', 'ins-mine'); TR.waitMine = null; } TR.tok++; clearTimers(); cut(); live(false); }
  function startBlock(){
    let b = MW.curBlock && MW.curBlock();
    if(!b) b = document.querySelector('#editor .b.active');
    if(!b) b = MW.blocks()[0];
    if(b && b.dataset.t === 'character'){ const n = b.nextElementSibling; if(n) b = n; }
    if(b && !readable(b)) b = nextReadable(b, 1) || b;
    return b;
  }
  async function startRead(){
    if(TR.on){ stop(); return; }
    if(document.body.classList.contains('phone') && MW.actor){ MW.actor.show('read'); return; } // the phone has one table read, in Movie Actor
    const b = startBlock();
    if(!b || !textOf(b).trim() && !nextReadable(b, 1)){ MW.toast('Nothing to read yet'); return; }
    buildBar();
    TR.on = true; TR.misses = 0; TR.ever = false; mapScenes();
    document.body.classList.add('ins-reading-on');
    requestAnimationFrame(() => bar.classList.add('open'));
    const v = await waitVoices(900);
    if(!TR.on) return;
    TR.silent = !hasTTS || !v.length;
    if(TR.silent) MW.toast('No speech voices available. Running a silent read-along', 2600);
    else if(basicVoicesOnly() && !sessionStorage.getItem('mw.voiceTip')){ sessionStorage.setItem('mw.voiceTip', '1'); MW.toast('Voices sound robotic? Open the cast list (people button) for how to get better ones.', 5000); }
    syncBar();
    speakBlock(readable(b) ? b : (nextReadable(b, 1) || b));
  }
  function speakBlock(b){
    hush();
    if(!TR.on) return;
    if(!b || !b.isConnected){ stop(); return; }
    const tok = TR.tok;
    TR.cur = b; TR.playing = true; syncBar();
    mark(b); scrollToBlock(b, true); setProgress(b);
    const t = b.dataset.t;
    if(isMine(b)){ waitForMe(b); return; }
    const who = t === 'dialogue' ? speakerOf(b) : null;
    const cfg = cfgFor(who || NARR);
    b.style.setProperty('--ins-h', who ? hue(who) : '');
    b.classList.toggle('ins-narr', !who);
    setWho(who || NARR, cfg, !who);
    const text = spoken(b);
    const rate = clamp(settings().rate * (cfg.rate || 1), 0.3, 3);
    if(TR.silent || !text){ silentLine(b, text, rate, tok); return; }
    const parts = chunks(text);
    let started = false;
    const sayPart = k => {
      if(tok !== TR.tok) return;
      const u = new SpeechSynthesisUtterance(parts[k]);
      if(cfg.voice){ u.voice = cfg.voice; u.lang = cfg.voice.lang; }
      u.pitch = clamp(cfg.pitch || 1, 0, 2); u.rate = rate;
      u.volume = t === 'parenthetical' ? 0.75 : 1;
      u.onstart = () => { if(tok !== TR.tok) return; started = true; TR.misses = 0; TR.ever = true; clearTimeout(TR.watch); live(true); };
      u.onboundary = () => { if(tok === TR.tok) kick(); };
      u.onend = () => {
        if(tok !== TR.tok) return;
        clearTimeout(TR.endWatch);
        if(k + 1 < parts.length) sayPart(k + 1);
        else { live(false); advance(b, tok); }
      };
      u.onerror = e => {
        if(tok !== TR.tok) return;
        if(e && (e.error === 'interrupted' || e.error === 'canceled')) return;
        clearTimeout(TR.watch); silentLine(b, parts.slice(k).join(' '), rate, tok);
      };
      TR.utt = u;
      try { speechSynthesis.speak(u); } catch(err){ silentLine(b, text, rate, tok); return; }
      // guard against engines that drop onend: move on after ~2.5x the expected duration
      clearTimeout(TR.endWatch);
      TR.endWatch = setTimeout(() => { if(tok === TR.tok){ try { speechSynthesis.cancel(); } catch(e){} live(false); advance(b, tok); } },
        4000 + words(parts.slice(k).join(' ')) * 60000 / (165 * rate) * 2.5);
      if(!started){
        clearTimeout(TR.watch);
        TR.watch = setTimeout(() => {
          if(tok !== TR.tok || started) return;
          // engine never started: fall back to timed read-along for this line
          try { speechSynthesis.cancel(); } catch(e){}
          TR.misses++;
          if((TR.misses >= 2 || !TR.ever) && !TR.silent){ TR.silent = true; syncBar(); MW.toast('Speech engine is not responding. Switched to silent read-along', 2600); }
          silentLine(b, text, rate, tok);
        }, 2600);
      }
    };
    const gap = breath(); gap ? TR.timer = setTimeout(() => sayPart(0), gap) : sayPart(0);
  }
  function waitForMe(b){
    const me = settings().me;
    TR.waitMine = b; TR.revealed = !settings().hideMine;
    b.style.setProperty('--ins-h', hue(me)); b.classList.remove('ins-narr'); b.classList.add('ins-mine');
    if(!TR.revealed) b.classList.add('ins-hidden-line');
    setWho(me, null, false);
    if(bar) bar.querySelector('.ins-tr-voice').textContent = TR.revealed ? 'your line · Space to go on' : 'your line · Space to check, Space to go on';
    live(false);
  }
  function continueMine(){
    const b = TR.waitMine; if(!b) return;
    if(!TR.revealed){ TR.revealed = true; b.classList.remove('ins-hidden-line'); if(bar) bar.querySelector('.ins-tr-voice').textContent = 'your line · Space to go on'; return; }
    TR.waitMine = null; b.classList.remove('ins-mine');
    advance(b, TR.tok);
  }
  window.addEventListener('keydown', e => {
    if(!TR.on || !TR.waitMine || e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation(); continueMine();
  }, true);
  function silentLine(b, text, rate, tok){
    if(tok !== TR.tok) return;
    live(true);
    const w = Math.max(1, words(text));
    const ms = Math.max(850, w * 60000 / (175 * rate));
    let left = Math.ceil(ms / 240);
    const pulse = () => { if(tok !== TR.tok) return; kick(); if(--left > 0) TR.watch = setTimeout(pulse, 240); };
    pulse();
    TR.timer = setTimeout(() => { if(tok !== TR.tok) return; live(false); advance(b, tok); }, ms);
  }
  function advance(b, tok){
    if(tok !== TR.tok || !TR.on) return;
    if(!b.isConnected){ stop(true); return; }
    const nb = nextReadable(b, 1);
    if(!nb){ finish(); return; }
    const pause = nb.dataset.t === 'scene' ? 650 : (b.dataset.t === 'dialogue' && nb.dataset.t === 'dialogue' ? 140 : 260);
    TR.timer = setTimeout(() => { if(tok === TR.tok) speakBlock(nb); }, pause / Math.max(0.5, settings().rate));
  }
  function step(dir){
    if(!TR.on) return;
    const nb = nextReadable(TR.cur, dir);
    if(nb) speakBlock(nb); else if(dir > 0) finish();
  }
  function pause(){ if(!TR.on) return; hush(); TR.playing = false; syncBar(); }
  function resume(){ if(!TR.on) return; if(TR.cur && TR.cur.isConnected) speakBlock(TR.cur); else stop(); }
  function finish(){ stop(); MW.toast('Table read complete. That’s a wrap'); }
  function stop(keepCaret){
    if(!TR.on) return;
    hush();
    TR.on = false; TR.playing = false;
    mark(null);
    document.querySelectorAll('#editor .b.ins-narr').forEach(x => x.classList.remove('ins-narr'));
    document.body.classList.remove('ins-reading-on');
    if(castPop) castPop.classList.remove('open');
    if(bar){ bar.classList.remove('open', 'live', 'playing'); }
    const b = TR.cur; TR.cur = null;
    // leave the caret where the read stopped
    if(!keepCaret && b && b.isConnected){ try { MW.ed.focus({preventScroll: true}); MW.setCaret(b, 0); } catch(e){} }
  }

  /* ---------- cast voice panel ---------- */
  function toggleCast(force){
    buildCast();
    const open = force != null ? force : !castPop.classList.contains('open');
    if(open) renderCast();
    castPop.classList.toggle('open', open);
  }
  function buildCast(){
    if(castPop) return;
    castPop = document.createElement('div');
    castPop.className = 'ins-cast glass';
    document.body.appendChild(castPop);
    castPop.addEventListener('input', e => {
      const row = e.target.closest('[data-name]'); if(!row) return;
      const nm = row.dataset.name; const s = settings();
      const o = s.voices[nm] || (s.voices[nm] = {});
      if(e.target.dataset.f === 'v') o.v = e.target.value || undefined;
      if(e.target.dataset.f === 'p'){ o.p = +e.target.value; row.querySelector('[data-o=p]').textContent = o.p.toFixed(2); }
      if(e.target.dataset.f === 'r'){ o.r = +e.target.value; row.querySelector('[data-o=r]').textContent = o.r.toFixed(2); }
      Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
      if(!Object.keys(o).length) delete s.voices[nm];
      row.classList.toggle('custom', !!s.voices[nm]);
      persist();
    });
    castPop.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if(!a) return;
      if(a.dataset.a === 'close'){ castPop.classList.remove('open'); return; }
      const row = a.closest('[data-name]'); const nm = row && row.dataset.name;
      if(a.dataset.a === 'test') audition(nm);
      if(a.dataset.a === 'reset'){ delete settings().voices[nm]; persist(); renderCast(); }
      if(a.dataset.a === 'resetall'){ settings().voices = {}; persist(); renderCast(); }
      if(a.dataset.a === 'me'){ const st = settings(); st.me = st.me === nm ? undefined : nm; if(!st.me){ delete st.me; } persist(); mapScenes(); renderCast(); }
      if(a.dataset.a === 'hideMine' || a.dataset.a === 'onlyMine'){ const st = settings(); st[a.dataset.a] = !st[a.dataset.a]; persist(); mapScenes(); renderCast(); }
    });
  }
  // Movie Actor: one speech in its character's voice (no name: the narrator), then done(). Works silently, in time, with no voices.
  let sayId = 0, sayTimer = null, sayUtt = null;
  function sayStop(){ sayId++; clearTimeout(sayTimer); if(!TR.on) cut(); }
  function sayWake(){ if(hasTTS) try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch(e){} } // inside a tap, when the first words come a moment later
  function say(who, line, done){
    sayStop();
    const id = sayId, cfg = cfgFor(who || NARR), rate = clamp(settings().rate * (cfg.rate || 1), 0.3, 3);
    const parts = chunks(line.replace(/\b([A-Z]{4,})\b/g, w => w.charAt(0) + w.slice(1).toLowerCase()));
    const quiet = k => { if(id !== sayId) return; clearTimeout(sayTimer); sayTimer = setTimeout(() => { if(id === sayId) done(); }, Math.max(850, words(parts.slice(k).join(' ')) * 60000 / (175 * rate))); };
    const part = (k, tries = 0) => {
      if(id !== sayId) return;
      if(k >= parts.length){ clearTimeout(sayTimer); done(); return; }
      let begun = false;
      const u = sayUtt = new SpeechSynthesisUtterance(parts[k]);
      if(cfg.voice){ u.voice = cfg.voice; u.lang = cfg.voice.lang; }
      u.pitch = clamp(cfg.pitch || 1, 0, 2); u.rate = rate;
      // no start: read in silence. No end: move on well after it should have finished
      u.onstart = () => { if(id !== sayId) return; begun = true; clearTimeout(sayTimer); sayTimer = setTimeout(() => { if(id !== sayId) return; try { speechSynthesis.cancel(); } catch(e){} part(k + 1); }, 4000 + words(parts[k]) * 60000 / (165 * rate) * 2.5); };
      u.onend = () => { if(id !== sayId) return; if(begun) return part(k + 1); clearTimeout(sayTimer); tries < 2 ? sayTimer = setTimeout(() => part(k, tries + 1), 200) : quiet(k); };
      u.onerror = () => quiet(k);
      clearTimeout(sayTimer); sayTimer = setTimeout(() => { if(id !== sayId) return; try { speechSynthesis.cancel(); } catch(e){} quiet(k); }, 2600);
      try { speechSynthesis.speak(u); } catch(e){ quiet(k); }
    };
    const gap = breath(); !hasTTS ? quiet(0) : gap ? sayTimer = setTimeout(() => part(0), gap) : part(0);
  }
  function audition(nm){
    if(!hasTTS || !allVoices().length){ MW.toast('No speech voices on this computer'); return; }
    if(TR.on && TR.playing) pause();
    const cfg = cfgFor(nm);
    let line = 'Every story needs a voice.';
    if(nm === NARR) line = 'Interior. Projection booth. Night.';
    else {
      const b = MW.blocks().find(x => x.dataset.t === 'dialogue' && speakerOf(x) === nm);
      if(b) line = spoken(b).slice(0, 160);
    }
    try { speechSynthesis.cancel(); } catch(e){}
    const u = new SpeechSynthesisUtterance(line);
    if(cfg.voice){ u.voice = cfg.voice; u.lang = cfg.voice.lang; }
    u.pitch = cfg.pitch; u.rate = clamp(cfg.rate * settings().rate, 0.3, 3);
    speechSynthesis.speak(u);
  }
  function renderCast(){
    const pool = voicePool(); const all = allVoices();
    const names = [NARR].concat(MW.characters());
    const opts = (sel) => '<option value="">Auto</option>' + (pool.length ? pool : all).map(v =>
      `<option value="${escH(v.voiceURI)}"${v.voiceURI === sel ? ' selected' : ''}>${escH(v.name.replace(/\s*\(.*\)$/, ''))} · ${escH(v.lang || '')}</option>`).join('');
    const s = settings();
    castPop.innerHTML = `
      <div class="ins-cast-h"><div><label>Table read</label><h3>Cast voices</h3></div>
        <span class="spacer"></span><button class="ins-lnk" data-a="resetall">Reset all</button><button class="ins-ib" data-a="close" title="Close">${ICON.close}</button></div>
      <div class="ins-cast-practice">${s.me
        ? `<p><b>You're reading ${escH(s.me)}.</b> The table read skips ${escH(s.me)}'s lines and waits for you. Press Space to go on.</p>
           <button class="ins-tg${s.hideMine ? ' on' : ''}" data-a="hideMine">Hide my lines until I say them</button>
           <button class="ins-tg${s.onlyMine ? ' on' : ''}" data-a="onlyMine">Only scenes with ${escH(s.me)}</button>`
        : '<p>Practice your part: press <b>Me</b> next to your character and the table read will read everyone else.</p>'}</div>
      ${all.length && basicVoicesOnly() ? `<div class="ins-cast-tip">${escH(VOICE_TIP)}</div>` : ''}
      ${!all.length ? '<div class="ins-cast-empty">No speech voices were found on this computer. Table read runs as a silent, timed read-along.</div>' : ''}
      <div class="ins-cast-list">${names.map(nm => {
        const c = cfgFor(nm); const o = s.voices[nm] || {};
        const narr = nm === NARR;
        return `<div class="ins-cast-row${s.voices[nm] ? ' custom' : ''}${narr ? ' narr' : ''}" data-name="${escH(nm)}" style="--h:${narr ? 0 : hue(nm)}">
          <span class="ins-av">${narr ? 'N' : escH(nm.charAt(0))}</span>
          <div class="ins-cast-nm"><b>${narr ? 'Narrator' : escH(nm)}</b><em>${narr ? 'headings · action · parens' : (s.voices[nm] ? '' : 'auto · ') + escH(c.voice ? c.voice.name.replace(/\s*\(.*\)$/, '') : 'system')}</em></div>
          <select data-f="v" ${all.length ? '' : 'disabled'}>${opts(o.v)}</select>
          <label class="ins-rng"><span>PIT <i data-o="p">${(+c.pitch).toFixed(2)}</i></span><input type="range" data-f="p" min="0.5" max="1.8" step="0.02" value="${c.pitch}"></label>
          <label class="ins-rng"><span>RATE <i data-o="r">${(+c.rate).toFixed(2)}</i></span><input type="range" data-f="r" min="0.6" max="1.6" step="0.02" value="${c.rate}"></label>
          ${narr ? '<span></span>' : `<button class="ins-tg ins-me${s.me === nm ? ' on' : ''}" data-a="me" title="I'm reading this part">Me</button>`}
          <button class="ins-ib sm" data-a="test" title="Audition">${ICON.play}</button>
          <button class="ins-lnk" data-a="reset" title="Back to auto">Auto</button>
        </div>`; }).join('')}</div>`;
  }

  /* ---------- table read input handling ---------- */
  MW.on('editorKeydown', e => {
    if(!TR.on) return false;
    if(e.metaKey || e.ctrlKey || e.altKey) return false;
    if(e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter' || e.key === 'Tab') stop(true);
    return false;
  });
  MW.ed.addEventListener('beforeinput', () => { if(TR.on) stop(true); }, true);
  MW.on('load', () => { stop(true); if(dash && dash.classList.contains('open')) closeDash(); });

  /* =========================================================
     INSIGHTS DASHBOARD
     ========================================================= */
  let dash = null, dashData = null, dashBlocks = [], tip = null, rz = null;
  const LBL = 132; // label gutter for Presence names
  const GUT = 30;  // slim gutter: Scene timeline and Dialogue vs action run full width
  function buildDash(){
    if(dash) return dash;
    dash = document.createElement('div');
    dash.className = 'ins-dash';
    if(!MW.NATIVE) dash.inert = true;
    dash.id = 'insights-panel'; dash.setAttribute('role','tabpanel'); dash.setAttribute('aria-labelledby','insights-tab');
    dash.innerHTML = '<div class="ins-shell glass" tabindex="-1"><div class="ins-scroll"></div><div class="ins-tip"></div></div>';
    document.getElementById('main').after(dash);
    tip = dash.querySelector('.ins-tip');
    dash.addEventListener('mousedown', e => { if(e.target === dash) closeDash(); });
    function jumpToBlock(index){
      const block = dashBlocks[index];
      if(!block?.isConnected) return;
      closeDash();
      MW.jumpTo(block);
    }
    dash.addEventListener('change', e => {
      if(e.target.matches('[data-ch=named]')){ sidesNamed=e.target.checked; return; }
      if(e.target.matches('.ins-jump') && e.target.value !== '') jumpToBlock(Number(e.target.value));
      if(e.target.matches('.ins-stock-sel')){ MW.setFilmStock(e.target.value); renderDash(); }
    });
    dash.addEventListener('click', e => {
      if(e.target.closest('[data-x=board]')){ closeDash(); MW.board.open('cards'); return; }
      if(e.target.closest('[data-x=close]')){ closeDash(); return; }
      if(e.target.closest('[data-x=read]')){ closeDash(); setTimeout(startRead, 60); return; }
      const pr=e.target.closest('[data-ch=practice]');
      if(pr && MW.actor){ closeDash(); MW.actor.enter(pr.dataset.value); return; }
      if(pr){ const st=settings(); st.me=pr.dataset.value; persist(); mapScenes(); closeDash(); MW.toast('You’re reading '+st.me+'. The read waits for you on their lines. Press Space to go on.',4500); setTimeout(startRead, 60); return; }
      const all=e.target.closest('[data-ch=all]');
      if(all){ const open=all.dataset.open!=='1'; dash.querySelectorAll('.ch-sc').forEach(d=>d.open=open); all.dataset.open=open?'1':'0'; all.textContent=open?'Close all':'Open all'; return; }
      const nearest=e.target.closest('[data-bi],[data-report]');
      const control=nearest?.hasAttribute('data-report')?nearest:null;
      if(control){const {report,value}=control.dataset;
        if(report==='export'){exportReport(value);return;}
        if(report==='more'){expanded=!expanded;renderDash();return;}
        detail=report==='back'?null:{type:report,value};renderDash();dash.querySelector('.ins-scroll').scrollTop=0;return;
      }
      const j = e.target.closest('[data-bi]');
      if(j) jumpToBlock(Number(j.dataset.bi));
    });
    dash.addEventListener('keydown',e=>{
      if(!['Enter',' '].includes(e.key)||e.target.matches('button,input,select'))return;
      if(e.target.matches('[data-bi],[data-report]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
    });
    dash.addEventListener('mousemove', e => {
      const el = e.target.closest('[data-tip]');
      if(!el){ tip.classList.remove('show'); return; }
      const lines = el.getAttribute('data-tip').split('\n');
      tip.innerHTML = '<b>' + escH(lines[0]) + '</b>' + lines.slice(1).map(l => '<span>' + escH(l) + '</span>').join('');
      const sh = dash.querySelector('.ins-shell').getBoundingClientRect();
      let x = e.clientX - sh.left + 16, y = e.clientY - sh.top + 18;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      if(x + tw > sh.width - 10) x = e.clientX - sh.left - tw - 14;
      if(y + th > sh.height - 10) y = e.clientY - sh.top - th - 12;
      tip.style.transform = `translate(${x}px,${y}px)`;
      tip.classList.add('show');
    });
    dash.addEventListener('mouseleave', () => tip.classList.remove('show'));
    window.addEventListener('resize', () => { clearTimeout(rz); rz=setTimeout(() => { if(dashData)renderDash(); },120); });
    return dash;
  }
  let detail=null,expanded=false,sidesNamed=true;
  let dirty=true, warmTimer;
  function prepare(){
    clearTimeout(warmTimer);
    if(!dirty || !MW.pageMetrics)return;
    buildDash();
    const snapshot=collect();
    dashData=snapshot.data; dashBlocks=snapshot.bl;
    renderDash();
    dirty=false;
  }
  function invalidate(){
    dirty=true;
    clearTimeout(warmTimer);
    warmTimer=setTimeout(prepare,650);
  }
  MW.on('refresh',invalidate);
  MW.on('load',()=>{activeMetric=-1;detail=null;expanded=false;dashData=null;dashBlocks=[];invalidate();});
  document.getElementById('docName').addEventListener('input',invalidate);
  function openDash(focusPanel=true){
    MW.board.close();
    if(TR.on) pause();
    buildDash();
    MW.closeModals();
    MW.refreshIfPending();
    prepare();
    if(!MW.NATIVE) dash.inert=false;
    dash.classList.add('open'); document.body.classList.add('ins-dash-on'); MW.emit('document-view', 'insights');
    document.querySelectorAll('[data-act=insights]').forEach(button=>button.setAttribute('aria-expanded','true'));
    if(focusPanel)dash.querySelector('.ins-shell').focus({preventScroll:true});
  }
  function closeDash(){ if(!dash?.classList.contains('open')) return; if(!MW.NATIVE) dash.inert=true; dash.classList.remove('open'); document.body.classList.remove('ins-dash-on'); MW.emit('document-view', 'script'); document.querySelectorAll('[data-act=insights]').forEach(button=>button.setAttribute('aria-expanded','false')); tip && tip.classList.remove('show'); }
  function toggleDash(){ dash && dash.classList.contains('open') ? closeDash() : openDash(); }

  const fmtP = p => p < 1 ? (Math.max(1, Math.round(p * 8))) + '/8 pg' : (Math.round(p * 10) / 10) + ' pg';
  const fmtT = seconds => { const s = Math.round(seconds); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  function niceTicks(total, w){
    const want = Math.max(2, Math.floor(w / 70));
    const steps = [0.5, 1, 2, 5, 10, 15, 20, 25, 30, 50];
    const st = steps.find(s => total / s <= want) || 50;
    const out = []; for(let p = 0; p <= total + 1e-6; p += st) out.push(+p.toFixed(2)); return out;
  }
  function smooth(pts){
    if(pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for(let i = 0; i < pts.length - 1; i++){
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  const scn = s => s.opening ? 'opening' : 'sc ' + s.n;
  function todLabel(t){ return t ? t.toUpperCase() : 'UNSPECIFIED'; }

  let activeMetric=-1;
  MW.on('drafts-changed',()=>{ if(dashData && !dirty && !detail)renderDash(); });
  function renderDash(){
    const D = dashData; if(!D) return;
    const root = dash.querySelector('.ins-scroll');
    const name = MW.state.name || 'Untitled';
    const pages = MW.pages || Math.max(1, Math.ceil(D.total));
    const speakRoles = D.cast.length;
    const dlgPct = D.totalDlg + D.totAct ? Math.round(D.totalDlg / (D.totalDlg + D.totAct) * 100) : 0;
    const tl = D.todLen, tt = (tl.dawn + tl.day + tl.night + tl.dusk + tl['']) || 1;
    if(!D.scenes.length || !dashBlocks.some(b => textOf(b).trim())){
      root.innerHTML = head() + '<div class="ins-empty"><b>No signal yet</b><span>Write a few scene headings and some dialogue, then open Insights again.</span></div>';
      return;
    }
    if(detail){renderDetail(root,D,name,pages);return;}
    root.innerHTML = head() + `
      <section class="ins-metrics"></section>
            <section class="ins-card ins-wide ins-tl-card"><header><label>01</label><h3>Scene timeline</h3>${Object.keys(tl).filter(k=>tl[k]>0).map(k=>`<button class="ins-link" data-report="time" data-value="${k}"></button>`).join('')}</header>
        <div class="ins-chart" data-c="timeline"></div>
        <div class="ins-marks">${D.marks.map(m => m.scene ? `<button class="ins-mark" data-bi="${m.scene.i}" data-tip="${escH(m.label)} · ${Math.round(m.f * 100)}%\n${escH(m.scene.head)}\nScene ${m.scene.n} · p${(m.p).toFixed(1)}">
            <span class="ins-mk-f">${Math.round(m.f * 100)}%</span><span class="ins-mk-l">${m.label}</span><b title="${escH(m.scene.head)}">${escH(short(m.scene.head, 46))}</b><em>Scene ${m.scene.opening ? '–' : m.scene.n} · p ${m.scene.pg || Math.floor(m.p) + 1}</em></button>` : '').join('')}</div>
      <details class="runtime-details"><summary>Scene times</summary>
        <p>Page-count baseline: ${MW.runtimeLabel(pages * 60)} at one minute per page. Dialogue assumes 150 spoken words per minute plus half a second per dialogue block. Untimed action or shot paragraphs get 2–5 seconds each. Explicit holds use their stated duration. These are planning estimates.</p>
        <table><thead><tr><th>Scene</th><th>Dialogue</th><th>Action &amp; pauses</th><th>Total</th></tr></thead><tbody>
        ${[...D.scenes].sort((a,b)=>b.seconds-a.seconds).map(s=>`<tr><td><button data-bi="${s.i}">${s.opening ? 'Opening' : s.n + ' ·'} ${escH(s.head)}</button></td><td>${fmtT(s.dialogueSeconds)}</td><td>${fmtT(s.seconds-s.dialogueSeconds)}</td><td>${fmtT(s.seconds)}</td></tr>`).join('')}
        </tbody></table></details>
      </section>
      <section class="ins-card ins-wide"><header><label>02</label><h3>Presence</h3><span class="ins-sub">who is on screen, scene by scene · solid = speaks · outline = named in action</span></header>
        <div class="ins-chart" data-c="heat"></div></section>
      <section class="ins-card ins-wide"><header><label>03</label><h3><span class="ins-k-dlg-t">Dialogue</span> vs <span class="ins-k-act-t">action</span></h3></header>
        <div class="ins-chart" data-c="dens"></div></section>
      <section class="ins-card"><header><label>04</label><h3>Dialogue share</h3><span class="ins-sub">${D.totalDlg.toLocaleString()} spoken words</span></header>
        <div class="ins-share">${D.cast.slice(0, expanded?undefined:12).map(c => `<button class="ins-sh" style="--h:${c.hue};--w:${(c.share / (D.cast[0].share || 1) * 100).toFixed(1)}%" data-report="character" data-value="${escH(c.name)}" title="${escH(c.name)}" data-tip="${escH(c.name)}\n${c.words.toLocaleString()} words · ${c.cues} speeches\nin ${c.scenes.size} of ${D.realScenes.length || D.scenes.length} scenes">
            <span class="ins-sh-n">${escH(c.name)}</span><span class="ins-sh-v">${(c.share * 100).toFixed(1)}%</span><span class="ins-sh-bar"><i></i></span></button>`).join('') || '<div class="ins-none">No dialogue yet.</div>'}
          ${D.cast.length > 12 ? `<button class="btn" data-report="more">${expanded?"Show fewer roles":" + "+(D.cast.length-12)+" more speaking roles"}</button>` : ''}</div></section>
      <section class="ins-card"><header><label>05</label><h3>Longest speeches</h3></header>
        <div class="ins-speech">${D.speeches.map((s, k) => `<button class="ins-sp" style="--h:${hue(s.name)}" data-bi="${s.i}" data-tip="${escH(s.name)} · ${s.scene ? 'scene ' + s.scene : 'opening'}\n${s.words} words · ≈ ${Math.round(s.words / 2.4)}s spoken">
            <span class="ins-sp-r">${String(k + 1).padStart(2, '0')}</span><span class="ins-sp-who" data-report="character" data-value="${escH(s.name)}" title="${escH(s.name)}"><i></i>${escH(s.name)}</span>
            <span class="ins-sp-x">${escH(short(s.text, 140))}</span><span class="ins-sp-w">${s.words}<small>w</small></span></button>`).join('') || '<div class="ins-none">No speeches yet.</div>'}</div></section>
      <section class="ins-card"><header><label>06</label><h3>Longest absences</h3></header>
        <div class="ins-gaps">${D.gaps.slice(0, 8).map(g => `<button class="ins-gap" style="--h:${g.hue}" data-bi="${g.to.i}" data-tip="${escH(g.name)} returns\n${escH(g.to.head)}\nafter ${g.missed} scene${g.missed === 1 ? '' : 's'} away">
            <span class="ins-gap-n" data-report="character" data-value="${escH(g.name)}" title="${escH(g.name)}"><i></i>${escH(g.name)}</span><span class="ins-gap-v">${g.gap.toFixed(1)}<small>pp</small></span>
            <span class="ins-gap-r">gone after <u data-bi="${g.from.i}">${scn(g.from)}</u> → back in <u data-bi="${g.to.i}">${scn(g.to)}</u></span>
            <span class="ins-gap-bar"><i style="left:${(g.from.p1 / D.total * 100).toFixed(2)}%;width:${(g.gap / D.total * 100).toFixed(2)}%"></i></span></button>`).join('') || '<div class="ins-none">Nobody disappears for long. Every recurring character stays in play.</div>'}</div></section>`;
    root.insertAdjacentHTML('beforeend', `<nav class="ins-navigation" aria-label="Script navigation">
      ${D.realScenes.length ? `<select class="ins-jump" aria-label="Go to scene"><option value="">Go to scene…</option>${D.realScenes.map(scene => `<option value="${scene.i}">${scene.n}. ${escH(scene.head)}</option>`).join('')}</select>` : ''}
      <button class="btn" data-x="board">Scene Board</button>
    </nav>`);
    const strip=root.querySelector('.ins-metrics'),legend=document.createElement('div');
    legend.className='ins-time-key';
    for(const button of root.querySelectorAll('.ins-tl-card header button[data-report=time]')){
      const k=button.dataset.value,pc=100*tl[k]/tt;
      button.textContent=(k?k[0].toUpperCase()+k.slice(1):'Unspecified')+' '+(pc<1?'<1':Math.round(pc))+'%';
      const icon=document.createElement('i');icon.className='ins-tod-'+(k||'unk');button.prepend(icon);legend.append(button);
    }
    root.querySelector('.ins-tl-card header').append(legend);
    const scenes=D.realScenes,count=scenes.length,lead=D.cast[0],long=D.longest;
    const seconds=D.scenes.reduce((t,s)=>t+s.seconds,0),duration=scenes.reduce((t,s)=>t+s.seconds,0)/(count||1);
    const lens=scenes.map(s=>s.len).sort((a,b)=>a-b),mid=count? (lens[Math.floor(count/2)]+lens[Math.floor((count-1)/2)])/2:0;
    const delta=Math.round(seconds/60)-pages;
    const jump=(s,label)=>s?'<button data-bi="'+s.i+'">'+escH(label)+'</button>':'';
    const rows=[
      ['Pages',pages,[],''],
      ['Est. runtime',MW.runtimeLabel(seconds),[['One minute per page',MW.runtimeLabel(pages*60)],['Dialogue',MW.runtimeLabel(D.scenes.reduce((t,s)=>t+s.dialogueSeconds,0))],['Action & pauses',MW.runtimeLabel(D.scenes.reduce((t,s)=>t+s.seconds-s.dialogueSeconds,0))],['Difference',(delta>0?'+':'')+delta+' min']],reportButton('timing','','Scene times')],
      ['Scenes',count,[['Longest scene','Scene '+long?.n],['Starts','p. '+long?.pg],['Length',pageText(long?.len||0)],['Est. time',fmtT(long?.seconds||0)]],jump(long,'Go to scene '+long?.n)],
      ['Avg. scene',(count?MW.eighths(D.avg*MW.PAGE_H):'0')+'<small>PG</small>',[['Median',pageText(mid)],['Est. duration',fmtT(duration)]],reportButton('scenes','','All scenes')],
      ['Speaking roles',speakRoles,lead?[['Most dialogue',lead.name],['Share',(lead.share*100).toFixed(1)+'%'],['Words',lead.words.toLocaleString('en-US')],['Speaking scenes',lead.scenes.size]]:[],lead?reportButton('character',lead.name,'View character'):''],
      ['Dialogue',dlgPct+'%',[['Spoken words',D.totalDlg.toLocaleString('en-US')],['Action',(100-dlgPct)+'%'],['Action words',D.totAct.toLocaleString('en-US')]],'<button class="show-share">Dialogue share</button>']
    ];

    strip.innerHTML='<nav aria-label="Script metrics">'+rows.map(([k,v])=>'<button aria-controls="metric-panel" aria-expanded="false"><span>'+k+'</span><b>'+v+'</b></button>').join('')+'</nav><div hidden class="more" id="metric-panel"></div>';
    const panel=strip.lastElementChild,buttons=[...strip.querySelectorAll('nav button')];
    const versions=(MW.state.extra?.room?.snapshots||[]).filter(v=>Number.isFinite(v.pages)).slice().reverse();
    if(!versions.length){buttons[0].disabled=true;buttons[0].removeAttribute('aria-expanded');buttons[0].removeAttribute('aria-controls')}
    function choose(i){if(i===0&&!versions.length)i=-1;activeMetric=i;
      buttons.forEach((b,j)=>!b.disabled&&b.setAttribute('aria-expanded',String(i===j)));
      panel.hidden=i<0;
      if(i<0){panel.replaceChildren();return}
      panel.innerHTML=rows[i][2].map(([l,v])=>'<span>'+escH(l)+' <b>'+escH(v)+'</b></span>').join('')+'<div class="row-actions">'+rows[i][3]+'<button aria-label="Close details" class="dismiss-row">×</button></div>';
      if(i===0){
        const picker=document.createElement('select'), info=document.createElement('span');
        picker.setAttribute('aria-label','Compare with saved version');
        versions.forEach((v,j)=>picker.add(new Option(v.name,j)));
        picker.onchange=()=>{
          const v=versions[picker.selectedIndex],change=pages-v.pages;
          info.textContent=v.pages+' → '+pages+' pages';
          const diff=document.createElement('b');
          diff.textContent=change?(change>0?'+':'')+change+(Math.abs(change)===1?' page':' pages'):'No change';
          info.append(diff);
        };
        picker.onchange();panel.prepend('Compared with',picker,info);
      }
      if(i===3){
        const group=document.createElement('div');group.className='ranges';
        group.innerHTML=''+bands.map((label,k)=>{
          const list=scenes.filter(s=>band(s)===k);
          return '<button data-report="length" data-value="'+k+'" title="Show '+list.length+' scenes"><span>'+label+' pg</span><b>'+list.length+' scenes</b></button>'
        }).join('');
        panel.prepend(group);
      }
      panel.querySelector('.dismiss-row').onclick=()=>{choose(-1);buttons[i].focus()};
      const link=panel.querySelector('.show-share');
      if(link)link.onclick=()=>root.querySelector('.ins-share').closest('section').scrollIntoView({block:'center'});
    }
    buttons.forEach((b,i)=>b.onclick=()=>choose(b.getAttribute('aria-expanded')==='true'?-1:i));
    strip.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();choose(-1)}};
    choose(activeMetric);
    drawTimeline(root.querySelector('[data-c=timeline]'), D);
    drawHeat(root.querySelector('[data-c=heat]'), D);
    drawDens(root.querySelector('[data-c=dens]'), D);
    root.querySelectorAll('svg [data-bi],svg [data-report],.ins-todbar [data-report],.ins-gap-r u,.ins-gap-n,.ins-sp-who').forEach(el=>{el.setAttribute('tabindex','0');el.setAttribute('role','button');el.setAttribute('aria-label',el.dataset.tip||el.dataset.value||'Go to scene');});
  }
  function reportButton(type,value,label){
    return '<button class="ins-link" data-report="'+type+'" data-value="'+escH(value)+'" title="'+escH(label)+'">'+escH(label)+'</button>';
  }
  const sceneButton=s=>'<button class="ins-link" data-bi="'+s.i+'" title="'+escH(s.head)+'">'+escH(scn(s)+' · '+s.head)+'</button>';
  const pageText=n=>(n?MW.eighths(n*MW.PAGE_H):'0')+' pg';
  const bands=['Under 1','1–1 7/8','2–3 7/8','4+'];
  const band=s=>[8,16,32,Infinity].findIndex(end=>Math.round(s.len*8)<end);
  function siteFor(scene){
    const head=scene.head.toUpperCase().trim(),m=head.match(/^(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\/E|INT|EXT|EST)\.?\s+/);
    const parts=head.slice(m?m[0].length:0).split(/\s+[-–—]\s+/);
    if(parts.length>1 && (MW.todOf(parts.at(-1))||INHERIT_RE.test(parts.at(-1))))parts.pop();
    return {name:parts.join(' – ')||head,kind:m?m[1].replace(/\./g,'').replace(/\s/g,''):'Other'};
  }
  function locationGroups(D){
    const groups=new Map();
    for(const s of D.realScenes){const name=siteFor(s).name;if(!groups.has(name))groups.set(name,[]);groups.get(name).push(s);}
    return groups;
  }
  function sceneRows(scenes){
    return '<table><thead><tr><th>Scene</th><th>Page</th><th>Length</th><th>Location</th><th>Time of day</th></tr></thead><tbody>'+scenes.map(s=>'<tr><td>'+sceneButton(s)+'</td><td>'+ (s.pg||Math.floor(s.p0)+1)+'</td><td>'+pageText(s.len)+'</td><td>'+(s.opening?'—':reportButton('location',siteFor(s).name,siteFor(s).name))+'</td><td>'+reportButton('time',s.tod,todLabel(s.tod))+'</td></tr>').join('')+'</tbody></table>';
  }
  function splitText(list){
    return ['dawn','day','dusk','night',''].map(k=>{const matches=list.filter(s=>s.tod===k);return matches.length?todLabel(k)+' '+matches.length+' ('+pageText(matches.reduce((n,s)=>n+s.len,0))+')':'';}).filter(Boolean).join(' · ');
  }
  const ordinal=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
  function characterPage(D,c){
    const speak=[...c.scenes].sort((a,b)=>a-b), named=[...(c.named||[])].filter(k=>!c.scenes.has(k)).sort((a,b)=>a-b);
    const all=[...new Set([...speak,...named])].sort((a,b)=>a-b);
    const rank=D.cast.indexOf(c)+1, sc=k=>D.scenes[k], first=sc(all[0]), last=sc(all.at(-1));
    const lines=new Map(); c.lines.forEach(l=>{if(!lines.has(l.si))lines.set(l.si,[]);lines.get(l.si).push(l);});
    const onPages=all.reduce((n,k)=>n+sc(k).len,0), total=D.total||1;
    const pageOf=s=>s.pg||Math.floor(s.p0)+1;
    const co=D.cast.filter(o=>o!==c).map(o=>({o,n:speak.filter(k=>o.scenes.has(k)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,8);
    const role=rank===1?'Lead speaking role':ordinal(rank)+' of '+D.cast.length+' speaking roles';
    const strip=all.map(k=>{const s=sc(k),spk=c.scenes.has(k);
      return '<i class="'+(spk?'sp':'nm')+'" data-bi="'+s.i+'" style="left:'+(s.p0/total*100).toFixed(3)+'%;width:max(3px,'+(s.len/total*100).toFixed(3)+'%)" data-tip="'+escH(scn(s)+' · '+s.head+'\n'+(spk?(lines.get(k)||[]).length+' lines':'Named, does not speak')+' · p '+pageOf(s))+'"></i>';}).join('');
    const rows=all.map(k=>{const s=sc(k),n=(lines.get(k)||[]).length;
      return '<tr'+(n?'':' class="nm"')+'><td>'+sceneButton(s)+'</td><td>'+pageOf(s)+'</td><td>'+pageText(s.len)+'</td><td>'+(n?n+' '+(n===1?'line':'lines'):'<em>named only</em>')+'</td></tr>';}).join('');
    const dialog=speak.map(k=>{const s=sc(k),L=lines.get(k)||[];if(!L.length)return '';
      return '<details class="ch-sc"><summary><span>'+escH(scn(s))+'</span><b>'+escH(s.head)+'</b><em>'+L.length+' '+(L.length===1?'line':'lines')+'</em></summary><div class="ch-lines">'+
        L.map(l=>'<div class="ch-cue">'+escH(c.name)+'</div><p>'+escH(l.text)+'</p>').join('')+'<button class="ins-link ch-goto" data-bi="'+s.i+'">Go to this scene in the script ›</button></div></details>';}).join('');
    return '<section class="ins-wide ins-card ins-report ins-char" style="--h:'+c.hue+'">'+
      '<div class="ch-top">'+reportButton('back','','‹ Insights')+'</div>'+
      '<div class="ch-head"><div class="ch-name"><i></i><div><label>Character</label><h2>'+escH(c.name)+'</h2><p>'+role+' · '+Math.round(c.share*100)+'% of all dialogue</p></div></div>'+
      '<div class="ch-actions"><button class="btn" data-ch="practice" data-value="'+escH(c.name)+'" title="Table read with you reading this part">Practice this part</button>'+
      '<button class="btn ch-primary" data-report="export" data-value="sides">Export sides</button></div></div>'+
      '<div class="ins-kpis ch-kpis">'+
        kpi('Scenes',speak.length,named.length?'+'+named.length+' named, silent':'all speaking')+
        kpi('Speeches',c.cues,c.lines.length+' dialogue lines')+
        kpi('Words',c.words.toLocaleString(),(c.words/(c.cues||1)).toFixed(1)+' per speech')+
        kpi('On screen',Number(onPages.toFixed(1)),'pages in their scenes','pg')+
        kpi('First seen','p '+pageOf(first),scn(first)+' · '+first.head)+
        kpi('Last seen','p '+pageOf(last),scn(last)+' · '+last.head)+'</div>'+
      '<div class="ch-block"><label>Where they are in the script</label><div class="ch-strip">'+strip+'</div><div class="ch-legend"><span><i class="sp"></i>speaks</span>'+(named.length?'<span><i class="nm"></i>named, silent</span>':'')+'<span class="ch-ends"><b>p 1</b><b>p '+Math.ceil(total)+'</b></span></div></div>'+
      (named.length?'<label class="ch-opt"><input type="checkbox" data-ch="named"'+(sidesNamed?' checked':'')+'> Include the '+named.length+' scene'+(named.length===1?'':'s')+' where '+escH(c.name)+' is named but silent in the sides</label>':'')+
      (co.length?'<div class="ch-block"><label>Shares scenes with</label><div class="ch-co">'+co.map(x=>'<button class="ch-chip" data-report="character" data-value="'+escH(x.o.name)+'" style="--h:'+x.o.hue+'"><i></i>'+escH(x.o.name)+'<em>'+x.n+'</em></button>').join('')+'</div></div>':'')+
      '<div class="ch-block"><label>Scenes</label><table class="ch-table"><thead><tr><th>Scene</th><th>Page</th><th>Length</th><th>Lines</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      (dialog?'<div class="ch-block"><div class="ch-dhead"><label>Dialogue, scene by scene</label><button class="ins-link" data-ch="all">Open all</button></div>'+dialog+'</div>':'')+
    '</section>';
  }
  function renderDetail(root,D,name,pages){
    const {type,value}=detail;let title='',body='';
    if(type==='character'){
      const c=D.cast.find(c=>c.name===value);if(!c){detail=null;renderDash();return;}
      root.innerHTML=head()+characterPage(D,c);return;
    }else if(type==='length'){
      const list=D.realScenes.filter(s=>band(s)===Number(value)).sort((a,b)=>b.len-a.len);
      title=bands[Number(value)]+' pg · '+list.length+' scenes · '+pageText(list.reduce((sum,s)=>sum+s.len,0))+' total';
      body=sceneRows(list);
    }else if(type==='cast'){
      title='Speaking roles';body=D.cast.map(c=>reportButton('character',c.name,c.name+' · '+c.words+' words')).join(' ');
    }else if(type==='location'||type==='locations'){
      const groups=locationGroups(D);title=value&&type==='location'?value:'Locations';
      body=reportButton('export','locations',type==='location'?'Export this location':'Export location list');
      if(type==='location'){const list=groups.get(value)||[];body+='<p>'+list.length+' scenes · '+pageText(list.reduce((n,s)=>n+s.len,0))+'</p><p>'+escH(splitText(list))+'</p>'+sceneRows(list);}
      else body+='<ul>'+[...groups.keys()].sort().map(k=>'<li>'+reportButton('location',k,k)+' · '+groups.get(k).length+(groups.get(k).length===1?' scene</li>':' scenes</li>')).join('')+'</ul>';
    }else{
      const list=type==='time'?D.realScenes.filter(s=>s.tod===value):D.realScenes;
      title=type==='time'?todLabel(value)+' · '+list.length+(list.length===1?' scene':' scenes'):type==='timing'?'Scene timing':'Scenes';
      body=type==='timing'?list.map(s=>'<p>'+sceneButton(s)+' · '+fmtT(s.seconds)+'</p>').join(''):sceneRows(list);
    }
    root.innerHTML=head()+'<section class="ins-wide ins-card ins-report">'+reportButton('back','','‹ Insights')+'<h2>'+escH(title)+'</h2>'+body+'</section>';
  }
  // Export Insights = the dashboard itself, laid out on letter pages (charts, timeline, presence), not a text list.
  function exportDashboard(){
    const src=document.querySelector('#insights-panel .ins-scroll');if(!src){MW.toast('Open Insights first.');return;}
    const script=MW.state.name||'Screenplay';
    const copy=src.cloneNode(true);
    copy.querySelectorAll('button.btn,.ins-live,.ins-navigation,.runtime-details,kbd').forEach(x=>x.remove());
    copy.querySelector('.ins-top').insertAdjacentHTML('afterbegin','<div class="ins-title"><h2>'+escH(script)+'</h2></div>'); // the page shows it in the toolbar, paper has no toolbar
    copy.querySelectorAll('.ins-sub').forEach(x=>{if(/click/i.test(x.textContent))x.remove();});
    copy.querySelectorAll('button').forEach(b=>{const sp=document.createElement('span');sp.className=b.className;sp.innerHTML=b.innerHTML;b.replaceWith(sp);});
    const sheets=[...document.querySelectorAll('link[rel=stylesheet]')].map(l=>'<link rel="stylesheet" href="'+escH(l.href)+'">').join('')+
      [...document.querySelectorAll('style')].map(x=>x.outerHTML).join('');
    const W=Math.max(800,src.clientWidth),Z=Math.min(1,979/W).toFixed(3);
    const date=new Date().toLocaleDateString([], {year:'numeric',month:'long',day:'numeric'});
    const w=window.open('','_blank');if(!w){MW.toast('Allow the print window to export Insights.');return;}w.opener=null;
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+escH(script+' — Insights')+'</title>'+sheets+
      '<style>@page{size:letter landscape;margin:.4in}html,body{background:#fff!important;height:auto!important;overflow:visible!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact;animation:none!important;transition:none!important}'+
      '#document-workspace,#insights-panel,.ins-shell,.ins-scroll{position:static!important;inset:auto!important;transform:none!important;height:auto!important;max-height:none!important;overflow:visible!important;width:'+W+'px!important;max-width:none!important;margin:0!important;box-shadow:none!important;background:#fff!important;backdrop-filter:none!important;opacity:1!important;visibility:visible!important;display:block!important}'+
      'body{zoom:'+Z+'}.ins-scroll{padding:0!important}.ins-card,.ins-kpis{break-inside:avoid;page-break-inside:avoid}.ins-top{border:0!important}.ins-top .sample-attribution{display:block!important}.mw-ins-foot{margin-top:14pt;font:9pt system-ui;color:#777;display:flex;justify-content:space-between}</style></head>'+
      '<body class="paper ins-dash-on"><div id="document-workspace"><div id="insights-panel" class="ins-dash open"><div class="ins-shell">'+copy.outerHTML+
      '<div class="mw-ins-foot"><span>'+escH(script)+' · Insights</span><span>Movie Writer · '+escH(date)+'</span></div></div></div></div></body></html>');
    w.document.close();
    const go=()=>{w.focus();w.print();};
    w.addEventListener('load',()=>setTimeout(go,300));
  }
  // Sides: the real script pages for this character's scenes, page numbers intact, other scenes crossed out. Downloads a PDF.
  async function exportSides(name,day){
    const D=dashData,c=D?.cast.find(x=>x.name===name);if(!c)return;
    const script=MW.state.name||'Screenplay';
    let want=new Set([...c.scenes,...(sidesNamed?[...(c.named||[])]:[])]);
    if(day){const at=new Map(D.scenes.map((s,k)=>[dashBlocks[s.i],k]));want=new Set(day.heads.map(b=>at.get(b)).filter(k=>k!==undefined));} // in the order they are shot
    const keep=new Map();
    D.scenes.forEach((s,k)=>{if(!want.has(k))return;for(let i=s.i;i<(D.scenes[k+1]?.i??dashBlocks.length);i++)keep.set(dashBlocks[i],s);});
    if(!keep.size)return;
    MW.toast('Making sides…',4000);await new Promise(r=>setTimeout(r,30));
    const host=document.createElement('div');host.className='pagination-print mw-sides';
    host.style.cssText='display:block;position:fixed;left:-20000px;top:0;zoom:1;transform:none';
    document.body.appendChild(host);
    try{
      try{await document.fonts?.ready;}catch{}
      const layout=MW.pagination.layout(dashBlocks,{contd:MW.pagination.contd});
      const edges=new Map();
      for(const pg of layout.pages)for(const r of pg.rows){const sc=keep.get(r.b);if(!sc)continue;if(!edges.has(sc))edges.set(sc,{first:r});edges.get(sc).last=r;}
      const list=(day?[...want]:[...want].sort((a,b)=>a-b)).map(k=>D.scenes[k]);
      // cover
      const cover=document.createElement('div');cover.className='pagination-sheet mw-sides-cover';
      const date=new Date().toLocaleDateString([], {year:'numeric',month:'long',day:'numeric'});
      cover.innerHTML='<div class="k">SIDES</div><div class="n"></div><div class="t"></div><div class="l"></div><div class="f"></div>';
      cover.querySelector('.n').textContent=c.name;cover.querySelector('.t').textContent=script;
      cover.querySelector('.l').innerHTML=list.map(s=>'<div></div>').join('');
      [...cover.querySelectorAll('.l div')].forEach((d,k)=>{const s=list[k];d.textContent=(s.opening?'Opening':'Sc '+s.n)+'   '+s.head.slice(0,52)+'   p '+(s.pg||Math.floor(s.p0)+1)+(c.scenes.has(D.scenes.indexOf(s))?'':'   (named, silent)');});
      cover.querySelector('.f').textContent=list.length+(list.length===1?' scene':' scenes')+' · '+(day?day.label:date);
      host.appendChild(cover);
      for(const pg of layout.pages){
        if(!pg.rows.some(r=>r.b&&keep.has(r.b)))continue;
        for(const r of pg.rows)if(keep.has(r.b)&&r.t==='scene')r.sn=r.b.dataset.n||keep.get(r.b).n;
        const rows=pg.rows;let prevKept=false;
        const page=MW.pagination.sheet({...pg,rows},true);
        if(pg.n===1&&!page.querySelector('.pagination-num')){const num=document.createElement('div');num.className='pagination-num';num.textContent=(pg.label||1)+'.';page.append(num);}
        // pair each row with the div(s) sheet() made for it
        const kids=[...page.children].filter(d=>d.classList.contains('pagination-r'));let q=0;
        const runs=[],rowDiv=new Map();let run=null;
        for(const r of rows){
          const d=kids[q++];if(!d)break;const extra=[];if(r.sn&&!r.picture)extra.push(kids[q++],kids[q++]);
          // (MORE) and repeated CONT'D cues have no block of their own: they belong to the nearest real line (next one at a page top)
          rowDiv.set(r,d);const ri=rows.indexOf(r),near=r.b?r:(ri===0||!rows[ri-1]?.b&&!prevKept?rows.slice(ri+1).find(x=>x.b):null);
          const kept=near?keep.has(near.b):prevKept;prevKept=kept;
          if(!kept){d.classList.add('mw-x');extra.forEach(x=>x?.classList.add('mw-x'));(run||(run={els:[]},runs.push(run),run)).els.push(d,...extra);}
          else run=null;
        }
        const h=document.createElement('div');h.className='mw-sides-head';h.textContent=script+'  ·  '+c.name+'  ·  Sides';page.prepend(h);
        host.appendChild(page);
        for(const r of rows){
          const sc=keep.get(r.b),edge=sc&&edges.get(sc);if(!edge)continue;
          const tag=[r===edge.first?'START':'',r===edge.last?'END':''].filter(Boolean).join(' / ');if(!tag)continue;
          const m=document.createElement('div');m.className='mw-sides-mark';m.textContent=tag;m.style.top=rowDiv.get(r)?.style.top||'0';page.append(m);
        }
        page._runs=runs;
      }
      // measure crossed-out regions
      const out=[];
      for(const sh of host.querySelectorAll('.pagination-sheet')){
        const items=MW.pdfExport.readSheet(sh),box=sh.getBoundingClientRect(),K=.75,lines=[],gray=[];
        for(const run of sh._runs||[]){
          const rs=run.els.filter(Boolean).map(e=>e.getBoundingClientRect()).filter(r=>r.height);if(!rs.length)continue;
          const top=(Math.min(...rs.map(r=>r.top))-box.top)*K-3,bot=(Math.max(...rs.map(r=>r.bottom))-box.top)*K+3,L=72,R=540;
          if(bot-top<8)continue;
          lines.push([L,top,R,bot],[L,bot,R,top]);gray.push([top+5,bot]);
        }
        items.forEach(it=>{if(gray.some(([a,b])=>it.y>a&&it.y<b))it.ink='0.60 0.60 0.60';});
        out.push({items,images:MW.pdfExport.readImages?.(sh)||[],lines});
      }
      const bytes=MW.pdfExport.writePdf(out,script+' · '+c.name+' · Sides');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      const safe=x=>String(x).replace(/[\\/:*?"<>|]+/g,'').trim();
      a.download=safe(script)+' - '+safe(c.name)+' sides'+(day?' '+safe(day.short):'')+'.pdf';document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),4000);
      if(!MW.NATIVE)MW.toast('Sides saved to your Downloads · '+(out.length-1)+' pages',3500);
    }catch(err){console.error(err);MW.toast('Could not make the sides PDF.',4000);}
    finally{host.remove();}
  }
  // Movie Actor works before Insights was ever opened
  function fresh(){ if(dirty || !dashData) prepare(); }
  function sidesList(name){
    fresh(); const c = dashData?.cast.find(x => x.name === name); if(!c) return [];
    const n = new Map(); let sc = -1; dashBlocks.forEach((b, i) => { while(dashData.scenes[sc + 1]?.i <= i) sc++; if(b.dataset.t === 'character' && cleanName(textOf(b)) === name) n.set(sc, (n.get(sc) || 0) + 1); });
    return [...new Set([...c.scenes, ...(sidesNamed ? c.named || [] : [])])].sort((a, b) => a - b).map(k => { const s = dashData.scenes[k]; return {n: s.opening ? '' : dashBlocks[s.i].dataset.n || s.n, head: s.opening ? 'Opening' : s.head, page: s.pg || Math.floor(s.p0) + 1, lines: n.get(k) || 0}; });
  }
  function exportReport(kind){
    if(kind==='summary'){exportDashboard();return;}
    const D=dashData,script=MW.state.name||'Screenplay';
    let title,html='';
    if(kind==='sides'){exportSides(detail?.value);return;}
    if(kind==='locations'){
      title=detail?.type==='location'?detail.value+' · Location list':'Location list';
      const groups=new Map();for(const s of D.realScenes){const loc=siteFor(s);if(detail?.type==='location'&&loc.name!==detail.value)continue;
        const key=loc.kind+' · '+todLabel(s.tod);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
      html='<main><h1>'+escH(title)+'</h1><p>'+escH(script)+'</p>'+[...groups.keys()].sort().map(k=>'<h2>'+escH(k)+'</h2>'+groups.get(k).map(s=>'<p>'+escH(siteFor(s).name)+' · Scene '+s.n+' · p '+(s.pg||Math.floor(s.p0)+1)+' · '+pageText(s.len)+'</p>').join('')).join('')+'</main>';
    }else{
      title='Insights';const roles=D.cast.slice(0,6),longest=[...D.realScenes].sort((a,b)=>b.seconds-a.seconds).slice(0,5);
      html='<main class="summary"><h1>'+escH(script)+'</h1><h2>Insights</h2><p>'+MW.pages+' pages · '+D.realScenes.length+' scenes · '+D.cast.length+' speaking roles · '+MW.runtimeLabel(D.scenes.reduce((n,s)=>n+s.seconds,0))+' estimated</p><h2>Day / night</h2><p>'+escH(splitText(D.realScenes))+'</p><h2>Dialogue share</h2>'+roles.map(c=>'<p>'+escH(c.name)+' · '+c.words+' words · '+Math.round(c.share*100)+'%</p>').join('')+'<h2>Longest estimated scenes</h2>'+longest.map(s=>'<p>Scene '+s.n+' · '+escH(s.head)+' · '+fmtT(s.seconds)+'</p>').join('')+'</main>';
    }
    const w=window.open('','_blank');if(!w){MW.toast('Allow the print window to export this report.');return;}w.opener=null;
    w.document.write('<!doctype html><meta charset="utf-8"><title>'+escH(script+' — '+title)+'</title><style>@page{size:letter;margin:0}*{box-sizing:border-box}body{margin:0;color:#111;font:11pt system-ui}main{padding:.65in}h1{font:italic 26pt Georgia}h2{font-size:14pt;break-after:avoid}p{margin:7pt 0;break-inside:avoid}.summary{height:10.98in;overflow:hidden}.summary p,.summary h1{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pagination-sheet{width:8.5in;height:10.98in;position:relative;overflow:hidden;break-after:page;font:12pt/12pt Courier,monospace}.pagination-sheet:last-child{break-after:auto}.pagination-r,.pagination-num,header,small{position:absolute}.pagination-r{white-space:pre}.pagination-scene{font-weight:bold}.pagination-num{right:.55in;top:.5in}.pagination-snr{right:.45in}.pagination-transition{text-align:right;width:6in}header{left:1in;top:.45in;font:9pt system-ui}small{left:.15in;font:7pt system-ui}</style>'+html);w.document.close();
    Promise.all([...w.document.images].map(i=>i.decode().catch(()=>{}))).then(()=>{w.focus();w.print();});
  }

  function head(){
    return `<header class="ins-top"><div class="ins-brand"><i></i><b>Insights</b></div>
      ${document.getElementById('sample-credit').hidden ? '' : '<p class="sample-attribution">' + document.getElementById('sample-credit').textContent + '</p>'}<span class="spacer"></span>
      <span class="ins-live"><i></i>Snapshot · ${new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
      ${MW.STOCKS_ON ? `<label class="ins-stock" title="Film stock: the colors for characters and times of day in this script"><span>Film stock</span><select class="ins-stock-sel">${Object.entries(MW.FILM_STOCKS).map(([id, s]) => `<option value="${id}"${id === MW.stockId() ? ' selected' : ''}>${s.name}</option>`).join('')}</select></label>` : ''}
      <button class="btn" data-report="locations">Locations</button><button class="btn" data-report="export" data-value="summary">Export Insights</button>
      <button class="btn" data-x="read" title="Table read from caret">Table read <kbd>⌘⇧R</kbd></button>
      </header>`;
  }
  function kpi(l, v, sub, unit){ return `<div class="ins-kpi"><label>${l}</label><b>${escH(String(v))}${unit ? `<small>${unit}</small>` : ''}</b><span>${escH(sub || '')}</span></div>`; }

  function axis(W, x, total, y, h, g = LBL){
    const ticks = niceTicks(total, W - g);
    return ticks.map(p => `<g class="ins-tick"><line x1="${x(p)}" x2="${x(p)}" y1="${y}" y2="${y + 4}"/><text x="${x(p)}" y="${y + 15}">${p === 0 ? 'P1' : Math.round(p * 10) / 10}</text></g>`).join('')
      + `<line class="ins-axis" x1="${g}" x2="${W - 8}" y1="${y}" y2="${y}"/>`
      + (h ? ticks.map(p => `<line class="ins-grid" x1="${x(p)}" x2="${x(p)}" y1="${y - h}" y2="${y}"/>`).join('') : '');
  }
  function markLines(D, x, y0, y1, withLabel){
    return D.marks.map(m => `<g class="ins-ml"><line x1="${x(m.p)}" x2="${x(m.p)}" y1="${y0}" y2="${y1}"/>${withLabel ? `<text x="${x(m.p) + 5}" y="${y0 + 9}">${Math.round(m.f * 100)}%</text>` : ''}</g>`).join('');
  }
  function drawTimeline(el, D){
    const W = Math.max(innerWidth <= 600 ? 280 : 480, el.clientWidth), H = 150, base = 112;
    const x = p => GUT + (p / D.total) * (W - GUT - 8);
    const maxL = Math.max(...D.scenes.map(s => s.len), 0.01);
    const bars = D.scenes.map(s => {
      const x0 = x(s.p0), x1 = x(s.p1), w = Math.max(1.2, x1 - x0 - 1.2);
      const h = 14 + Math.sqrt(s.len / maxL) * 80;
      const tod = s.opening ? 'unk' : (s.tod || 'unk');
      const top3 = Object.entries(s.speak).sort((a, b) => b[1] - a[1]).slice(0, 3).map(a => a[0]).join(', ');
      return `<g class="ins-bar ins-tod-${tod}" data-bi="${s.i}" data-tip="${s.opening ? 'Before first scene' : 'Scene ' + s.n + ' · ' + todLabel(s.tod)}\n${escH(s.head)}\n${fmtP(s.len)} · ≈ ${fmtT(s.seconds)} · from p${Math.floor(s.p0) + 1}${top3 ? '\nSpeaking: ' + escH(top3) : ''}">
        <rect class="ins-hit" x="${x0}" y="8" width="${Math.max(2, x1 - x0)}" height="${base - 8}"/>
        <rect class="ins-b" x="${x0}" y="${base - h}" width="${w}" height="${h}" rx="${Math.min(2, w / 2)}"/>
        <rect class="ins-cap" x="${x0}" y="${base - h}" width="${w}" height="1.5"/></g>`;
    }).join('');
    const avgH = 14 + Math.sqrt(D.avg / maxL) * 80;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">
      <defs><linearGradient id="insBarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <text class="ins-rl" x="0" y="20">SCENES</text><text class="ins-rl dim" x="0" y="34">${D.realScenes.length} · avg ${fmtP(D.avg)}</text>
      ${axis(W, x, D.total, base, base - 10, GUT)}
      <line class="ins-avg" x1="${GUT}" x2="${W - 8}" y1="${base - avgH}" y2="${base - avgH}"/><text class="ins-avgt" x="${GUT - 6}" y="${base - avgH + 3}">AVG</text>
      ${bars}${markLines(D, x, 2, base, true)}</svg>`;
  }
  function drawHeat(el, D){
    const cast = D.cast.slice(0, 14);
    if(!cast.length){ el.innerHTML = '<div class="ins-none">Characters appear here once they speak.</div>'; return; }
    const W = Math.max(innerWidth <= 600 ? 280 : 480, el.clientWidth), rh = 20, top = 6, H = top + cast.length * rh + 26;
    const x = p => LBL + (p / D.total) * (W - LBL - 8);
    let rows = '';
    cast.forEach((c, r) => {
      const y = top + r * rh;
      const maxW = Math.max(1, ...D.scenes.map(s => s.speak[c.name] || 0));
      rows += `<g class="ins-hrow" style="--h:${c.hue}"><rect class="ins-hbg" x="${LBL}" y="${y + 3}" width="${W - LBL - 8}" height="${rh - 6}" rx="3"/>
        <g class="ins-hname" data-report="character" data-value="${escH(c.name)}" title="${escH(c.name)}" data-tip="${escH(c.name)}\n${c.cues} speeches · ${c.scenes.size} scenes\nOpen character details"><circle cx="5" cy="${y + rh / 2}" r="3.2"/><text x="15" y="${y + rh / 2 + 3.5}">${escH(short(c.name, 15))}</text></g>`;
      D.scenes.forEach((s, k) => {
        const sp = s.speak[c.name], men = c.mentions.has(k);
        if(!sp && !men && !c.scenes.has(k)) return;
        const x0 = x(s.p0), w = Math.max(2, x(s.p1) - x0 - 1);
        const a = sp ? 0.35 + 0.65 * Math.sqrt(sp / maxW) : 0;
        rows += `<rect class="ins-cell${sp || c.scenes.has(k) ? '' : ' men'}" style="--a:${a.toFixed(2)}" x="${x0}" y="${y + 3}" width="${w}" height="${rh - 6}" rx="2" data-bi="${s.i}" data-tip="${escH(c.name)} · ${scn(s)}\n${escH(s.head)}\n${sp ? sp + ' words spoken' : 'present, silent'}"/>`;
      });
      const g = D.gaps.find(g => g.name === c.name);
      if(g){ rows += `<line class="ins-gapl" x1="${x(g.from.p1) + 2}" x2="${x(g.to.p0) - 2}" y1="${y + rh / 2}" y2="${y + rh / 2}" data-bi="${g.to.i}" data-tip="${escH(c.name)} vanishes\n${g.gap.toFixed(1)} pages · back in scene ${g.to.n}"/>`; }
      rows += '</g>';
    });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">${rows}
      ${markLines(D, x, top, top + cast.length * rh, false)}${axis(W, x, D.total, top + cast.length * rh + 4, 0)}</svg>`;
  }
  function drawDens(el, D){
    const W = Math.max(1, el.clientWidth), H = 128, base = 107, top = 12;
    const x = p => GUT + (p / D.total) * (W - GUT - 8);
    const mx = Math.max(10, ...D.dens.map(d => Math.max(d.dlg, d.act)));
    const y = v => base - (v / mx) * (base - top);
    const mid = d => x((d.p0 + d.p1) / 2);
    const pts = k => [[x(0), y(D.dens[0][k])]].concat(D.dens.map(d => [mid(d), y(d[k])]), [[x(D.total), y(D.dens[D.dens.length - 1][k])]]);
    const line = k => smooth(pts(k));
    const area = k => line(k) + `L${x(D.total).toFixed(1)},${base}L${x(0).toFixed(1)},${base}Z`;
    const yt = [0, 0.5, 1].map(f => Math.round(mx * f));
    const cols = D.dens.map(d => {
      const tot = d.dlg + d.act;
      return `<g class="ins-col"${d.bi >= 0 ? ` data-bi="${d.bi}"` : ''}><rect x="${x(d.p0)}" y="${top}" width="${Math.max(1, x(d.p1) - x(d.p0))}" height="${base - top}" data-tip="p${(d.p0 + 1).toFixed(d.p0 % 1 ? 1 : 0)}–${(d.p1 + (d.p1 % 1 ? 1 : 0)).toFixed(0)}\nDialogue ${d.dlg} w · Action ${d.act} w\n${tot ? Math.round(d.dlg / tot * 100) + '% talk · click to jump' : 'empty'}"/>
        <line x1="${mid(d)}" x2="${mid(d)}" y1="${top}" y2="${base}"/><circle class="d" cx="${mid(d)}" cy="${y(d.dlg)}" r="3"/><circle class="a" cx="${mid(d)}" cy="${y(d.act)}" r="3"/></g>`;
    }).join('');
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="ins-svg">
      <defs>
        <linearGradient id="insDl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ins-gs-d" stop-opacity=".42"/><stop offset="1" class="ins-gs-d" stop-opacity="0"/></linearGradient>
        <linearGradient id="insAc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ins-gs-a" stop-opacity=".26"/><stop offset="1" class="ins-gs-a" stop-opacity="0"/></linearGradient>
        <filter id="insGlow" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <text class="ins-rl" x="0" y="20">WORDS</text><text class="ins-rl dim" x="0" y="34">peak ${mx}</text>
      ${yt.map(v => `<line class="ins-grid h" x1="${GUT}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/><text class="ins-yt" x="${GUT - 6}" y="${y(v) + 3}">${v}</text>`).join('')}
      ${axis(W, x, D.total, base, 0, GUT)}
      <path class="ins-area-a" d="${area('act')}" fill="url(#insAc)"/><path class="ins-line-a" d="${line('act')}"/>
      <path class="ins-area-d" d="${area('dlg')}" fill="url(#insDl)"/><path class="ins-line-d" d="${line('dlg')}" filter="url(#insGlow)"/>
      ${markLines(D, x, top - 6, base, true)}${cols}</svg>`;
  }

  /* =========================================================
     Commands + shortcuts
     ========================================================= */
  cmd('tools', 'Table read from caret', () => startRead(), '⌘⇧R');
  cmd('tools', 'Table read: cast voices', () => { toggleCast(true); });
  cmd('view', 'Insights dashboard', () => openDash(), '⌘⇧I');

  document.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if(mod && e.shiftKey && !e.altKey && (e.code === 'KeyR' || e.key.toLowerCase() === 'r')){
      e.preventDefault(); e.stopPropagation();
      if(dash && dash.classList.contains('open')) closeDash();
      TR.on ? stop() : startRead(); return;
    }
    if(mod && e.shiftKey && !e.altKey && (e.code === 'KeyI' || e.key.toLowerCase() === 'i')){
      e.preventDefault(); e.stopPropagation(); toggleDash(); return;
    }
    if(document.querySelector('dialog[open]')) return;
    if(e.key === 'Escape'){
      if(dash && dash.classList.contains('open')){ e.preventDefault(); e.stopPropagation(); closeDash(); return; }
      if(castPop && castPop.classList.contains('open') && !TR.on){ castPop.classList.remove('open'); return; }
      if(TR.on){ e.preventDefault(); stop(); return; }
    }
    if(TR.on && !mod && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input,select,textarea')){
      e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); return;
    }
    if(TR.on && e.key === ' ' && document.activeElement !== MW.ed && !e.target.closest('input,select,textarea,button')){
      e.preventDefault(); TR.playing ? pause() : resume();
    }
  }, true);
  window.addEventListener('beforeunload', () => { if(hasTTS) try { speechSynthesis.cancel(); } catch(e){} });

  MW.insights = {sexes, cfgFor, say, sayWake, sayStop, sidesList, sides: (name, day) => { fresh(); return exportSides(name, day); }, location:head=>{openDash();detail={type:'location',value:siteFor({head}).name};renderDash();},character:name=>{openDash();detail={type:'character',value:name};renderDash();},analyze, collect, open: openDash, close: closeDash, toggle: toggleDash, read: startRead, stop, pause, resume, step, castVoices: () => toggleCast(true), get reading(){ return TR.on; }, get state(){ return TR; }};
})();
