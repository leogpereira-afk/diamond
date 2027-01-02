// Só a cena renderizada. A captura nunca precisa da tela, câmera, microfone ou rede.
const limit=120
export function videoSize(w,h){
  const scale=Math.min(1,1920/Math.max(w,h),1080/Math.min(w,h))
  return [w,h].map(n=>Math.max(2,2*Math.floor(n*scale/2)))
}
export function videoType(Recorder){
  return ['video/mp4;codecs=avc1.420028','video/mp4','video/webm;codecs=vp8','video/webm']
    .find(type=>Recorder.isTypeSupported?.(type))
}
const duration=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
export function videoRecorder(root,notice,signal){
  const button=root.querySelector('[data-act=record]'),label=button.querySelector('span')
  let session=null,preview=null
  function show(file){
    const box=document.createElement('dialog'),url=URL.createObjectURL(file)
    box.className='d-clip'
    box.setAttribute('aria-label','Vídeo da maquete')
    box.innerHTML='<header><h2>Vídeo da maquete</h2><button type="button" aria-label="Fechar prévia">×</button></header>'+
      '<video controls muted playsinline preload="auto"></video><p>Salve o vídeo antes de fechar esta prévia.</p>'+
      '<footer><button type="button" hidden>Compartilhar</button><a class="primary">Baixar vídeo</a></footer>'
    root.append(box)
    const video=box.querySelector('video'),link=box.querySelector('a'),share=box.querySelector('footer button')
    link.download=file.name;link.href=url
    video.src=url
    video.onerror=()=>{box.querySelector('p').textContent='Prévia indisponível. Baixe para abrir o vídeo no aparelho.'}
    const data={files:[file]}
    if(navigator.share&&navigator.canShare?.(data)){
      share.hidden=false
      share.onclick=async()=>{
        try{await navigator.share(data)}
        catch(e){if(e.name!=='AbortError')box.querySelector('p').textContent='Use Baixar vídeo para salvar o arquivo.'}
      }
    }
    box.querySelector('header button').onclick=()=>box.close()
    box.oncancel=e=>e.stopPropagation()
    box.onclose=()=>{
      video.onerror=null;video.pause();video.removeAttribute('src');video.load()
      URL.revokeObjectURL(url);box.remove();preview=null
    }
    preview=box;box.showModal()
  }
  function release(){
    if(!session)return
    const {scene,stream,timer}=session
    clearInterval(timer)
    scene.capture(null)
    stream?.getTracks().forEach(track=>track.stop())
    session=null
    label.textContent='Gravar'
    button.removeAttribute('aria-pressed')
    button.setAttribute('aria-label','Gravar vídeo da maquete')
    button.title='Gravar vídeo da maquete sem áudio'
  }
  function fail(){
    release()
    notice('Gravação indisponível neste navegador. Tente gravar a tela pelo aparelho.')
  }
  function finish(){
    if(!session)return !!preview
    const {recorder,scene,timer}=session
    clearInterval(timer)
    scene.capture(null)
    label.textContent='Salvando…'
    if(recorder.state!=='inactive'){
      try{recorder.stop()}catch{fail()}
    }
    return true
  }
  function toggle(scene){
    if(finish()||!scene)return
    const source=root.querySelector('.d-canvas canvas'),out=document.createElement('canvas')
    if(!source||!out.captureStream||!window.MediaRecorder)return fail()
    const run=session={scene}
    try{
      const [w,h]=videoSize(source.width,source.height)
      out.width=w;out.height=h
      const ctx=out.getContext('2d',{alpha:false})
      if(!ctx)throw Error('canvas')
      const stream=run.stream=out.captureStream(30),mimeType=videoType(MediaRecorder)
      const recorder=run.recorder=new MediaRecorder(stream,{videoBitsPerSecond:6000000,...(mimeType?{mimeType}:{})})
      const chunks=[]
      recorder.ondataavailable=e=>{if(e.data.size&&session===run)chunks.push(e.data)}
      recorder.onerror=()=>{if(session===run)fail()}
      recorder.onstop=()=>{
        if(session!==run||signal.aborted)return
        release()
        if(!chunks.length||!run.drawn)return fail()
        const type=(chunks[0].type||recorder.mimeType||mimeType).split(';')[0]
        const ext=type==='video/mp4'?'mp4':'webm'
        const stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')
        show(new File(chunks,'Diamond-'+stamp+'.'+ext,{type}))
      }
      const start=performance.now()
      recorder.start(1000)
      button.setAttribute('aria-pressed','true')
      button.setAttribute('aria-label','Parar gravação')
      button.title='Parar gravação'
      label.textContent='0:00'
      notice('Gravando a maquete sem áudio por até 2 minutos. Toque em parar para salvar.')
      // Quadro de tamanho fixo. Ao recolher um painel ou girar o celular, preservar a proporção.
      scene.capture((canvas,night)=>{
        try{
          const scale=Math.min(w/canvas.width,h/canvas.height),dw=canvas.width*scale,dh=canvas.height*scale
          ctx.fillStyle=night?'#142238':'#d6e5ef'
          ctx.fillRect(0,0,w,h)
          ctx.drawImage(canvas,(w-dw)/2,(h-dh)/2,dw,dh)
          run.drawn=true
        }catch{fail()}
      })
      run.timer=setInterval(()=>{
        const elapsed=Math.floor((performance.now()-start)/1000)
        if(elapsed>=limit)return finish()
        label.textContent=duration(elapsed)
        // A cena em repouso não renderiza continuamente. Conservar a duração sem gastar GPU.
        if(run.drawn)ctx.drawImage(out,0,0,1,1,0,0,1,1)
      },250)
    }catch{fail()}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()},{signal})
  signal.addEventListener('abort',()=>{
    preview?.close()
    const recorder=session?.recorder
    release()
    if(recorder?.state==='recording')recorder.stop()
  },{once:true})
  return {toggle,finish}
}
