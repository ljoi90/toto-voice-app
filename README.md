# 토토랑 이야기해요 (Netlify 독립 배포판)

## 접속 방식: 링크 공개형 (로그인/비밀번호 없음)

배포 후 생성되는 Netlify 주소를 공유하면 링크를 가진 누구나 접속할 수 있어요. 앱 자체에는 로그인이나 비밀번호 화면이 없습니다. 따라서 링크가 다른 사람에게 전달될 수 있고, API 함수도 공개 사이트에서 호출될 수 있습니다. `ALLOWED_ORIGINS`는 다른 사이트에서의 호출을 제한하는 용도이지, 가족 구성원 인증 기능은 아닙니다. API 제공자/Netlify의 사용량 한도를 설정해 주세요.

미취학 아이의 마음 이야기를 듣고 공감해 주는 또래 친구 **토토** 웹앱이에요.
Claude Artifact로 만든 앱의 기능과 디자인을 그대로 옮겼어요.

## 1. 폴더 구조

```
toto-app/
├─ netlify.toml               Netlify 설정 (배포 폴더, 함수 폴더, 보안 헤더)
├─ package.json               로컬 실행/배포 명령
├─ .env.example               환경 변수 예시 (키는 서버에만)
├─ .gitignore
├─ README.md
├─ public/                    브라우저로 가는 파일 (정적 사이트)
│  ├─ index.html              화면 구조
│  ├─ favicon.svg             토토 아이콘
│  ├─ css/style.css           모든 디자인
│  └─ js/
│     ├─ platform.js          Artifact 전용 기능을 대신하는 연결 파일
│     └─ app.js               앱 전체 동작
└─ netlify/
   ├─ functions/              서버 함수 (API 키는 여기서만 사용)
   │  ├─ chat.mjs             /api/chat       토토 대답 + 이야기 제목 (Claude API, 스트리밍)
   │  ├─ tts.mjs              /api/tts        CLOVA Voice 목소리(mp3)
   │  └─ tts-config.mjs       /api/tts-config CLOVA 사용 가능 여부만 알려 줌
   └─ lib/
      └─ shared.mjs           함수 공통 도우미 (출처 확인, 요청 횟수 제한)
```

## 2. Artifact 전용 기능 → 독립 웹앱 대체

| Artifact 기능 | 하던 일 | 독립 웹앱에서 |
|---|---|---|
| `sample` (Claude에게 묻기) | 토토 대답, 이야기 제목 | `/api/chat` 함수 → Claude API. 키는 서버 환경 변수 `ANTHROPIC_API_KEY`. 대답은 스트리밍으로 첫 문장부터 바로 말해요. 토토 성격(프롬프트)도 서버로 옮겨서 브라우저에 보이지 않아요. |
| `tts` (Claude 목소리) | 자연스러운 목소리 | `/api/tts` 함수 → **네이버 CLOVA Voice**. 키가 없으면 자동으로 기기 목소리만 써요. 보호자 안내의 “Claude 목소리” 자리는 “CLOVA 남자아이 목소리”가 돼요. |
| `dictation` (받아쓰기) | 아이 말 글자로 바꾸기 | 브라우저 **Web Speech API** (원래 앱에 있던 대체 경로를 그대로 써요). 크롬, 사파리, 삼성 인터넷에서 동작해요. 안 되는 브라우저는 “글로 쓰기” 칸이 나와요. |
| `db` + `user` (계정 저장소) | 이야기, 그룹, 토토 모습 저장 | **이 기기 저장소(localStorage)**. 원래 앱에 있던 기기 저장 경로를 그대로 써요. |
| (기기 저장) | 아이 녹음 | **IndexedDB** (원래와 같아요. 이 기기 안에만 저장) |
| `downloads` | 파일로 저장 | `Blob` + `<a download>` |
| `permissions` | 권한 설정 창 열기 | 일반 웹에서는 열 수 없어요. 마이크 안내 창의 “권한 설정 바로 열기”는 자동으로 숨겨지고, 기기별 허용 방법과 “다시 시도하기”는 그대로 있어요. |

