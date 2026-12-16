(() => {
  const mw = window.MW;
  if (mw.NATIVE) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'browser-help-dialog';
  dialog.setAttribute('aria-labelledby', 'browser-help-title');
  const style = document.createElement('style');
  style.textContent = `
    #browser-help-dialog{background:var(--panel-solid);color:var(--text);font-family:var(--sans);border:1px solid var(--hair2);border-radius:16px;padding:24px;width:min(480px,calc(100vw - 24px));max-height:85vh;overflow:auto;margin:auto}
    #browser-help-dialog::backdrop{background:rgba(0,0,0,.5)}
    #browser-help-dialog header,#browser-help-dialog .actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    #browser-help-dialog header{justify-content:space-between}
    #browser-help-dialog h2{margin:0;font:italic 30px var(--serif)}
    #browser-help-dialog h3{font:600 14px var(--sans);margin:20px 0 8px}
    #browser-help-dialog p{margin:8px 0;font:14px/1.5 var(--sans);color:var(--dim)}
    #browser-help-dialog a{color:inherit}
  `;
  document.head.append(style);
  dialog.innerHTML = `<header><h2 id="browser-help-title">Using Movie Writer</h2>
    <button type="button" class="btn" data-help="close" autofocus>Done</button></header>
    <p>Choose New script and type a scene heading. Press Return on Mac or Enter on Windows to write the action. Use the bottom bar to choose Character or Dialogue.</p>
    <h3>Scripts</h3><div class="actions" data-group="scripts"></div>
    <p>Drafts save automatically in this browser. Clearing site data removes them. Save a project file to keep a backup or move to another computer.</p>
    <h3>Explore the draft</h3><div class="actions" data-group="views"></div>
    <p>Insights measures scenes and dialogue. Double-click a scene heading on the Board to open it. Table Read uses your browser’s voices or follows the text silently.</p>
    <h3>Save and export</h3><div class="actions" data-group="exports"></div>
    <p>Scripts save automatically; ⌘S on Mac or Ctrl+S on Windows confirms it. To send a script, choose File → Save as Final Draft (.fdx) or File → Export PDF.</p>
    <section data-cowrite><h3>Write together</h3><div class="actions" data-group="pair"></div>
    <p>On the same Wi-Fi, choose Invite a writer and send the invitation privately. Your partner chooses Join a writer and sends an answer back. Both of you will have a copy of the project.</p></section>
    <h3>More tools</h3><div class="actions" data-group="tools"></div>
    <p>In Workspace settings, find Panel windows and choose a panel to open it separately. Choose it again to return it to the editor. In Safari on Mac, choose File → Add to Dock for a separate app window. <a href="/watch">Watch the walkthrough</a>.</p>`;
  document.body.append(dialog);
  const actions = new Map([['close', () => {}]]);
  const groups = {
    scripts: [['Library', mw.ACTIONS.library], ['New script', mw.ACTIONS.new], ['Open a file…', mw.ACTIONS.import],
      ['Open PENETRATION', () => {
        mw.showSample();
      }]],
    views: [['Insights', mw.ACTIONS.insights], ['Scene Board', () => mw.board.open('cards')], ['Table Read', () => mw.insights.read()]],
    exports: [['Save project', () => mw.saveProject(true)], ['Fountain', mw.ACTIONS.exportFountain], ['Final Draft', mw.ACTIONS.exportFdx], ['Print / PDF', mw.ACTIONS.print]],
    pair: [['Invite a writer', () => mw.runCommand('Start shared writing session…')], ['Join a writer', () => mw.runCommand('Join shared writing session…')]],
    tools: [['Workspace settings', () => mw.runCommand('Workspace settings')], ['Search commands', mw.ACTIONS.palette], ['Keyboard shortcuts', mw.ACTIONS.keys]]
  };
  if(window.isSecureContext && location.protocol !== 'file:' && 'serviceWorker' in navigator){
    groups.tools.push(['Enable offline writing', async () => {
      mw.toast('Preparing offline writing…');
      let timeout;
      try {
        await navigator.serviceWorker.register('/sw.js');
        await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject) => {
          timeout=setTimeout(() => reject(new Error('timeout')),20000);
        })]);
        mw.toast('Offline writing is ready in this browser.');
      }catch{
        mw.toast('Offline writing could not be enabled. Check your connection and try again.',6000);
      }finally{ clearTimeout(timeout); }
    }]);
  }
  dialog.querySelector('[data-cowrite]').hidden = !mw.coWrite;
  for (const [group, entries] of Object.entries(groups)) {
    const host = dialog.querySelector('[data-group="' + group + '"]');
    for (const [label, action] of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.textContent = label;
      button.dataset.help = label;
      host.append(button);
      actions.set(label, action);
    }
  }
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button[data-help]');
    if (!button) return;
    dialog.close();
    actions.get(button.dataset.help)();
  });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  document.getElementById('browser-help')?.addEventListener('click', () => dialog.showModal());
})();
