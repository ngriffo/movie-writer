(() => {
  const mw = window.MW;
  if (!mw) return;
  if (mw.NATIVE) { // the Mac has its own menus: this strip holds the window's three buttons
    const strip = document.createElement('div'); strip.className = 'browser-menubar'; document.body.append(strip); return;
  }
  const bar = document.createElement('nav');
  bar.className = 'browser-menubar';
  bar.setAttribute('aria-label','Application menus');
  const menu = document.createElement('div');
  menu.className = 'browser-menu-popup';
  menu.setAttribute('role','menu');
  menu.hidden = true;
  document.body.append(bar,menu);
  let active, selection, titleContext;
  const act = (label, key) => [label, () => mw.ACTIONS[key]()];
  const command = label => [label, () => mw.runCommand(label)];
  const group = name => mw.commandList().filter(c=>c.group.toLowerCase()===name).map(c=>command(c.label));
  mw.addCommand('Import Folder…',()=>{
    const input=document.createElement('input');
    input.type='file';input.webkitdirectory=true;input.multiple=true;
    input.onchange=()=>{
      const files=Array.from(input.files).filter(f=>/\.(moviewriter|fountain|fdxt?|fadein|osf|highland|pdf|celtx|trelby|docx|rtf|spmd|md|txt)$/i.test(f.name));
      if(files.length)mw.importFiles(files);else mw.toast('No supported script files in this folder.');
    };
    input.click();
  },'','File');
  // already in another menu under its own name
  const VIEW_ELSEWHERE = new Set(['Insights dashboard','Board','Board: Index cards','Workspace settings','Scene numbers','Keyboard shortcuts']);
  const TOOL_GROUPS = new Set(['production','writers’ room',"writers' room",'tools','collaboration','scenes','navigation']);
  const TOOLS_ELSEWHERE = new Set(['Find','Find & replace','Print Revised Pages…']);
  const menus = {
    File: () => [act('New Script','new'),act('Open…  ⌘O','import'),act('Scripts…','library'),command('Import Folder…'),...(mw.together?[['Write Together…',()=>mw.together.open()]]:[]),
      ['Save  ⌘S',()=>mw.saveWithSnapshot()],...(mw.folderSave&&mw.folderSave.supported?[[mw.folderSave.linked?'Folder: '+mw.folderSave.folder:'Connect Folder…',()=>mw.folderSave.connect()]]:[]),act('Save as Final Draft (.fdx)…','exportFdx'),act('Export PDF…','exportPdf'),
      ['Save Movie Writer Project…',()=>mw.saveProject(true)],act('Back Up All Scripts…','backupAll'),act('Restore from Backup…','restoreBackup'),act('Export Fountain…','exportFountain'),
      command('Use Original PDF Page Breaks…'),command('Compare with Original PDF…'),['Print in color',()=>mw.setOpt('printColors',!mw.state.opts.printColors),!!mw.state.opts.printColors],act('Print…  ⌘P','print'),
      /* revisions menu item (features/revisions.js) */ command('Print Revised Pages…')],
    Edit: () => [['Undo',()=>titleContext?mw.coverDesigner.undoTitle():mw.doUndo()],['Redo',()=>titleContext?mw.coverDesigner.undoTitle(true):mw.doRedo()],['Select All Script Text',()=>{
      const range=document.createRange();range.selectNodeContents(mw.ed);const s=getSelection();s.removeAllRanges();s.addRange(range);
    }],command('Find & replace')],
    Format: () => [act('Title Page…','titlepage'),...[
      ['Bold scene headings','plainHeadings',true],['Underline scene headings','underlineHeadings',false],['Scene numbers','numbers',false]
    ].map(([name,key,invert])=>[name,()=>mw.setOpt(key,!mw.state.opts[key]),Boolean(mw.state.opts[key])!==invert]),command('Insert picture…'),command('Format picture…'),...group('format')],
    Script: () => group('elements').map(([label,fn])=>[label.replace(/^Element: /,''),fn]),
    View: () => [['Insights',()=>mw.insights.open()],['Scene Board',()=>mw.board.open('cards')],
      ...[['Color scene headings by time of day','sceneColors'],['Color character names','characterColors']].map(([name,key])=>[name,()=>mw.setOpt(key,!mw.state.opts[key]),!!mw.state.opts[key]]),
      ['Workspace Settings…',()=>mw.workspaceSettings.open()],act('Search Commands…','palette'),
      ['Separate Writing Pages',()=>mw.writingPages.choose(!mw.state.opts.writingPages),!!mw.state.opts.writingPages],...group('view').filter(([l])=>!VIEW_ELSEWHERE.has(l))],
    /* Tools holds only what has no other menu; Search (⌘K) still finds every command */
    Tools: () => mw.commandList().filter(c=>TOOL_GROUPS.has(c.group.toLowerCase())&&!TOOLS_ELSEWHERE.has(c.label)).map(c=>command(c.label)),
    Help: () => [['Movie Writer Help',()=>document.getElementById('browser-help').click()],['Keyboard Shortcuts',()=>mw.help.open('keys')],['Send Feedback…',()=>{const ua=navigator.userAgent,br=/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Browser',os=/Mac/.test(ua)?'Mac':/Win/.test(ua)?'Windows':/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':'Other';const body='What happened, or what would make Movie Writer better?\n\n\n\n---\n'+br+' on '+os+' · '+(mw.pages||'?')+' pages · Movie Writer web';location.href='mailto:nicholasgriffo@icloud.com?subject='+encodeURIComponent('Movie Writer feedback')+'&body='+encodeURIComponent(body);}],act('Keyboard Shortcuts','keys')]
  };
  // Movie Maker shows only the menus that apply there
  const maker = {
    File: () => [act('Open…  ⌘O','import'),act('Scripts…','library'),['Save  ⌘S',()=>mw.saveWithSnapshot()],[mw.maker.pdfName+' PDF…  ⌘P',()=>mw.maker.makePdf()],['Save Movie Writer Project…',()=>mw.saveProject(true)],act('Back Up All Scripts…','backupAll')],
    Edit: () => [['Undo',()=>mw.doUndo()],['Redo',()=>mw.doRedo()]],
    View: () => [['Movie Writer',()=>mw.maker.leave()],['Movie Actor',()=>mw.actor.enter()],['Breakdown',()=>mw.maker.show('breakdown'),mw.maker.side==='breakdown'],['Schedule',()=>mw.maker.show('schedule'),mw.maker.side==='schedule'],['Shots',()=>mw.maker.show('shots'),mw.maker.side==='shots'],['Call Sheets',()=>mw.maker.show('sheets'),mw.maker.side==='sheets'],['Workspace Settings…',()=>mw.workspaceSettings.open()],act('Search Commands…','palette')],
    Help: menus.Help
  };
  const actor = {
    File: () => [act('Open…  ⌘O','import'),act('Scripts…','library'),['Save Sides PDF…  ⌘P',()=>mw.actor.pdf()]],
    View: () => [['Movie Writer',()=>mw.actor.leave()],['Movie Maker',()=>mw.maker.enter()],...[['Lines','lines'],['Table Read','read'],['Sides','sides']].map(([n,k])=>[n,()=>mw.actor.show(k),mw.actor.tab===k]),['Workspace Settings…',()=>mw.workspaceSettings.open()],act('Search Commands…','palette')],
    Help: menus.Help
  };
  const writerView = menus.View;
  menus.View = () => [...writerView().filter(([l])=>!['Movie Maker','Movie Actor'].includes(l)),...(mw.maker?[['Movie Maker',()=>mw.maker.enter()]]:[]),...(mw.actor?[['Movie Actor',()=>mw.actor.enter()]]:[])];
  const listFor = name => (mw.actor?.on && actor[name] || mw.maker?.on && maker[name] || menus[name])();
  const step = (button, dir) => { const all=[...bar.children].filter(b=>b.offsetWidth); return all[(all.indexOf(button)+dir+all.length)%all.length]; };
  // rows whose name differs from the command they run
  const keys={'Undo':'⌘Z','Redo':'⌘⇧Z','Insights':'⌘⇧I','Scene Board':'⌘⇧B','Search Commands…':'⌘K','Keyboard Shortcuts':'⌘/'};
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
    for(const [label,run,checked] of listFor(button.textContent)){
      const row=document.createElement('button');
      row.type='button';
      const typed=label.match(/\s+(⌘\S+)$/), known=keys[label] || commandKeys.get(label) || commandKeys.get('Element: '+label);
      const shortcut=typed || (known && [0,known]);
      const name=document.createElement('span');
      name.textContent=typed?label.slice(0,typed.index):label;
      row.append(name);
      if(shortcut){
        const key=document.createElement('kbd');
        key.textContent=shortcut[1];row.append(key);
      }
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
  for(const name of Object.keys(menus)){
    const button=document.createElement('button');
    button.type='button';button.textContent=name;button.dataset.name=name;if(!maker[name])button.dataset.writing='';button.setAttribute('aria-haspopup','menu');
    button.setAttribute('aria-expanded','false');
    button.onpointerdown=()=>{
      titleContext=Boolean(document.activeElement.closest('.title-flow,#title-inspector'));
      const s=getSelection();selection=s?.rangeCount && mw.ed.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
    };
    button.onclick=()=>active===button ? close(true) : open(button);
    button.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();open(button);}};
    bar.append(button);
  }
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target)&&!menu.contains(e.target))close();});
  menu.onkeydown=e=>{
    const row=document.activeElement;
    if(e.key==='Escape'){e.preventDefault();close(true);}
    else if(e.key==='Tab')close(true);
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();(e.key==='ArrowDown' ? row.nextElementSibling || menu.firstChild : row.previousElementSibling || menu.lastChild)?.focus();
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();open(step(active, e.key==='ArrowRight' ? 1 : -1));
    }
  };
  window.addEventListener('resize',()=>close());
})();
