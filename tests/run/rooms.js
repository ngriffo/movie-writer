// The sample has something in every room, and what people do in it stays done.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>errs.push(e.message));
await W(800);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(900);
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],id=MW.state.id,doc=()=>MW.lib()[id],heads=()=>MW.blocks().filter(b=>MW.isSceneHeading(b)),phone=document.body.classList.contains('phone');
MW.board.open('beats');await W(900);
const B=$$('.board-beat'),tops=B.map(b=>getComputedStyle(b.querySelector('.board-beat-grip'),'::before').backgroundColor);
ok('Beats has six beats',B.length===6&&B.every(b=>b.querySelector('.board-beat-text').textContent.length>20),B.length);
ok('each in its own color',new Set(tops).size===6,tops);
const sw=[...B[0].querySelectorAll('.board-sw')],seen=sw.map(b=>{b.click();return getComputedStyle(B[0].querySelector('.board-beat-grip'),'::before').backgroundColor});
ok('all seven colors can be picked',sw.length===7&&new Set(seen).size===7,seen);
MW.board.close();await W(300);
const day=heads().map((b,i)=>[i+1,MW.getMeta(b)]).filter(x=>x[1].shoot),date=day[0]?.[1].shoot.date,ahead=(new Date(date+'T12:00')-Date.now())/864e5;
ok('one day, four scenes',day.map(x=>x[0]).join()==='1,3,4,26',day);ok('a Monday, one to two weeks ahead',new Date(date+'T12:00').getDay()===1&&ahead>6&&ahead<15,[date,ahead]);
if(!phone){
 const room=async s=>{$('[data-side='+s+']').click();await W(600);return $('#movieMaker, .movie-maker')?.innerText||document.body.innerText};
 MW.maker.enter();await W(500);
 let t=await room('schedule');ok('Schedule shows the day',/Day 1/.test(t)&&/Call 7:00/.test(t)&&/Wrap 5:15 PM/.test(t)&&/Lunch/.test(t),t.slice(0,400));
 t=await room('shots');ok('Shots lists five',/5 shots/.test(t)&&/silver band/.test(t)&&/1D/.test(t),t.slice(0,400));
 t=await room('sheets');ok('Call Sheets has one filled in',/Crew call/i.test(t)&&/7:00 AM/.test(t)&&/12:00 PM/.test(t),t.slice(0,400));
 MW.maker.leave?.();await W(500);
}
const away=()=>{const [o]=MW.addToLibrary([{name:'Other',blocks:[{t:'scene',x:'INT. ROOM - DAY'}]}]);MW.openScript(o);return o};
MW.state.extra.board.beats.length=0;heads().forEach(b=>MW.setMeta(b,{shoot:null,shots:null}));MW.saveNow();
const o=away();ok('other scripts get nothing',!MW.state.extra.board?.beats?.length&&!MW.getMeta(heads()[0]).shoot,MW.state.extra);
MW.showSample();await W(700);ok('cleared rooms stay cleared',MW.state.id===id&&!MW.state.extra.board.beats.length&&!heads().some(b=>MW.getMeta(b).shoot||MW.getMeta(b).shots),[MW.state.id===id,MW.state.extra.board]);
away();delete doc().roomsFilled;MW.openScript(id);await W(400);ok('a copy from before gets them once',MW.state.extra.board.beats.length===6&&!!MW.getMeta(heads()[0]).shots,MW.state.extra.board);
away();delete doc().roomsFilled;doc().extra.board.beats=[{id:'mine',x:0,y:0,text:'Mine',color:'red'}];MW.openScript(id);await W(400);ok('never over what someone wrote',MW.state.extra.board.beats.length===1,MW.state.extra.board);
ok('no errors',!errs.filter(e=>!/ResizeObserver/.test(e)).length,errs);
return R.join('\n');