> 계정마다, 여러 기기에서 이야기를 같이 보려면 로그인과 서버 저장소가 필요해요.
> 나중에 Supabase나 Firebase 같은 저장소를 붙이면 `app.js`의 `store` 객체(목록, 저장, 수정, 삭제, 그룹)만 바꾸면 돼요.
> 아이 녹음은 개인정보라 지금처럼 기기 안에만 두는 걸 권해요.

## 3. 로컬에서 실행

```bash
npm install
cp .env.example .env        # ANTHROPIC_API_KEY 등을 채워요
npm run dev                 # http://localhost:8888
```

- 마이크는 `https` 또는 `localhost`에서만 동작해요.
- `.env` 파일은 깃에 올리지 마세요. (`.gitignore`에 들어 있어요)

## 4. Netlify에 배포

1. 이 폴더를 GitHub 저장소에 올려요.
2. Netlify에서 **Add new site → Import an existing project**로 저장소를 골라요.
3. 빌드 설정은 `netlify.toml`이 알아서 해요. (Build command 비움, Publish directory `public`)
4. **Site configuration → Environment variables**에 값을 넣어요.
   - 필수: `ANTHROPIC_API_KEY`
   - 선택: `ANTHROPIC_MODEL` (기본 `claude-haiku-5-5`)
   - CLOVA: `CLOVA_CLIENT_ID`, `CLOVA_CLIENT_SECRET`, `CLOVA_SPEAKER`
   - 남용 막기: `ALLOWED_ORIGINS` (예: `https://내사이트.netlify.app`)
5. **Deploys → Trigger deploy**로 다시 배포해요.

CLI로 할 때:

```bash
npx netlify login
npx netlify init
npm run deploy:prod
```

## 5. 네이버 CLOVA Voice 연결

1. 네이버 클라우드 플랫폼 콘솔에서 **CLOVA Voice**를 신청하고 Application을 등록해요.
2. 받은 **Client ID / Client Secret**을 Netlify 환경 변수 `CLOVA_CLIENT_ID`, `CLOVA_CLIENT_SECRET`에 넣어요.
3. `CLOVA_SPEAKER`에 남자아이 목소리 이름을 넣어요. (기본값 `nhajun`. 콘솔의 보이스 목록에서 실제 이름을 꼭 확인하세요.)
4. 다시 배포하면 앱이 `/api/tts-config`로 확인하고 **CLOVA 목소리를 기본으로** 써요.
   - 보호자 안내에서 “기기 목소리”를 고르면 기기 목소리로 바뀌어요.
   - 키를 지우면 자동으로 기기 목소리로 돌아가요.

흐름: `브라우저 → /api/tts(Netlify 함수, 키 사용) → CLOVA → mp3 → 브라우저 재생`
키는 함수 안에서만 쓰고, 브라우저에는 mp3만 가요.

목소리 조절: `CLOVA_PITCH`(-5 높게 ~ 5 낮게), `CLOVA_ALPHA`(음색 -5 ~ 5).
아기 말투(혀짧은 발음)를 켜 두면 CLOVA도 바뀐 글자를 읽어요.

참고 문서: https://api.ncloud-docs.com/docs/ai-naver-clovavoice-ttspremium

## 6. 남용 막기

`/api/chat`, `/api/tts`는 공개 주소라 누구나 부를 수 있어요. 그래서 이렇게 막아 두었어요.

- 프롬프트는 서버에서 만들어요. 브라우저는 이름과 대화만 보내서, 다른 용도로 쓰기 어려워요.
- 글자 수 제한 (대화 한 줄 2,000자, 이름 20자, 목소리 500자)
- `ALLOWED_ORIGINS`로 우리 사이트에서 온 요청만 받기
- IP별 1분 요청 횟수 제한 (`CHAT_RATE_PER_MIN`, `TTS_RATE_PER_MIN`, 함수 인스턴스별 최선 노력 방식)
- 더 확실하게 막으려면 Netlify의 요청 제한(Rate limiting) 기능이나 Claude API 콘솔의 사용량 한도를 함께 쓰세요.

## 7. 안전 안내

- 토토는 비밀로 하자고 하지 않고, 위험한 이야기를 들으면 엄마, 아빠, 선생님께 알리도록 이끌어요. (규칙은 `netlify/functions/chat.mjs`)
- 전문 상담이나 치료를 대신하지 않아요.
- 아이 녹음과 대화는 이 기기 안에만 저장돼요.
