// Focus is the whole screen, and every way out of full screen leaves Focus.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>errs.push(e.message));
await W(800);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(1000);
const mac=MW.NATIVE,b=document.body,$=s=>document.querySelector(s);let calls=[],el=null;
if(!mac){ // the test page may not take the screen: play the browser's part
 document.documentElement.requestFullscreen=()=>{calls.push(1);el=document.documentElement;document.dispatchEvent(new Event('fullscreenchange'));return Promise.resolve()};
 document.exitFullscreen=()=>{calls.push(0);el=null;document.dispatchEvent(new Event('fullscreenchange'));return Promise.resolve()};
 Object.defineProperty(document,'fullscreenElement',{get:()=>el});}
const full=()=>mac?b.classList.contains('fullscreen'):!!el,at=(n,f,s)=>ok(n,!!MW.state.opts.focus===f&&full()===s,[MW.state.opts.focus,full(),calls]);
const esc=t=>(t||MW.ed).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})),green=()=>mac?window.webkit.messageHandlers.mw.postMessage({type:'greenButton'}):(el?document.exitFullscreen():document.documentElement.requestFullscreen());
const was=$('#deskExtent').offsetWidth;MW.ACTIONS.focus();await W(1000);at('Focus fills the screen',true,true);
ok('only the page is left',+getComputedStyle($('.top')).opacity<.01&&+getComputedStyle($('.rail')).opacity<.01&&(mac||+getComputedStyle($('.browser-menubar')).opacity<.01),[getComputedStyle($('.top')).opacity,getComputedStyle($('.rail')).opacity]);
ok('no page edge, desk is paper',getComputedStyle($('.atmos'),'::after').opacity==='1'&&getComputedStyle($('#desk .sheet')).boxShadow==='none',getComputedStyle($('.atmos'),'::after').opacity);
const m=$('#main'),x=$('#deskExtent').getBoundingClientRect(),mr=m.getBoundingClientRect();
ok('the page is the screen, edge to edge',mr.left<=0&&mr.top<=0&&mr.right>=innerWidth&&mr.bottom>=innerHeight&&x.width>=Math.min(innerWidth,816*innerHeight/384)-2,[x.width,innerWidth,mr.top,mr.bottom]);
ok('no scroll bar, no fades',m.offsetWidth===m.clientWidth&&getComputedStyle(m).clipPath==='none',[m.offsetWidth,m.clientWidth,getComputedStyle(m).clipPath]);
esc();await W(1000);at('Esc comes back',false,false);ok('and the desk zoom with it',Math.abs($('#deskExtent').offsetWidth-was)<1,[was,$('#deskExtent').offsetWidth]);
MW.ACTIONS.focus();await W(1000);green();await W(1000);at('leaving full screen leaves Focus',false,false);
if(mac){green();await W(1000);MW.ACTIONS.focus();await W(800);at('Focus in a full screen window',true,true);MW.ACTIONS.focus();await W(1000);at('and that window stays full screen',false,true);green();await W(1000);}
MW.ACTIONS.focus();MW.ACTIONS.focus();await W(2200);at('on and off fast settles',false,false);
MW.ACTIONS.focus();await W(1000);MW.runCommand('Scripts…');await W(300);esc(document.activeElement);await W(500);ok('Esc closes a window first',!$('.modal-bg.open')&&MW.state.opts.focus,MW.state.opts.focus);
MW.workspace.set({seamlessFocus:false});MW.setOpt('focus',false);await W(1000);MW.ACTIONS.focus();await W(800);at('switched off: Focus stays in the window',true,false);esc();await W(800);at('and Esc still comes back',false,false);
MW.workspace.set({seamlessFocus:true});MW.setOpt('focus',true);await W(1000);ok('no errors',!errs.filter(e=>!/ResizeObserver/.test(e)).length,errs);
return R.join('\n');
