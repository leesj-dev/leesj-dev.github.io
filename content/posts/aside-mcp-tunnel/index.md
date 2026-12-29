---
cover: /uploads/covers/browser.svg
title: ChatGPT가 모든 사이트에 접근하게 하기
date: '2026-12-29 14:10:00'
author: 이승준
categories: MCP
---

## 0. 들어가며
ChatGPT, Gemini, Claude 등에서 제공하는 웹 채팅의 검색 기능은 제약이 너무 많다. 나무위키, 네이버, Reddit처럼 실제로 무언가를 찾을 때 자주 들어가게 되는 사이트에 접근하지 못하는 경우가 잦았고, 그러다 보니 다른 곳에서 결과를 긁어오면서 검증되지 않은 출처를 가져오는 일도 많았다. 이를 해결해 주는 오픈소스가 있는지 찾아보니 [Agent-Reach](https://github.com/Panniantong/Agent-Reach)처럼 X, Reddit, YouTube 등을 CLI 하나로 읽게 해 주는 도구가 있었지만, 정해진 14개 사이트에서만 동작했다. 막히는 사이트를 이런 식으로 하나씩 따로 대응하기보다는, 집에서 항상 켜 두는 Mac mini의 브라우저를 ChatGPT에 연결해 쓰는 편이 낫겠다고 생각했다.

처음에는 Mac mini의 IP를 경유하는 방식을 떠올렸으나, `curl`로만 요청해서는 페이지를 제대로 읽어 들이기 어렵다. 마침 현재 주력으로 쓰고 있는 [Aside 브라우저](https://aside.com/)의 CLI에 `aside repl`이라는 명령이 있는데, 평소에 로그인해 둔 브라우저를 Playwright 스타일의 JavaScript로 제어할 수 있다. 실제 브라우저를 연결해 쓰면 다음과 같은 이점이 있다.

* 검색 결과의 일부 문구만 보는 대신 페이지 원문을 직접 읽고 답하게 할 수 있다.
* 지원하는 사이트 목록에 묶이지 않고, 내 컴퓨터에서 접속할 수 있는 사이트라면 어디든 접근할 수 있다.
* 로그인해 둔 사이트는 그 상태를 그대로 유지한 채 사용할 수 있다.
* ChatGPT가 브라우저를 직접 조작하므로 사이트별 파서나 중간에 끼워 넣을 별도의 LLM 에이전트가 필요 없다.

`aside mcp`를 실행하면 MCP 서버로 동작하며 `repl` 외에 `exec`, `browser_profiles`, `memory_search` 도구를 제공한다. 다만 stdio 방식이라 웹 채팅에서 바로 접속할 수는 없고, 별도의 연결 설정이 필요하다.

## 1. 구현 방법 선택

| | [agentsview와 같은 방식](/agentsview-mcp/) | OpenAI Secure MCP Tunnel |
| --- | --- | --- |
| 쓸 수 있는 곳 | ChatGPT, Claude | ChatGPT |
| 공개 주소 | 필요 | 필요 없음 |
| 인증 | OAuth를 직접 운영 | OpenAI 계정 권한과 API 키 |
| stdio 서버 | HTTP로 바꾸는 중계 필요 | 그대로 연결 |

ChatGPT와 Claude 양쪽에서 모두 쓰려면 agentsview와 마찬가지로 HTTP MCP 서버에 OAuth를 붙이고 Tailscale Funnel로 공개하면 된다. 다만 agentsview는 해당 기능이 서버 자체에 들어 있지만 `aside mcp`는 stdio만 지원하므로, HTTP 변환과 인증을 처리하는 중계 서버를 앞에 하나 만들어 두어야 한다. 웹 채팅은 거의 ChatGPT에서만 쓰기 때문에 이 중계는 이번에 만들지 않고 아래 방식을 사용하였다.

ChatGPT에서만 쓴다면 Secure MCP Tunnel 쪽이 훨씬 간단하다. Mac mini의 `tunnel-client`가 OpenAI 쪽으로 먼저 접속해 요청을 받아 오는 구조라 외부에 포트를 열 필요가 없다. 로그인된 브라우저를 조작하는 통로를 공개 주소로 열어 두고 싶지 않았고, 사용처도 ChatGPT면 충분해서 이 방식을 선택하였다.

```text
ChatGPT ── OpenAI 터널 ◀── (아웃바운드 HTTPS) ── tunnel-client ── stdio ── aside mcp ── Aside 브라우저
```

claude.ai에도 MCP 터널 기능이 있지만 개인 요금제에서는 쓸 수 없고 Enterprise 전용이다. 참고로 같은 컴퓨터의 Claude Code에서 연결할 때는 터널 없이 아래 명령 한 줄이면 된다.

```bash
claude mcp add --scope user aside -- aside mcp
```

앞의 agentsview나 카카오톡 MCP처럼 OAuth를 직접 운영하는 서버는 인가 서버가 터널을 통하지 않으므로 어차피 공개 주소가 필요하다. `aside mcp`처럼 별도 인증이 없는 stdio 서버가 터널 방식에 맞는다.

## 2. 설정
### 2-1. 터널과 API 키
1. OpenAI Platform의 [터널 설정](https://platform.openai.com/settings/organization/tunnels)에서 터널을 생성하고 `tunnel_`로 시작하는 ID를 복사한다. ChatGPT 워크스페이스가 해당 터널에 연결되어 있는지도 확인한다.
2. [API keys](https://platform.openai.com/settings/organization/api-keys)에서 Restricted 키를 만들고, 권한은 Tunnels **Read + Use**만 부여한다.

### 2-2. tunnel-client 설치

```bash
brew install openai/tools/tunnel-client
```

내 Mac mini에서는 Command Line Tools가 구버전이라 설치가 거부되었다. 그래서 [GitHub 릴리스](https://github.com/openai/tunnel-client/releases)에서 zip 파일을 직접 내려받아 `SHA256SUMS.txt`와 `gh attestation verify`로 확인한 뒤 설치하였다.

### 2-3. 프로필
API 키가 터미널 화면에 남지 않도록 파일로 저장한다.

```bash
mkdir -p ~/.config/tunnel-client && (umask 077; read -rs "KEY?Runtime API key: " && print -rn -- "$KEY" > ~/.config/tunnel-client/aside.key)
```

`~/.config/tunnel-client/aside.yaml`은 다음과 같이 작성한다. LaunchAgent 환경에서는 `PATH`가 거의 비어 있으므로 경로는 모두 절대 경로로 적어 주어야 한다.

```yaml
config_version: 1
control_plane:
  base_url: "https://api.openai.com"
  tunnel_id: "tunnel_..."
  api_key: "file:/Users/<이름>/.config/tunnel-client/aside.key"
health:
  listen_addr: "127.0.0.1:8765" # 기본값 8080은 agentsview가 쓰고 있다
mcp:
  commands:
    - channel: main
      command: "/Users/<이름>/.local/bin/aside mcp"
```

```bash
tunnel-client doctor --profile-file ~/.config/tunnel-client/aside.yaml --explain
```

```bash
tunnel-client run --profile-file ~/.config/tunnel-client/aside.yaml
```

상시 실행해 두려면 위의 `run` 명령을 `RunAtLoad`와 `KeepAlive`를 켠 LaunchAgent로 등록한다. 이때 같은 터널 ID로 프로세스를 두 개 띄우면 안 된다.

### 2-4. ChatGPT
`tunnel-client`가 실행 중인 상태에서 [chatgpt.com/plugins](https://chatgpt.com/plugins)로 들어가 오른쪽 위의 **Add** → **Add custom MCP server**를 누른다. 생성 화면에서는 아래와 같이 입력한다.

* **Name**: `Aside`
* **Connection**: **Tunnel**을 고르고 앞에서 만든 터널을 선택한다.
* **Authentication**: **No authentication**을 선택한다. (`aside mcp`에는 자체 인증이 없다.)
* 위험 안내를 확인하고 **I understand and want to continue**에 체크한 뒤 **Create as a plugin**을 누른다.

### 2-5. 아이콘 넣기
생성 화면 맨 위의 `Icon (optional)`에 이미지를 올려 두면 플러그인 목록에서 구분하기 쉽다. PNG 형식만 가능하며 256×256 이상이 권장되고, 용량 제한은 최대 10 KB이다.

Aside 앱 아이콘을 그대로 축소하면 흰 배경과 둥근 사각형 윤곽이 함께 남는다. 그래서 앱 번들에 들어 있는 벡터 로고(`aside-lockup` SVG)에서 글자 부분을 빼고 심벌 경로만 추출해 배경이 투명한 [512×512 PNG](/uploads/aside-logo.png)로 만들었다.

## 3. 알게 된 것
* 일부러 틀린 API 키를 넣어 확인해 보니 OpenAI가 `401`을 반환하는 상태에서도 `/readyz`는 `ready`로 응답하였다. 따라서 실제 연결 상태는 아래 주소의 `status` 값으로 확인해야 한다.

```bash
curl -s http://127.0.0.1:8765/health/control-plane
```

* 처음에는 로그에 1분마다 재시작 메시지가 찍힌다. `aside mcp`가 60초 동안 `initialize` 요청이 없으면 스스로 종료되고, `tunnel-client`가 이를 다시 띄우기 때문이다. ChatGPT가 한 번 접속한 뒤에는 더 이상 반복되지 않았다.
* 호출당 제한 시간은 120초, 요청과 응답 크기는 10 MiB까지이다. 오래 걸리는 `exec` 작업은 중간에 끊길 수 있다.

## 4. 실제 웹사이트 접근성 비교

ChatGPT의 기본 웹 검색 기능, ChatGPT의 자체 클라우드 브라우저, Aside MCP를 통한 로컬 브라우저 제어가 실제로 어느 정도의 차이를 보이는지 확인하기 위해 국내 웹사이트 6곳에 접속해 보았다(2026년 12월 29일 기준).

| 사이트 | ChatGPT 웹 검색 | ChatGPT 클라우드 브라우저 | Aside MCP |
| --- | :---: | :---: | :---: |
| 네이버 뉴스 | ❌ | ✅ | ✅ |
| 네이버 지도 | ❌ | ✅ | ✅ |
| 쿠팡 | ❌ | ❌ (HTTP 403) | ✅ |
| 나무위키 | ❌ | ❌ (도구 제한) | ✅ |
| 디시인사이드 | ✅ | ❌ (도구 제한) | ✅ |
| 에펨코리아 | ✅ | ❌ (HTTP 429) | ✅ |
| **성공률** | **2/6 (33.3%)** | **2/6 (33.3%)** | **6/6 (100%)** |

세 방식은 웹에 접근하는 구조 자체가 다르다.

| | 웹 검색 | 클라우드 브라우저 | Aside MCP |
| --- | --- | --- | --- |
| 정보 수집 방식 | 검색 및 크롤링 | 원격 브라우저 제어 | 로컬 브라우저 제어 |
| JavaScript 기반 페이지 조작 | 불가 | 가능 | 가능 |
| 기존 로컬 로그인 세션 활용 | 불가 | 불가 | 가능 |
| 브라우저 실행 위치 | 해당 없음 | 클라우드 | 사용자 컴퓨터 |

쿠팡은 클라우드 브라우저에서 `Access Denied`와 함께 HTTP 403을 반환하였고, 에펨코리아는 비정상 접속이 의심된다는 안내와 함께 HTTP 429를 반환하였다. 나무위키와 디시인사이드는 사이트 자체가 아니라 ChatGPT의 클라우드 브라우저 도구에서 접근이 제한되었다. 반면 Aside에서는 당연하게도 여섯 사이트의 홈페이지가 모두 정상적으로 열렸다.

## 5. 주의할 점
이 구성에서는 ChatGPT가 로그인된 브라우저를 그대로 조작하게 된다. 모델이 읽고 있는 웹페이지 안에 숨겨진 지시가 들어 있을 경우, 이를 따라 메일을 보내거나 글을 올리는 일까지 벌어질 수 있다. 공개 주소가 없어 외부에서 접속하지는 못하더라도 이런 위험은 그대로 남으므로, 도구 호출을 항상 허용으로 두지 말고 사용하지 않을 때는 `tunnel-client`를 내려 두는 편이 낫다.

## 6. 마치며
ChatGPT에서는 다음과 같이 Aside를 불러 사용하면 된다.

![ChatGPT에서 Aside로 네이버 뉴스 기사를 읽어 온 화면](chatgpt-aside.png)

별도로 포트를 열거나 도메인을 연결하지 않고도 집에 있는 브라우저를 채팅창에서 바로 쓸 수 있게 되었다. 나중에 Claude에서도 필요해지면 그때 HTTP 중계를 만들어 agentsview 옆에 올려 둘 생각이다.