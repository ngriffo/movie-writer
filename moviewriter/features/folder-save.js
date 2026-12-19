/* Save to Folder: link the open script to a real file (Dropbox, iCloud, an Obsidian vault, any folder)
   and keep it written there as you type. Chrome, Edge, Arc, Brave. Other browsers keep the browser copy. */
(function(){
  const MW = window.MW;
  if(!MW || MW.NATIVE) return;
  const OK = typeof window.showSaveFilePicker === 'function';
  const DB = 'moviewriter-files', STORE = 'handles';
  let handle = null, ready = false, writing = false, again = false, timer = null;

  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error);
  }); };
  const getH = id => tx('readonly', s => s.get(id)).catch(() => null);
  const putH = (id, h) => tx('readwrite', s => s.put(h, id)).catch(() => {});
  const delH = id => tx('readwrite', s => s.delete(id)).catch(() => {});

  function textFor(name){
    if(/\.fountain$/i.test(name)) return MW.toFountain(MW.serialize(), MW.state.title);
    return JSON.stringify({format:'Movie Writer Project', version:1, title:MW.state.title, blocks:MW.serialize(), extra:MW.state.extra});
  }

  /* status: "SAVED · PENETRATION.FOUNTAIN" */
  const status = document.getElementById('saved');
  const tag = document.createElement('button');
  tag.type = 'button'; tag.className = 'file-link';
  if(status) status.after(tag);
  function show(){
    if(!OK){ tag.hidden = true; return; }
    tag.hidden = false;
    if(handle && ready){ tag.textContent = '· ' + handle.name; tag.title = 'Saving to ' + handle.name + '. Click to save somewhere else.'; tag.dataset.state = 'linked'; }
    else if(handle){ tag.textContent = '· Reconnect ' + handle.name; tag.title = 'Click to keep saving to ' + handle.name; tag.dataset.state = 'reconnect'; }
    else { tag.textContent = '· Save to folder'; tag.title = 'Keep this script in a real file, in any folder: Dropbox, iCloud, Obsidian'; tag.dataset.state = 'off'; }
  }

  async function write(){
    if(!handle || !ready) return;
    if(writing){ again = true; return; }
    writing = true;
    try { MW.saveNow(); const s = await handle.createWritable(); await s.write(textFor(handle.name)); await s.close(); }
    catch(err){ ready = false; show(); }
    writing = false;
    if(again){ again = false; write(); }
  }
  const soon = () => { if(handle && ready){ clearTimeout(timer); timer = setTimeout(write, 1500); } };

  async function link(){
    if(!OK) return;
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: MW.safeName() + '.fountain',
        types: [
          {description:'Fountain screenplay (plain text, opens anywhere)', accept:{'text/plain':['.fountain']}},
          {description:'Movie Writer project (keeps notes, colors, boards)', accept:{'application/json':['.moviewriter']}}
        ]
      });
      handle = h; ready = true; await putH(MW.state.id, h); show(); await write();
      MW.toast('Saving to ' + h.name);
    } catch(err){ if(err && err.name !== 'AbortError') MW.toast('Could not save there'); }
  }
  async function reconnect(){
    try { if(await handle.requestPermission({mode:'readwrite'}) === 'granted'){ ready = true; show(); write(); } }
    catch(err){ handle = null; ready = false; show(); }
  }
  async function unlink(){ await delH(MW.state.id); handle = null; ready = false; show(); }

  tag.addEventListener('click', () => tag.dataset.state === 'reconnect' ? reconnect() : link());

  async function attach(){
    clearTimeout(timer); handle = null; ready = false;
    const id = MW.state.id; if(!OK || !id){ show(); return; }
    const h = await getH(id);
    if(id !== MW.state.id) return;
    if(h){ handle = h; try { ready = (await h.queryPermission({mode:'readwrite'})) === 'granted'; } catch(err){ ready = false; } }
    show();
  }

  MW.on('change', soon);
  MW.on('load', attach);
  window.addEventListener('pagehide', () => { if(handle && ready) write(); });
  attach();

  MW.folderSave = {supported: OK, link, unlink, get file(){ return handle && handle.name; }, get linked(){ return !!(handle && ready); }};
  if(OK) MW.addCommand('Save to Folder…', link, '', 'File');
  const note = document.querySelector('#welcome-card .welcome-save');
  if(OK && note) note.textContent = 'Your scripts stay on this computer. Save to any folder, Dropbox/iCloud, and wherever else you choose.';
})();
