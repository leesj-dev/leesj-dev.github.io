---
cover: /uploads/covers/message.svg
title: 카카오톡 MCP 제작
date: '2026-12-29 14:05:00'
author: 이승준
categories: MCP
---

## 0. 들어가며
ChatGPT나 Claude에 캘린더와 메일을 연동해도 정작 중요한 연락은 대부분 카카오톡으로 온다. AI가 카카오톡 대화를 읽을 수 있으면 답장해야 할 내용이나 놓치면 안 되는 일정을 알아서 챙겨줄 수 있겠다고 생각해, 대화를 SQLite DB에 모아두고 MCP 서버를 붙이기로 하였다.

카카오톡은 대화 기록을 읽을 수 있는 API를 제공하지 않는다. 카카오톡의 통신 프로토콜인 LOCO를 직접 건드리는 방법도 예전에 많이 시도된 바 있지만, 약관 위반인 데다가 계정이 이용정지를 당할 수 있어 이 방안은 배제하고 살펴보았다. 찾아보니 macOS용 카카오톡이 컴퓨터에 암호화해 저장해 둔 DB를 복호화해 읽는 [kakaocli](https://github.com/silver-flight-group/kakaocli)가 있었고, 이를 기반으로 MCP를 만든 [kakao-mcp](https://github.com/Jaeha0526/kakao-mcp)도 있었다. 다만 kakaocli는 3월 이후 관리가 멈춰 PR만 쌓여 있었다. WhatsApp이나 Signal에는 활발히 유지보수되는 비슷한 프로젝트가 여럿 있는데, 국내에서만 쓰는 서비스는 다른 선택지가 거의 없었다.

내가 원한 것은 [agentsview를 연결할 때](/agentsview-mcp/)처럼, **항상 켜두는 Mac mini에 대화를 모아놓고 ChatGPT와 Claude에서 커넥터로 쓰는 구조**였다. Mac mini에도 카카오톡을 로그인해 두면 한 대로 끝나겠지만, 카카오톡은 한 계정을 두 대의 컴퓨터에서 동시에 사용할 수 없다. 따라서 kakaocli는 주로 쓰는 MacBook에 둘 수밖에 없었고, 메시지를 Mac mini로 넘겨주는 구성이 필요했다. 그래서 kakaocli를 [fork](https://github.com/leesj-dev/kakaocli)해 쌓여있던 PR들을 반영한 후 추가 버그들을 고치고, 동기화와 MCP를 담당하는 [kakaosync](https://github.com/leesj-dev/kakaosync)를 Go로 만들었다.

## 1. 구성

```text
KakaoTalk ── kakaocli ── kakaosync ──▶ kakaomcp (SQLite) ◀── HTTPS, Google 로그인 ── ChatGPT, Claude
└──────────── MacBook ────────────┘   └── Mac mini ──┘
```

| 프로그램 | 역할 | 실행 위치 (내 기기) |
| --- | --- | --- |
| `kakaocli` | 카카오톡 로컬 DB에서 메시지 읽기 | 카카오톡에 로그인된 Mac (MacBook) |
| `kakaosync` | 새 메시지와 변경된 메시지를 서버로 전송 | 카카오톡에 로그인된 Mac (MacBook) |
| `kakaomcp` | 메시지 저장 및 MCP 제공 | 항상 켜두는 Mac (Mac mini) |

MacBook이 켜져 있는 동안 새 메시지가 Mac mini로 넘어가고, 조회는 Mac mini가 받는다. MCP 도구는 채팅방 목록, 메시지 조회, 검색, 최근 메시지, 동기화 상태 이렇게 다섯 가지이며 모두 읽기 전용이다.

kakaocli에는 전송 기능도 있지만 MCP에는 넣지 않았다. 읽기는 로컬 DB를 복호화해 읽으면 끝나지만, 전송은 macOS의 손쉬운 사용(Accessibility) 권한으로 카카오톡 화면을 직접 조작하는 방식이다. `kakaocli send`는 카카오톡을 맨 앞으로 띄우고, 열려 있던 채팅창을 닫은 뒤 상대 채팅방을 열어 글을 입력하고 Return을 누른다. MCP로 제공하려면 Mac mini에서 MacBook으로 명령을 되돌려 보내는 경로도 새로 만들어야 하는데, 그렇게까지 할 필요는 없다고 보았다.

## 2. 설정
자세한 옵션은 [README](https://github.com/leesj-dev/kakaosync)를 참고하면 되겠다.

### 2-1. kakaocli
카카오톡에 로그인된 Mac에 설치한다. 원본 kakaocli에는 kakaosync에 필요한 기능이 없으므로 fork를 써야 한다.

```bash
brew install sqlcipher
git clone https://github.com/leesj-dev/kakaocli.git
cd kakaocli
swift build -c release
mkdir -p ~/.local/bin
install -m 0755 .build/release/kakaocli ~/.local/bin/kakaocli
```

**시스템 설정 → 개인정보 보호 및 보안 → 전체 디스크 접근 권한**에서 터미널 앱을 허용한 뒤 `kakaocli auth`를 실행해 오류 없이 끝나면 된다.

### 2-2. 서버
두 Mac 모두에서 kakaosync 저장소를 받아 `make install`을 실행한다. Google Cloud Console에서 웹 애플리케이션 유형의 OAuth 클라이언트를 만들고, 리디렉션 URI로 `https://<공개 주소>/oauth/callback`을 등록한 뒤 서버에서 다음과 같이 실행한다.

```bash
export KAKAOSYNC_INGEST_TOKEN="$(openssl rand -hex 24)"
export KAKAOSYNC_PUBLIC_URL="https://<공개 주소>"
export KAKAOSYNC_GOOGLE_CLIENT_ID="..."
export KAKAOSYNC_GOOGLE_CLIENT_SECRET="..."
export KAKAOSYNC_ALLOWED_EMAILS="<내 Gmail 주소>"

kakaomcp --db ~/.kakaosync/kakaosync.db --ingest-addr <서버 사설망 주소>:8787
```

포트는 두 개가 열린다. `8787`은 kakaosync가 메시지를 보내는 포트라 사설망에만 두고, `8788`만 Tailscale Funnel 같은 HTTPS 터널로 공개한다. 두 Mac 사이는 Tailscale로 연결하였다.

### 2-3. 동기화와 커넥터
카카오톡이 있는 Mac에서 서버와 같은 토큰을 설정하고 실행한다. `--backfill`을 붙이면 서버가 비어 있을 때 과거 메시지까지 모두 보낸다.

```bash
kakaosync --server http://<서버 사설망 주소>:8787 --backfill
```

이후 ChatGPT와 claude.ai의 커스텀 커넥터에 `https://<공개 주소>/mcp`를 넣고 Google 계정으로 로그인한다. 계속 켜두려면 저장소의 `deploy/`에 있는 launchd 예시를 사용하면 된다.

## 3. 시행착오
### 3-1. 그룹채팅방 이름
처음 연결해서 최근 대화를 조회해 보니 채팅방 이름이 `(unknown)`으로 나왔다. DB에 채팅방 이름이 비어 있는 그룹방이 많았기 때문이다. 참여자 목록(`displayMemberIds`)으로 이름을 조합하고, 방에 붙인 이름은 `NTChatMeta`에서 읽도록 kakaocli를 고쳤다.

### 3-2. 빠지는 메시지
카카오톡은 다시 접속한 뒤 채팅방의 최신 메시지를 그 앞의 메시지들보다 먼저 저장하는 경우가 있다. 마지막으로 본 메시지 이후만 읽으면 뒤늦게 저장된 메시지가 빠지므로, 최근 구간을 다시 읽도록 바꾸었다. 임시 ID(`Int64.max`)가 붙은 행이 섞여 있어 이것도 걸러내야 했다.

발신자 이름이 비어 있는 메시지도 많았다. 고친 뒤 전체를 다시 보내니 72,860건에서 1,446건으로 줄었고, 남은 것은 이름을 찾지 못한 메시지다.

### 3-3. ChatGPT 연결
443 포트는 agentsview가 쓰고 있어 처음에는 kakaomcp를 10000 포트로 열었는데, agentsview 때와 같은 문제가 생겼다. ChatGPT에서는 "A service needed to create the app is temporarily unavailable"이라는 오류가 떴고, 서버 로그에는 ChatGPT의 요청이 남지 않았다. agentsview와 kakaomcp를 443 포트의 `/agentsview`, `/kakaomcp` 경로로 나누어 해결하였다. 이때 Google OAuth 클라이언트의 리디렉션 URI도 새 주소로 바꿔주지 않으면 `redirect_uri_mismatch`가 난다.

## 4. 주의할 점
서버 DB에는 대화 내용이 암호화되지 않은 상태로 저장되므로 디스크 암호화를 켜고 DB와 백업 파일을 잘 관리해야 한다. 또 ChatGPT나 Claude가 조회한 메시지는 해당 서비스로 전송되며, 그 안에는 다른 사람의 개인정보도 들어 있다. 조회할 채팅방을 제한하려면 서버에 `KAKAOSYNC_ALLOWED_CHATS`로 채팅방 ID를 지정하면 된다 (Courtsey of [charlesahn0903](https://github.com/charlesahn0903)). 다만 이 설정은 MCP 조회에만 적용되고, DB에는 모든 대화가 저장된다.

또 Mac의 카카오톡에 저장된 메시지만 가져올 수 있어 사진이나 파일은 저장하지 않으며, 휴대전화에만 있는 대화는 빠진다. 공식 API를 쓰는 방식이 아니므로 카카오톡이 업데이트되면 동작하지 않을 수 있다.

## 5. 마치며
ChatGPT에서는 다음과 같이 카카오톡 커넥터를 불러 사용하면 된다. 가령 "오늘 온 카톡 중에 답장해야 할 것만 정리해 줘"나 "지난달에 여행 숙소 이야기한 대화를 찾아 줘" 같은 요청을 할 수 있다.

![ChatGPT에서 카카오톡 커넥터로 가장 최근에 보낸 메시지의 시각을 조회한 화면](chatgpt-kakaotalk.png)

ChatGPT Dots와 Claude Duet 쪽에도 자동으로 연결되기 때문에, 카카오톡으로 온 일 중 챙겨야 할 것을 알아서 알려준다.