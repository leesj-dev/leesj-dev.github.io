# leesj.me

Astro와 Tailwind CSS로 빌드하는 정적 블로그. Node 26과 npm을 사용합니다.

- `npm ci`로 의존성을 설치합니다.
- `npm run dev`로 개발 서버를 엽니다.
- `npm test`로 타입 검사, 정적 빌드, 생성된 페이지 검사를 실행합니다.
- `npm run preview`로 빌드 결과를 확인합니다.

## 관리 화면

`npm run dev`를 실행하면 글, 프로젝트, PASAT, 음악, 사진을 고치는 화면이 함께 열립니다. 개발 서버를 켠 맥에서만 열리고 빌드한 사이트에는 들어가지 않습니다. 적은 내용은 바로 파일에 저장되며, 커밋하고 푸시해야 사이트에 반영됩니다.

| 화면                                   | 파일                                          |
| -------------------------------------- | --------------------------------------------- |
| `http://localhost:4321/posts/edit/`    | `content/posts/<주소>/index.md`               |
| `http://localhost:4321/pasat/edit/`    | `content/pasat/pasat-q<번호>/index.md`        |
| `http://localhost:4321/music/edit/`    | `content/music.json`                          |
| `http://localhost:4321/photos/edit/`   | `content/photos.json`, `content/regions.json` |
| `http://localhost:4321/projects/edit/` | `content/projects.json`                       |

개발 서버에서 사이트를 보면 머리글에 `편집` 단추가 있어, 지금 보는 글이나 화면의 관리 화면으로 바로 갑니다.

About은 관리 화면이 없으므로 `content/about.json`을 직접 고칩니다.

추가하거나 바꾼 사진과 음원은 R2의 `leesj-media` 버킷에도 올립니다. 먼저 `npx wrangler login`으로 로그인해야 합니다. 올리지 못한 파일은 화면 위에 이유와 함께 표시되고, `다시 올리기`를 누르면 다시 올립니다. 사진이나 곡을 빼도 R2의 파일은 지우지 않습니다.

화면은 `src/admin`에, 파일을 읽고 쓰는 코드는 `scripts/admin`에 있습니다.

## 글 작성

새 글의 주소는 폴더 이름이 되며, 글 주소와 Utterances 댓글, 조회수에 사용합니다. 카테고리는 공백으로 구분합니다. 작성 시각은 한국 시간입니다. 새 글은 초안으로 시작하고, `draft: true`인 글은 빌드에서 제외되지만 Git에는 남습니다.

본문은 1초 동안 입력이 없으면 저장됩니다. 고치지 않은 부분의 원문은 바꾸지 않습니다. HTML과 각주처럼 편집기가 표현하지 못하는 부분은 원문 그대로 보이며, 누르면 고칠 수 있습니다. `원문`을 누르면 글 전체를 Markdown으로 고칩니다.

본문에 Markdown을 치거나 붙여 넣으면 서식이 되고, 복사하면 Markdown으로 나갑니다. 인라인 수식은 `$x$`, 블록 수식은 별도 줄에 `$$x$$`를 치거나 `$$`를 치고 Enter를 눌러 넣습니다. `$5`와 `$6`처럼 `$`의 안쪽이 빈칸이거나 닫는 `$` 뒤에 숫자가 오면 글자로 남습니다. 기호를 글자로 적으려면 `\*`처럼 백슬래시를 붙입니다. 원문에서는 통화 기호를 `\$`로 이스케이프합니다.

기존 이미지는 글과 같은 폴더에 있습니다. 새로 넣은 이미지는 `static/uploads`에, 표지는 `static/uploads/covers`에 저장합니다.

## 링크 미리보기

글의 미리보기 그림은 빌드할 때 표지의 가운데를 1200×630으로 잘라 만듭니다. 첫 화면은 `static/og.jpg`, 목록 페이지는 `static/og`의 그림을 씁니다. 페이지 이름을 바꾸거나 페이지를 더하면 `scripts/og.mjs`를 고치고 `node scripts/og.mjs`로 다시 만듭니다. Chrome이 필요합니다.

## 프로젝트

`content/projects.json`에서 설명과 링크를 관리하고 이미지는 `src/assets/projects`에, 이미지 뒤에 까는 도안은 `src/assets/projects/backgrounds`에 둡니다. 파일에 적힌 순서대로 실립니다. `/projects/edit/`에서 줄 앞의 손잡이를 끌어 순서를 바꾸고, 줄을 누르면 내용과 이미지를 고칩니다. 새 프로젝트는 초안으로 시작하며, `draft: true`인 항목은 사이트에 싣지 않습니다. `started`는 시작한 달로 About의 연혁에도 쓰이고, `updated`는 마지막으로 기능이나 내용을 고친 달입니다. `languages`에 언어를 여러 개 적으면 `+`로 이어서 보이고, `stack`에는 프로젝트의 특징이 되는 프레임워크와 라이브러리만 적고 Vite나 Tailwind CSS 같은 공통 도구는 뺍니다. 비공개 저장소는 `repo`를 비웁니다. `site`까지 비우면 카드에 링크가 없습니다.

