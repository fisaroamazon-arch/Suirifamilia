/* Ponte por mensagens da página principal. Nenhuma credencial é passada ao motor. */
(function(w){
'use strict';
const bridge=w.SuiriLocal;
const pending=new Map();
let ticket=0,seq=0;
const available=!!bridge?.postMessage;
const sleep=n=>new Promise(r=>setTimeout(r,n));
if(available)bridge.onmessage=event=>{
 try{
  const m=JSON.parse(event.data),p=pending.get(m.id);
  if(!p)return;
  clearTimeout(p.timer);pending.delete(m.id);
  if(m.error)p.fail(Error(m.error));else p.ok(m.value);
 }catch{}
};
function call(op,data={}){
 return new Promise((ok,fail)=>{
  if(!available)return fail(Error('Disponível no aplicativo Android com WebView atualizado.'));
  const id='m'+(++seq);
  const timer=setTimeout(()=>{pending.delete(id);fail(Error('Sem resposta do Android. Reabra o assistente.'));},op==='ocr'?32000:8000);
  pending.set(id,{ok,fail,timer});
  try{bridge.postMessage(JSON.stringify({...data,op,id}));}
  catch{clearTimeout(timer);pending.delete(id);fail(Error('Operação local indisponível.'));}
 });
}
function stop(clear=false){
 ticket++;
 for(const p of pending.values()){clearTimeout(p.timer);p.fail(Error('Operação cancelada.'));}
 pending.clear();
 if(available)call(clear?'clear':'cancel').catch(()=>{});
}
function choose(d,mode,visual,complex){
 if(!d?.engine||d.paused||mode==='off')return '';
 const ok=id=>d.models.some(m=>m.id===id&&m.installed&&m.compatible);
 if(visual)return !d.economic&&ok('vision')?'vision':'';
 if(d.economic)return ok('essential')?'essential':'';
 if(mode!=='auto')return ok(mode)?mode:'';
 return (complex?['advanced','essential']:['essential','advanced']).find(ok)||'';
}
async function job(op,opts,progress){
 const mine=ticket,id=crypto.randomUUID();
 await call(op,{...opts,job:id});
 while(ticket===mine){
  await sleep(op==='download'?650:300);
  if(ticket!==mine)break;
  const d=await call('status');
  if(ticket!==mine)break;
  if(d.busy){progress(d);continue;}
  const data=await call('take',{job:id});
  if(ticket!==mine)break;
  if(!data)throw Error('A operação foi interrompida.');
  const r=JSON.parse(data);
  if(r.error||!r.answer)throw Error(r.error||'O modelo não conseguiu responder.');
  return r;
 }
 throw Error('Operação cancelada.');
}
async function speakOrListen(op,opts,show){
 const mine=ticket;
 await call(op,opts);
 for(let i=0;i<480&&ticket===mine;i++){
  await sleep(250);if(ticket!==mine)break;
  const data=await call('voice');if(!data||ticket!==mine)continue;
  const e=JSON.parse(data);
  if(e.type==='error')throw Error(e.value);
  if(e.type==='ready')show('Ouvindo em português · '+e.value);
  if(e.type==='spoken'||e.type==='transcript')return e.value;
 }
 if(ticket===mine)stop();
 throw Error('Fim da sessão de voz.');
}
async function resize(file){
 if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>15000000)throw Error('Selecione uma foto JPG, PNG ou WebP de até 15 MB.');
 const path=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=path;await im.decode();
  const canvas=document.createElement('canvas'),ratio=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight));
  canvas.width=Math.round(im.naturalWidth*ratio);canvas.height=Math.round(im.naturalHeight*ratio);
  canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.85).split(',')[1];
 }finally{URL.revokeObjectURL(path);}
}
w.MotorSuiri={available,call,choose,job,speakOrListen,resize,stop};
})(window);
