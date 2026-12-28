(() => {
  const mw = window.MW;
  if (!mw) return;
  const command = (label, on) => [label, () => mw.runCommand(label), on];
  /* The Tools menu, and what is ticked. The Mac app shows these same rows in its own menu bar. 0 is a line. */
  const tools = () => [command('Add Note…'), command('Show Notes'), 0,
    command('Save Draft…'), command('Compare Drafts…'), command('Scene Takes…'), 0,
    command('Revisions…'), command(mw.commandList().find(c => /^(Start|Pause|Resume) Revision/.test(c.label)).label), command('Next Revision Color'), command('Clear Revision Marks'), 0,
    command(mw.state.extra?.pageLocks ? 'Unlock Pages' : 'Lock Pages'), command(mw.production.numbersLocked ? 'Unlock Scene Numbers' : 'Lock Scene Numbers'), command('Omit Scene'), command('Restore Omitted Scene'), 0,
    command('Tag for Breakdown…'), command('Show Breakdown Tags', mw.production.tagsShown), command('Reports…'), 0,
    command('Go to Page…')];
  const ticks = () => ({sidebar: !mw.workspace.state().hidden.rail, vision: !!mw.vision?.isOpen, contd: !!mw.pagination.contd});
  if (mw.NATIVE) {
    let sent = '', queued = false;
    const send = () => { queued = false; const now = JSON.stringify({type: 'menus', tools: tools().map(r => r ? {label: r[0], on: r[2]} : {}), ticks: ticks()}); if (now !== sent) { sent = now; window.webkit.messageHandlers.mw.postMessage(JSON.parse(now)); } };
    const soon = () => { if (!queued) { queued = true; setTimeout(send); } };
    for (const e of ['ready', 'load', 'refresh', 'revisions', 'opts', 'menus']) mw.on(e, soon);
    window.addEventListener('workspacechange', soon);
    return;
  }
  const bar = document.querySelector('.browser-menubar');
  const menu = document.createElement('div');
  menu.className = 'browser-menu-popup';
  menu.setAttribute('role','menu');
  menu.hidden = true;
  document.body.append(menu);
  let active, selection, titleContext;
  const act = (label, key) => [label, () => mw.ACTIONS[key]()];
  const toggle = (label, key, invert = false) => [label, () => mw.setOpt(key, !mw.state.opts[key]), !!mw.state.opts[key] !== invert];
  mw.addCommand('Import Folder…',()=>{
    const input=document.createElement('input');
    input.type='file';input.webkitdirectory=true;input.multiple=true;
    input.onchange=()=>{
      const files=Array.from(input.files).filter(f=>/\.(moviewriter|fountain|fdxt?|fadein|osf|highland|pdf|celtx|trelby|docx|rtf|spmd|md|txt)$/i.test(f.name));
      if(files.length)mw.importFiles(files);else mw.toast('No supported script files in this folder.');
    };
    input.click();
  },'','File');
  const menus = {
    File: () => [act('New Script','new'), act('Open…','import'), act('Scripts…','library'), command('Import Folder…'), 0,
      ...(mw.together ? [['Write Together…', () => mw.together.open()], 0] : []),
      ['Save', () => mw.saveWithSnapshot()], act('Save as Final Draft…','exportFdx'), act('Save as Fountain…','exportFountain'), ['Save as Project…', () => mw.saveProject(true)],
      ...(mw.folderSave && mw.folderSave.supported ? [[mw.folderSave.linked ? 'Folder: ' + mw.folderSave.folder : 'Connect Folder…', () => mw.folderSave.connect()]] : []), 0,
      act('Print…','print'), act('Export PDF…','exportPdf'), command('Print Revised Pages…'), toggle('Print in Color','printColors'), 0,
      command('Compare with Original PDF…'), command('Use Original PDF Page Breaks…'), 0,
      act('Back Up All Scripts…','backupAll'), act('Restore from Backup…','restoreBackup')],
    Edit: () => [['Undo', () => titleContext ? mw.coverDesigner.undoTitle() : mw.doUndo()], ['Redo', () => titleContext ? mw.coverDesigner.undoTitle(true) : mw.doRedo()], 0,
      ['Select All', () => { const range = document.createRange(); range.selectNodeContents(mw.ed); const s = getSelection(); s.removeAllRanges(); s.addRange(range); }], 0,
      command('Find…'), command('Find & Replace…')],
    Format: () => [act('Title Page…','titlepage'), 0, command('Bold'), command('Italic'), command('Underline'), 0, command('Dual Dialogue'), 0,
      command('Insert Picture…'), command('Format Picture…'), 0,
      toggle('Bold Scene Headings','plainHeadings',true), toggle('Underline Scene Headings','underlineHeadings'), toggle('Scene Numbers','numbers'), command("Automatic (CONT'D)", ticks().contd)],
    Script: () => mw.commandList().filter(c => c.group === 'Elements').map(c => [c.label.replace(/^Element: /,''), () => mw.runCommand(c.label)]),
    View: () => [['Scene Board', () => mw.board.open('cards')], ['Insights', () => mw.insights.open()], command('Vision', ticks().vision), ['Movie Maker', () => mw.maker.enter()], ['Movie Actor', () => mw.actor.enter()], 0,
      command('Focus', !!mw.state.opts.focus), command('Sidebar', ticks().sidebar), ['Separate Pages', () => mw.writingPages.choose(!mw.state.opts.writingPages), !!mw.state.opts.writingPages], command('Page View'), 0,
      toggle('Spotlight Current Line','dim'), toggle('Typewriter Scrolling','typewriter'), toggle('Color Scene Headings','sceneColors'), toggle('Color Character Names','characterColors'), 0,
      command('Zoom In'), command('Zoom Out'), command('Actual Size'), command('Fit to Width'), 0,
      command('Light, Dark or Black Desk'), command('Customize Toolbar…'), command('Workspace Settings…'), act('Search…','palette')],
    Tools: tools,
    Help: () => [['Movie Writer Help',()=>document.getElementById('browser-help').click()],['Keyboard Shortcuts',()=>mw.help.open('keys')],['Send Feedback…',()=>{const ua=navigator.userAgent,br=/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Browser',os=/Mac/.test(ua)?'Mac':/Win/.test(ua)?'Windows':/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':'Other';const body='What happened, or what would make Movie Writer better?\n\n\n\n---\n'+br+' on '+os+' · '+(mw.pages||'?')+' pages · Movie Writer web';location.href='mailto:nicholasgriffo@icloud.com?subject='+encodeURIComponent('Movie Writer feedback')+'&body='+encodeURIComponent(body);}],['Privacy',()=>window.open('https://movie-writer.vercel.app/privacy')]]
  };
  // Movie Maker and Movie Actor show only the menus that apply there
  const settings = () => [0, command('Light, Dark or Black Desk'), command('Workspace Settings…'), act('Search…','palette')];
  const maker = {
    File: () => [act('Open…','import'), act('Scripts…','library'), 0, ['Save', () => mw.saveWithSnapshot()], ['Save as Project…', () => mw.saveProject(true)], 0, [mw.maker.pdfName + ' PDF…', () => mw.maker.makePdf(), undefined, '⌘P'], 0, act('Back Up All Scripts…','backupAll')],
    Edit: () => [['Undo', () => mw.doUndo()], ['Redo', () => mw.doRedo()]],
    View: () => [['Movie Writer', () => mw.maker.leave()], ['Movie Actor', () => mw.actor.enter()], 0, ...[['Breakdown','breakdown'],['Schedule','schedule'],['Shots','shots'],['Call Sheets','sheets']].map(([n, k]) => [n, () => mw.maker.show(k), mw.maker.side === k]), ...settings()],
    Help: menus.Help
  };
  const actor = {
    File: () => [act('Open…','import'), act('Scripts…','library'), 0, ['Save Sides PDF…', () => mw.actor.pdf(), undefined, '⌘P']],
    View: () => [['Movie Writer', () => mw.actor.leave()], ['Movie Maker', () => mw.maker.enter()], 0, ...[['Lines','lines'],['Table Read','read'],['Sides','sides'],['Self Tape','tape']].map(([n, k]) => [n, () => mw.actor.show(k), mw.actor.tab === k]), ...settings()],
    Help: menus.Help
  };
  const listFor = name => (mw.actor?.on && actor[name] || mw.maker?.on && maker[name] || menus[name])();
  const step = (button, dir) => { const all=[...bar.children].filter(b=>b.offsetWidth); return all[(all.indexOf(button)+dir+all.length)%all.length]; };
  // rows whose name differs from the command they run
  const keys={'Undo':'⌘Z','Redo':'⌘⇧Z','Scene Board':'⌘⇧B','Search…':'⌘K'};
  function close(restore=false){
    if (!active) return;
    active.setAttribute('aria-expanded','false');
    if(restore)active.focus();
    active=null;menu.hidden=true;
  }
  function open(button){
    close();
    active=button;
    button.setAttribute('aria-expanded','true');
    menu.setAttribute('aria-label',button.textContent);
    menu.replaceChildren();
    const commandKeys=new Map(mw.commandList().filter(c=>c.kbd).map(c=>[c.label,c.kbd]));
    for(const item of listFor(button.textContent)){
      if(!item){menu.append(document.createElement('hr'));continue;}
      const [label,run,checked,key]=item, shortcut=key || keys[label] || commandKeys.get(label) || commandKeys.get('Element: '+label);
      const row=document.createElement('button');
      row.type='button';
      const name=document.createElement('span');
      name.textContent=label;
      row.append(name);
      if(shortcut){const kbd=document.createElement('kbd');kbd.textContent=shortcut;row.append(kbd);}
      row.setAttribute('role',typeof checked==='boolean'?'menuitemcheckbox':'menuitem');
      if(typeof checked==='boolean')row.setAttribute('aria-checked',String(checked));
      row.onclick=()=>{
        close();
        if(selection && selection.commonAncestorContainer.isConnected){
          mw.ed.focus({preventScroll:true});
          const s=getSelection();s.removeAllRanges();s.addRange(selection);
        }
        run();
      };
      menu.append(row);
    }
    menu.hidden=false;
    menu.scrollTop=0;
    menu.style.left=Math.max(4,Math.min(button.getBoundingClientRect().left,innerWidth-menu.offsetWidth-4))+'px';
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  for(const button of bar.children){
    button.onpointerdown=()=>{
      titleContext=Boolean(document.activeElement.closest('.title-flow,#title-inspector'));
      const s=getSelection();selection=s?.rangeCount && mw.ed.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
    };
    button.onclick=()=>active===button ? close(true) : open(button);
    button.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();open(button);}};
  }
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target)&&!menu.contains(e.target))close();});
  menu.onkeydown=e=>{
    const row=document.activeElement;
    if(e.key==='Escape'){e.preventDefault();close(true);}
    else if(e.key==='Tab')close(true);
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();const all=[...menu.querySelectorAll('button')], n=all.length;
      all[(all.indexOf(row)+(e.key==='ArrowDown'?1:n-1)+n)%n]?.focus();
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();open(step(active, e.key==='ArrowRight' ? 1 : -1));
    }
  };
  window.addEventListener('resize',()=>close());
})();
