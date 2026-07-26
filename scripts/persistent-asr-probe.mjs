import { PersistentTranscriber } from '../src/main/persistent-transcriber.js'
import { performance } from 'node:perf_hooks'
const worker = new PersistentTranscriber({
  python: 'C:/Users/gxy/AppData/Local/hermes/hermes-agent/venv/Scripts/python.exe',
  script: new URL('../scripts/transcribe_worker.py', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
  modelDir: new URL('../models/faster-whisper', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')
})
const audio = 'C:/Users/gxy/AppData/Roaming/kaltsit-companion/voice/minimax-8f758e9cb08e58f79759af51.mp3'
try {
  const t0 = performance.now(); await worker.start(); const t1 = performance.now()
  const first = await worker.transcribe(audio); const t2 = performance.now()
  const second = await worker.transcribe(audio); const t3 = performance.now()
  console.log(JSON.stringify({ warmupMs: Math.round(t1-t0), firstTurnMs: Math.round(t2-t1), secondTurnMs: Math.round(t3-t2), text: first.text, secondText: second.text }))
} finally { worker.dispose() }
