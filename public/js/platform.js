/* =====================================================================
   platform.js
   Claude Artifact 전용 기능을 일반 웹사이트용으로 바꿔 주는 연결 파일이에요.

   Artifact 기능            →  독립 웹앱 대체
   ---------------------------------------------------------------------
   claude.use('sample')     →  /api/chat  (Netlify Function → Claude API, 스트리밍)
   claude.use('tts')        →  /api/tts   (Netlify Function → 네이버 CLOVA Voice)
                               키가 없으면 null → 기기 음성(speechSynthesis)만 사용
   claude.use('dictation')  →  브라우저 Web Speech API (app.js 안의 기존 경로 그대로)
   claude.use('db'/'user')  →  이 기기 저장소(localStorage, IndexedDB)
   claude.use('downloads')  →  Blob + <a download>
   claude.use('permissions')→  없음 (안내 창의 “권한 설정 바로 열기”는 자동으로 숨겨져요)

   API 키는 모두 서버(Netlify 환경 변수)에만 있고 브라우저에는 오지 않아요.
   ===================================================================== */
(function(){
  'use strict';

  /* ---------- 1. 대답 만들기 (/api/chat) ----------
     예전 sample(prompt, opts)와 같은 모양으로 쓰지만, 프롬프트 대신
     { task:'reply'|'title', name, turns } 만 보내요. 프롬프트는 서버에서 만들어요. */
  async function sample(payload, opts){
    opts=opts||{};
    const res=await fetch('/api/chat',{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify(payload)
    });
    if(!res.ok){
      const err=new Error('chat_failed'); err.code=res.status===429?'rate_limited':'upstream_error'; err.status=res.status;
      throw err;
    }
    let text='';
    if(res.body && typeof res.body.getReader==='function'){
      const reader=res.body.getReader();
      const dec=new TextDecoder();
      for(;;){
        const {done,value}=await reader.read();
        if(done) break;
        const delta=dec.decode(value,{stream:true});
        if(!delta) continue;
        text+=delta;
        if(typeof opts.onText==='function'){ try{ opts.onText({text,delta}); }catch(e){} }
      }
      text+=dec.decode();
    } else {
      text=await res.text();
      if(typeof opts.onText==='function'){ try{ opts.onText({text,delta:text}); }catch(e){} }
    }
    return {text, truncated:false};
  }

  /* ---------- 2. CLOVA Voice (/api/tts) ----------
     app.js가 쓰던 tts 모양(speak, add, stop)을 그대로 따라요.
     - speak(lines): 지금 말하던 걸 멈추고 새로 말해요.
     - add(lines):   이어서 말해요. 각 줄의 소리를 미리 받아 둬서 문장 사이가 끊기지 않아요.
     - stop():       멈춰요. 기다리던 약속은 {code:'stopped'}로 끝나요.
     아이폰은 버튼을 누를 때 한 번 소리를 “열어” 둬야 해서, 하나의 audio 요소를 계속 써요. */
  const SILENT_WAV='data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  let sharedAudio=null;
  function getAudio(){
    if(!sharedAudio){ sharedAudio=new Audio(); sharedAudio.preload='auto'; sharedAudio.setAttribute('playsinline',''); }
    return sharedAudio;
  }
  let audioUnlocked=false;
  function unlockAudio(){
    if(audioUnlocked) return;
    audioUnlocked=true;
    try{ const a=getAudio(); a.src=SILENT_WAV; const p=a.play(); if(p&&p.catch) p.catch(()=>{ audioUnlocked=false; }); }catch(e){ audioUnlocked=false; }
  }

  function rateToSpeed(rate){
    /* CLOVA speed: -5(2배 빠름) ~ 0(보통) ~ 10(0.5배 느림) */
    const r=(typeof rate==='number' && rate>0)?rate:1;
    let sp=Math.round((1/r-1)*10);
    if(sp<-5) sp=-5; if(sp>10) sp=10;
    return sp;
  }

  function createClova(){
    let gen=0, chain=Promise.resolve(), current=null;
    function fetchAudio(line){
      return fetch('/api/tts',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({text:String(line.text||'').slice(0,500), speed:rateToSpeed(line.rate)})
      }).then(r=>{
        if(!r.ok){ const e=new Error('tts_failed'); e.code=r.status===429?'rate_limited':'upstream_error'; throw e; }
        return r.blob();
      });
    }
    function playBlob(blob,g){
      return new Promise((res,rej)=>{
        if(g!==gen){ rej({code:'stopped'}); return; }
        const url=URL.createObjectURL(blob);
        const a=getAudio();
        const cleanup=()=>{ a.onended=null; a.onerror=null; try{ URL.revokeObjectURL(url); }catch(e){} if(current&&current.url===url) current=null; };
        current={url, rej:(e)=>{ cleanup(); rej(e); }};
        a.onended=()=>{ cleanup(); res(); };
        a.onerror=()=>{ cleanup(); rej({code:'upstream_error'}); };
        a.src=url;
        const p=a.play();
        if(p&&p.catch) p.catch(()=>{ cleanup(); rej({code:'not_allowed'}); });
      });
    }
    function add(lines){
      const g=gen;
      const list=(Array.isArray(lines)?lines:[lines]).filter(l=>l&&String(l.text||'').trim());
      const blobs=list.map(fetchAudio);
      blobs.forEach(p=>p.catch(()=>{}));
      const p=chain.then(async()=>{
        for(const bp of blobs){
          if(g!==gen) throw {code:'stopped'};
          const b=await bp;
          if(g!==gen) throw {code:'stopped'};
          await playBlob(b,g);
        }
      });
      chain=p.catch(()=>{});
      return p;
    }
    function stop(){
      gen++;
      chain=Promise.resolve();
      try{ getAudio().pause(); }catch(e){}
      if(current){ const c=current; current=null; c.rej({code:'stopped'}); }
    }
    function speak(lines){ stop(); return add(lines); }
    return {speak, add, stop, engine:'clova'};
  }

  let clovaPromise=null;
  function getClova(){
    if(!clovaPromise){
      clovaPromise=fetch('/api/tts-config',{cache:'no-store'})
        .then(r=>r.ok?r.json():{clova:false})
        .then(j=>(j&&j.clova)?createClova():null)
        .catch(()=>null);
    }
    return clovaPromise;
  }

  /* ---------- 3. 파일로 저장 ---------- */
  const downloads={
    save({filename,data}){
      return new Promise((res,rej)=>{
        try{
          const blob=(data instanceof Blob)?data:new Blob([data],{type:'text/plain;charset=utf-8'});
          const url=URL.createObjectURL(blob);
          const a=document.createElement('a');
          a.href=url; a.download=filename||'download.txt'; a.rel='noopener';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),1500);
          res();
        }catch(e){ rej(e); }
      });
    }
  };

  window.TotoPlatform={ sample, getClova, downloads, unlockAudio };
})();