`/projects/stacks/`는 프로젝트마다 기술 스택, 쓰는 서비스, SLOC, 커밋 수를 비교합니다. 실행하는 곳과 서비스는 `content/stacks.json`에 직접 적고, 프로젝트 이름이 `content/projects.json`과 같아야 합니다. 화면이 있는 프로젝트는 `frontend`와 `backend`를 나누어 적습니다. CLI나 내부 도구처럼 둘 다 적지 않은 프로젝트는 `content/projects.json`의 `stack`을 백엔드 열에 보여 줍니다. 아이콘은 [Simple Icons](https://simpleicons.org)에서 이름으로 찾으며, 상표 이름과 다르게 적은 것은 `src/tech.ts`에서 이어 줍니다. Simple Icons에 없는 로고는 `src/assets/tech`에 두고 같은 파일에 적습니다. SLOC와 커밋 수는 아래 명령이 `content/metrics.json`에 다시 씁니다. 저장소를 상위 폴더에서 찾고 없으면 GitHub에서 받으며, [cloc](https://github.com/AlDanial/cloc)이 있어야 합니다. 생성 코드는 `.gitattributes`의 `linguist-generated`, 파일 앞의 생성 표시, `content/stacks.json`의 `exclude`로 뺍니다. 저장소가 없는 프로젝트는 Git에 올리지 않는 `scripts/metrics.local.json`에 소스 파일의 경로를 적으며, 이 파일이 없으면 지난번에 센 값을 그대로 둡니다. Mac에서는 `scripts/metrics-daily.sh`가 매일 낮 12시에 다시 세고, 값이 바뀌면 커밋해서 push합니다. `scripts/metrics-app.sh`로 작업 전용 앱을 만들고(처음 실행할 때 폴더 접근을 허용해야 합니다), `scripts/com.leesj.metrics.plist`를 `~/Library/LaunchAgents`에 복사하고 `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.leesj.metrics.plist`로 등록하며, 결과는 `~/Library/Logs/leesj-metrics.log`에 남습니다.

```bash
npm run metrics
```

## PASAT

`content/pasat`의 글은 `/pasat/<번호>/`에 문제 화면으로 실립니다. 본문에는 `문제`, `해설`, `정답`, `History` 제목(`##`)이 있어야 하며, 빠지면 빌드가 실패합니다. `Comment`는 없어도 됩니다. 관리 화면은 이 제목을 기준으로 본문을 나누어 보여 줍니다.

## 음악

`content/music.json`이 곡 순서와 파일 경로를 관리합니다. 관리 화면에서는 줄 앞의 손잡이를 끌거나, 손잡이에서 위아래 화살표 키를 눌러 순서를 바꿉니다. 음원은 `static/music`에 두고 R2에 올리며, Git에는 넣지 않습니다. 배포한 사이트는 `PUBLIC_MEDIA_ORIGIN`(GitHub 저장소 변수)의 주소에서 음원을 받습니다. 저장소를 새로 받으면 음원이 없으므로, 개발 서버에서 들으려면 R2의 `music/` 파일을 `static/music`에 내려받습니다.

`follow`가 있는 곡은 재생 위치를 따라가는 악보를 보여 줍니다. `content/scores.json`에 MuseScore 원본 이름을 적고 `node scripts/score.mjs Band_1`을 실행하면 `static/scores`에 악보가 생깁니다. MuseScore 4가 필요하며, 음원의 템포가 악보와 다른 구간은 `sync`에 `[악보의 초, 음원의 초]`로 적습니다.

## 사진

- `content/photos.json`: 사진마다 설명(`alt`), 지역(`region`), 세부 장소(`spot`), 촬영 정보를 적습니다. `thumbhash`는 사진을 받는 동안 보여 줄 흐린 미리보기이며 자동으로 만들어집니다. 설명이 비어 있으면 빌드가 멈춥니다.
- `content/regions.json`: 여러 지역을 `"도쿄": "일본"`처럼 한 이름으로 묶습니다. 적지 않은 지역은 지역 이름으로 묶입니다.
- `static/photos`: 긴 변 640, 1280, 2560px의 AVIF이고, 원본이 충분히 크면 3840px도 있습니다. 위치를 비롯한 메타데이터는 옮기지 않으며, Git에는 넣지 않습니다.

사진 앱에 같은 곳이나 같은 때에 찍은 사진이 있으면 장소를 추천합니다. 이때 개발 서버를 실행한 터미널에 전체 디스크 접근 권한이 필요합니다. 사진 처리에는 exiftool을 씁니다. 명령으로도 사진을 추가하고 뺄 수 있습니다.

```bash
node scripts/photos.mjs ~/Pictures/DSC06474.jpg
node scripts/photos.mjs kyoto=~/Pictures/DSC06474.jpg
node scripts/photos.mjs --remove dsc06474
```

## 첫 화면

`/`는 스크롤하면 문이 열리는 도입 장면(`src/components/Night.astro`)과 글 목록을, `/posts/`는 글 목록만 보여 줍니다. 장면은 `src/lib/night.ts`가 `src/lib/night`의 GLSL 셰이더를 엮어 WebGL2로 그립니다. 하늘, 호수, 열차, 풀, 꽃은 그때그때 계산하고, 먼 산과 방의 조명은 Blender로 미리 구해 `static/intro/gl`에 둡니다. 화면 주사율을 따라가지 못하면 해상도를 낮춥니다.

장면이 준비될 때까지는 첫 프레임을 옮긴 그림(`first`)을 보여 줍니다. WebGL2를 쓸 수 없거나, 15초 안에 준비되지 않거나, 도중에 WebGL이 끊기면 스크롤 길이는 그대로 두고 `first`에서 마지막 장면 그림(`final`)으로 넘어갑니다. 준비하다가 WebGL이 끊긴 기기는 `localStorage`의 `night-crashed`에 적어 두고 30일 동안 그림만 씁니다. 동작 줄이기를 켰으면 마지막 장면 그림(`final`, `ridge`)만 한 화면으로 보여 줍니다. 세로 화면은 `-m`을 씁니다.

장면의 원본은 `scripts/intro/scene.py`입니다. 배치나 재질을 바꾸면 `night.ts`와 셰이더의 값도 맞추고 아래 명령으로 자산을 다시 만듭니다.

```bash
cd scripts/intro
blender -b --factory-startup -P webgl_export.py -- data
blender -b --factory-startup -P webgl_export.py -- far 4096 48
blender -b --factory-startup -P webgl_export.py -- near 4096 48
blender -b --factory-startup -P webgl_export.py -- room
blender -b --factory-startup -P webgl_export.py -- door
uv run --no-project --with pillow --with numpy --with scipy --with imagecodecs python webgl_encode.py ../../static/intro/gl
blender -b --factory-startup -P scene.py -- 2880 1800 128 final
blender -b --factory-startup -P scene.py -- 2880 1800 24 ridge
uv run --no-project --with pillow --with numpy --with scipy --with imagecodecs python encode.py ../../static/intro
node first.mjs out/first.png # 개발 서버를 띄운 채로 실행
uv run --no-project --with pillow --with numpy --with scipy --with imagecodecs python encode.py ../../static/intro first
```

이미 있는 `out/f*.png`는 건너뛰므로 처음부터 다시 그릴 때는 `out`을 비웁니다.

## 조회수

`worker`의 Cloudflare Worker가 `https://leesj.me/api/views/<글 폴더 이름>`에서 조회수를 세고 D1에 저장합니다. 음악 페이지의 이름은 `music`입니다. 새 글은 따로 등록하지 않아도 배포된 `/views.json`에 있으면 처음 읽힐 때부터 셉니다. 글 폴더 이름을 바꾸면 조회수가 이어지지 않습니다.

Google Analytics의 조회수처럼 글을 열 때마다 세며, `leesj.me`가 아닌 곳에서는 읽기만 합니다. API가 응답하지 않으면 숫자를 표시하지 않습니다.

Worker나 `worker/migrations`를 고치면 다음 명령으로 배포합니다. GitHub Actions는 Worker를 배포하지 않습니다. 초기 조회수는 `0001_views.sql`로 이미 넣었으므로, 숫자를 바꾸려면 새 마이그레이션을 추가합니다.

```bash
npx wrangler d1 migrations apply DB --remote -c worker/wrangler.jsonc
npx wrangler deploy -c worker/wrangler.jsonc
```

## 배포

GitHub Pages의 빌드 소스를 GitHub Actions로 설정하면 `master` 푸시 때 검사를 통과한 `dist/`를 배포합니다. PR에서는 검사만 실행합니다. 실제 도메인은 `https://leesj.me`입니다.

## 라이선스

이 저장소는 [MIT 라이선스](LICENSE)를 따르되, 코드에만 적용합니다. `src`, `scripts`, `worker`, `tests`, 설정 파일, `static`의 Python 스크립트는 자유롭게 가져다 쓸 수 있습니다.

창작물과 글꼴에는 다른 조건이 적용됩니다.

- `content`의 글과 데이터, `static`과 `src/assets`의 음원, 악보, 사진, 그림, 문서의 저작권은 저작자에게 있습니다. 옮기거나 고쳐 쓰려면 먼저 허락을 받아 주세요. Remix 음원의 원곡은 각 원저작자의 것입니다.
- 글꼴은 각자의 라이선스를 따릅니다. `static/fonts`의 Pretendard는 [SIL Open Font License 1.1](static/fonts/OFL.txt)입니다.
