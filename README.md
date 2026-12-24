# leesj.me

Astro와 Tailwind CSS로 빌드하는 정적 블로그. Node 26과 npm을 사용합니다.

- `npm ci`로 의존성을 설치합니다.
- `npm run dev`로 개발 서버를 엽니다.
- `npm test`로 타입 검사, 정적 빌드, 생성된 페이지 검사를 실행합니다.
- `npm run preview`로 빌드 결과를 확인합니다.

## 웹에서 편집

[Pages CMS](https://app.pagescms.org)에서 글, Projects, PASAT, Music, About을 편집합니다. 저장하면 `master`에 커밋되고, 검사를 통과하면 배포됩니다. 형식이 맞지 않으면 배포가 멈추고 기존 사이트가 유지됩니다. 편집 화면은 `.pages.yml`에서 정합니다.

| 메뉴     | 파일                                   |
| -------- | -------------------------------------- |
| 글       | `content/posts/<주소>/index.md`        |
| Projects | `content/projects.json`                |
| PASAT    | `content/pasat/pasat-q<번호>/index.md` |
| Music    | `content/music.json`                   |
| About    | `content/about.json`                   |

## 글 작성

새 글은 `주소`에 적은 이름으로 폴더가 생깁니다. 폴더 이름은 글 주소와 Utterances 댓글, 조회수에 사용합니다. 카테고리는 공백으로 구분합니다. 작성 시각은 한국 시간입니다. `draft: true`인 글은 빌드에서 제외되지만 Git에는 남습니다.

수식이 있는 글은 Source 모드에서 편집합니다. 인라인은 `$x$`, 블록은 별도 줄의 `$$`로 감쌉니다. 통화 기호는 `\$`로 이스케이프합니다. 수식, 상대 경로 이미지, HTML이 포함된 글은 시각 편집기에서 저장하기 전에 별도 브랜치에서 변경 내용을 확인합니다.

기존 이미지는 글과 같은 폴더에 둡니다. Pages CMS 신규 업로드는 `static/uploads`에 저장합니다.

## 첫 화면

`/`는 스크롤하면 문이 열리는 도입 장면(`src/components/Night.astro`)과 글 목록을, `/posts/`는 글 목록만 보여 줍니다. 장면은 `src/lib/night.ts`가 `src/lib/night`의 GLSL 셰이더를 엮어 WebGL2로 그립니다. 하늘, 호수, 열차, 풀, 꽃은 그때그때 계산하고, 먼 산과 방의 조명은 Blender로 미리 구해 `static/intro/gl`에 둡니다. 화면 주사율을 따라가지 못하면 해상도를 낮춥니다.

동작 줄이기를 켰거나 WebGL2를 쓸 수 없으면 마지막 장면 그림(`final`, `ridge`)만 보여 줍니다. 세로 화면은 `-m`을 씁니다.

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
```

이미 있는 `out/f*.png`는 건너뛰므로 처음부터 다시 그릴 때는 `out`을 비웁니다.

## PASAT

`content/pasat`의 글은 `/pasat/<번호>/`에 문제 화면으로 실립니다. 본문에는 `문제`, `해설`, `정답`, `History` 제목(`##`)이 있어야 하며, 빠지면 빌드가 실패합니다. `Comment`는 없어도 됩니다.

## 프로젝트

`content/projects.json`에서 순서, 설명, 링크를 관리하고 이미지는 `src/assets/projects`에 둡니다. 비공개 저장소는 `repo`를 비우고 `site`를 적습니다.

## 음악

`content/music.json`이 곡 순서와 파일 경로를 관리합니다. 기본값은 `static/music`입니다. R2에 같은 `music/` 경로로 파일을 복사하고 공개 도메인에서 재생을 확인한 뒤 `PUBLIC_MEDIA_ORIGIN`에 HTTPS 원본 주소를 지정합니다. 로컬 빌드에는 환경 변수, GitHub Actions에는 저장소 변수를 사용합니다. 기존 파일은 이전 확인 후 별도로 정리합니다.

`follow`가 있는 곡은 재생 위치를 따라가는 악보를 보여 줍니다. `content/scores.json`에 MuseScore 원본 이름을 적고 `node scripts/score.mjs Band_1`을 실행하면 `static/scores`에 악보가 생깁니다. MuseScore 4가 필요하며, 음원의 템포가 악보와 다른 구간은 `sync`에 `[악보의 초, 음원의 초]`로 적습니다.

## 사진

- `content/photos.json`: 사진마다 설명(`alt`), 지역(`region`), 세부 장소(`spot`), 촬영 정보를 적습니다. 설명이 비어 있으면 빌드가 멈춥니다.
- `content/regions.json`: 여러 지역을 `"도쿄": "일본"`처럼 한 이름으로 묶습니다. 적지 않은 지역은 지역 이름으로 묶입니다.
- `static/photos`: 긴 변 640, 1280, 2560px의 AVIF입니다. 위치를 비롯한 메타데이터는 옮기지 않으며, Git에는 넣지 않습니다.

사진 처리에는 exiftool을 씁니다. 추가한 사진은 R2에도 올립니다.

```bash
node scripts/photos.mjs ~/Pictures/DSC06474.jpg
node scripts/photos.mjs kyoto=~/Pictures/DSC06474.jpg
node scripts/photos.mjs --remove dsc06474
```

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
