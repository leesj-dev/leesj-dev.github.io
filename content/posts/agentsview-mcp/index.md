---
cover: /uploads/covers/memory.svg
title: AI 대화기록 DB & MCP 구축
date: '2026-12-29 14:00:00'
author: 이승준
categories: MCP
---

## 0. 들어가며
ChatGPT와 대화하다가 얘가 예전에 나눈 대화를 제대로 기억하지 못하는 것을 확인하였다. 거기에 더해 주력으로 쓰는 채팅 서비스도 몇 번 갈아탔는데, 지금은 ChatGPT를 쓰고 있지만 그 전에는 Claude, 그보다 전에는 Gemini를 사용했다. 그래서 이 대화들과 함께, 로컬의 Claude Code, Codex, Antigravity 세션 기록들을 전부 하나의 DB로 모아 두고 GPT가 필요할 때마다 참조할 수 있게 하면 좋겠다고 생각했다.

실제로 세어 보니 양이 적지 않았는데, 하위 에이전트를 제외하고도 다음과 같았다. 최근 3개월 평균으로 보면 한 달에 웹 채팅을 430개, 코딩 세션을 650개씩 열었다.

| 구분 | 세션 수 (2026년 12월 8일 기준) |
| --- | --- |
| 웹 채팅 | Gemini 2,928, ChatGPT 1,261, Claude 584 |
| 코딩 에이전트 | Claude Code 1,297, Codex 919, Antigravity 246, Copilot 90, DSH 6 |

