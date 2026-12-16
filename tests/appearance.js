const m=window.MW, body=document.body, picker=document.querySelector('#appearanceChoice');
function expect(ok,msg){ if(!ok) throw Error(msg); }
const trigger=picker.parentElement;
expect(trigger.getBoundingClientRect().width<=36 && getComputedStyle(picker).opacity==='0','Icon footprint');
expect(getComputedStyle(document.querySelector('#appearanceHint')).visibility==='hidden','Idle tooltip');
function select(mode){picker.value=mode;picker.dispatchEvent(new Event('change',{bubbles:true}));}
function color(selector,property){return getComputedStyle(document.querySelector(selector))[property];}
for(const mode of ['light','dark','mixed']){
  m.workspace.set({deskColor:'#882233',paperColor:'#239955',inkColor:'#112233',caretColor:'#445566'});
  expect(picker.value==='custom','Custom scheme indication');
  select(mode);
  const ws=m.workspace.state();
  expect(document.querySelector('#appearanceHint').textContent.endsWith(picker.selectedOptions[0].textContent),'Tooltip reflects appearance');
  expect(m.appearanceMode()===mode && picker.value===mode,'Selected preset '+mode);
  expect(body.classList.contains('paper')===(mode==='light'),'Chrome '+mode);
  expect(!body.hasAttribute('data-custom-paper') && !body.hasAttribute('data-custom-desk') && !body.hasAttribute('data-custom-ink'),'Clearing custom paper, desk and ink');
  expect(ws.caretColor==='#445566','Cursor preference lost');
  if(mode==='mixed'){
    expect(color('body','backgroundColor')==='rgb(0, 0, 0)','Black desk');
    expect(color('#scriptSheet','backgroundColor')==='rgb(255, 255, 255)','White paper');
  }
}
m.ACTIONS.theme();expect(picker.value==='light','Cycle mixed to light');
m.ACTIONS.theme();expect(picker.value==='dark','Cycle light to dark');
m.ACTIONS.theme();expect(picker.value==='mixed','Cycle dark to mixed');
expect(JSON.parse(localStorage.getItem('moviewriter.opts')).paper===false,'Chrome preference did not persist');
return 'Three appearance presets, cycling, active native selector, custom settings reset, cursor preservation and black desk/white page verified';
