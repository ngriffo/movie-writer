// Typewriter Mode: hidden (Search only), silent, slides the page, never changes how writing works.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>errs.push(e.message));
await W(800);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(1200);
const b=document.body,$=s=>document.querySelector(s),ed=MW.ed,main=$('#main'),ext=$('#deskExtent');let sounds=0;
for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class{constructor(){sounds++;throw Error('sound')}};
if(!MW.NATIVE){document.documentElement.requestFullscreen=()=>Promise.resolve();document.exitFullscreen=()=>Promise.resolve();}
const key=(k,o={})=>ed.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...o})),type=async(s,ms=25)=>{for(const c of s){document.execCommand('insertText',false,c);await W(ms)}};
const cx=()=>{const s=getSelection(),r=s.getRangeAt(0).getBoundingClientRect();return r.height?r.left:null},txt=()=>MW.curBlock().textContent,there=async()=>{for(let i=0;i<20&&!(Math.abs(cx()-innerWidth*.635)<4);i++)await W(50)},slide=()=>new DOMMatrix(getComputedStyle(ext).transform).m41;
ok('not in any menu, button or setting',![...document.querySelectorAll('button,label,[role=menuitem],[role=menuitemcheckbox]')].some(x=>/typewriter mode|typewriter sound/i.test(x.textContent+(x.title||''))));
const before=MW.toFountain(MW.serialize(),MW.state.title),zoom=ext.offsetWidth,act=MW.blocks().filter(x=>x.dataset.t==='action')[4];
MW.setCaret(act,act.textContent.length);MW.runCommand('Typewriter Mode');await W(1600);
ok('it opens Focus',b.matches('.typewriter.focus'));ok('starts at rest in the middle',Math.abs(slide())<1,slide());
ok('page fills the screen',ext.offsetWidth>innerWidth*.8,[ext.offsetWidth,innerWidth]);ok('writer is typing in the page',document.activeElement===ed);
ok('opening changes no words',MW.toFountain(MW.serialize(),MW.state.title)===before);
key('Enter');await type('The door opens. ');await there();const a=cx();await type('Nobody');await there();const c=cx();
ok('the typing spot stays put',a!==null&&Math.abs(a-c)<3&&Math.abs(c-innerWidth*.635)<4,[a,c,innerWidth*.635]);
ok('words went in',txt()==='The door opens. Nobody',txt());ok('the page has moved',Math.abs(slide())>5,slide());
const y=()=>getSelection().getRangeAt(0).getBoundingClientRect().top-main.getBoundingClientRect().top;ok('line stays near the middle',y()>innerHeight*.3&&y()<innerHeight*.65,[y(),innerHeight]);
await type(' moves and the long quiet hallway goes on and on past every closed room.',12);await there();
ok('still on the spot after the line wraps',Math.abs(cx()-innerWidth*.635)<4,[cx(),innerWidth*.635]);
document.execCommand('delete');await there();ok('deleting works',txt().endsWith('room'),txt());ok('and follows',Math.abs(cx()-innerWidth*.635)<4,cx());
key('Enter');key('Tab');await W(500);ok('Tab changes the element',MW.curBlock().dataset.t==='character',MW.curBlock().dataset.t);
await type('HOLMES');key('Enter');await type('Quiet.');await W(200);ok('name, then dialogue',MW.curBlock().dataset.t==='dialogue'&&txt()==='Quiet.',[MW.curBlock().dataset.t,txt()]);
await W(2600);ok('comes back to the middle when you stop',Math.abs(slide())<1&&b.classList.contains('tw-rest'),slide());
key('z',{metaKey:true});await W(300);ok('undo works',txt()!=='Quiet.'||MW.curBlock().dataset.t!=='dialogue',txt());
ok('silent',!sounds,sounds);const g=getComputedStyle($('#tw .guide')),h=getComputedStyle($('#tw .bar'),'::before'),k=getComputedStyle($('#tw .bar'),'::after');ok('one solid color, no shine',[g,h,k].every(x=>x.backgroundImage==='none'&&x.backgroundColor===getComputedStyle(ed).color),[g.backgroundColor,h.backgroundColor,getComputedStyle(ed).color]);
ok('nothing of it in the script',!ed.querySelector('#tw,[style*=transform],[class*=tw-]')&&!/tw-|typewriter mode/i.test(MW.toFountain(MW.serialize(),MW.state.title)));
await type('xy');document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await W(1500);
if(MW.state.opts.focus){document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await W(1500)}
ok('Esc ends it',!b.matches('.typewriter,.focus,.tw-rest,.tw-turn'),b.className);ok('desk zoom is back',Math.abs(ext.offsetWidth-zoom)<1&&!ext.style.transform,[zoom,ext.offsetWidth,ext.style.transform]);
MW.setOpt('focus',true);await W(1200);ok('plain Focus is not the typewriter',!b.classList.contains('typewriter')&&getComputedStyle($('#tw')).display==='none');
document.execCommand('insertText',false,'q');await W(100);ok('plain Focus does not slide',slide()===0,slide());MW.setOpt('focus',false);await W(1200);
ok('no errors',!errs.filter(e=>!/ResizeObserver/.test(e)).length,errs);
return R.join('\n');
