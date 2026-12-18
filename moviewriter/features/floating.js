(() => {
  const mw = window.MW;
  const key = 'moviewriter.floatingTools';
  // the web toolbar already has Pages, so the floating Page proof button is Mac-app only by default
  const choices = {visible:true, goal:false, note:false, proof:!!mw.NATIVE, read:false};
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for(const id of Object.keys(choices)) {
      if(typeof saved?.[id] === 'boolean') choices[id] = saved[id];
    }
  } catch {}
  const shelf = document.createElement('aside');
  shelf.className = 'floating-tools';
  shelf.setAttribute('aria-label','Floating tools');
  document.body.append(shelf);
  const tools = {};
  choices.goal = false; // daily goals removed
  function button(id, text, title, action) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'floating-action glass';
    el.textContent = text;
    el.title = title;
    el.addEventListener('mousedown', event => event.preventDefault());
    el.addEventListener('click', action);
    shelf.append(el);
    tools[id] = el;
  }
  button('note','Margin note','Add a note to the current line',() => mw.room.noteForCurrent());
  button('proof','Page proof','Open the paginated screenplay',() => mw.pagination.openView());
  button('read','Table read','Start or stop reading from the current line',() => mw.insights.read());
  function apply() {
    shelf.hidden = !choices.visible;
    for(const [id, el] of Object.entries(tools)) el.hidden = !choices[id];
    if(!choices.goal || !choices.visible) document.querySelector('.room-gp')?.classList.remove('open');
    window.dispatchEvent(new CustomEvent('floatingvisibility',{detail:choices.visible}));
    if(mw.NATIVE) window.webkit.messageHandlers.mw.postMessage({type:'floatingState', choices:{...choices}});
  }
  function toggle(id) {
    if(!Object.hasOwn(choices,id)) return;
    choices[id] = !choices[id];
    try { localStorage.setItem(key, JSON.stringify(choices)); } catch {}
    apply();
  }
  if(mw.NATIVE) shelf.addEventListener('contextmenu', event => {
    event.preventDefault();
    window.webkit.messageHandlers.mw.postMessage({type:'floatingMenu'});
  });
  mw.floatingTools = {toggle,get visible(){return choices.visible;},get:id=>!!choices[id]&&choices.visible,
    set(id,on){ if(on && !choices.visible){ choices.visible=true; } choices[id]=!!on; try { localStorage.setItem(key, JSON.stringify(choices)); } catch {} apply(); }};
  for(const [id, label] of Object.entries({visible:'all floating tools',note:'floating margin note',proof:'floating page proof',read:'floating table read'})) {
    mw.addCommand('Show / hide '+label, () => toggle(id), '', 'View');
  }
  apply();
})();
