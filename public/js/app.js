/* =====================================================================
   app.js — 토토랑 이야기해요 (Netlify 독립 배포판)
   Claude Artifact 버전의 기능과 화면을 그대로 옮겼어요.
   Artifact 전용 기능은 js/platform.js(window.TotoPlatform)로 바꿨어요.
   ===================================================================== */
(function(){
  const $ = s => document.querySelector(s);
  const bubble=$('#bubble'), kidSaid=$('#kidSaid'), label=$('#label'), talkBtn=$('#talkBtn');
  const LABELS={idle:'눌러서 말하기',listening:'다 말하면 한 번 더 눌러 줘',thinking:'토토가 생각하는 중…',speaking:'토토가 말하는 중…'};
  let state='idle';
  let dict=null, sample=null, tts=null, db=null, userCap=null, downloads=null, capsReady=false;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  let rec=null, finalText='', partialText='', heard=false;
  let silenceTimer=null, maxTimer=null;
  let convo=null, session=0;
  let level=0, target=0.04;

  /* ---------- 토토 모습 (꾸미기) ---------- */
  const SKINS=[['peach','살구','#FFE0C7'],['sand','복숭아','#F3C29A'],['tan','구릿빛','#D69B6B'],['brown','초코','#9A6644'],['blue','파랑','#2E8BFF'],['yellow','노랑','#FFD43B'],['green','초록','#3DD68C'],['pink','분홍','#FF9EC4']];
  const HAIRC=[['red','빨강','#FF4F4F'],['black','검정','#2B2B33'],['brown','갈색','#7A4B2A'],['yellow','노랑','#FFC21F'],['purple','보라','#B45CFF']];
  const LOOK_OPTS={
    skin:{label:'얼굴색', list:SKINS.map(s=>[s[0],s[1]])},
    eyes:{label:'눈', list:[['dot','동글'],['sparkle','반짝'],['happy','웃는'],['wink','윙크'],['sleepy','졸린']]},
    nose:{label:'코', list:[['none','없음'],['bean','콩'],['tri','세모'],['red','빨강 코']]},
    mouth:{label:'입', list:[['smile','방긋'],['grin','활짝'],['tongue','메롱'],['cat','고양이'],['o','동그란']]},
    hair:{label:'머리', list:[['tuft','한 가닥'],['spiky','뾰족'],['bowl','바가지'],['curly','뽀글'],['pigtail','양갈래'],['none','없음']]},
    hairColor:{label:'머리색', list:HAIRC.map(s=>[s[0],s[1]])},
    hat:{label:'모자', list:[['none','없음'],['crown','왕관'],['party','고깔'],['cap','야구모자']]},
    glasses:{label:'안경', list:[['none','없음'],['sun','선글라스'],['heart','하트']]},
    earring:{label:'귀걸이', list:[['none','없음'],['ring','동글'],['star','별'],['pearl','진주']]},
    sticker:{label:'스티커', list:[['none','없음'],['cheek','볼에 별'],['brow','이마에 별'],['sparkle','반짝반짝']]}
  };
  const DEF_LOOK={skin:'blue',eyes:'dot',nose:'none',mouth:'smile',hair:'tuft',hairColor:'red',hat:'none',glasses:'none',earring:'none',sticker:'none'};
  function sanitizeLook(o){
    const r=Object.assign({},DEF_LOOK);
    for(const k in LOOK_OPTS){ if(o && LOOK_OPTS[k].list.some(x=>x[0]===o[k])) r[k]=o[k]; }
    return r;
  }
  let look=Object.assign({},DEF_LOOK);
  try{ const sv=JSON.parse(localStorage.getItem('toto-look')||'null'); if(sv) look=sanitizeLook(sv); }catch(e){}
  const colorOf=(arr,id)=>(arr.find(x=>x[0]===id)||arr[0])[2];
  function starPts(cx,cy,r){ const p=[]; for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, rr=i%2?r*.45:r; p.push((cx+rr*Math.cos(a)).toFixed(1)+','+(cy+rr*Math.sin(a)).toFixed(1)); } return p.join(' '); }
  const sparklePath=(cx,cy,r)=>'M'+cx+' '+(cy-r)+' Q'+cx+' '+cy+' '+(cx+r)+' '+cy+' Q'+cx+' '+cy+' '+cx+' '+(cy+r)+' Q'+cx+' '+cy+' '+(cx-r)+' '+cy+' Q'+cx+' '+cy+' '+cx+' '+(cy-r)+'Z';
  const heartPath=(cx,cy)=>'M'+cx+' '+(cy+11)+' C'+(cx-19)+' '+(cy-1)+' '+(cx-11)+' '+(cy-16)+' '+cx+' '+(cy-6)+' C'+(cx+11)+' '+(cy-16)+' '+(cx+19)+' '+(cy-1)+' '+cx+' '+(cy+11)+'Z';

  function totoSVG(mode, lk, vb, only){
    lk=lk||look;
    const want=k=>!only||only===k;
    const K='#17171A', skin=colorOf(SKINS,lk.skin), hc=colorOf(HAIRC,lk.hairColor), mini=/mini/.test(mode);
    const line=(d,w)=>'<path d="'+d+'" fill="none" stroke="'+K+'" stroke-width="'+(w||6.5)+'" stroke-linecap="round" stroke-linejoin="round"/>';
    let s='<svg class="toto '+mode+'" viewBox="'+(vb||'0 -24 220 224')+'" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
    if(!mini && !only){
      s+='<circle class="pal" cx="28" cy="152" r="15" fill="var(--yellow)"/>'
        +'<path class="pal b" d="M38 34 L58 68 L18 68 Z" fill="var(--green)"/>'
        +'<rect class="pal b" x="190" y="146" width="22" height="22" rx="6" fill="var(--purple)"/>';
    }
    s+='<g class="body">';
    /* 뒤쪽 머리 */
    if(want('hair') && lk.hair==='tuft') s+='<path d="M104 52 L138 52 L123 20 Z" fill="'+hc+'"/>';
    if(want('hair') && lk.hair==='spiky') s+='<path d="M78 66 L94 22 L110 56 Z M104 50 L122 8 L140 50 Z M130 56 L148 22 L162 66 Z" fill="'+hc+'"/>';
    if(want('hair') && lk.hair==='pigtail') s+='<circle cx="40" cy="84" r="21" fill="'+hc+'"/><circle cx="200" cy="84" r="21" fill="'+hc+'"/>';
    /* 귀, 얼굴 */
    if(!only) s+='<circle cx="48" cy="120" r="12" fill="'+skin+'"/><circle cx="192" cy="120" r="12" fill="'+skin+'"/>';
    if(!only) s+='<circle cx="120" cy="114" r="74" fill="'+skin+'"/>';
    /* 앞쪽 머리 */
    if(want('hair') && lk.hair==='bowl') s+='<path d="M46 108 C44 14 196 14 194 108 C176 84 150 74 120 74 C90 74 64 84 46 108 Z" fill="'+hc+'"/>';
    if(want('hair') && lk.hair==='curly'){ for(let i=0;i<7;i++){ const a=(-165+i*25)*Math.PI/180; s+='<circle cx="'+(120+66*Math.cos(a)).toFixed(1)+'" cy="'+(114+66*Math.sin(a)).toFixed(1)+'" r="17" fill="'+hc+'"/>'; } }
    if(want('hair') && lk.hair==='pigtail') s+='<path d="M48 100 C42 12 198 12 192 100 C172 74 148 64 120 64 C92 64 68 74 48 100 Z" fill="'+hc+'"/><circle cx="56" cy="70" r="6" fill="var(--yellow)"/><circle cx="184" cy="70" r="6" fill="var(--yellow)"/>';
    /* 볼 */
    if(!only) s+='<circle cx="80" cy="134" r="10" fill="var(--pink)" opacity=".8"/><circle cx="160" cy="134" r="10" fill="var(--pink)" opacity=".8"/>';
    /* 눈 */
    let ey='';
    if(lk.eyes==='dot') ey='<circle cx="98" cy="106" r="7" fill="'+K+'"/><circle cx="142" cy="106" r="7" fill="'+K+'"/>';
    if(lk.eyes==='sparkle') ey='<circle cx="98" cy="106" r="10" fill="'+K+'"/><circle cx="142" cy="106" r="10" fill="'+K+'"/><circle cx="101.5" cy="102" r="3.5" fill="#fff"/><circle cx="145.5" cy="102" r="3.5" fill="#fff"/><circle cx="95" cy="110" r="1.6" fill="#fff"/><circle cx="139" cy="110" r="1.6" fill="#fff"/>';
    if(lk.eyes==='happy') ey=line('M88 108 Q98 96 108 108 M132 108 Q142 96 152 108');
    if(lk.eyes==='wink') ey='<circle cx="98" cy="106" r="7" fill="'+K+'"/>'+line('M132 108 Q142 98 152 108');
    if(lk.eyes==='sleepy') ey=line('M88 104 Q98 112 108 104 M132 104 Q142 112 152 104');
    if(want('eyes')) s+='<g class="eyes-wrap"><g class="eyes">'+ey+'</g></g>';
    /* 코 */
    if(want('nose') && lk.nose==='bean') s+='<ellipse cx="120" cy="122" rx="4.5" ry="3.5" fill="rgba(0,0,0,.3)"/>';
    if(want('nose') && lk.nose==='tri') s+='<path d="M113 127 L127 127 L120 116 Z" fill="rgba(0,0,0,.22)" stroke="rgba(0,0,0,.22)" stroke-width="2" stroke-linejoin="round"/>';
    if(want('nose') && lk.nose==='red') s+='<circle cx="120" cy="122" r="8" fill="#FF4F4F"/><circle cx="117" cy="119" r="2.4" fill="#fff" opacity=".8"/>';
    /* 입 (기다릴 때는 고른 입, 들을 때/생각할 때/말할 때는 표정 입) */
    let m='';
    if(lk.mouth==='smile') m=line('M104 136 Q120 152 136 136',7);
    if(lk.mouth==='grin') m='<path d="M102 132 H138 Q138 156 120 156 Q102 156 102 132 Z" fill="'+K+'"/><path d="M110 150 Q120 144 130 150 Q125 156 120 156 Q115 156 110 150 Z" fill="#FF6F91"/>';
    if(lk.mouth==='tongue') m='<path d="M113 140 Q113 156 121 156 Q129 156 129 140 Z" fill="#FF6F91"/>'+line('M104 136 Q120 146 136 136',6);
    if(lk.mouth==='cat') m=line('M104 136 Q112 146 120 136 Q128 146 136 136',6);
    if(lk.mouth==='o') m='<circle cx="120" cy="140" r="7" fill="none" stroke="'+K+'" stroke-width="6"/>';
    if(want('mouth')) s+='<g class="face f-idle">'+m+'</g>';
    if(!only){
    s+='<g class="face f-listen"><circle cx="120" cy="140" r="7" fill="none" stroke="'+K+'" stroke-width="6"/></g>';
    s+='<g class="face f-think">'+line('M108 142 L134 135')+'</g>';
    s+='<g class="face f-speak"><path class="mouth-talk" d="M103 130 H137 Q137 156 120 156 Q103 156 103 130 Z" fill="'+K+'"/></g>';
    /* 스티커 */
    }
    if(want('sticker') && lk.sticker==='cheek') s+='<polygon points="'+starPts(80,136,12)+'" fill="#FFC21F" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
    if(want('sticker') && lk.sticker==='brow') s+='<polygon points="'+starPts(120,80,11)+'" fill="#FFC21F" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
    if(want('sticker') && lk.sticker==='sparkle'){
      [[36,52,10],[206,40,8],[212,168,8],[24,176,6],[156,82,6]].forEach((p,i)=>{
        s+='<path class="twinkle" style="animation-delay:'+(i*0.3)+'s" d="'+sparklePath(p[0],p[1],p[2])+'" fill="#FFC21F" stroke="#fff" stroke-width="1.5"/>';
      });
    }
    /* 귀걸이 */
    if(want('earring') && lk.earring==='ring') s+='<circle cx="48" cy="141" r="7" fill="none" stroke="#FFC21F" stroke-width="3.5"/><circle cx="192" cy="141" r="7" fill="none" stroke="#FFC21F" stroke-width="3.5"/>';
    if(want('earring') && lk.earring==='star') s+='<polygon points="'+starPts(48,142,8)+'" fill="#FFC21F"/><polygon points="'+starPts(192,142,8)+'" fill="#FFC21F"/>';
    if(want('earring') && lk.earring==='pearl') s+='<circle cx="48" cy="139" r="5.5" fill="#fff" stroke="#D9D9DE" stroke-width="1.5"/><circle cx="192" cy="139" r="5.5" fill="#fff" stroke="#D9D9DE" stroke-width="1.5"/>';
    /* 안경 */
    if(want('glasses') && lk.glasses==='sun') s+='<path d="M50 102 L82 104 M158 104 L190 102" stroke="'+K+'" stroke-width="4" stroke-linecap="round"/>'
      +'<circle cx="98" cy="106" r="16" fill="'+K+'"/><circle cx="142" cy="106" r="16" fill="'+K+'"/>'
      +'<path d="M114 104 Q120 99 126 104" fill="none" stroke="'+K+'" stroke-width="4"/>'
      +'<path d="M88 100 Q91 95 97 94 M132 100 Q135 95 141 94" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>';
    if(want('glasses') && lk.glasses==='heart') s+='<path d="M50 102 L82 104 M158 104 L190 102" stroke="#FF5C8A" stroke-width="4" stroke-linecap="round"/>'
      +'<path d="'+heartPath(98,106)+'" fill="#FF5C8A" stroke="#E23D70" stroke-width="2.5"/><path d="'+heartPath(142,106)+'" fill="#FF5C8A" stroke="#E23D70" stroke-width="2.5"/>'
      +'<path d="M115 104 Q120 99 125 104" fill="none" stroke="#E23D70" stroke-width="4"/>';
    /* 모자 */
    if(want('hat') && lk.hat==='crown') s+='<path d="M84 50 L84 20 L102 36 L120 12 L138 36 L156 20 L156 50 Z" fill="#FFC21F" stroke="#E9A800" stroke-width="2" stroke-linejoin="round"/><circle cx="120" cy="40" r="5" fill="#FF4F4F"/><circle cx="100" cy="44" r="3.5" fill="#2E8BFF"/><circle cx="140" cy="44" r="3.5" fill="#3DD68C"/>';
    if(want('hat') && lk.hat==='party') s+='<path d="M96 46 L146 46 L124 -10 Z" fill="#B45CFF"/><path d="M104 30 L139 30 M113 12 L132 12" stroke="#FFC21F" stroke-width="5" stroke-linecap="round"/><circle cx="124" cy="-12" r="8" fill="#FFC21F"/>';
    if(want('hat') && lk.hat==='cap') s+='<path d="M50 80 C52 20 188 20 190 80 Z" fill="#22C46E"/><path d="M150 76 Q206 68 216 82 Q196 90 150 82 Z" fill="#1A9E57"/><circle cx="120" cy="34" r="5" fill="#1A9E57"/>';
    s+='</g></svg>';
    return s;
  }
  function renderTotos(){
    document.querySelectorAll('.toto-slot').forEach(sl=>{ if(sl.id!=='dressPreview') sl.innerHTML=totoSVG(sl.dataset.mode, look); });
  }
  renderTotos();


  /* ---------- 공통 ---------- */
  let listenStart=0, timerIv=null, srBase='';
  const MAX_LISTEN=120000; /* 한 번에 최대 2분 */
  function fmtClock(ms){ const t=Math.floor(ms/1000); return Math.floor(t/60)+':'+String(t%60).padStart(2,'0'); }
  function tickTimer(){ const el=$('#recTime'); if(el) el.textContent=fmtClock(Date.now()-listenStart); }
  function setState(s){
    const was=state;
    state=s; document.body.dataset.state=s; label.textContent=LABELS[s];
    talkBtn.setAttribute('aria-label', s==='listening'?'다 말했어':'토토에게 말하기');
    talkBtn.disabled=(s==='thinking'||s==='speaking');
    /* 말하는 동안 몇 분 몇 초째인지 보여줘요 */
    if(s==='listening' && was!=='listening'){ listenStart=Date.now(); tickTimer(); clearInterval(timerIv); timerIv=setInterval(tickTimer,250); }
    if(s!=='listening'){ clearInterval(timerIv); timerIv=null; }
  }
  function say(t){ bubble.textContent=t; }
  function bump(v){ target=Math.max(target,v); }
  let toastT=null;
  function toast(t){ const el=$('#toast'); el.textContent=t; el.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>el.classList.remove('show'),2600); }
  function callName(n){ const c=n.charCodeAt(n.length-1); if(c>=0xAC00&&c<=0xD7A3) return n+(((c-0xAC00)%28)?'아':'야'); return n+'야'; }
  function rang(n){ const c=n.charCodeAt(n.length-1); return n+((c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28)?'이랑':'랑'); }
  function fmtDate(ms){ try{ return new Date(ms).toLocaleString('ko-KR',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){ return ''; } }
  const timeout=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))]);

  /* ---------- 플랫폼 기능 ---------- */
  (async function(){
    await null;
    /* 독립 웹앱: 받아쓰기는 브라우저 Web Speech API, 저장은 이 기기,
       대답은 /api/chat, CLOVA 목소리는 /api/tts (키가 있을 때만) */
    const P=window.TotoPlatform||{};
    dict=null; db=null; userCap=null; perms=null;
    sample=P.sample||null;
    downloads=P.downloads||null;
    try{ tts=P.getClova?await P.getClova():null; }catch(e){ tts=null; }
    capsReady=true;
    await store.init();
    loadLookRemote();
    renderList();
  })();

  /* ---------- 저장소 ---------- */
  const LS='toto-convos';
  const store={
    col:null,
    async init(){
      try{ if(db&&userCap){ const uid=await userCap.id(); if(uid) this.col=db.collection('data/users/'+uid); } }catch(e){ this.col=null; }
    },
    lsRead(){ try{ return JSON.parse(localStorage.getItem(LS)||'[]'); }catch(e){ return []; } },
    lsWrite(a){ try{ localStorage.setItem(LS,JSON.stringify(a)); }catch(e){} },
    async list(){
      if(this.col){ const s=await timeout(this.col.orderBy('endedAt','desc').limit(100).get(),10000); return s.docs.map(d=>Object.assign({id:d.id},d.data())); }
      return this.lsRead().sort((a,b)=>b.endedAt-a.endedAt);
    },
    async save(c){
      if(this.col){ const body=Object.assign({},c); delete body.id; await this.col.doc(c.id).set(body); return; }
      const a=this.lsRead().filter(x=>x.id!==c.id); a.push(c); this.lsWrite(a);
    },
    async remove(id){
      if(this.col){ await this.col.doc(id).delete(); return; }
      this.lsWrite(this.lsRead().filter(x=>x.id!==id));
    },
    async update(id,patch){
      if(this.col){ await this.col.doc(id).update(patch); return; }
      const a=this.lsRead(); const x=a.find(y=>y.id===id); if(x) Object.assign(x,patch); this.lsWrite(a);
    },
    async loadGroups(){
      if(this.col){ const d=await timeout(this.col.doc('_groups').get(),10000); return d.exists?((d.data()||{}).list||[]):[]; }
      try{ return JSON.parse(localStorage.getItem('toto-groups')||'[]'); }catch(e){ return []; }
    },
    async saveGroups(list){
      if(this.col){ await this.col.doc('_groups').set({list:list.map(g=>({id:g.id,name:g.name}))}); return; }
      try{ localStorage.setItem('toto-groups',JSON.stringify(list)); }catch(e){}
    }
  };

  /* ---------- 목록 ---------- */
  let items=[], groups=[], activeGroup='all';
  const EMPTY_ART='<svg class="empty-art" viewBox="0 0 200 160" aria-hidden="true">'
    +'<path d="M40 34 L58 64 L22 64 Z" fill="var(--g2)"/>'
    +'<circle cx="34" cy="128" r="12" fill="var(--g2)"/>'
    +'<rect x="160" y="118" width="20" height="20" rx="6" fill="var(--g2)"/>'
    +'<path d="M92 48 L122 48 L108 20 Z" fill="var(--g3)"/>'
    +'<circle cx="106" cy="98" r="56" fill="var(--g1)" stroke="var(--g2)" stroke-width="3"/>'
    +'<path d="M80 98 Q88 105 96 98 M116 98 Q124 105 132 98" fill="none" stroke="var(--g3)" stroke-width="5" stroke-linecap="round"/>'
    +'<path d="M100 120 H112" stroke="var(--g3)" stroke-width="5" stroke-linecap="round"/>'
    +'<path d="M152 30 h14 l-14 16 h14 M174 12 h9 l-9 10 h9" fill="none" stroke="var(--g3)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
    +'</svg>';
  const IC={
    more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    folder:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    kakao:'<svg viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="7" fill="var(--kakao)"/><path d="M12 6c-3.6 0-6.5 2.3-6.5 5.1 0 1.8 1.2 3.4 3 4.3l-.6 2.3c-.1.3.2.4.4.3l2.8-1.8h.9c3.6 0 6.5-2.3 6.5-5.1S15.6 6 12 6z" fill="#191600"/></svg>',
    trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 12h12"/></svg>'
  };
  const GCOL=['var(--yellow)','var(--green)','var(--blue)','var(--red)','var(--purple)'];
  const gColor=id=>{ const i=groups.findIndex(x=>x.id===id); return GCOL[(i<0?0:i)%GCOL.length]; };
  const groupOf=id=>groups.find(x=>x.id===id)||null;
  const dotHTML=color=>'<span class="dot" style="background:'+color+'"></span>';

  function fallbackTitle(c){
    const k=(c.turns||[]).find(t=>t.who==='kid');
    let t=k?k.text.trim().replace(/[.!?~…]+$/,''):'토토랑 나눈 이야기';
    return t.length>16?t.slice(0,16)+'…':t;
  }
  const titleOf=c=>c.title||fallbackTitle(c);

  /* 첫 대화를 보고 짧은 제목을 자동으로 만들어요 */
  async function makeTitle(c){
    const fb=fallbackTitle(c);
    if(!sample) return fb;
    try{
      /* 제목 프롬프트는 서버(netlify/functions/chat.mjs)에서 만들어요 */
      const turns=(c.turns||[]).slice(1,7).map(t=>({who:t.who,text:t.text}));
      const r=await timeout(sample({task:'title',turns},{}),8000);
      let t=((r&&r.text)||'').split('\n')[0].replace(/^\s*제목\s*[:：]\s*/,'').replace(/["“”'‘’*#.]/g,'').trim();
      if(t.length>20) t=t.slice(0,20);
      return t||fb;
    }catch(e){ return fb; }
  }

  async function renderList(){
    const box=$('#list');
    if(!capsReady) return;
    box.innerHTML='<div class="loading">불러오는 중…</div>';
    try{
      const r=await Promise.all([store.list(), store.loadGroups()]);
      items=r[0].filter(c=>c && c.id!=='_groups' && Array.isArray(c.turns));
      groups=Array.isArray(r[1])?r[1]:[];
    }catch(e){
      box.innerHTML=''; const d=document.createElement('div'); d.className='empty';
      d.textContent='목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; box.appendChild(d); return;
    }
    if(activeGroup!=='all' && !groupOf(activeGroup)) activeGroup='all';
    renderTabs(); drawItems();
  }

  function renderTabs(){
    const t=$('#tabs'); t.innerHTML='';
    const mk=(id,label,color)=>{
      const b=document.createElement('button'); b.type='button'; b.className='tab'+(activeGroup===id?' on':'');
      b.setAttribute('aria-pressed',activeGroup===id?'true':'false');
      if(color) b.innerHTML=dotHTML(color);
      b.appendChild(document.createTextNode(label));
      b.onclick=()=>{ activeGroup=id; renderTabs(); drawItems(); };
      t.appendChild(b);
    };
    mk('all','전체');
    groups.forEach(g=>mk(g.id,g.name,gColor(g.id)));
    const add=document.createElement('button'); add.type='button'; add.className='tab add';
    add.innerHTML=IC.plus; add.appendChild(document.createTextNode('새 그룹'));
    add.onclick=()=>newGroup(false);
    t.appendChild(add);
    $('#groupEditBtn').hidden=(activeGroup==='all');
  }

  function drawItems(){
    stopPlay();
    const box=$('#list'); box.innerHTML='';
    if(!items.length){
      const d=document.createElement('div'); d.className='empty';
      d.innerHTML=EMPTY_ART+'<strong>아직 저장된 이야기가 없어요</strong>노란 버튼으로 새 이야기를 시작해 보세요';
      box.appendChild(d); return;
    }
    const list=activeGroup==='all'?items:items.filter(c=>c.groupId===activeGroup);
    if(!list.length){
      const d=document.createElement('div'); d.className='empty small';
      d.innerHTML=EMPTY_ART+'<strong>이 그룹은 아직 비어 있어요</strong>이야기 옆 ⋯ 버튼에서 그룹을 지정해 보세요';
      box.appendChild(d); return;
    }
    list.forEach(c=>{
      const el=document.createElement('div'); el.className='item';
      const info=document.createElement('div'); info.className='item-info';
      const tt=document.createElement('div'); tt.className='item-title'; tt.textContent=titleOf(c);
      const meta=document.createElement('div'); meta.className='item-meta';
      const g=groupOf(c.groupId);
      if(g && activeGroup==='all'){
        const p=document.createElement('span'); p.className='gpill'; p.innerHTML=dotHTML(gColor(g.id));
        p.appendChild(document.createTextNode(g.name)); meta.appendChild(p);
      }
      meta.appendChild(document.createTextNode((c.name||'친구')+', '+fmtDate(c.endedAt)));
      info.append(tt,meta);
      const play=document.createElement('button'); play.type='button'; play.className='play-btn'; setPlayLabel(play,false);
      play.onclick=()=>togglePlay(c,play);
      const more=document.createElement('button'); more.type='button'; more.className='more-btn';
      more.setAttribute('aria-label','더 보기'); more.innerHTML=IC.more;
      more.onclick=()=>openMenu(titleOf(c),[
        {label:'제목 바꾸기', icon:IC.pen, onClick:()=>renameConvo(c)},
        {label:'그룹 지정', icon:IC.folder, onClick:()=>pickGroup(c)},
        {label:'카카오톡 공유하기', icon:IC.kakao, onClick:()=>shareConvo(c)},
        {label:'삭제', icon:IC.trash, danger:true, onClick:()=>askDelete(c)}
      ]);
      el.append(info,play,more);
      box.appendChild(el);
    });
  }

  /* 아래에서 올라오는 메뉴 */
  function openMenu(title, list){
    $('#menuTitle').textContent=title;
    const box=$('#menuList'); box.innerHTML='';
    list.forEach(it=>{
      const b=document.createElement('button'); b.type='button';
      b.className='menu-item'+(it.danger?' danger':'')+(it.on?' on':'');
      b.innerHTML=it.icon||''; b.appendChild(document.createTextNode(it.label));
      b.onclick=()=>{ $('#menuDlg').close(); it.onClick(); };
      box.appendChild(b);
    });
    $('#menuDlg').showModal();
  }
  $('#menuClose').onclick=()=>$('#menuDlg').close();

  /* 글자 입력 창 */
  function askText(o){
    return new Promise(res=>{
      const d=$('#inputDlg'), f=$('#inputField'), ok=$('#inputOk'), dg=$('#inputDanger');
      $('#inputTitle').textContent=o.title; f.value=o.value||''; f.placeholder=o.placeholder||''; $('#inputHint').textContent='';
      ok.textContent=o.okLabel||'저장';
      dg.hidden=!o.dangerLabel; dg.textContent=o.dangerLabel||'';
      let done=false; const fin=v=>{ if(done) return; done=true; if(d.open) d.close(); res(v); };
      ok.onclick=()=>{ const v=f.value.trim(); if(!v){ $('#inputHint').textContent='한 글자 이상 써 주세요'; f.focus(); return; } fin({action:'ok',value:v.slice(0,20)}); };
      f.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); ok.onclick(); } };
      $('#inputCancel').onclick=()=>fin(null);
      dg.onclick=()=>fin({action:'danger'});
      d.onclose=()=>fin(null);
      d.showModal(); setTimeout(()=>{ f.focus(); f.select(); },60);
    });
  }

  async function renameConvo(c){
    const r=await askText({title:'제목 바꾸기', value:titleOf(c), okLabel:'저장'});
    if(!r) return;
    const old=c.title; c.title=r.value;
    try{ await store.update(c.id,{title:c.title}); toast('제목을 바꿨어요'); }
    catch(e){ c.title=old; toast('저장하지 못했어요. 다시 해 주세요'); }
    drawItems();
  }
  function pickGroup(c){
    const list=groups.map(g=>({label:g.name, icon:dotHTML(gColor(g.id)), on:c.groupId===g.id, onClick:()=>setGroup(c,g.id)}));
    if(c.groupId && groupOf(c.groupId)) list.push({label:'그룹에서 빼기', icon:IC.out, onClick:()=>setGroup(c,null)});
    list.push({label:'새 그룹 만들기', icon:IC.plus, onClick:async()=>{ const g=await newGroup(true); if(g) setGroup(c,g.id); }});
    openMenu('그룹 지정',list);
  }
  async function setGroup(c,id){
    const old=c.groupId; c.groupId=id;
    try{ await store.update(c.id,{groupId:id}); toast(id?('“'+groupOf(id).name+'” 그룹에 넣었어요'):'그룹에서 뺐어요'); }
    catch(e){ c.groupId=old; toast('저장하지 못했어요. 다시 해 주세요'); }
    drawItems();
  }
  async function newGroup(forAssign){
    const r=await askText({title:'새 그룹 만들기', placeholder:'예: 어린이집 이야기', okLabel:'만들기'});
    if(!r) return null;
    const g={id:'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), name:r.value};
    groups.push(g);
    try{ await store.saveGroups(groups); }
    catch(e){ groups=groups.filter(x=>x!==g); toast('그룹을 만들지 못했어요. 다시 해 주세요'); return null; }
    if(!forAssign) activeGroup=g.id;
    renderTabs(); drawItems();
    toast('“'+g.name+'” 그룹을 만들었어요');
    return g;
  }
  $('#groupEditBtn').onclick=async()=>{
    const g=groupOf(activeGroup); if(!g) return;
    const r=await askText({title:'그룹 이름 바꾸기', value:g.name, okLabel:'저장', dangerLabel:'그룹 지우기'});
    if(!r) return;
    if(r.action==='ok'){
      const old=g.name; g.name=r.value;
      try{ await store.saveGroups(groups); toast('그룹 이름을 바꿨어요'); }catch(e){ g.name=old; toast('저장하지 못했어요. 다시 해 주세요'); }
    } else {
      const inG=items.filter(c=>c.groupId===g.id);
      groups=groups.filter(x=>x.id!==g.id);
      try{
        await store.saveGroups(groups);
        for(const c of inG){ c.groupId=null; await store.update(c.id,{groupId:null}); }
        toast('그룹을 지웠어요. 이야기는 전체에 그대로 있어요');
      }catch(e){ toast('지우지 못했어요. 다시 해 주세요'); }
      activeGroup='all';
    }
    renderTabs(); drawItems();
  };

  function toText(c){
    const lines=['[토토랑 나눈 이야기] '+titleOf(c), (c.name||'친구')+', '+fmtDate(c.endedAt), ''];
    (c.turns||[]).forEach(t=>lines.push((t.who==='kid'?(c.name||'친구'):'토토')+': '+t.text));
    return lines.join('\n');
  }
  async function shareConvo(c){
    const text=toText(c);
    if(navigator.share){
      try{ await navigator.share({title:titleOf(c),text}); return; }
      catch(e){ if(e && e.name==='AbortError') return; }
    }
    try{ await navigator.clipboard.writeText(text); toast('이야기를 복사했어요. 카카오톡 채팅방에 붙여 넣어 주세요'); return; }catch(e){}
    if(downloads){
      try{ await downloads.save({filename:'토토_'+titleOf(c).replace(/[\\/:*?"<>|]/g,'')+'.txt',data:text}); toast('파일로 저장했어요. 카카오톡에서 파일로 보내 주세요'); return; }catch(e){}
    }
    toast('여기서는 공유가 안 돼요. 브라우저에서 열어 주세요');
  }

  let delTarget=null;
  function askDelete(c){ delTarget=c; $('#delText').textContent='“'+titleOf(c)+'” 이야기를 지우면 되돌릴 수 없어요.'; $('#delDlg').showModal(); }
  $('#delNo').onclick=()=>$('#delDlg').close();
  $('#delYes').onclick=async()=>{
    const c=delTarget; $('#delDlg').close(); if(!c) return;
    try{ await store.remove(c.id); items=items.filter(x=>x.id!==c.id); voiceDB.removeConvo(c.id).catch(()=>{}); toast('지웠어요'); }catch(e){ toast('지우지 못했어요. 다시 해 주세요'); }
    drawItems();
  };

  /* 다시 듣기 */
  let playingBtn=null;
  function setPlayLabel(b,on){
    b.innerHTML=on?'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>멈추기'
                  :'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>다시 듣기';
  }
  function stopPlay(){
    hush();
    if(playingBtn){ playingBtn.classList.remove('playing'); setPlayLabel(playingBtn,false); playingBtn=null; }
  }
  async function togglePlay(c,btn){
    if(playingBtn===btn){ stopPlay(); return; }
    stopPlay(); unlockAudio();
    playingBtn=btn; btn.classList.add('playing'); setPlayLabel(btn,true);
    const my=btn;
    for(const t of (c.turns||[])){
      if(playingBtn!==my) return;
      if(t.who==='kid' && t.clip){
        let blob=null; try{ blob=await voiceDB.get(c.id+':'+t.clip); }catch(e){}
        if(playingBtn!==my) return;
        if(blob && await playBlob(blob)) continue;
        if(playingBtn!==my) return;
      }
      await speak(t.text, t.who==='kid'?'kid':'toto');
    }
    if(playingBtn===my) stopPlay();
  }

  /* ---------- 새 이야기 / 이름 ---------- */
  const nameInput=$('#nameInput'), nameGo=$('#nameGo');
  let pickedName=null;
  const AVA=['var(--yellow)','var(--green)','var(--blue)','var(--red)','var(--purple)'];
  function knownNames(){
    let a=[]; try{ a=JSON.parse(localStorage.getItem('toto-names')||'[]'); }catch(e){}
    if(!Array.isArray(a)) a=[];
    items.slice().sort((x,y)=>(y.endedAt||0)-(x.endedAt||0)).forEach(c=>{ if(c.name && !a.includes(c.name)) a.push(c.name); });
    return a.slice(0,8);
  }
  function rememberName(n){
    try{ let a=JSON.parse(localStorage.getItem('toto-names')||'[]'); if(!Array.isArray(a)) a=[];
      a=[n].concat(a.filter(x=>x!==n)).slice(0,8); localStorage.setItem('toto-names',JSON.stringify(a)); }catch(e){}
  }
  function chosenName(){ return (pickedName && pickedName!=='__new') ? pickedName : nameInput.value.trim().replace(/\s+/g,' '); }
  function renderNameDlg(){
    const names=knownNames(), has=names.length>0;
    $('#nameTitle').textContent= has?'누구랑 이야기할까?':'이름이 뭐야?';
    $('#nameSub').textContent= has?'지난번 이름이 골라져 있어요. 다른 친구면 “새 이름”을 눌러 주세요.':'토토가 이름을 불러 줄 거예요.';
    const box=$('#nameChips'); box.innerHTML=''; box.hidden=!has;
    names.forEach((n,i)=>{
      const b=document.createElement('button'); b.type='button'; b.className='chip name-chip'+(pickedName===n?' on':'');
      b.setAttribute('aria-pressed',pickedName===n?'true':'false');
      const av=document.createElement('span'); av.className='avatar'; av.style.background=AVA[i%AVA.length]; av.textContent=n.charAt(0);
      b.append(av, document.createTextNode(n));
      b.onclick=()=>{ pickedName=n; $('#nameHint').textContent=''; renderNameDlg(); };
      box.appendChild(b);
    });
    if(has){
      const nb=document.createElement('button'); nb.type='button'; nb.className='chip name-chip new'+(pickedName==='__new'?' on':'');
      nb.setAttribute('aria-pressed',pickedName==='__new'?'true':'false');
      nb.textContent='+ 새 이름';
      nb.onclick=()=>{ pickedName='__new'; renderNameDlg(); setTimeout(()=>nameInput.focus(),50); };
      box.appendChild(nb);
    }
    nameInput.hidden = has && pickedName!=='__new';
    const n=chosenName();
    nameGo.disabled=!n;
    nameGo.textContent = n ? rang(n)+' 시작하기' : '시작하기';
  }
  $('#newBtn').onclick=()=>{
    stopPlay(); nameInput.value=''; $('#nameHint').textContent='';
    const names=knownNames(); pickedName=names.length?names[0]:'__new';
    renderNameDlg(); $('#nameDlg').showModal();
    if(pickedName==='__new') setTimeout(()=>nameInput.focus(),50);
  };
  nameInput.addEventListener('input',()=>{ $('#nameHint').textContent=''; const n=chosenName(); nameGo.disabled=!n; nameGo.textContent=n?rang(n)+' 시작하기':'시작하기'; });
  nameInput.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); startChat(); } });
  $('#nameCancel').onclick=()=>$('#nameDlg').close();
  nameGo.onclick=startChat;

  function startChat(){
    const n=chosenName();
    if(!n){ $('#nameHint').textContent='이름을 꼭 써 주세요'; nameInput.hidden=false; nameInput.focus(); return; }
    rememberName(n);
    unlockAudio();
    $('#nameDlg').close();
    session++;
    convo={id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), name:n, startedAt:Date.now(), turns:[]};
    $('#who').textContent=rang(n)+' 토토';
    kidSaid.textContent='';
    $('#home').classList.remove('on'); $('#chat').classList.add('on'); fit();
    if(!dict && !SR && capsReady){ $('#typeRow').classList.add('show'); }
    const hi='안녕 '+callName(n)+'! 나는 토토야. 동그란 버튼 누르고 말해 줘!';
    convo.turns.push({who:'toto',text:hi});
    document.body.classList.add('fresh','starter');
    setState('idle'); say(hi);
    speak(hi,'toto');
  }

  $('#endBtn').onclick=endChat;
  async function endChat(){
    session++;
    clearTimeout(silenceTimer); clearTimeout(maxTimer);
    const wasListening=state==='listening';
    setState('idle');
    try{ if(wasListening){ if(dict) dict.stop(); if(rec){ rec.onend=null; rec.abort(); } } }catch(e){}
    rec=null;
    stopRecording();
    hush();
    const c=convo; convo=null;
    $('#chat').classList.remove('on'); $('#home').classList.add('on');
    if(c && c.turns.some(t=>t.who==='kid')){
      c.endedAt=Date.now();
      c.groupId=(activeGroup!=='all' && groupOf(activeGroup))?activeGroup:null;
      $('#list').innerHTML='<div class="loading">이야기를 저장하는 중…</div>';
      c.title=await makeTitle(c);
      try{ await store.save(c); toast('“'+c.title+'” 이야기를 저장했어요'); }catch(e){ toast('저장하지 못했어요. 다시 해 주세요'); }
    } else if(c){ toast('나눈 이야기가 없어서 저장하지 않았어요'); }
    renderList();
  }

  /* ---------- 아이 목소리 녹음 ---------- */
  /* 아이 목소리는 이 기기 안(IndexedDB)에만 저장해요. 서버로 보내지 않아요. */
  let micStream=null, recorder=null, chunks=[], recOK=true, recMime='';
  let actx=null, analyser=null, abuf=null;
  function pickMime(){
    const c=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/aac','audio/ogg;codecs=opus'];
    try{ for(const m of c) if(MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m; }catch(e){}
    return '';
  }
  async function startRecording(){
    if(!recOK || !navigator.mediaDevices || !window.MediaRecorder) return;
    try{
      const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(state!=='listening'){ st.getTracks().forEach(t=>t.stop()); return; }
      micStream=st;
      try{
        if(!actx) actx=new (window.AudioContext||window.webkitAudioContext)();
        if(actx.state==='suspended') actx.resume();
        const src=actx.createMediaStreamSource(st); analyser=actx.createAnalyser(); analyser.fftSize=512;
        src.connect(analyser); abuf=new Uint8Array(analyser.fftSize);
      }catch(e){ analyser=null; }
      recMime=pickMime(); chunks=[];
      recorder=new MediaRecorder(st, recMime?{mimeType:recMime,audioBitsPerSecond:24000}:undefined);
      recorder.ondataavailable=e=>{ if(e.data && e.data.size) chunks.push(e.data); };
      recorder.start();
    }catch(e){ recOK=false; releaseMic(); }
  }
  function stopRecording(){
    return new Promise(res=>{
      const r=recorder; recorder=null;
      let done=false; const fin=b=>{ if(done) return; done=true; chunks=[]; releaseMic(); res(b); };
      if(!r || r.state==='inactive'){ fin(null); return; }
      r.onstop=()=>fin(chunks.length?new Blob(chunks,{type:r.mimeType||recMime||'audio/webm'}):null);
      try{ r.stop(); }catch(e){ fin(null); }
      setTimeout(()=>fin(null),2000);
    });
  }
  function releaseMic(){
    analyser=null;
    try{ micStream && micStream.getTracks().forEach(t=>t.stop()); }catch(e){}
    micStream=null;
  }
  const voiceDB={
    p:null,
    open(){
      if(this.p) return this.p;
      this.p=new Promise((res,rej)=>{
        try{
          const r=indexedDB.open('toto-voice',1);
          r.onupgradeneeded=()=>r.result.createObjectStore('clips');
          r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error);
        }catch(e){ rej(e); }
      });
      return this.p;
    },
    async put(key,blob){ const d=await this.open(); return new Promise((res,rej)=>{ const tx=d.transaction('clips','readwrite'); tx.objectStore('clips').put(blob,key); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); },
    async get(key){ const d=await this.open(); return new Promise(res=>{ const q=d.transaction('clips').objectStore('clips').get(key); q.onsuccess=()=>res(q.result||null); q.onerror=()=>res(null); }); },
    async removeConvo(id){ const d=await this.open(); return new Promise(res=>{ const tx=d.transaction('clips','readwrite'); tx.objectStore('clips').delete(IDBKeyRange.bound(id+':', id+':\uffff')); tx.oncomplete=()=>res(); tx.onerror=()=>res(); }); }
  };
  let curAudio=null;
  function playBlob(blob){
    return new Promise(res=>{
      let url=null;
      try{ url=URL.createObjectURL(blob); }catch(e){ res(false); return; }
      const a=new Audio(url); curAudio=a;
      const pulse=setInterval(()=>bump(.55+Math.random()*.4),140);
      let done=false; const fin=ok=>{ if(done) return; done=true; clearInterval(pulse); try{ URL.revokeObjectURL(url); }catch(e){} if(curAudio===a) curAudio=null; res(ok); };
      a.onended=()=>fin(true); a.onerror=()=>fin(false);
      a.play().catch(()=>fin(false));
    });
  }

  /* ---------- 마이크 권한 안내 ---------- */
  let perms=null, micPerm='unknown';
  (async function(){
    try{ const s=await navigator.permissions.query({name:'microphone'}); micPerm=s.state; s.onchange=()=>{ micPerm=s.state; }; }catch(e){}
  })();
  function micSteps(){
    const ua=navigator.userAgent||'';
    if(/iPhone|iPad|iPod/i.test(ua)) return ['아이폰 “설정” 앱을 열어요','쓰고 있는 브라우저(Safari 또는 Chrome)를 눌러요','“마이크”를 허용으로 바꿔요','이 화면으로 돌아와 “다시 시도하기”를 눌러요'];
    if(/Android/i.test(ua)) return ['주소창 왼쪽 자물쇠(또는 설정) 아이콘을 눌러요','“권한”에서 마이크를 허용으로 바꿔요','그래도 안 되면 휴대폰 설정, 애플리케이션, 브라우저, 권한에서 마이크를 허용해요','“다시 시도하기”를 눌러요'];
    return ['주소창 왼쪽 자물쇠 아이콘을 눌러요','“마이크”를 허용으로 바꿔요','컴퓨터에 마이크가 연결돼 있는지 확인해요','“다시 시도하기”를 눌러요'];
  }
  function showMicHelp(kind){
    clearTimeout(silenceTimer); clearTimeout(maxTimer);
    stopRecording();
    setState('idle'); say('마이크가 꺼져 있나 봐. 어른한테 켜 달라고 해 줘!');
    $('#micTitle').textContent = kind==='nodevice' ? '마이크를 찾을 수 없어요' : '마이크를 쓸 수 없어요';
    $('#micWhy').textContent = kind==='nodevice'
      ? '마이크가 연결돼 있는지 확인해 주세요.\n다른 앱이 마이크를 쓰고 있지 않은지도 확인해 주세요.'
      : '토토가 아이 이야기를 들으려면 마이크가 필요해요.\n보호자분이 마이크 사용을 허용해 주세요.';
    const ol=$('#micSteps'); ol.innerHTML='';
    micSteps().forEach(t=>{ const li=document.createElement('li'); li.textContent=t; ol.appendChild(li); });
    $('#micOpen').hidden=!perms;
    if(!$('#micDlg').open) $('#micDlg').showModal();
  }
  $('#micOpen').onclick=async()=>{
    try{ await perms.manage(); }
    catch(e){ toast('화면 위 메뉴의 권한 설정에서 받아쓰기(마이크)를 켜 주세요'); return; }
    try{ const st=await perms.state('dictation'); if(st==='granted'){ $('#micDlg').close(); toast('이제 토토에게 말할 수 있어요'); } }catch(e){}
  };
  $('#micRetry').onclick=()=>{ $('#micDlg').close(); unlockAudio(); hush(); document.body.classList.remove('fresh'); if(convo) startListening(); };
  $('#micType').onclick=()=>{ $('#micDlg').close(); $('#typeRow').classList.add('show'); setTimeout(()=>$('#typeInput').focus(),60); };
  $('#grownDlg').addEventListener('close',hush);

  /* ---------- 듣기 ---------- */
  function wireDictation(){
    dict.onPartial(({text})=>{ if(state!=='listening')return; partialText=text||''; heard=heard||!!partialText.trim(); showKid((finalText+' '+partialText).trim()); bump(.9); armSilence(); });
    dict.onFinal(({text})=>{ if(state!=='listening')return; finalText+=(finalText?' ':'')+(text||''); partialText=''; heard=true; showKid(finalText); bump(1); armSilence(); });
    dict.onState(({state:st})=>{ if(st==='idle' && state==='listening') finishListening(true); });
  }
  function startListening(){
    finalText=''; partialText=''; heard=false; kidSaid.textContent=''; srBase='';
    setState('listening'); say('응응, 듣고 있어!');
    clearTimeout(maxTimer); maxTimer=setTimeout(()=>finishListening(), MAX_LISTEN);
    clearTimeout(silenceTimer); silenceTimer=setTimeout(()=>finishListening(), 8000);
    startRecording();
    if(dict){
      dict.start().catch(err=>{
        if(err && err.code==='not_granted'){ showMicHelp('denied'); return; }
        setState('idle');
        say('앗, 다시 한 번 버튼을 눌러 줘!');
      });
      return;
    }
    try{
      rec=new SR(); rec.lang='ko-KR'; rec.interimResults=true; rec.continuous=true;
      rec.onresult=e=>{
        let f='', p='';
        for(let i=0;i<e.results.length;i++){ const t=e.results[i][0].transcript; if(e.results[i].isFinal) f+=t; else p+=t; }
        f=(srBase?srBase+' ':'')+f;
        finalText=f; partialText=p; heard=true; showKid((f+' '+p).trim()); bump(1); armSilence();
      };
      rec.onsoundstart=()=>bump(.6);
      rec.onerror=e=>{
        if(e.error==='audio-capture'){ if(micStream){ recOK=false; } else { showMicHelp('nodevice'); } return; }
        if(e.error==='not-allowed'||e.error==='service-not-allowed'){ showMicHelp('denied'); }
      };
      rec.onend=()=>{
        if(state!=='listening') return;
        /* 브라우저가 중간에 듣기를 멈춰도 2분이 안 됐으면 이어서 들어요 */
        if(Date.now()-listenStart < MAX_LISTEN-1500){
          srBase=(finalText+' '+partialText).trim(); partialText='';
          try{ rec.start(); return; }catch(e){}
        }
        finishListening(true);
      };
      rec.start();
    }catch(e){ setState('idle'); say('앗, 다시 한 번 버튼을 눌러 줘!'); }
  }
  /* 느리게 말해도 괜찮아요: 조금 쉬면 “천천히 말해도 돼”라고 기다려 주고,
     “음…”, “그러니까”처럼 말이 이어질 것 같으면 더 오래 기다려요. */
  const LISTEN_SAY='응응, 듣고 있어!', NUDGE_SAY='응응, 천천히 말해도 돼!';
  let nudgeTimer=null;
  function showKid(t){ kidSaid.textContent = t.length>90 ? '…'+t.slice(-90) : t; }
  function armSilence(){
    clearTimeout(silenceTimer); clearTimeout(nudgeTimer);
    if(bubble.textContent===NUDGE_SAY) say(LISTEN_SAY);
    const txt=(finalText+' '+partialText).trim();
    const more=/(음+|어+|엄+|그러니까|그리고|근데|있잖아|그래서|그게|그런데|왜냐면|했는데|인데|는데)\s*$/.test(txt);
    nudgeTimer=setTimeout(()=>{ if(state==='listening') say(NUDGE_SAY); },1500);
    silenceTimer=setTimeout(()=>{ if(state==='listening') finishListening(); }, more?4500:3000);
  }
  async function finishListening(fromEngine){
    if(state!=='listening') return;
    const my=session;
    clearTimeout(silenceTimer); clearTimeout(maxTimer);
    setState('thinking');
    try{
      if(dict && !fromEngine) await Promise.race([dict.stop(), new Promise(r=>setTimeout(r,1500))]);
      if(rec && !fromEngine){ rec.onend=null; rec.stop(); }
    }catch(e){}
    rec=null;
    const clip=await stopRecording();
    if(my!==session) return;
    respond((finalText+' '+partialText).trim(), my, clip);
  }

  /* ---------- 대답 ---------- */
  /* 토토 성격(프롬프트)은 서버(netlify/functions/chat.mjs)로 옮겼어요. 브라우저에는 규칙만 보내지 않아요. */
  async function respond(text, my, clipBlob){
    if(!convo) return;
    if(!text){ await speakLine('어? 잘 안 들렸어. 버튼 누르고 한 번 더 말해 줄래?', my); return; }
    kidSaid.textContent='“'+(text.length>90?'…'+text.slice(-90):text)+'”';
    const kidTurn={who:'kid',text};
    if(clipBlob && clipBlob.size>800){
      const cid='k'+Date.now().toString(36);
      kidTurn.clip=cid;
      voiceDB.put(convo.id+':'+cid, clipBlob).catch(()=>{ delete kidTurn.clip; });
    }
    convo.turns.push(kidTurn);
    document.body.classList.remove('starter');
    setState('thinking'); say('음…');
    const sp=createSpeaker('toto');
    let pushed=0, shown='', began=false, capped=false;
    /* 글이 들어오는 대로 문장 단위로 바로 말해요. 기다리는 시간이 짧아져요. */
    const feed=(full, final)=>{
      if(capped || my!==session || !convo) return;
      let t=cleanStream(full||'');
      if(t.length>240){
        const head=t.slice(0,240);
        const k=Math.max(head.lastIndexOf('. '),head.lastIndexOf('! '),head.lastIndexOf('? '));
        t=k>40?head.slice(0,k+1):head; final=true; capped=true;
      }
      if(!t.trim()) return;
      if(!began){ began=true; setState('speaking'); }
      shown=t; say(t.trim());
      const rest=t.slice(pushed);
      let cut=0;
      if(final) cut=rest.length;
      else { const re=/[.!?~…]+\s+/g; let m; while((m=re.exec(rest))) cut=m.index+m[0].length; }
      if(cut>0){ splitSentences(rest.slice(0,cut)).forEach(s=>sp.push(s)); pushed+=cut; }
    };
    if(sample){
      try{
        const name=convo.name;
        const turns=convo.turns.slice(-12).map(m=>({who:m.who,text:m.text}));
        const r=await sample({task:'reply',name,turns},{onText:({text:tx})=>{ if(tx && !/^Thinking/i.test(tx)) feed(tx,false); }});
        if(r && r.text) feed(r.text,true);
      }catch(e){}
    }
    if(my!==session || !convo){ sp.close(); return; }
    if(shown.trim()) feed(shown,true); else feed(fallback(text),true);
    sp.close();
    convo.turns.push({who:'toto',text:shown.trim()});
    await sp.done();
    if(my===session) setState('idle');
  }
  function cleanStream(t){
    return t.replace(/^\s*토토\s*[:：]\s*/,'').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,'')
      .replace(/["“”*#()]/g,'').replace(/\s*\n+\s*/g,' ').replace(/[ \t]+/g,' ').replace(/^\s+/,'');
  }
  function fallback(t){
    if(/무서|아파|때리|다쳤/.test(t)) return '그랬구나, 많이 놀랐겠다. 엄마나 아빠, 선생님한테 지금 꼭 말해 보자. 나도 네 편이야.';
    if(/슬퍼|울었|속상/.test(t)) return '속상했구나. 나도 그럴 때 있어. 숨 크게 후 하고 불어 볼까?';
    if(/화나|짜증/.test(t)) return '진짜 화났구나! 우리 같이 주먹 꽉 쥐었다가, 확 펴 볼까?';
    if(/좋아|좋았|재밌|재미|신나|신났|기뻐|기뻤/.test(t)) return '우와, 좋았겠다! 나도 같이 하고 싶다. 뭐가 제일 재밌었어?';
    return '그랬구나! 말해 줘서 고마워. 조금 더 이야기해 줄래?';
  }

  /* ---------- 목소리 ---------- */
  const hasSynth='speechSynthesis' in window;
  let voices=[];
  function loadVoices(){ try{ voices=speechSynthesis.getVoices(); }catch(e){} }
  if(hasSynth){ loadVoices(); speechSynthesis.onvoiceschanged=loadVoices; }
  /* 목소리 목록이 다 불러와질 때까지 기다려요. 안 기다리면 첫 마디만 다른 기본 목소리로 나와요. */
  const hasKo=()=>voices.some(v=>/^ko/i.test(v.lang));
  let vReady=null;
  function voicesReady(){
    if(hasKo()) return Promise.resolve();
    if(vReady) return vReady;
    vReady=new Promise(res=>{
      let done=false; const fin=()=>{ if(done) return; done=true; loadVoices(); res(); };
      try{ speechSynthesis.addEventListener('voiceschanged',fin,{once:true}); }catch(e){}
      setTimeout(fin,1200);
    });
    return vReady;
  }
  if(hasSynth) voicesReady();
  /* 기기 음성 중에서 남자 목소리를 먼저 고르고, 한 번 고른 목소리는 계속 써요 */
  let lockedURI=null;
  try{ lockedURI=localStorage.getItem('toto-voice-uri3'); }catch(e){}
  const MALE=/InJoon|Hyunsu|Hyeonsu|Minsu|Jian|Bong|Gook|남성|남자|\bmale\b|\bman\b|ko-kr-x-koc|ko-kr-x-kod/i;
  function isMale(v){ return !!v && MALE.test((v.name||'')+' '+(v.voiceURI||'')); }
  function koVoice(){
    const ko=voices.filter(v=>/^ko/i.test(v.lang)); if(!ko.length) return null;
    if(lockedURI){ const f=ko.find(v=>v.voiceURI===lockedURI); if(f) return f; }
    const score=v=>{ const n=v.name||''; let s=0;
      if(isMale(v)) s+=100;
      if(/premium|프리미엄/i.test(n)) s+=60; if(/enhanced|향상/i.test(n)) s+=50; if(/siri/i.test(n)) s+=45;
      if(/neural|natural|online/i.test(n)) s+=40; if(/google/i.test(n)) s+=25; if(v.localService) s+=35; return s; };
    const best=ko.slice().sort((a,b)=>score(b)-score(a))[0];
    lockedURI=best.voiceURI; try{ localStorage.setItem('toto-voice-uri3',lockedURI); }catch(e){}
    return best;
  }
  let unlocked=false;
  function unlockAudio(){
    try{ window.TotoPlatform && TotoPlatform.unlockAudio && TotoPlatform.unlockAudio(); }catch(e){}
    if(unlocked) return; unlocked=true;
    try{ if(hasSynth){ const u=new SpeechSynthesisUtterance(' '); u.volume=0; speechSynthesis.speak(u); } }catch(e){}
  }
  async function speakLine(text, my){
    if(my!==undefined && my!==session) return;
    setState('speaking'); say(text);
    try{ await speak(text,'toto'); }catch(e){}
    if(my===undefined || my===session) setState('idle');
  }

  let soundOn=true;
  try{ soundOn=localStorage.getItem('toto-sound')!=='off'; }catch(e){}
  let voicePref=null;
  try{ voicePref=localStorage.getItem('toto-voice2'); }catch(e){}
  let hinted=false, speakGen=0, synthBroken=false;
  let babyOn=true;
  try{ babyOn=localStorage.getItem('toto-baby')!=='off'; }catch(e){}
  /* 아기 말투: 소리로 들리는 말만 혀짧은 발음으로 바꿔요. 화면 글씨는 그대로예요. */
  function babyTalk(t){
    if(!babyOn || !t) return t;
    const name=convo&&convo.name;
    if(name && t.includes(name)) return t.split(name).map(babyCore).join(name);
    return babyCore(t);
  }
  function babyCore(t){
    const a=[...t], S=0xAC00;
    const isH=c=>{ if(!c) return false; const k=c.charCodeAt(0); return k>=S&&k<=0xD7A3; };
    const dec=c=>{ const k=c.charCodeAt(0)-S; return [Math.floor(k/588),Math.floor((k%588)/28),k%28]; };
    const com=(c,j,o)=>String.fromCharCode(S+c*588+j*28+o);
    for(let i=0;i<a.length-1;i++){
      if(!isH(a[i])||!isH(a[i+1])) continue;
      const [c,j,o]=dec(a[i]), [c2,j2,o2]=dec(a[i+1]);
      if((o===19||o===20)&&c2===11){ a[i]=com(c,j,0); a[i+1]=com(4,j2,o2); }
    }
    const CHO={9:4,10:4,12:3,13:4,14:16};
    for(let i=0;i<a.length;i++){
      if(!isH(a[i])) continue;
      const [c,j,o]=dec(a[i]);
      if(CHO[c]!==undefined) a[i]=com(CHO[c],j,o);
    }
    for(let i=0;i<a.length;i++){
      if(!isH(a[i])) continue;
      if(i===a.length-1 || /[.!~…]/.test(a[i+1])){
        const [c,j,o]=dec(a[i]);
        if(o===0 && (j===0||j===4)) a[i]=com(c,j,21);
      }
    }
    return a.join('');
  }
  const isClaudeVoice=id=>id==='rounded'||id==='airy'||id==='buttery'||id==='glassy';
  let lockedEngine=null;
  try{ const le=localStorage.getItem('toto-engine'); if(le==='synth'||le==='tts') lockedEngine=le; }catch(e){}
  function lockEngine(e){ if(lockedEngine===e) return; lockedEngine=e; try{ localStorage.setItem('toto-engine',e); }catch(_){} }
  function unlockEngine(){ lockedEngine=null; try{ localStorage.removeItem('toto-engine'); }catch(_){} }
  /* 기본은 기기 목소리예요. 높이를 조절해서 남자아이처럼 만들 수 있어요. */
  /* CLOVA(서버 목소리)가 켜져 있으면 기본으로 써요. 보호자가 기기 목소리를 고르면 그걸 써요. */
  function currentVoice(){ if(voicePref==='child') return 'child'; return (tts && (isClaudeVoice(voicePref) || !voicePref)) ? 'rounded' : 'child'; }
  function pickEngine(){
    if(lockedEngine==='tts' && tts) return 'tts';
    if(lockedEngine==='synth' && hasSynth) return 'synth';
    if(currentVoice()!=='child' && tts) return 'tts';
    if(hasSynth && !synthBroken) return 'synth';
    return tts?'tts':'none';
  }
  function ttsVoice(){ const v=currentVoice(); return isClaudeVoice(v)?v:'rounded'; }
  const readWait=t=>new Promise(r=>setTimeout(r,1200+t.length*110));
  function hush(){
    speakGen++;
    try{ if(curAudio){ const a=curAudio; curAudio=null; a.pause(); a.dispatchEvent(new Event('ended')); } }catch(e){}
    try{ speechSynthesis.cancel(); }catch(e){}
    try{ tts&&tts.stop(); }catch(e){}
  }
  function splitSentences(t){
    return (t.match(/[^.!?~…]+[.!?~…]*\s*|[.!?~…]+\s*/g)||[t]).map(s=>s.trim()).filter(Boolean);
  }

  /* 문장을 차례로 이어서 말해요. 문장 사이가 끊기지 않게 미리 줄 세워 둬요. */
  function createSpeaker(who){
    const g=speakGen;
    let eng=soundOn?pickEngine():'none';
    const sent=[]; let chain=Promise.resolve(), started=false, first=true, switched=false, watch=null, closeRes;
    const closedP=new Promise(r=>closeRes=r);
    const pulse=setInterval(()=>{ if(g===speakGen && state==='speaking') bump(.5+Math.random()*.45); },140);
    const live=()=>g===speakGen;
    function restartWith(next){
      if(switched||!live()) return; switched=true;
      const lockOK=(lockedEngine==='tts'&&tts)||(lockedEngine==='synth'&&hasSynth&&!synthBroken);
      eng=(lockOK && next!=='none' && next!==lockedEngine)?'none':next; first=true; chain=Promise.resolve();
      sent.slice().forEach(s=>send(s));
    }
    function viaSynth(text){
      return new Promise(res=>{
        let done=false; const fin=()=>{ if(!done){ done=true; res(); } };
        const go=()=>{
          if(!live()){ fin(); return; }
          try{
            const v=koVoice();
            if(!v && hasKo()){ fin(); return; }
            const u=new SpeechSynthesisUtterance(text);
            u.lang='ko-KR'; if(v){ u.voice=v; u.lang=v.lang; }
            /* 같은 사람처럼 들리도록 높이와 빠르기는 항상 같게 */
            const male=isMale(v);
            u.pitch=male?(babyOn?1.5:1.35):(babyOn?1.3:1.15);
            u.rate=babyOn?.92:.97;
            u.onstart=()=>{ started=true; lockEngine('synth'); };
            u.onboundary=()=>{ started=true; bump(1); };
            u.onend=fin; u.onerror=fin;
            setTimeout(fin, 6000+text.length*300);
            speechSynthesis.speak(u);
            if(speechSynthesis.paused) speechSynthesis.resume();
          }catch(e){ fin(); }
        };
        if(hasKo()) go(); else voicesReady().then(go);
      });
    }
    function viaTts(text,isFirst){
      const line={text,voice:ttsVoice(),language:'ko',rate:babyOn?.93:1.02};
      let p; try{ p=isFirst?tts.speak([line]):tts.add([line]); }catch(e){ p=Promise.reject(e); }
      return p.then(()=>{ started=true; lockEngine('tts'); },(e)=>{
        if(!started && live()) restartWith((e&&e.code==='not_granted')?'none':(hasSynth&&!synthBroken?'synth':'none'));
      });
    }
    function send(text){
      const isFirst=first; first=false;
      if(eng==='synth'){
        if(isFirst){
          try{ if(speechSynthesis.speaking||speechSynthesis.pending) speechSynthesis.cancel(); }catch(e){}
          clearTimeout(watch);
          watch=setTimeout(()=>{ if(!started && live()){ synthBroken=true; try{ speechSynthesis.cancel(); }catch(e){} restartWith(tts?'tts':'none'); } },2500);
        }
        const p=viaSynth(text); chain=Promise.all([chain,p]);
      } else if(eng==='tts'){
        const p=viaTts(text,isFirst); chain=Promise.all([chain,p]);
      } else {
        const prev=chain; chain=prev.then(()=>live()?readWait(text):null);
      }
    }
    return {
      push(s){ s=(s||'').trim(); if(!s||!live()) return; if(who==='toto') s=babyTalk(s); sent.push(s); send(s); },
      close(){ closeRes(); },
      async done(){
        await closedP;
        while(true){ const c=chain; await c; if(c===chain) break; }
        clearTimeout(watch); clearInterval(pulse);
        if(soundOn && eng==='none' && !hinted && live() && sent.length){ hinted=true; toast('토토 목소리가 안 들려요. 무음 모드를 끄고 소리를 키워 주세요'); }
      }
    };
  }
  function speak(text, who){
    const sp=createSpeaker(who);
    splitSentences(text).forEach(s=>sp.push(s));
    sp.close();
    return sp.done();
  }

  /* 소리 켜기/끄기 */
  function paintSound(){
    const b=$('#soundBtn'); if(!b) return;
    b.setAttribute('aria-pressed', soundOn?'true':'false');
    b.setAttribute('aria-label', soundOn?'토토 목소리 끄기':'토토 목소리 켜기');
    b.classList.toggle('off', !soundOn);
  }
  $('#soundBtn').addEventListener('click',()=>{
    soundOn=!soundOn;
    try{ localStorage.setItem('toto-sound', soundOn?'on':'off'); }catch(e){}
    if(!soundOn) hush(); else unlockAudio();
    paintSound();
    toast(soundOn?'토토 목소리를 켰어요':'토토 목소리를 껐어요. 글로만 보여요');
  });
  paintSound();

  /* 목소리 고르기 (보호자 안내 안) */
  function renderVoiceChips(){
    const box=$('#voiceChips'); box.innerHTML='';
    const cur=currentVoice();
    const ko=hasSynth?voices.filter(v=>/^ko/i.test(v.lang)):[];
    const curDev=(cur==='child')?koVoice():null;
    const short=n=>(n||'').replace(/Microsoft |Google |\(.*?\)| - .*$/g,'').trim().slice(0,14);
    const add=(label,on,pick)=>{
      const b=document.createElement('button'); b.type='button'; b.className='chip'+(on?' on':'');
      b.textContent=label; b.setAttribute('aria-pressed',on?'true':'false');
      b.onclick=()=>{
        pick(); unlockEngine(); synthBroken=false;
        try{ localStorage.setItem('toto-voice2',voicePref); if(lockedURI) localStorage.setItem('toto-voice-uri3',lockedURI); }catch(e){}
        unlockAudio(); renderVoiceChips(); hush();
        if(!soundOn){ toast('스피커가 꺼져 있어요. 대화 화면에서 켜 주세요'); return; }
        speak('안녕! 나는 토토야. 오늘 기분은 어때?','toto');
      };
      box.appendChild(b);
    };
    ko.forEach((v,i)=>add((isMale(v)?'남자 목소리 ':'목소리 ')+(i+1)+(short(v.name)?' ('+short(v.name)+')':''), !!curDev&&v.voiceURI===curDev.voiceURI, ()=>{ voicePref='child'; lockedURI=v.voiceURI; }));
    if(!ko.length && hasSynth) add('기기 목소리', cur==='child', ()=>{ voicePref='child'; });
    if(tts) add('CLOVA 남자아이 목소리', cur!=='child', ()=>{ voicePref='rounded'; });
    const hasMale=ko.some(isMale);
    $('#voiceNote').textContent = '고른 목소리로 계속 같은 토토가 말해요. '
      + (cur!=='child' ? 'CLOVA 목소리는 서버에서 만든 자연스러운 남자아이 목소리예요.' : hasMale ? '남자 목소리를 고르면 남자아이처럼 들려요.'
                 : '이 기기에는 남자 음성이 없어서 다른 음성을 높여서 말해요. 아이폰은 설정, 손쉬운 사용, 음성 콘텐츠, 음성, 한국어에서 남자 음성을 받은 뒤 여기서 골라 주세요.');
  }
  $('#grownBtn').addEventListener('click',renderVoiceChips);
  function renderTalkChips(){
    const box=$('#talkChips'); box.innerHTML='';
    [{on:true,label:'아기 말투'},{on:false,label:'또박또박 말투'}].forEach(o=>{
      const b=document.createElement('button'); b.type='button'; b.className='chip'+(o.on===babyOn?' on':'');
      b.textContent=o.label; b.setAttribute('aria-pressed', o.on===babyOn?'true':'false');
      b.onclick=()=>{
        babyOn=o.on; try{ localStorage.setItem('toto-baby', babyOn?'on':'off'); }catch(e){}
        unlockAudio(); renderTalkChips(); hush();
        if(!soundOn){ toast('스피커가 꺼져 있어요. 대화 화면에서 켜 주세요'); return; }
        speak('안녕! 나는 토토야. 우리 같이 놀자! 사랑해.','toto');
      };
      box.appendChild(b);
    });
  }
  $('#grownBtn').addEventListener('click',renderTalkChips);
  $('#closeDlg').addEventListener('click',hush);

  /* ---------- 토토 꾸미기 화면 ---------- */
  let draft=null, dressTab='skin';
  function saveLook(){
    try{ localStorage.setItem('toto-look',JSON.stringify(look)); }catch(e){}
    if(store.col){ store.col.doc('_look').set({look:Object.assign({},look)}).catch(()=>{}); }
  }
  async function loadLookRemote(){
    if(!store.col) return;
    try{
      const d=await timeout(store.col.doc('_look').get(),8000);
      if(d.exists){ look=sanitizeLook((d.data()||{}).look); try{ localStorage.setItem('toto-look',JSON.stringify(look)); }catch(e){} renderTotos(); }
    }catch(e){}
  }
  function openDress(){
    stopPlay(); draft=Object.assign({},look); dressTab='skin';
    $('#home').classList.remove('on'); $('#dress').classList.add('on');
    buildDressRows(); refreshDress(); $('#dressRows').scrollTop=0;
    requestAnimationFrame(scrollSelectedIntoView);
  }
  function closeDress(save){
    if(save){ look=sanitizeLook(draft); saveLook(); }
    draft=null; hush();
    $('#dress').classList.remove('on'); $('#home').classList.add('on');
    renderTotos();
    if(save){ toast('토토가 새 모습이 됐어요!'); if(soundOn){ unlockAudio(); speak('우와, 고마워! 나 멋지지?','toto'); } }
  }
  /* 글을 몰라도 고를 수 있게: 줄마다 그림 아이콘 + 옆으로 넘기는 그림 목록 */
  const CROP={skin:'40 34 160 160',eyes:'72 58 96 96',nose:'84 86 72 72',mouth:'84 104 72 72',hair:'14 -14 212 212',hairColor:'14 -14 212 212',hat:'46 -24 148 148',glasses:'44 44 152 152',earring:'14 94 68 68',sticker:'0 -24 220 224'};
  const CAT_IC={
    skin:'<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="5" fill="#F3C29A"/><circle cx="16" cy="9" r="5" fill="#9A6644"/><circle cx="12" cy="16" r="5" fill="#2E8BFF"/></svg>',
    eyes:'<svg viewBox="0 0 24 24"><path d="M2.5 12 Q12 3 21.5 12 Q12 21 2.5 12 Z" fill="#fff" stroke="#17171A" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="#17171A"/><circle cx="13.3" cy="10.7" r="1.1" fill="#fff"/></svg>',
    nose:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#FFE0C7"/><path d="M12 6 L9 15 Q12 17.5 15 15" fill="none" stroke="#17171A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    mouth:'<svg viewBox="0 0 24 24"><path d="M4 9 H20 Q20 20 12 20 Q4 20 4 9 Z" fill="#17171A"/><path d="M8 17 Q12 14 16 17 Q14 20 12 20 Q10 20 8 17Z" fill="#FF6F91"/></svg>',
    hair:'<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="8" fill="#FFE0C7"/><path d="M4 14 C3 3 21 3 20 14 C17 10 14 9 12 9 C10 9 7 10 4 14Z" fill="#7A4B2A"/></svg>',
    hairColor:'<svg viewBox="0 0 24 24"><path d="M12 2.5 C12 2.5 5 10.5 5 15 a7 7 0 0 0 14 0 C19 10.5 12 2.5 12 2.5Z" fill="#FF4F4F"/><path d="M8.5 15 a3.5 3.5 0 0 0 3.5 3.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".8"/></svg>',
    hat:'<svg viewBox="0 0 24 24"><path d="M3 18 V7 L8 12 L12 4 L16 12 L21 7 V18 Z" fill="#FFC21F" stroke="#E9A800" stroke-width="1.2" stroke-linejoin="round"/><circle cx="12" cy="14" r="1.8" fill="#FF4F4F"/></svg>',
    glasses:'<svg viewBox="0 0 24 24"><circle cx="7" cy="13" r="4.6" fill="#17171A"/><circle cx="17" cy="13" r="4.6" fill="#17171A"/><path d="M11.4 12.5 Q12 11.5 12.6 12.5" fill="none" stroke="#17171A" stroke-width="1.6"/></svg>',
    earring:'<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4.5" fill="#FFE0C7"/><circle cx="12" cy="16.5" r="4.5" fill="none" stroke="#FFC21F" stroke-width="2.4"/></svg>',
    acc:'<svg viewBox="0 0 24 24"><path d="M5 11 V3.5 L8.5 6.5 L12 2 L15.5 6.5 L19 3.5 V11 Z" fill="#FFC21F" stroke="#E9A800" stroke-width="1" stroke-linejoin="round"/><circle cx="7.5" cy="17" r="4" fill="#17171A"/><circle cx="16.5" cy="17" r="4" fill="#17171A"/><path d="M11.4 16.4 Q12 15.5 12.6 16.4" fill="none" stroke="#17171A" stroke-width="1.5"/></svg>',
    sticker:'<svg viewBox="0 0 24 24"><polygon points="12,2 14.8,8.6 22,9.3 16.6,14.1 18.2,21.2 12,17.5 5.8,21.2 7.4,14.1 2,9.3 9.2,8.6" fill="#FFC21F" stroke="#E9A800" stroke-width="1" stroke-linejoin="round"/></svg>'
  };
  const NONE_MARK='<span class="none-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M6 18 L18 6"/></svg></span>';
  const CHECK='<span class="opt-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 l4.5 4.5 L19 7.5"/></svg></span>';
  /* 모자, 안경, 귀걸이는 한 줄에서 여러 개 고를 수 있어요 (같은 종류는 하나만) */
  const ACC_KEYS=['hat','glasses','earring','sticker'];
  const ROWS=['skin','eyes','nose','mouth','hair','hairColor','acc'];
  function rowOptions(k){
    if(k!=='acc') return LOOK_OPTS[k].list.map(([id,label])=>({key:k,id,label,crop:CROP[k]}));
    const out=[{key:'acc',id:'none',label:'없음',crop:'20 -24 200 200'}];
    ACC_KEYS.forEach(ak=>LOOK_OPTS[ak].list.forEach(([id,label])=>{ if(id!=='none') out.push({key:ak,id,label:LOOK_OPTS[ak].label+' '+label,crop:CROP[ak]}); }));
    return out;
  }
  const optOn=o=>o.key==='acc' ? ACC_KEYS.every(k=>draft[k]==='none') : draft[o.key]===o.id;
  function buildDressRows(){
    const box=$('#dressRows'); box.innerHTML='';
    ROWS.forEach(k=>{
      const row=document.createElement('div'); row.className='dress-row'; row.dataset.key=k;
      const label=k==='acc'?'소품':LOOK_OPTS[k].label;
      const ic=document.createElement('div'); ic.className='row-ic';
      ic.innerHTML='<span class="ic">'+CAT_IC[k]+'</span>';
      const lb=document.createElement('span'); lb.className='lbl'; lb.textContent=label; ic.appendChild(lb);
      const sc=document.createElement('div'); sc.className='row-scroll'; sc.setAttribute('role','group'); sc.setAttribute('aria-label',label);
      rowOptions(k).forEach(o=>{
        const b=document.createElement('button'); b.type='button'; b.className='opt'; b.setAttribute('aria-label',o.label);
        b._opt=o;
        b.onclick=()=>{
          if(o.key==='acc') ACC_KEYS.forEach(ak=>draft[ak]='none');
          else if(k==='acc') draft[o.key]=(draft[o.key]===o.id)?'none':o.id;
          else draft[o.key]=o.id;
          refreshDress(); popPreview();
        };
        sc.appendChild(b);
      });
      row.append(ic,sc); box.appendChild(row);
    });
  }
  function popPreview(){ const p=$('#dressPreview'); p.classList.remove('dress-pop'); void p.offsetWidth; p.classList.add('dress-pop'); }
  /* 썸네일은 얼굴 없이 그 부분(오브제)만 크게 보여줘요 */
  function onlyCrop(key,id){
    const C={
      eyes:'84 90 72 32', nose:'108 110 24 24', mouth:'96 124 48 38',
      hair:{tuft:'98 14 46 42', spiky:'72 2 96 68', bowl:'40 20 160 92', curly:'34 26 172 92', pigtail:'14 28 212 82'},
      hat:{crown:'78 6 84 48', party:'88 -24 64 74', cap:'44 22 178 72'},
      glasses:'78 86 84 40', earring:'35 128 26 26'
    }[key];
    return (C && typeof C==='object') ? C[id] : C;
  }
  function thumbSVG(o){
    if(o.id==='none') return '';
    if(o.key==='skin') return '<svg class="swatch" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="'+colorOf(SKINS,o.id)+'" stroke="rgba(0,0,0,.08)" stroke-width="1.5"/></svg>';
    if(o.key==='hairColor') return '<svg class="swatch" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4 C20 4 9 17 9 24.5 a11 11 0 0 0 22 0 C31 17 20 4 20 4Z" fill="'+colorOf(HAIRC,o.id)+'"/><path d="M14.5 25 a5.5 5.5 0 0 0 5.5 5.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></svg>';
    if(o.key==='sticker'){
      const st=(cx,cy,r)=>'<polygon points="'+starPts(cx,cy,r)+'" fill="#FFC21F" stroke="#E9A800" stroke-width=".8" stroke-linejoin="round"/>';
      const face='<circle cx="20" cy="20" r="15" fill="var(--g1)" stroke="var(--g2)" stroke-width="1.5"/>';
      const body = o.id==='cheek' ? face+st(12.5,24,6.5)
        : o.id==='brow' ? face+st(20,11,6.5)
        : '<path d="'+sparklePath(11,13,7)+'" fill="#FFC21F"/><path d="'+sparklePath(30,11,4.5)+'" fill="#FFC21F"/><path d="'+sparklePath(27,29,6)+'" fill="#FFC21F"/><path d="'+sparklePath(10,31,3.5)+'" fill="#FFC21F"/>';
      return '<svg class="swatch" viewBox="0 0 40 40" aria-hidden="true">'+body+'</svg>';
    }
    const tmp={}; tmp[o.key]=o.id;
    return totoSVG('static mini part', Object.assign({},draft,tmp), onlyCrop(o.key,o.id), o.key);
  }
  function refreshDress(){
    $('#dressPreview').innerHTML=totoSVG('static', draft);
    document.querySelectorAll('#dressRows .opt').forEach(b=>{
      const o=b._opt, on=optOn(o);
      b.classList.toggle('on',on); b.setAttribute('aria-pressed',on?'true':'false');
      b.innerHTML=thumbSVG(o)+(o.id==='none'?NONE_MARK:'')+(on?CHECK:'');
    });
  }
  function scrollSelectedIntoView(){
    document.querySelectorAll('#dressRows .row-scroll').forEach(sc=>{
      const on=sc.querySelector('.opt.on'); if(!on) return;
      sc.scrollLeft=Math.max(0, on.offsetLeft-sc.clientWidth/2+on.offsetWidth/2);
    });
  }
  $('#dressBtn').onclick=openDress;
  $('#heroToto').onclick=openDress;
  $('#dressCancel').onclick=()=>closeDress(false);
  $('#dressDone').onclick=()=>closeDress(true);
  $('#dressRandom').onclick=()=>{
    Object.keys(LOOK_OPTS).forEach(k=>{
      const l=LOOK_OPTS[k].list;
      const pick=l[Math.floor(Math.random()*l.length)][0];
      draft[k]=(['hat','glasses','earring','sticker'].includes(k) && Math.random()<.4)?'none':pick;
    });
    refreshDress(); popPreview(); scrollSelectedIntoView();
  };
  $('#dressReset').onclick=()=>{ draft=Object.assign({},DEF_LOOK); refreshDress(); popPreview(); scrollSelectedIntoView(); };

  /* ---------- 대화 시작 예시 ---------- */
  const K='#17171A';
  const STARTERS=[
    {text:'오늘 신나는 일 있었어', color:'var(--yellow)', face:'<path d="M10 18 Q16 24 22 18" fill="none" stroke="'+K+'" stroke-width="2.4" stroke-linecap="round"/>'},
    {text:'나 속상한 일 있어', color:'var(--blue)', face:'<path d="M11 22 Q16 17 21 22" fill="none" stroke="'+K+'" stroke-width="2.4" stroke-linecap="round"/>'},
    {text:'나 화가 났어', color:'var(--red)', face:'<path d="M9 10 L14 12.5 M23 10 L18 12.5" stroke="'+K+'" stroke-width="2.2" stroke-linecap="round"/><path d="M12 21 H20" stroke="'+K+'" stroke-width="2.4" stroke-linecap="round"/>'},
    {text:'무서운 꿈 꿨어', color:'var(--purple)', face:'<circle cx="16" cy="20.5" r="2.6" fill="none" stroke="'+K+'" stroke-width="2.2"/>'},
    {text:'우리 같이 놀자!', color:'var(--green)', face:'<path d="M10 17 H22 Q22 24 16 24 Q10 24 10 17 Z" fill="'+K+'"/>'}
  ];
  (function(){
    const row=$('#starterRow');
    STARTERS.forEach(s=>{
      const b=document.createElement('button'); b.type='button'; b.className='starter-chip';
      b.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="'+s.color+'"/>'
        +'<circle cx="11.5" cy="14" r="2" fill="'+K+'"/><circle cx="20.5" cy="14" r="2" fill="'+K+'"/>'+s.face+'</svg>';
      b.appendChild(document.createTextNode(s.text));
      b.addEventListener('click',()=>{
        if(state!=='idle' || !convo) return;
        unlockAudio(); hush();
        document.body.classList.remove('fresh');
        respond(s.text, session);
      });
      row.appendChild(b);
    });
  })();

  /* ---------- 버튼 ---------- */
  talkBtn.addEventListener('click',()=>{
    unlockAudio();
    if(state==='idle'){
      document.body.classList.remove('fresh');
      hush();
      if(micPerm==='denied' && !dict){ showMicHelp('denied'); return; }
      if(!dict && !SR){ $('#typeRow').classList.add('show'); $('#typeInput').focus(); return; }
      startListening();
    } else if(state==='listening'){ finishListening(); }
  });
  function sendTyped(){
    const i=$('#typeInput'); const t=i.value.trim(); if(!t||state!=='idle'||!convo) return;
    unlockAudio(); i.value=''; respond(t, session);
  }
  $('#typeSend').addEventListener('click',sendTyped);
  $('#typeInput').addEventListener('keydown',e=>{ if(e.key==='Enter') sendTyped(); });
  const gd=$('#grownDlg');
  $('#grownBtn').onclick=()=>gd.showModal();
  $('#closeDlg').onclick=()=>gd.close();

  /* ---------- 파장 ---------- */
  const cv=$('#wave'), ctx=cv.getContext('2d');
  function fit(){ const d=window.devicePixelRatio||1; cv.width=cv.clientWidth*d; cv.height=cv.clientHeight*d; ctx.setTransform(d,0,0,d,0,0); }
  fit(); addEventListener('resize',fit);
  const LAYERS=[{b:30,a:.8,f:.9,s:.0011,p:0,o:.28},{b:46,a:1,f:1.2,s:-.0015,p:2,o:.45},{b:64,a:.7,f:.7,s:.0019,p:4,o:1}];
  function draw(ts){
    const base= state==='listening'?.16 : state==='speaking'?.12 : state==='thinking'?.08 : .05;
    if(state==='listening' && analyser && abuf){
      try{ analyser.getByteTimeDomainData(abuf); let s=0; for(let i=0;i<abuf.length;i++){ const v=(abuf[i]-128)/128; s+=v*v; } bump(Math.min(1, Math.sqrt(s/abuf.length)*5)); }catch(e){}
    }
    target=Math.max(base,target*0.9); level+=(target-level)*0.16;
    document.body.style.setProperty('--lvl',level.toFixed(2));
    const w=cv.clientWidth, h=cv.clientHeight;
    if(w){
      ctx.clearRect(0,0,w,h);
      const tone=getComputedStyle(document.body).getPropertyValue('--tone').trim()||'#FFDA1F';
      const amp=6+level*30, t=ts||0;
      LAYERS.forEach(L=>{
        ctx.beginPath(); ctx.moveTo(0,h);
        for(let x=0;x<=w+4;x+=4){
          const k=x/w;
          const y=L.b + Math.sin(k*Math.PI*2*L.f + t*L.s + L.p)*amp*L.a + Math.sin(k*Math.PI*4.3 + t*L.s*1.7)*amp*.25;
          ctx.lineTo(x,y);
        }
        ctx.lineTo(w,h); ctx.closePath();
        ctx.fillStyle=tone; ctx.globalAlpha=L.o; ctx.fill();
      });
      ctx.globalAlpha=1;
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  /* ---------- 바텀시트: ✕ 버튼, 손잡이 끌어내리기, 바깥 누르기로 닫기 ---------- */
  document.querySelectorAll('dialog').forEach(d=>{
    const grab=document.createElement('div'); grab.className='sheet-grab'; grab.setAttribute('aria-hidden','true'); grab.innerHTML='<span></span>';
    const x=document.createElement('button'); x.type='button'; x.className='sheet-x'; x.setAttribute('aria-label','닫기');
    x.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    d.prepend(x); d.prepend(grab);
    x.onclick=()=>d.close();
    d.addEventListener('click',e=>{
      if(e.target!==d) return;
      const r=d.getBoundingClientRect();
      if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right) d.close();
    });
    let y0=null, dy=0, t0=0;
    const down=e=>{ y0=e.clientY; dy=0; t0=Date.now(); d.style.transition='none'; try{ e.currentTarget.setPointerCapture(e.pointerId); }catch(_){} };
    const move=e=>{ if(y0===null) return; dy=Math.max(0,e.clientY-y0); d.style.transform='translateY('+dy+'px)'; };
    const up=()=>{
      if(y0===null) return;
      const v=dy/Math.max(1,Date.now()-t0); y0=null;
      d.style.transition='transform .2s ease';
      if(dy>90 || (dy>30 && v>.6)){
        d.style.transform='translateY(100%)';
        setTimeout(()=>{ d.close(); d.style.transform=''; d.style.transition=''; },190);
      } else { d.style.transform=''; }
    };
    [grab, d.querySelector('h2')].forEach(el=>{
      if(!el) return;
      el.style.touchAction='none';
      el.addEventListener('pointerdown',down); el.addEventListener('pointermove',move);
      el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up);
    });
  });

  setState('idle');
})();
