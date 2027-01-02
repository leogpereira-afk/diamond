import test from 'node:test'
import assert from 'node:assert/strict'
import {videoSize,videoType} from '../diamond3d/recorder.js'
import {shell} from '../diamond3d/ui.js'
test('vídeo da maquete mantém proporções e dimensões pares em tela cheia e no celular',()=>{
  for(const [w,h] of [[3840,2160],[2048,1536],[391,751],[1201,501],[1440,3200],[287,389]]) {
    const [a,b]=videoSize(w,h)
    assert.ok(a<=w&&b<=h&&Math.max(a,b)<=1920&&Math.min(a,b)<=1080)
    assert.equal((a%2)+(b%2),0)
    assert.ok(Math.abs((a/b)/(w/h)-1)<.01)
  }
})
test('prioriza MP4, aceita WebM e permite formato nativo quando necessário',()=>{
  assert.match(videoType({isTypeSupported:()=>true}),/^video\/mp4/)
  assert.equal(videoType({isTypeSupported:t=>t==='video/webm'}),'video/webm')
  assert.equal(videoType({}),undefined)
})
test('controle de gravação vem desativado até a cena carregar',()=>{
  assert.match(shell(),/data-act="record" disabled aria-label="Gravar vídeo da maquete"/)
})
