import { WebSocket } from 'ws'
import { mkdir, writeFile } from 'node:fs/promises'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
class Cdp {
  constructor(url) { this.url=url; this.id=0; this.pending=new Map() }
  async open(){this.ws=new WebSocket(this.url);await new Promise((resolve,reject)=>{this.ws.once('open',resolve);this.ws.once('error',reject)});this.ws.on('message',raw=>{const message=JSON.parse(raw);if(message.id&&this.pending.has(message.id)){const {resolve,reject}=this.pending.get(message.id);this.pending.delete(message.id);message.error?reject(new Error(message.error.message)):resolve(message.result)}});return this}
  call(method,params={}){return new Promise((resolve,reject)=>{const id=++this.id;this.pending.set(id,{resolve,reject});this.ws.send(JSON.stringify({id,method,params}))})}
  async eval(expression){const result=await this.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value}
  close(){this.ws.close()}
}
const kind = process.env.SMOKE_KIND || 'packaged'
const output = `artifacts/${kind}-workbench-smoke`
const targets=()=>fetch('http://127.0.0.1:9334/json/list').then(response=>response.json())
let petTarget
for(let index=0;index<120;index+=1){const list=await targets().catch(()=>[]);petTarget=list.find(target=>target.url.endsWith('/renderer/index.html'));if(petTarget)break;await sleep(500)}
if(!petTarget)throw new Error(`${kind}: pet target missing`)
const pet=await new Cdp(petTarget.webSocketDebuggerUrl).open();await pet.eval('window.companion.toggleChat()');pet.close()
let chatTarget
for(let index=0;index<60;index+=1){chatTarget=(await targets()).find(target=>target.url.endsWith('/chat/index.html'));if(chatTarget)break;await sleep(500)}
if(!chatTarget)throw new Error(`${kind}: chat target missing`)
const chat=await new Cdp(chatTarget.webSocketDebuggerUrl).open();await sleep(800)
const report=await chat.eval(`({title:document.title,columns:['workbench-nav','workbench-conversation','workbench-inspector'].every(id=>Boolean(document.querySelector('#'+id))),toolTimeline:Boolean(document.querySelector('#tool-timeline')),route:document.querySelector('#route-label')?.textContent,status:document.querySelector('#status')?.textContent,outer:{width:outerWidth,height:outerHeight}})`)
await mkdir('artifacts',{recursive:true});const shot=await chat.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(`${output}.png`,Buffer.from(shot.data,'base64'));await writeFile(`${output}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));chat.close()