그래서 이 기록들을 하나의 SQLite DB로 모아 항상 켜 두는 Mac mini에 두고, MCP 서버를 연결하기로 하였다. 직접 만들기보다는 검증된 오픈소스가 있는지 찾아보았다. 일반 채팅 기록을 주력으로 다루는 것은 마땅히 자리 잡은 것이 없었고, 코딩 세션 쪽에서 출발한 [agentsview](https://github.com/kenn-io/agentsview)가 웹 채팅 동기화까지 지원하기 시작한 상태였다. 완성도가 꽤 높았으나, 프론트엔드 웹 UI가 마음에 안 들어서 fork해서 적당히 고쳤다.

## 1. 어디에 쓸 것인가
로컬 기록은 쌓이는 대로 바로 동기화되지만, 클라우드 채팅은 Google Takeout 같은 내보내기 과정을 한 번씩 거쳐야 해서 다소 번거롭다. 이런 점을 감안해 웹 채팅은 주로 한 군데(ChatGPT)에서만 하기로 하고, 주요 용도는 두 가지로 잡았다.

* **dots에서 지난 대화 읽기**: ChatGPT의 dots는 이전 대화를 빠짐없이 읽어 올 수 있었다. 그래서 dots에서 agentsview를 호출해 ChatGPT 웹 채팅뿐만 아니라 예전의 Gemini·Claude 채팅, 코딩 세션의 대화까지 함께 읽게 하려는 것이다. 특히 웹 채팅과 코딩 세션을 여러 개 벌려 놓고 마무리하지 못한 채 넘어가는 일이 잦았는데, **과거 기록을 읽게 하여 조치가 필요한 작업을 찾아 달라고 할 수 있다**.
* **Claude Code와 Codex에서 예전 세션 찾기**: 지금도 `jsonl.zst` 파일을 직접 풀어서 읽으면 되지만, DB에서 검색하는 편이 더 빠를 것 같았다. 또 여러 기기에 흩어진 로컬 기록을 한곳에 동기화해 둘 수 있다는 점도 컸다.

또 하나의 장점은 **원본이 지워져도 기록이 남는다**는 것이다. 한번은 Codex에서 중요한 세션을 실수로 삭제한 적이 있었다. Mac의 내장 SSD는 지운 블록을 곧바로 비우므로 원본 파일을 되살릴 방법이 없었지만, agentsview는 원본이 삭제되어도 모아 둔 기록을 버리지 않는 구조라  내용이 남아 있었다. 가공된 형태로 저장되므로 원래 파일이 그대로 돌아오는 것은 아니지만, 거의 대부분 남아있어서 Codex 세션기록으로 역변환하여 다시 저장할 수 있었다.

터미널에서 실행되는 에이전트에 MCP를 연결하는 일은 간단하다. 문제는 ChatGPT와 claude.ai 같은 웹 채팅이다. 웹 커넥터는 OpenAI와 Anthropic의 서버에서 직접 접속하기 때문에 외부에서 접근할 수 있는 주소와 인증 절차가 필요하다. 이 글에서는 그 두 가지를 구성한 과정을 정리한다. 참고로 여기서 사용하는 OAuth 게이트웨이는 upstream에는 없고 [내 fork](https://github.com/leesj-dev/agentsview)에 따로 추가한 기능이다.

## 2. 구성
MacBook이 절전 모드일 때도 MCP 클라이언트가 접속할 수 있어야 하므로, 항상 켜 두는 Mac mini를 서버로 삼았다. Mac mini는 자체 세션을 직접 읽고, MacBook의 세션은 SSH 원격 동기화로 가져온다.

서버에서는 두 개의 프로세스를 띄워 둔다.

| 프로세스 | 로컬 주소 | 공개 범위 |
| --- | --- | --- |
| daemon (웹 UI, API) | `127.0.0.1:8080` | tailnet 안에서만 (`tailscale serve`, 8443) |
| MCP 게이트웨이 | `127.0.0.1:8085` | 인터넷 (`tailscale funnel`, 443) |

웹 UI는 혼자만 쓰면 되므로 tailnet 내부에만 두고, 외부 커넥터가 접속해야 하는 MCP 게이트웨이만 Tailscale Funnel로 열어 두었다.

MCP 게이트웨이는 아래 명령을 LaunchAgent(`RunAtLoad`, `KeepAlive`)로 등록해 상시 실행한다.

```bash
agentsview mcp --http 127.0.0.1:8085
```

## 3. 설정
### 3-1. Google OAuth 클라이언트
로그인 인증은 Google 계정을 사용한다. Google Cloud Console의 **APIs & Services → Credentials**에서 **Web application** 유형의 OAuth client ID를 생성하고, redirect URI를 하나 등록한다.

```text
https://<tailnet 주소>/agentsview/oauth/callback
```

토큰 교환은 서버 측에서 처리하므로 JavaScript origin은 비워 두어도 된다. 동의 화면이 Testing 상태라면 본인 계정을 test user로 추가해 주어야 한다.

client secret은 권한을 600으로 설정한 파일에 저장한다. SSH로 접속한 셸에서 `pbpaste`를 실행하면 서버 측 클립보드를 읽게 되므로, MacBook에서 복사한 값은 아래처럼 MacBook 터미널에서 바로 넘겨주었다.

```bash
pbpaste | ssh <mac-mini> 'cat > ~/.agentsview/google-client-secret && chmod 600 ~/.agentsview/google-client-secret'
```

### 3-2. config.toml
`~/.agentsview/config.toml`에 다음 항목을 추가한다.

```toml
[mcp_oauth]
enabled = true
public_url = "https://<tailnet 주소>/agentsview"
google_client_id = "<client ID>.apps.googleusercontent.com"
google_client_secret_file = "/Users/<이름>/.agentsview/google-client-secret"
allowed_emails = ["<내 Gmail 주소>"]
```

`allowed_emails`에 등록되지 않은 계정은 Google 로그인에 성공하더라도 통과하지 못한다. 세션 기록에는 작업 내용이 그대로 들어 있으므로, 이 목록에는 내 계정 하나만 넣어 두었다.

### 3-3. Funnel
`/agentsview` 경로와 함께 OAuth discovery에 쓰이는 `.well-known` 경로 세 개도 열어 주어야 한다. 이 경로들은 도메인 루트 아래에 위치한다. 참고로 Funnel을 쓰려면 tailnet 정책에서 미리 허용해 두어야 한다.

```bash
tailscale funnel --bg --https=443 --set-path /agentsview http://127.0.0.1:8085/agentsview
```

```bash
for doc in oauth-authorization-server oauth-protected-resource openid-configuration; do
  tailscale funnel --bg --https=443 --set-path /.well-known/$doc/agentsview http://127.0.0.1:8085/.well-known/$doc/agentsview
done
```

설정이 끝난 뒤 토큰 없이 요청을 보냈을 때 `401`이 반환되면 정상이다.

```bash
curl -i -X POST https://<tailnet 주소>/agentsview/mcp
```

## 4. 연결
ChatGPT와 claude.ai 모두 등록할 커넥터 주소는 동일하다.

```text
https://<tailnet 주소>/agentsview/mcp
```

* ChatGPT: Plugins에서 **Add custom MCP server**를 선택하고, Connection은 Server URL, 인증은 OAuth로 설정한다.
* claude.ai: 커넥터 설정에서 **Add custom connector**를 누르고 위 주소를 입력한다.

연결을 진행하면 Google 로그인 화면이 뜬다. 게이트웨이는 동적 클라이언트 등록과 PKCE를 지원하며, callback 주소는 기본적으로 claude.ai, claude.com, chatgpt.com의 것만 허용한다. access token은 1시간, refresh token은 30일 동안 유효하다.

한편 터미널의 Claude Code는 OAuth를 거치지 않고 tailnet 내부에서 토큰으로 바로 연결하였다.

```bash
claude mcp add --scope user agentsview -- agentsview mcp --server https://<tailnet 주소>:8443 --server-token-file ~/.agentsview/server-token
```

## 5. 시행착오
### 5-1. ChatGPT는 443 포트가 아니면 접속하지 않는다
처음에는 443 포트를 웹 UI가 쓰고 있어서 MCP 게이트웨이를 8443 포트로 열어 두었다. 그런데 ChatGPT에서 "Couldn't discover OAuth settings"라는 오류만 뜨고 게이트웨이 로그에는 아무 기록도 남지 않았다. 요청 자체가 서버로 들어오지 않은 것이었다. 결국 두 포트를 서로 바꿔 게이트웨이를 443에, 웹 UI를 8443에 배정하였다.

### 5-2. 443 포트를 여러 MCP 서버가 함께 쓰기
이후 [카카오톡 MCP](/kakaotalk-mcp/)를 열면서 같은 문제를 다시 겪었다. 443 외의 포트를 쓸 수 없는 상황이라 경로로 구분하는 방식으로 해결해야 했다. 그래서 `public_url`에 경로 접두사를 지정할 수 있도록 게이트웨이를 수정하였고, 현재는 `/agentsview`처럼 서버마다 경로를 하나씩 할당해 쓰고 있다.

## 6. 마치며
설정을 마치고 확인해 보니 게이트웨이 로그에 ChatGPT(`openai-mcp`)와 Claude(`Claude-User`)의 요청이 모두 `200`으로 찍혔다. 터미널에서 진행했던 작업을 휴대폰 채팅창에서도 물어볼 수 있게 되었다.

다만 한 번 열어 두면 외부 어디에서나 접근을 시도할 수 있는 주소가 생기므로, 인증이 제대로 적용되었는지 확인해 두는 것이 좋다. 연결을 내릴 때는 `tailscale funnel --https=443 off`를 실행하면 되지만, 443 포트에 함께 올려 둔 다른 경로들도 같이 내려간다는 점은 유의해야 한다.

ChatGPT에서는 다음과 같이 Agentsview를 불러 사용하면 된다.

![ChatGPT에서 Agentsview로 어제 진행한 세션 수를 조회한 화면](chatgpt-agentsview.png)
