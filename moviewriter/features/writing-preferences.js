(() => {
  const m=window.MW, panel=document.querySelector('#workspace-settings');
  if(!panel) return;
  const group=document.createElement('fieldset'),legend=document.createElement('legend');
  legend.textContent='Typing';group.append(legend);
  const controls=new Map();
  function option(key,name,enabledByDefault){
    const label=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';box.id='ws-'+key;
    label.append(box,document.createTextNode(name));group.append(label);
    controls.set(key,{box,enabledByDefault});
    box.addEventListener('change',()=>m.setOpt(key,box.checked));
  }
  option('typewriter','Center the typing line',false);
  option('suggestCharacters','Suggest character names',true);
  option('suggestScenes','Suggest scene headings',true);
  option('suggestSpeaker','Suggest the next speaker',false);
  const before=panel.querySelector('.ws-controls') || panel.querySelector('footer');
  panel.insertBefore(group,before);
  function sync(){
    for(const [key,{box,enabledByDefault}] of controls){
      box.checked=m.state.opts[key] ?? enabledByDefault;
    }
    const speaker=controls.get('suggestSpeaker').box;
    speaker.disabled=!controls.get('suggestCharacters').box.checked;
    speaker.title=speaker.disabled ? 'Enable character suggestions to use this option' : 'Suggest the previous conversation partner when you start an empty character cue';
  }
  m.on('opts',sync);m.on('ready',sync);sync();
})();
