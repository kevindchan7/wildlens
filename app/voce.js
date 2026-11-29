/* Tent Mate — la voce di Taylor.
   Parla (sintesi vocale) e ascolta (riconoscimento vocale).
   App Android: plugin nativi @capacitor-community/text-to-speech e speech-recognition.
   Browser: Web Speech API. Mentre parla, ogni disegno di Taylor muove la bocca. */
(function(){
const P=(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())?Capacitor.Plugins:{};
const LOC={it:'it-IT',en:'en-US',es:'es-ES',fr:'fr-FR'};
const lang=()=>{try{return JSON.parse(localStorage.getItem('ms-lang'))||'it'}catch(e){return'it'}};
const clean=t=>String(t||'').replace(/<[^>]+>/g,' ').replace(/[*_#`>•]/g,' ').replace(/https?:\/\/\S+/g,'').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,'').replace(/\s+/g,' ').trim();
let webVoice=null;
function pickVoice(){if(!('speechSynthesis'in window))return null;const l=LOC[lang()];const vs=speechSynthesis.getVoices().filter(v=>v.lang&&v.lang.replace('_','-').toLowerCase().startsWith(l.slice(0,2)));
 const fem=/female|donna|mujer|alice|elsa|federica|paola|isabella|monica|paulina|helena|laura|samantha|victoria|karen|zira|google/i;return vs.find(v=>fem.test(v.name)&&/natural|neural|enhanced|premium|google/i.test(v.name))||vs.find(v=>fem.test(v.name))||vs[0]||null}
if('speechSynthesis'in window){speechSynthesis.onvoiceschanged=()=>{webVoice=pickVoice()};webVoice=pickVoice()}
function talking(on){document.documentElement.classList.toggle('tay-talking',!!on)}
let speaking=false,queueId=0;
/* ===== Natural online voice (Gemini) and listening that works in every browser, Brave included ===== */
const FNV='https://lrrjcpnswzlkpwqrdyyk.supabase.co/functions/v1/wl-voice',AK='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxycmpjcG5zd3psa3B3cXJkeXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3OTc2NzMsImV4cCI6MjEwNjM3MzY3M30.saNcksw_66MnEL8xAFXSMHNOkE4HNcjQV94FjMSyA60';
const dev=()=>{try{let d=localStorage.getItem('wl-vdev');if(!d){d='v'+Math.random().toString(36).slice(2,12);localStorage.setItem('wl-vdev',d)}return d}catch(e){return'v0'}};
let cloudOff=0;const vcache=new Map();let audioEl=null,listenStop=null;
const vpost=(body,ms)=>{const ac=new AbortController(),to=setTimeout(()=>ac.abort(),ms||20000);return fetch(FNV,{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json',apikey:AK,Authorization:'Bearer '+AK},body:JSON.stringify(Object.assign({device:dev()},body))}).then(r=>r.json()).finally(()=>clearTimeout(to))};
function wavUrl(b64,rate){const bin=atob(b64),n=bin.length,buf=new ArrayBuffer(44+n),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};w(0,'RIFF');v.setUint32(4,36+n,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n,true);const u=new Uint8Array(buf,44);for(let i=0;i<n;i++)u[i]=bin.charCodeAt(i);return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}))}
function tts(text,who){const k=who+'|'+text;if(vcache.has(k))return vcache.get(k);const p=vpost({op:'tts',text,who},30000).then(j=>{if(!j.audio){if(j.error==='limit'||j.error==='not_configured')cloudOff=Date.now();throw new Error(j.error||'tts')}return wavUrl(j.audio,j.rate||24000)});vcache.set(k,p);p.catch(()=>vcache.delete(k));if(vcache.size>40)vcache.delete(vcache.keys().next().value);return p}
function chunks(t){const s=t.match(/[^.!?…]+[.!?…]*\s*/g)||[t];const out=[];let cur='';for(const x of s){if(cur&&(cur+x).length>(out.length?260:110)){out.push(cur.trim());cur=''}cur+=x}if(cur.trim())out.push(cur.trim());return out.slice(0,8)}
async function speakCloud(t,id,who){const parts=chunks(t),ps=parts.map((p,i)=>i<2?tts(p,who):null);
 for(let i=0;i<parts.length;i++){const url=await(ps[i]||(ps[i]=tts(parts[i],who)));if(i+2<parts.length&&!ps[i+2])ps[i+2]=tts(parts[i+2],who);if(id!==queueId)return;
  await new Promise((res,rej)=>{audioEl=new Audio(url);audioEl.onended=res;audioEl.onerror=()=>rej(new Error('play'));audioEl.play().catch(rej)})}}
const cloudVoice=()=>navigator.onLine&&Date.now()-cloudOff>10*60e3;
const blobB64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=rej;r.readAsDataURL(b)});
async function listenCloud(){const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}).catch(e=>{throw new Error(e&&e.name==='NotAllowedError'?'perm':'na')});
 const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(m))||'';
 const rec=new MediaRecorder(st,mime?{mimeType:mime}:undefined),parts=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)parts.push(e.data)};
 const AC=window.AudioContext||window.webkitAudioContext,ac=AC?new AC():null,an=ac?ac.createAnalyser():null;if(ac){ac.createMediaStreamSource(st).connect(an)}const d=an?new Uint8Array(an.fftSize):null;let heard=!an,quiet=0;const t0=Date.now();
 document.documentElement.classList.add('tay-listening');
 await new Promise(res=>{rec.onstop=res;rec.start(250);const iv=setInterval(()=>{if(an){an.getByteTimeDomainData(d);let m=0;for(const x of d){const y=Math.abs(x-128);if(y>m)m=y}if(m>14){heard=true;quiet=0}else quiet+=100}const el=Date.now()-t0;if((heard&&an&&quiet>1400)||el>15000||(!heard&&el>7000)){end()}},100);function end(){clearInterval(iv);listenStop=null;try{rec.state!=='inactive'?rec.stop():res()}catch(e){res()}}listenStop=end});
 document.documentElement.classList.remove('tay-listening');st.getTracks().forEach(x=>x.stop());try{ac&&ac.close()}catch(e){}
 if(!heard||!parts.length)return'';const blob=new Blob(parts,{type:(rec.mimeType||mime||'audio/webm')});const j=await vpost({op:'stt',audio:await blobB64(blob),mime:blob.type,lang:lang()},25000);if(typeof j.text!=='string')throw new Error('stt');return j.text}

