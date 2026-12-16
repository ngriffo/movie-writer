// Exercise picture formatting through the editor and the page-proof output.
const mw=window.MW;
const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iwUAAAAAASUVORK5CYII=';
const dimensions={src,width:100,height:50};
mw.newScript('Picture formatting',[
  {t:'action',x:'Caption'},
  {t:'action',x:'',m:{picture:{...dimensions}}},
  {t:'action',x:'',m:{picture:{...dimensions},align:'right'}},
  {t:'action',x:'',m:{picture:{...dimensions},align:'left'}}
]);
function verify(expected){
  mw.pagination.buildPrint();
  const images=[...document.querySelectorAll('#paginationPrint .pagination-sheet img')];
  if(images.length!==expected.length)throw Error('Missing illustration');
  images.forEach((img,i)=>{
    const [x,w]=expected[i];
    if(Math.abs(parseFloat(img.parentElement.style.left)-x)>.01 || Math.abs(parseFloat(img.style.width)-w)>.01)throw Error('Wrong print geometry');
    const b=mw.ed.querySelectorAll('.picture-block')[i];
    if(Math.abs(parseFloat(b.style.getPropertyValue('--picture-indent'))-(x-108))>.01)throw Error('Wrong editor geometry');
  });
  mw.pagination.removePrint();
}
const original=[[274,100],[440,100],[108,100]];
verify(original);
function format(){mw.ed.querySelector('img').click();return document.querySelector('#pictureFormat');}
const panel=format();panel.querySelector('select').value='left';panel.querySelector('input').value='150';panel.querySelector('[data-apply]').click();
verify([[108,150],original[1],original[2]]);
const id=mw.state.id;mw.newScript();mw.openScript(id);
verify([[108,150],original[1],original[2]]);
format().querySelector('[data-reset]').click();panel.querySelector('[data-apply]').click();verify(original);
return 'Default centered, explicit left/right, click format, 150% scale, reopen and reset verified';
