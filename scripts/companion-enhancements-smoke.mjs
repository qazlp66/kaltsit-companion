import { WebSocket } from 'ws'
import { mkdir, writeFile } from 'node:fs/promises'

class Cdp {
  constructor(url) { this.url=url; this.id=0; this.pending=new Map() }
  async open(){ this.ws=new WebSocket(this.url); await new Promise((r,j)=>{this.ws.once('open',r);this.ws.once('error',j)}); this.ws.on('message',raw=>{const m=JSON.parse(raw); if(m.id&&this.pending.has(m.id)){const {r,j}=this.pending.get(m.id);this.pending.delete(m.id);m.error?j(new Error(m.error.message)):r(m.result)}}); return this }
  call(method,params={}){return new Promise((r,j)=>{const id=++this.id;this.pending.set(id,{r,j});this.ws.send(JSON.stringify({id,method,params}))})}
  async eval(expression){const out=await this.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true}); if(out.exceptionDetails)throw new Error(out.exceptionDetails.text); return out.result?.value}
  close(){this.ws.close()}
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const targets=()=>fetch('http://127.0.0.1:9333/json/list').then(r=>r.json())
await mkdir('artifacts',{recursive:true})
const petTarget=(await targets()).find(t=>t.url.endsWith('/renderer/index.html'))
if(!petTarget) throw new Error('pet target missing')
const pet=await new Cdp(petTarget.webSocketDebuggerUrl).open()
await pet.eval(`document.querySelector('#pet-scale-reset').click();if(document.querySelector('#hud-toggle').getAttribute('aria-pressed')==='true')document.querySelector('#hud-toggle').click();true`)
await sleep(300)
const initial=await pet.eval(`(()=>{const d=document.querySelector('#pet-drag-zone').getBoundingClientRect();return{scale:getComputedStyle(document.querySelector('#pet-shell')).getPropertyValue('--pet-scale'),value:document.querySelector('#pet-scale-value').textContent,width:outerWidth,height:outerHeight,controls:!!document.querySelector('#pet-scale-up'),drag:{w:d.width,h:d.height,cy:d.top+d.height/2,ratio:(d.top+d.height/2)/innerHeight}}})()`)
await pet.eval(`document.querySelector('#pet-scale-up').click();document.querySelector('#pet-scale-up').click();document.querySelector('#pet-scale-up').click();true`)
await sleep(500)
const enlarged=await pet.eval(`(()=>{const p=document.querySelector('#pet').getBoundingClientRect(),d=document.querySelector('#pet-drag-zone').getBoundingClientRect(),h=document.querySelector('.status-card').getBoundingClientRect();return{scale:getComputedStyle(document.querySelector('#pet-shell')).getPropertyValue('--pet-scale'),value:document.querySelector('#pet-scale-value').textContent,width:outerWidth,height:outerHeight,pet:{w:p.width,h:p.height},drag:{w:d.width,h:d.height},hud:{w:h.width,h:h.height}}})()`)
const petShot=await pet.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
await writeFile('artifacts/pet-scale-130.png',Buffer.from(petShot.data,'base64'))
await pet.eval(`document.querySelector('#pet-scale-reset').click();if(document.querySelector('#hud-toggle').getAttribute('aria-pressed')==='true')document.querySelector('#hud-toggle').click();true`)
await sleep(250)
await pet.eval(`for(let i=0;i<7;i++)document.querySelector('#pet-scale-down').click();true`)
await sleep(650)
const tiny=await pet.eval(`(()=>{const d=document.querySelector('#pet-drag-zone').getBoundingClientRect();const ids=['pet-scale-controls','hud-toggle','touch','quick-chat','background-voice-status'];const rects=Object.fromEntries(ids.map(id=>{const r=document.querySelector('#'+id).getBoundingClientRect();return[id,{left:r.left,top:r.top,right:r.right,bottom:r.bottom}]}));const inside=Object.values(rects).every(r=>r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight);return{value:document.querySelector('#pet-scale-value').textContent,band:document.querySelector('#pet-shell').dataset.scaleBand,width:outerWidth,height:outerHeight,drag:{w:d.width,h:d.height,cy:d.top+d.height/2,ratio:(d.top+d.height/2)/innerHeight,hit:document.elementFromPoint(d.left+d.width/2,d.top+d.height/2)?.id},rects,inside}})()`)
const tinyShot=await pet.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
await writeFile('artifacts/pet-scale-30-adaptive.png',Buffer.from(tinyShot.data,'base64'))
await pet.eval(`document.querySelector('#pet-scale-reset').click();window.companion.toggleChat()`)
await sleep(800)
let chatTarget=(await targets()).find(t=>t.url.endsWith('/chat/index.html'))
if(!chatTarget) throw new Error('chat target missing')
const chat=await new Cdp(chatTarget.webSocketDebuggerUrl).open()
const chatControls=await chat.eval(`({background:!!document.querySelector('#background-voice'),stop:!!document.querySelector('#stop-generation'),retry:!!document.querySelector('#retry-last'),clear:!!document.querySelector('#clear-history'),speaker:!!document.querySelector('#speaker'),mode:document.querySelector('#mode-toggle span').textContent,historyKeys:['chat-history-task','chat-history-rp']})`)
await chat.eval(`if(document.querySelector('#background-voice').getAttribute('aria-pressed')==='true')document.querySelector('#background-voice').click();true`)
await sleep(500)
await chat.eval(`document.querySelector('#background-voice').click();true`)
await sleep(1800)
const voiceOn=await chat.eval(`({pressed:document.querySelector('#background-voice').getAttribute('aria-pressed'),active:document.querySelector('#background-voice').classList.contains('active'),call:document.querySelector('#call-state').textContent,stream:document.querySelector('#transcript').textContent})`)
const motionListening=await pet.eval(`({motion:document.querySelector('#pet-shell').dataset.motion,action:document.querySelector('#pet').dataset.action})`)
const chatShot=await chat.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
await writeFile('artifacts/full-chat-enhanced.png',Buffer.from(chatShot.data,'base64'))
await chat.eval(`document.querySelector('#background-voice').click();true`)
await sleep(500)
const voiceOff=await chat.eval(`({pressed:document.querySelector('#background-voice').getAttribute('aria-pressed'),call:document.querySelector('#call-state').textContent})`)
const report={initial,enlarged,scaleVerified:enlarged.value==='130%'&&enlarged.width>initial.width&&enlarged.drag.w>initial.drag.w,tiny,tinyVerified:tiny.value==='30%'&&tiny.band==='tiny'&&tiny.width===280&&tiny.height===360&&tiny.drag.ratio>initial.drag.ratio+0.18&&tiny.drag.hit==='pet-drag-zone'&&tiny.inside,chatControls,chatControlsVerified:Object.entries(chatControls).filter(([k])=>!['mode','historyKeys'].includes(k)).every(([,v])=>v===true),voiceOn,voiceOff,backgroundVoiceVerified:voiceOn.pressed==='true'&&voiceOff.pressed==='false',motionListening,motionVerified:motionListening.motion==='listening'&&motionListening.action==='paw'}
await writeFile('artifacts/companion-enhancements-smoke.json',JSON.stringify(report,null,2))
console.log(JSON.stringify(report))
pet.close();chat.close()