async function speak(text,opt){const t=clean(text);if(!t)return;stop();const id=++queueId;speaking=true;talking(true);
 try{
  let done=false;if(cloudVoice()){try{await speakCloud(t,id,(opt&&opt.who)||'taylor');done=true}catch(e){}}
  if(done||id!==queueId){}
  else if(P.TextToSpeech){await P.TextToSpeech.speak({text:t,lang:LOC[lang()],rate:1.0,pitch:1.08,volume:1.0,category:'playback'})}
  else if('speechSynthesis'in window){if(!speechSynthesis.getVoices().length)await new Promise(r=>{const x=setTimeout(r,1200);speechSynthesis.addEventListener('voiceschanged',()=>{clearTimeout(x);r()},{once:true})});await new Promise(r=>setTimeout(r,80));webVoice=pickVoice()||webVoice;
   for(const part of chunks(t)){if(id!==queueId)break;await new Promise(res=>{const u=new SpeechSynthesisUtterance(part);u.lang=LOC[lang()];if(webVoice)u.voice=webVoice;u.rate=1.0;u.pitch=1.05;u.onend=u.onerror=()=>{clearInterval(k);res()};speechSynthesis.speak(u);const k=setInterval(()=>{if(!speechSynthesis.speaking&&!speechSynthesis.pending){clearInterval(k);res()}},400)})}}
 }catch(e){}
 if(id===queueId){speaking=false;talking(false)}}
function stop(){queueId++;speaking=false;talking(false);try{if(audioEl){audioEl.pause();audioEl=null}}catch(e){}try{P.TextToSpeech?P.TextToSpeech.stop():('speechSynthesis'in window&&speechSynthesis.cancel())}catch(e){}}
const canListen=()=>!!(P.SpeechRecognition||window.SpeechRecognition||window.webkitSpeechRecognition||(navigator.mediaDevices&&window.MediaRecorder));
async function listen(){stop();
 if(P.SpeechRecognition){const SR=P.SpeechRecognition;try{const a=await SR.available();if(!a.available)throw new Error('na')}catch(e){throw new Error('na')}
  const p=await SR.requestPermissions().catch(()=>({speechRecognition:'denied'}));if(p&&p.speechRecognition&&p.speechRecognition!=='granted')throw new Error('perm');
  const r=await SR.start({language:LOC[lang()],maxResults:1,partialResults:false,popup:false});return((r&&r.matches)||[])[0]||''}
 if(navigator.onLine&&navigator.mediaDevices&&window.MediaRecorder){try{return await listenCloud()}catch(e){if(e.message==='perm')throw e}}
 const W=window.SpeechRecognition||window.webkitSpeechRecognition;if(!W)throw new Error('na');
 return new Promise((res,rej)=>{const r=new W();r.lang=LOC[lang()];r.interimResults=false;r.maxAlternatives=1;let got='';r.onresult=e=>{got=e.results[0][0].transcript};r.onerror=e=>rej(new Error(e.error==='not-allowed'?'perm':e.error||'err'));r.onend=()=>res(got);r.start()})}
const on=()=>{try{return JSON.parse(localStorage.getItem('wl-voice'))!==false}catch(e){return true}};
const setOn=v=>{try{localStorage.setItem('wl-voice',JSON.stringify(!!v))}catch(e){}if(!v)stop()};
window.WLVoice={speak,stop,listen,canListen,on,setOn,clean,stopListening:()=>{listenStop&&listenStop()},get speaking(){return speaking}};
})();
