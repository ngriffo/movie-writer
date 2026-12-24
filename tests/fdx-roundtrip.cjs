// Run with node tests/fdx-roundtrip.cjs. No personal documents are used.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const importer = require('../moviewriter/features/importer.js');
const core = fs.readFileSync(path.join(__dirname,'../moviewriter/core.js'),'utf8');
const source = core.slice(core.indexOf('const FDX_IN'),core.indexOf('/* ---------- FadeIn'));
const exportFdx = vm.runInNewContext(source+'\ntoFdx', {atob, crypto:require('node:crypto').webcrypto});
const original = [
  {t:'scene',x:'EXT. WHARF - DAWN',m:{sn:'12A',pageBreak:true}},
  {t:'action',x:'Salt & light.',r:[[0,4,'bi']],m:{rev:'Blue',notes:[{text:'Keep & hold.'}]}},
  {t:'character',x:'ADA'}, {t:'dialogue',x:'Wait.'},
  {t:'character',x:'LEE',m:{dual:true}}, {t:'dialogue',x:'Here.'},
  {t:'action',x:''},
  {t:'action',x:'',m:{align:'center',picture:{width:100,height:100,src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bGQAAAAASUVORK5CYII='}}}
];
const lines = [{text:'',alignment:'left'},{text:'Wharf',alignment:'center',bookmark:'Title',fontName:'Impact',pointSize:24},{text:'First draft',alignment:'right',bookmark:'Draft'}];
const anchors=[{index:0,offset:0,label:'1'},{index:1,offset:2,label:'1A',level:1,levelIndex:0},{index:3,offset:0,label:'2'}];
const xml = exportFdx(original,{importedLines:lines},anchors);
const result = importer.parseFdx(xml);
assert.deepEqual(result.blocks.map(b=>[b.t,b.x]),original.map(b=>[b.t,b.x]));
assert.equal(result.blocks[0].m.sn,original[0].m.sn);
assert.equal(result.blocks[0].m.pageBreak,true);
assert.deepEqual(result.blocks[1].r,original[1].r);
assert.equal(result.blocks[1].m.rev,'Blue');
assert.equal(result.blocks[1].m.notes[0].text,'Keep & hold.');
assert.equal(result.blocks[4].m.dual,true);
assert.deepEqual(result.blocks[7].m.picture,original[7].m.picture);
assert.deepEqual(result.extra.pageLocks.pages.map(p=>[result.extra.pageLocks.records.findIndex(r=>r.id===p.id),p.offset,p.label]),anchors.map(a=>[a.index,a.offset,a.label]));
// The importer adds measurements to each title line; check everything we wrote came back.
assert.equal(result.title.importedLines.length,lines.length);
lines.forEach((l,i)=>{for(const k in l)if(k!=='bookmark')assert.equal(result.title.importedLines[i][k],l[k],'title line '+i+' '+k)});
assert.deepEqual(result.title.importedLines.map(l=>l.bookmark),[undefined,'title','date']);
assert.equal(result.title.date,'First draft');
const mixed=importer.parseFdx('<FinalDraft><Content><Paragraph Type="Action"><Text>First </Text><Text RevisionID="1">blue</Text><Text RevisionID="2"> pink</Text></Paragraph></Content><Revisions><Revision ID="1" Name="Blue"/><Revision ID="2" Name="Pink"/></Revisions></FinalDraft>');
const mixedAgain={runs:importer.parseFdx(exportFdx(mixed.blocks,mixed.title)).blocks[0].m.rr};
assert.deepEqual(mixedAgain.runs,[[6,10,'Blue'],[10,15,'Pink']]);
// Revision sets: date in the name, paper color, RevisionID per changed run, sets read back.
const revised=[{t:'action',x:'Old words and new words.',m:{rr:[[0,3,'Blue'],[14,23,'Pink']],rev:'Pink'}}];
const revXml=exportFdx(revised,{},[],new Map(),{sets:[{name:'Blue',date:'2026-12-01',issued:true,pages:['12','30A']},{name:'Pink',date:'2026-12-15'}],current:'Pink',on:true,show:'current'});
assert.match(revXml,/<Revisions ActiveSet="2" Location="7.55" RevisionMode="Yes" RevisionsShown="Active"/);
assert.match(revXml,/ID="1" Mark="\*" Name="Blue Rev. \(12\/01\/26\)" PageColor="#C6C6EDEDFEFE"/);
assert.ok(revXml.includes('<Text RevisionID="1">Old</Text><Text RevisionID="0"> words and </Text><Text RevisionID="2">new words</Text>'));
const revBack=importer.parseFdx(revXml);
assert.deepEqual(revBack.blocks[0].m.rr,[[0,3,'Blue'],[14,23,'Pink']]);
assert.equal(revBack.blocks[0].m.rev,'Pink');
assert.deepEqual(revBack.extra.production.rev.sets.map(s=>[s.name,s.date,s.issued]),[['Blue','2026-12-01',true],['Pink','2026-12-15',false]]);
assert.deepEqual(revBack.extra.production.rev.sets[0].pages,['12','30A']);
assert.equal(revBack.extra.production.rev.current,'Pink');
// Final Draft's own template: 19 sets listed, only used ones kept, names parsed.
const fdTemplate=importer.parseFdx('<FinalDraft><Content><Paragraph Type="Action"><Text RevisionID="0">Plain </Text><Text RevisionID="11">changed</Text></Paragraph></Content><Revisions ActiveSet="11" RevisionMode="No"><Revision ID="1" Name="Blue Rev. (mm/dd/yy)"/><Revision ID="11" Name="2nd Blue Rev. (12/15/26)"/></Revisions></FinalDraft>');
assert.deepEqual(fdTemplate.blocks[0].m.rr,[[6,13,'Double Blue']]);
assert.deepEqual(fdTemplate.extra.production.rev.sets,[{name:'Double Blue',date:'2026-12-15',issued:false}]);
const pic=original[7].m.picture;
const pair=[0,1].map(()=>({t:'action',x:'',m:{picture:{...pic,scale:.75,justify:'right'}}}));
const placements=new Map([[0,{width:75,height:75,x:380,first:0}],[1,{width:75,height:75,x:465,first:0}]]);
const illustratedCover={importedLines:[{text:'',alignment:'right',picture:{...pic,scale:.75}}]};
const paired=exportFdx(pair,illustratedCover,[],placements);
assert.equal((paired.match(/<Picture /g) || []).length,3);
const tag=paired.match(/<Content>\s*(<Paragraph [^>]*>)/)[1];
for(const at of ['Type="Action"','LeftIndent="1.50"','RightIndent="7.50"','Alignment="Right"'])assert.ok(tag.includes(at),at);
const imported=importer.parseFdx(paired);
assert.equal(imported.blocks[1].m.picture.pairId,imported.blocks[0].m.picture.pairId);
assert.equal(imported.blocks[1].m.picture.pairOffset,85/.75);
for(const b of imported.blocks){assert.equal(b.m.align,'right');assert.equal(b.m.picture.scale,.75);assert.equal(b.m.picture.src,pic.src);}
assert.equal(imported.title.importedLines[0].picture.scale,.75);
assert.equal(imported.title.importedLines[0].picture.src,pic.src);
if(process.argv[2]) fs.writeFileSync(process.argv[2],xml);
console.log('FDX round trip passed.');
