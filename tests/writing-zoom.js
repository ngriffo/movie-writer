const m=window.MW, main=document.querySelector('#main'), desk=document.querySelector('#desk'), paper=document.querySelector('#scriptSheet');
const selector=document.querySelector('#deskZoom');
m.newScript('Zoom check',Array.from({length:250},(_,i)=>({t:'action',x:'Line '+i+' on the page.'})));
function assert(value,msg){ if(!value)throw Error(msg); }
function near(a,b,msg){assert(Math.abs(a-b)<2,msg+' '+a+' vs '+b);}
const start=m.pagination.layout(m.blocks()).pages.map(p=>p.rows[0].text);
for(const mode of [false,true]){
  m.writingPages.choose(mode);
  m.zoomWritingPage('100');near(paper.getBoundingClientRect().width,816,'Actual size');
  main.scrollTop=2000;
  const y=main.clientHeight*.45;
  const anchor=(y-desk.getBoundingClientRect().top);
  selector.value='150';selector.dispatchEvent(new Event('change'));
  near(paper.getBoundingClientRect().width,1224,'150% width');
  near((y-desk.getBoundingClientRect().top)/1.5,anchor,'Vertical writing anchor moved');
  assert(main.scrollWidth>main.clientWidth,'Missing horizontal pan');
  main.scrollLeft=300;assert(main.scrollLeft>0,'Horizontal scroll did not work');
  assert(localStorage.getItem('moviewriter.writingZoom')==='150','Percentage did not persist');
  m.zoomWritingPage('fit');
  const css=getComputedStyle(main);
  near(paper.getBoundingClientRect().width,main.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),'Fit to width');
  assert(start.every((text,i)=>m.pagination.layout(m.blocks()).pages[i]?.rows[0].text===text),'Printed breaks shifted');
}
m.zoomWritingPage('100');
document.dispatchEvent(new KeyboardEvent('keydown',{key:'+',metaKey:true,bubbles:true,cancelable:true}));
assert(selector.value==='125','Command-plus');
document.dispatchEvent(new KeyboardEvent('keydown',{key:'-',metaKey:true,bubbles:true,cancelable:true}));
assert(selector.value==='100','Command-minus');
m.pagination.openView();m.zoomWritingPage('150');
assert(document.querySelector('.pagination-range').value==='150' && selector.value==='100','Page proof zoom should be independent');
m.pagination.closeView();
return 'Verified 100%, 150%, fit, pan, zoom anchor, saved preference, shortcuts, independent proof zoom, and stable pagination in both writing views';
