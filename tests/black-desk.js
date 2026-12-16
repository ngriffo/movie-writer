MW.newScript('Contrast check',[{t:'scene',x:'INT. ROOM - DAY'},{t:'action',x:'An empty room.'}]);
MW.chooseAppearance('mixed');
MW.refreshNow();
const probe=document.createElement('style');
probe.textContent='*{transition:none!important}';
document.head.append(probe);
const css=s=>getComputedStyle(document.querySelector(s));
const rgb=s=>s.match(/[\d.]+/g).map(Number);
const luminance=arr=>arr.slice(0,3).reduce((v,c,i)=>v+[.2126,.7152,.0722][i]*((c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4),0);
let minimum=100;
for(const frosted of [false,true]){
  MW.setOpt('frosted',frosted);
  for(const [panel,label,size] of [['.top','.top .ico',0],['.rail','.tabs button:not(.on)',13],['.rail','.scene-item .meta',11],['.dock','.chip:not(.on)',13],['.floating-action','.floating-action',13]]){
    const [r,g,b,a=1]=rgb(css(panel).backgroundColor),fg=luminance(rgb(css(label).color));
    const bg=luminance([r,g,b].map(c=>c*a+255*(1-a)));
    const contrast=(fg+.05)/(bg+.05);minimum=Math.min(minimum,contrast);
    if(contrast<7||parseFloat(css(label).fontSize)<size)throw Error(label+' '+contrast+' '+css(label).fontSize);
  }
}
return 'Minimum tested contrast '+minimum.toFixed(1)+':1 on white under both glass materials; button and metadata size checks passed.';
