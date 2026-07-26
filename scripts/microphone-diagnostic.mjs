import { WebSocket } from 'ws'

class Cdp {
  constructor(url){this.url=url;this.id=0;this.pending=new Map()}
  async open(){this.ws=new WebSocket(this.url);await new Promise((ok,no)=>{this.ws.once('open',ok);this.ws.once('error',no)});this.ws.on('message',raw=>{const m=JSON.parse(raw);if(m.id&&this.pending.has(m.id)){const {ok,no}=this.pending.get(m.id);this.pending.delete(m.id);m.error?no(new Error(m.error.message)):ok(m.result)}});return this}
  call(method,params={}){const id=++this.id;return new Promise((ok,no)=>{this.pending.set(id,{ok,no});this.ws.send(JSON.stringify({id,method,params}))})}
  async eval(expression){const out=await this.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(out.exceptionDetails)throw new Error(out.exceptionDetails.exception?.description||out.exceptionDetails.text);return out.result.value}
  close(){this.ws.close()}
}
const list=await fetch('http://127.0.0.1:9333/json/list').then(r=>r.json())
const target=list.find(t=>t.url.endsWith('/chat/index.html'))
if(!target)throw new Error('chat target missing')
const c=await new Cdp(target.webSocketDebuggerUrl).open()
const report=await c.eval(`(async()=>{
  const before=await navigator.mediaDevices.enumerateDevices()
  const capabilities=await window.companion.getVoiceCapabilities().catch(e=>({error:String(e)}))
  let stream,ctx
  try{
    const preferred=before.find(d=>d.kind==='audioinput'&&d.label.includes('麦克风阵列'))
    stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:preferred?{exact:preferred.deviceId}:undefined,channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
    const after=await navigator.mediaDevices.enumerateDevices()
    const track=stream.getAudioTracks()[0]
    ctx=new AudioContext();await ctx.resume()
    const analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=0
    ctx.createMediaStreamSource(stream).connect(analyser)
    const mime=['audio/webm;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported(x))||''
    const recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream)
    const chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    recorder.start(250)
    const values=[];const samples=new Float32Array(analyser.fftSize);const started=performance.now()
    while(performance.now()-started<7000){analyser.getFloatTimeDomainData(samples);let energy=0;for(const s of samples)energy+=s*s;values.push(Math.sqrt(energy/samples.length));await new Promise(r=>setTimeout(r,50))}
    await new Promise(resolve=>{recorder.onstop=resolve;recorder.stop()})
    const blob=new Blob(chunks,{type:recorder.mimeType||mime||'audio/webm'})
    const bytes=new Uint8Array(await blob.arrayBuffer())
    let transcription=null,transcribeError=null
    try{transcription=await window.companion.transcribeAudio(bytes,blob.type)}catch(e){transcribeError=String(e?.message||e)}
    return {ok:true,capabilities,before:before.map(d=>({kind:d.kind,label:d.label,deviceId:d.deviceId})),after:after.map(d=>({kind:d.kind,label:d.label,deviceId:d.deviceId})),track:{label:track.label,enabled:track.enabled,muted:track.muted,readyState:track.readyState,settings:track.getSettings(),capabilities:track.getCapabilities?.()},audioContext:ctx.state,rms:{min:Math.min(...values),max:Math.max(...values),avg:values.reduce((a,b)=>a+b,0)/values.length,above005:values.filter(v=>v>=.005).length,above01:values.filter(v=>v>=.01).length,above022:values.filter(v=>v>=.022).length,samples:values.length},recording:{mime:blob.type,size:blob.size},transcription,transcribeError}
  }catch(e){return{ok:false,name:e.name,message:e.message,stack:e.stack,capabilities,before:before.map(d=>({kind:d.kind,label:d.label}))}}
  finally{stream?.getTracks().forEach(t=>t.stop());if(ctx&&ctx.state!=='closed')await ctx.close()}
})()`)
console.log(JSON.stringify(report,null,2));c.close()
