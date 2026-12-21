(()=>{
const $=s=>document.querySelector(s),icon=paths=>'<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
const btn=(name,svg)=>{const b=document.createElement('button');b.title=name;b.setAttribute('aria-label',name);b.className='ic';b.innerHTML=icon(svg);return b};
if(MW.NATIVE)return;
const side=btn('Hide navigator','<path d="m14 6-6 6 6 6"/>');side.id='collapse-nav';document.body.append(side);
side.onclick=()=>{let a=MW.workspace.state(),hide=!a.hidden.rail;MW.workspace.set({hidden:{...a.hidden,rail:hide}});side.classList.toggle('closed',hide);side.title=hide?'Show navigator':'Hide navigator';side.setAttribute('aria-label',side.title)};
const doc=btn('Document menu','<path d="m6 9 6 6 6-6"/>');doc.id='doc-menu';$('#docName').after(doc)
const menu=document.createElement('div');menu.id='doc-actions';menu.popover='auto';document.body.append(menu);doc.popoverTargetElement=menu;
for(let [key,label] of Object.entries({library:'Scripts…',import:'Open…',glass:'Switch glass style',save:'Save',print:'Print / PDF',help:'Help'})){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{menu.hidePopover();$(key==='help'?'.browser-help':'.tools [data-act='+key+']').click()};menu.append(b)}
const field=$('#docName'),film=document.createElement('button');
film.id='film-name';
film.popoverTargetElement=menu;
field.before(film);
function syncTitle(){
  const name=field.value || 'Untitled';
  film.textContent=/^[A-Z]{5,}$/.test(name)?name[0]+name.slice(1).toLowerCase():name;
  film.title=name;
}
syncTitle();
MW.on('load',syncTitle);
field.addEventListener('input',syncTitle);
const rename=document.createElement('button');
rename.textContent='Rename…';
rename.onclick=()=>{
  menu.hidePopover();
  field.classList.add('renaming');
  film.hidden=true;
  field.focus();
  field.select();
};
menu.prepend(rename);
field.addEventListener('blur',()=>{
  field.classList.remove('renaming');
  film.hidden=false;
  syncTitle();
});
menu.onbeforetoggle=()=>{menu.style.left=film.getBoundingClientRect().left+'px'};
for(const [value,label] of [['false','Continuous'],['true','Pages']]){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>{menu.hidePopover();$('.writing-view [data-pages="'+value+'"]').click()};menu.append(b)
}
const corner=document.createElement('div');corner.id='position';document.body.append(corner);
const wide=matchMedia('(min-width:601px)'), top=$('.top'), readout=$('.readout'), zoom=$('#deskZoom');
const search=$('#all-tools'),settings=$('#workspace-button');
const original=[search.innerHTML,settings.innerHTML];
const chips=[...document.querySelectorAll('.chip .l')],short=chips.map(el=>el.textContent);
function layout(){
 const footer=wide.matches&&!document.body.classList.contains('workspace-arranging');
 if(footer!==document.body.classList.contains('writing-footer')){
   document.body.classList.toggle('writing-footer',footer);
   if(footer)corner.append(readout,zoom);
   else $('#ftType').before(readout,zoom);
   format();
   const labels=footer?['Scene','Action','Character','Parenthetical','Dialogue','Transition','Shot']:short;
   chips.forEach((el,i)=>el.textContent=labels[i]);
 }
 const use=footer&&!top.classList.contains('tb-custom');
 if(use===document.body.classList.contains('writer-layout'))return;
 document.body.classList.toggle('writer-layout',use);
 if(use){icons()}else{search.innerHTML=original[0];settings.innerHTML=original[1];menu.hidePopover()}
 format();
}
wide.addEventListener('change',layout);
new MutationObserver(layout).observe(top,{attributes:true,attributeFilter:['class']});
window.addEventListener('workspacechange',()=>{layout();side.classList.toggle('closed',$('.rail').classList.contains('workspace-hidden'))});
function format(){
for(let el of document.querySelectorAll('.scene-item')){
let h=el.querySelector('.h'),raw=h.dataset.original||h.textContent,label=raw.replace(/ [-–—] (DAY|NIGHT|DUSK|DAWN|SUNSET|MORNING)$/i,'').toLowerCase().replace(/\b[a-z]/g,(m,i,s)=>s[i-1]==="'"?m:m.toUpperCase()).replace(/\bSri\b/g,'SRI');
h.dataset.original=raw;if(!document.body.classList.contains('writing-footer'))label=raw; if(h.textContent!==label)h.textContent=label;
if(el.querySelector('.tag'))el.querySelector('.tag').dataset.time=el.dataset.tod?'  ·  '+el.dataset.tod:'';
}
}
new MutationObserver(format).observe($('#scenesPanel'),{childList:true});format();
const stat=document.createElement('span');stat.id='summary-line';$('.stats').append(stat);
function counts(){stat.textContent=$('#stPages').textContent+' pp   ·   '+$('#stRun').textContent+'   ·   '+$('#stScenes').textContent+' sc   ·   '+(Number($('#stWords').textContent.replace(/,/g,''))/1000).toFixed(1)+'k words'}
for(let b of document.querySelectorAll('.stats b'))new MutationObserver(counts).observe(b,{childList:true});counts();
function icons(){
const icon=path=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
document.querySelector('#all-tools').innerHTML=icon('<circle cx="10.4" cy="10.4" r="6.8"/><path d="m15.6 15.6 5 5"/>')+'<kbd>⌘K</kbd>';
document.querySelector('#workspace-button').innerHTML=icon('<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>');
}
layout();
})();
