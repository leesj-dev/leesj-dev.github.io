# leesj.me

Astro와 Tailwind CSS로 빌드하는 정적 블로그. Node 24와 npm을 사용합니다.

- `npm ci`로 의존성을 설치합니다.
- `npm run dev`로 개발 서버를 엽니다.
- `npm test`로 타입 검사, 정적 빌드, 생성된 페이지 검사를 실행합니다.
- `npm run preview`로 빌드 결과를 확인합니다.

## 글 작성

Pages CMS의 글 컬렉션은 `content/<slug>/index.md`를 편집합니다. 폴더 이름은 글 주소와 Utterances 댓글에 사용합니다. 카테고리는 공백으로 구분합니다. 작성 시각은 한국 시간입니다. `draft: true`인 글은 빌드에서 제외되지만 Git에는 남습니다.

수식이 있는 글은 Source 모드에서 편집합니다. 인라인은 `$x$`, 블록은 별도 줄의 `$$`로 감쌉니다. 통화 기호는 `\$`로 이스케이프합니다. 수식, 상대 경로 이미지, HTML이 포함된 글은 시각 편집기에서 저장하기 전에 별도 브랜치에서 변경 내용을 확인합니다.

기존 이미지는 글과 같은 폴더에 둡니다. Pages CMS 신규 업로드는 `static/uploads`에 저장합니다.

## PASAT

카테고리가 `PASAT`인 글은 글 목록 대신 `/pasat/<번호>/`에 문제 화면으로 실립니다. 제목은 `Pyeon–Ahn SAT (번호) 이름` 형식으로 쓰고, 과목은 `tags`에 적습니다. 본문에는 `문제`, `해설`, `정답`, `History` 제목(`##`)이 있어야 하며, 빠지면 빌드가 실패합니다. `Comment`는 없어도 됩니다.

## 프로젝트

`src/projects.ts`에서 순서, 설명, 링크를 관리하고 이미지는 `src/assets/projects`에 둡니다.

## 음악

`content/music.json`이 곡 순서와 파일 경로를 관리합니다. 기본값은 `static/music`입니다. R2에 같은 `music/` 경로로 파일을 복사하고 공개 도메인에서 재생과 PDF 열기를 확인한 뒤 `PUBLIC_MEDIA_ORIGIN`에 HTTPS 원본 주소를 지정합니다. 로컬 빌드에는 환경 변수, GitHub Actions에는 저장소 변수를 사용합니다. 기존 파일은 이전 확인 후 별도로 정리합니다.

`follow`가 있는 곡은 재생 위치를 따라가는 악보를 보여 줍니다. `content/scores.json`에 MuseScore 원본 이름을 적고 `node scripts/score.mjs Band_1`을 실행하면 `static/scores`에 악보가 생깁니다. MuseScore 4가 필요하며, 음원의 템포가 악보와 다른 구간은 `sync`에 `[악보의 초, 음원의 초]`로 적습니다.

## 배포

GitHub Pages의 빌드 소스를 GitHub Actions로 설정하면 `master` 푸시 때 검사를 통과한 `dist/`를 배포합니다. PR에서는 검사만 실행합니다. 실제 도메인은 `https://leesj.me`입니다.
