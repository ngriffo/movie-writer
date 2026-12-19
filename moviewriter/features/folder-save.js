/* Connected folder: pick one folder (Dropbox, iCloud, an Obsidian vault, anything) and Movie Writer lives in it.
   Every script saves there as its own file as you type. Screenplays dropped into the folder show up in Scripts.
   Chrome, Edge, Arc, Brave. Other browsers keep scripts on this computer only. */
(function(){
  const MW = window.MW;
  if(!MW || MW.NATIVE) return;
  const OK = typeof window.showDirectoryPicker === 'function';
  const DB = 'moviewriter-files', STORE = 'handles', KEY = '__folder';
  const READ = /\.(moviewriter|fountain|fdx|fadein|highland)$/i;
  const SAMPLE = /^Movie Writer (public screenplay|Quick Start)/;
  let dir = null, ready = false, timer = null, busy = false, lastScan = 0;

  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error);
  }); };
  const getDir = () => tx('readonly', s => s.get(KEY)).catch(() => null);
  const putDir = h => tx('readwrite', s => s.put(h, KEY)).catch(() => {});
  const delDir = () => tx('readwrite', s => s.delete(KEY)).catch(() => {});

  const clean = n => (n || 'Untitled').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';
  const skip = d => !d || SAMPLE.test(d.source || '');
  async function exists(name){ try { await dir.getFileHandle(name); return true; } catch { return false; } }

  /* each script keeps one file name in the folder */
  async function fileFor(id){
    const l = MW.lib(), d = l[id]; d.extra = d.extra || {};
    if(d.extra.folderFile) return d.extra.folderFile;
    const base = clean(d.name);
    let name = base + '.moviewriter', k = 2;
    while(await exists(name)) name = base + ' ' + (k++) + '.moviewriter';
    d.extra.folderFile = name;
    if(id === MW.state.id){ MW.state.extra = MW.state.extra || {}; MW.state.extra.folderFile = name; }
    MW.saveLib(l);
    return name;
  }
  function textFor(id, name){
    const d = MW.lib()[id];
    if(/\.fountain$/i.test(name)) return MW.toFountain(d.blocks, d.title);
    return JSON.stringify({format:'Movie Writer Project', version:1, id, name:d.name, title:d.title, blocks:d.blocks, extra:d.extra});
  }
  async function writeOne(id){
    const d = MW.lib()[id]; if(!dir || !ready || skip(d)) return;
    const name = await fileFor(id);
    const h = await dir.getFileHandle(name, {create:true});
    const s = await h.createWritable(); await s.write(textFor(id, name)); await s.close();
    d.extra.folderSaved = Date.now();
    if(id === MW.state.id) MW.state.extra.folderSaved = d.extra.folderSaved;
  }
  async function writeCurrent(){
    if(!dir || !ready || !MW.state.id) return;
    try { MW.saveNow(); await writeOne(MW.state.id); MW.saveLib(MW.lib()); }
    catch(err){ ready = false; show(); }
  }
  const soon = () => { if(dir && ready){ clearTimeout(timer); timer = setTimeout(writeCurrent, 1500); } };

  /* read the folder: bring in new screenplays, pick up newer copies saved on another computer */
  async function scan(){
    if(!dir || !ready || busy) return; busy = true; lastScan = Date.now();
    try {
      const l = MW.lib(), byFile = {};
      Object.entries(l).forEach(([id, d]) => { const f = d.extra && (d.extra.folderFile || d.extra.folderSource); if(f) byFile[f] = id; });
      const add = [];
      let changed = false;
      for await (const [name, h] of dir.entries()){
        if(h.kind !== 'file' || !READ.test(name) || name.startsWith('.')) continue;
        const file = await h.getFile();
        let id = byFile[name];
        if(!id && /\.moviewriter$/i.test(name)){
          try { const doc = JSON.parse(await file.text()); if(doc.id && l[doc.id]){ id = doc.id; l[id].extra = l[id].extra || {}; l[id].extra.folderFile = name; changed = true; } } catch {}
        }
        if(id){
          const d = l[id]; d.extra = d.extra || {};
          if(id !== MW.state.id && file.lastModified > (d.extra.folderSaved || d.updated || 0) + 3000){
            try {
              const res = await MW.importer.parseAny(name, new Uint8Array(await file.arrayBuffer()));
              d.blocks = res.blocks; d.title = res.title || d.title;
              d.extra = {...(res.extra || {}), folderFile: d.extra.folderFile, folderSource: d.extra.folderSource, folderSaved: file.lastModified};
              d.updated = file.lastModified; changed = true;
            } catch {}
          }
          continue;
        }
        try {
          const res = await MW.importer.parseAny(name, new Uint8Array(await file.arrayBuffer()));
          const base = name.replace(/\.[^.]+$/, '');
          const own = /\.(moviewriter|fountain)$/i.test(name);
          add.push({name: base, title: res.title || {}, blocks: res.blocks, source: res.format || '',
                    extra: {...(res.extra || {}), folderSource: name, ...(own ? {folderFile: name, folderSaved: file.lastModified} : {})}});
        } catch {}
      }
      if(changed) MW.saveLib(l);
      if(add.length){
        const ids = MW.addToLibrary(add);
        for(const id of ids){ const d = MW.lib()[id]; if(!d.extra.folderFile){ try { await writeOne(id); } catch {} } }
        MW.saveLib(MW.lib());
        MW.toast(add.length === 1 ? 'Added ' + add[0].name + ' from ' + dir.name : 'Added ' + add.length + ' scripts from ' + dir.name);
      }
      if((changed || add.length) && document.querySelector('#libModal.open')) MW.renderLib();
    } catch(err){ ready = false; show(); }
    busy = false;
  }

  async function writeAll(){
    const l = MW.lib();
    for(const id of Object.keys(l)){ if(!skip(l[id])){ try { await writeOne(id); } catch {} } }
    MW.saveLib(MW.lib());
  }

  /* toolbar: "SAVED · SCREENPLAYS" */
  const status = document.getElementById('saved');
  const tag = document.createElement('button');
  tag.type = 'button'; tag.className = 'file-link';
  if(status) status.after(tag);
  function show(){
    if(!OK){ tag.hidden = true; return; }
    tag.hidden = false;
    if(dir && ready){ tag.textContent = '· ' + dir.name; tag.title = 'Every script saves in the folder ' + dir.name + '. Click to choose a different folder.'; tag.dataset.state = 'linked'; }
    else if(dir){ tag.textContent = '· Reconnect folder'; tag.title = 'Click to keep saving to ' + dir.name; tag.dataset.state = 'reconnect'; }
    else { tag.textContent = '· Connect folder'; tag.title = 'Keep every script in a folder you choose: Dropbox, iCloud, Obsidian, anywhere'; tag.dataset.state = 'off'; }
  }

  async function connect(){
    if(!OK) return;
    try {
      const h = await window.showDirectoryPicker({id:'moviewriter', mode:'readwrite'});
      dir = h; ready = true; await putDir(h); show();
      await scan(); await writeAll();
      MW.toast('Saving every script to ' + h.name);
    } catch(err){ if(err && err.name !== 'AbortError') MW.toast('Could not use that folder'); }
  }
  async function reconnect(){
    try { if(await dir.requestPermission({mode:'readwrite'}) === 'granted'){ ready = true; show(); await scan(); writeCurrent(); } }
    catch(err){ dir = null; ready = false; show(); }
  }
  async function disconnect(){ await delDir(); dir = null; ready = false; show(); MW.toast('Folder disconnected. Scripts stay on this computer.'); }

  tag.addEventListener('click', () => tag.dataset.state === 'reconnect' ? reconnect() : connect());

  async function boot(){
    if(!OK){ show(); return; }
    const h = await getDir();
    if(h){ dir = h; try { ready = (await h.queryPermission({mode:'readwrite'})) === 'granted'; } catch { ready = false; } }
    show();
    if(ready) scan();
  }

  MW.on('change', soon);
  MW.on('load', () => clearTimeout(timer));
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && Date.now() - lastScan > 5000) scan(); });
  window.addEventListener('pagehide', () => { if(dir && ready) writeCurrent(); });
  boot();

  MW.folderSave = {supported: OK, connect, disconnect, scan, link: connect,
    get folder(){ return dir && dir.name; }, get linked(){ return !!(dir && ready); }, get file(){ return dir && dir.name; }};
  if(OK){ MW.addCommand('Connect Folder…', connect, '', 'File'); MW.addCommand('Disconnect Folder', disconnect, '', 'File'); }
  const note = document.querySelector('#welcome-card .welcome-save');
  if(OK && note) note.textContent = 'Your scripts stay on this computer. Save to any folder, Dropbox/iCloud, and wherever else you choose.';
})();
