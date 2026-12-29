// Makes moviewriter/api/_letters.mjs: Public Sans drawn once, so the server can write on a link's picture without any package.
// Run in a page of the site (it needs /fonts); what it returns is the file.
const f=new FontFace('PS','url(/fonts/PublicSans-VF.ttf)',{weight:'100 900'});await f.load();document.fonts.add(f);
const run=(a,b)=>Array.from({length:b-a+1},(_,i)=>String.fromCharCode(a+i)).join(''),latin=run(32,126)+run(192,382).replace(/[×÷]/g,'')+'‘’“”–—…·&';
const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),out={};
for(const[name,weight,size,set]of[['bold',740,96,latin],['text',430,44,run(32,126)+'·'],['big',780,150,'0123456789: APM']]){
  const font=weight+' '+size+'px PS';await document.fonts.load(font);const G={},bytes=[];
  for(const ch of new Set(set)){x.font=font;const m=x.measureText(ch),l=Math.ceil(m.actualBoundingBoxLeft)+1,w=l+Math.ceil(m.actualBoundingBoxRight)+1,a=Math.ceil(m.actualBoundingBoxAscent)+1,h=a+Math.ceil(m.actualBoundingBoxDescent)+1;
    if(ch===' '||w<3||h<3){G[ch]=[+m.width.toFixed(2)];continue}
    c.width=w;c.height=h;x.font=font;x.fillText(ch,l,a);const d=x.getImageData(0,0,w,h).data;G[ch]=[+m.width.toFixed(2),l,a,w,h,bytes.length];for(let i=3;i<d.length;i+=4)bytes.push(Math.round(d[i]/17)*17)}
  const K={};if(name==='bold'){x.font=font;const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ’';for(const p of A)for(const q of A){const k=x.measureText(p+q).width-G[p][0]-G[q][0];if(Math.abs(k)>.6)K[p+q]=+k.toFixed(1)}}
  const z=new Uint8Array(await new Response(new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());let s='';for(const b of z)s+=String.fromCharCode(b);
  out[name]={size,G,K,z:btoa(s)}}
return '// Made by tests/tools/card-letters.js from Public Sans (fonts/PublicSans-OFL.txt).\nexport default '+JSON.stringify(out)+';\n';
