import type { ImageMetadata } from 'astro';
import captureBridge from './assets/projects/capturebridge.png';
import chronicles from './assets/projects/chronicles.png';
import classroomNotifier from './assets/projects/classroom-notifier.png';
import crAnalyzer from './assets/projects/cr-analyzer.png';
import crossbar from './assets/projects/crossbar.png';
import photoBooth from './assets/projects/ipad-photo-booth.png';
import jbl from './assets/projects/jbl.png';
import kakaosync from './assets/projects/kakaosync.png';
import kakaotalk from './assets/projects/kakaotalk-stats.png';
import kbo from './assets/projects/kbo-live-stats.png';
import ksat from './assets/projects/ksat-statistics.png';
import neisMate from './assets/projects/neis-mate.png';
import photoBattle from './assets/projects/photo-battle.png';
import splitCommit from './assets/projects/split-commit.png';
import quiz from './assets/projects/subway-quiz.png';

interface Project {
  name: string;
  year: number;
  kind: string;
  description: string;
  /** 문자열이면 static의 표지를 그대로 채운다. */
  image: ImageMetadata | string;
  /** 이미지 뒤의 배경색. */
  background?: string;
  site?: string;
  /** 비공개 저장소는 비워 두고 site를 적는다. */
  repo?: string;
  posts?: [string, string][];
}
const github = 'https://github.com/leesj-dev/';

export const projects: Project[] = [
  {
    name: 'CrossBar',
    year: 2026,
    kind: 'macOS',
    description:
      'Claude, Codex 같은 AI 코딩 도구의 사용 한도와 비용, 세션 기록을 메뉴 막대에서 보여 줍니다.',
    image: crossbar,
    background: '#ffd69e',
    repo: github + 'CrossBar',
  },
  {
    name: 'Chronicles',
    year: 2026,
    kind: 'macOS · 웹',
    description:
      'AI 코딩 도구가 컴퓨터에 남긴 기록을 모아, 어떤 모델을 얼마나 써 왔는지 시간순으로 보여 줍니다.',
    image: chronicles,
    background: '#d4c3ff',
    repo: github + 'Chronicles',
  },
  {
    name: 'KBO 144',
    year: 2026,
    kind: '웹',
    description: 'KBO 10개 구단의 시즌 승패마진과 승률, 경기별 실시간 승리확률을 그래프로 봅니다.',
    image: kbo,
    background: '#b2d2ff',
    site: 'https://kbo-live-stats.vercel.app',
    repo: github + 'kbo-live-stats',
  },
  {
    name: 'iPad 포토부스',
    year: 2026,
    kind: 'iPadOS',
    description:
      '연결한 카메라로 8장을 찍고, 고른 4장을 프레임에 합성해 바로 인쇄합니다. Sony A7 IV를 지원합니다.',
    image: photoBooth,
    background: '#253c32',
    repo: github + 'iPadPhotoBooth',
  },
  {
    name: 'kakaosync',
    year: 2026,
    kind: 'macOS · MCP',
    description:
      'Claude나 ChatGPT에서 내 카카오톡 대화를 검색하고 읽게 해 주는 개인용 MCP 서버입니다. 읽기 전용으로만 연결합니다.',
    image: kakaosync,
    background: '#fff3a3',
    repo: github + 'kakaosync',
  },
  {
    name: 'split-commit',
    year: 2026,
    kind: 'CLI',
    description:
      '동작이 바뀐 코드와 파일 이동, import 경로 수정이 뒤섞인 변경을 두 개의 커밋으로 나눕니다.',
    image: splitCommit,
    background: '#c5d8f5',
    repo: github + 'split-commit',
  },
  {
    name: 'PHOTO BATTLE',
    year: 2026,
    kind: '웹',
    description:
      '사진 동아리 출사 이벤트 사이트입니다. 사진을 모아 익명으로 투표하고, 어떤 화각으로 찍었는지 맞힙니다.',
    image: photoBattle,
    background: '#d9c2a7',
    site: 'https://sisun-photo-battle.vercel.app',
  },
  {
    name: 'CaptureBridge',
    year: 2026,
    kind: '웹',
    description:
      'iPhone으로 찍은 사진을 Mac의 공유 폴더로 바로 보내, iPad 필기 앱에서 꺼내 씁니다.',
    image: captureBridge,
    background: '#a9e5d6',
    repo: github + 'CaptureBridge',
  },
  {
    name: 'JBL',
    year: 2025,
    kind: '웹',
    description:
      '의대생이 문제를 풀고 복습하는 학습 플랫폼입니다. 단원별 문제집을 만들고 발행하는 편집기도 갖췄습니다.',
    image: jbl,
    background: '#c9d3dc',
    site: 'https://uucm.study',
  },
  {
    name: '카카오톡 대화 분석기',
    year: 2025,
    kind: '웹',
    description:
      '내보낸 카카오톡 대화를 한 편의 리포트로 정리합니다. 파일은 브라우저 밖으로 나가지 않습니다.',
    image: kakaotalk,
    background: '#f8ed9e',
    site: 'https://kakaotalk.leesj.me',
    repo: github + 'kakaotalk-stats',
  },
  {
    name: 'NEIS Mate',
    year: 2025,
    kind: '웹',
    description:
      '생활기록부 문구를 쓰면서 바이트 수와 글자 수를 바로 확인하는 메모장입니다. Google Drive에 저장할 수 있습니다.',
    image: neisMate,
    background: '#bfe0f2',
    site: 'https://leesj.me/neis-mate/',
    repo: github + 'neis-mate',
  },
  {
    name: '클래시 로얄 덱 분석기',
    year: 2025,
    kind: '웹',
    description: '전투 기록을 올리면 내 덱이 상대의 어떤 카드에 강하고 약한지 승률로 보여 줍니다.',
    image: crAnalyzer,
    background: '#dcc7f7',
    site: 'https://leesj.me/cr-analyzer/',
    repo: github + 'cr-analyzer',
  },
  {
    name: 'subway-live',
    year: 2024,
    kind: '웹',
    description: '부산 도시철도의 실시간 도착정보와 역별, 열차별 시간표를 찾아봅니다.',
    image: '/uploads/covers/transit.svg',
    site: 'https://leesj.me/subway-live/',
    repo: github + 'subway-live',
    posts: [
      ['작업기 2부', '/subway-live-2/'],
      ['작업기 3부', '/subway-live-3/'],
    ],
  },
  {
    name: '지하철 노선도 퀴즈',
    year: 2023,
    kind: '웹',
    description:
      '수도권과 부산 노선도를 보고 역 이름을 맞힙니다. 혼자서도, 둘이서도 할 수 있습니다.',
    image: quiz,
    background: '#ffb8d8',
    site: 'https://subway.leesj.me',
    repo: github + 'subway-quiz',
  },
  {
    name: 'qube-refresh',
    year: 2023,
    kind: 'Python · Android',
    description:
      '질문 답변 앱 Qube에 새 문제가 올라오면 먼저 잡아 Discord로 알리고, 답변도 Discord에서 보냅니다.',
    image: '/uploads/covers/automation.svg',
    repo: github + 'qube-refresh',
    posts: [['작업기', '/android-automation/']],
  },
  {
    name: 'ksat-statistics',
    year: 2022,
    kind: 'Excel · VBA',
    description:
      '평가원이 공개한 도수분포를 정리해 과목별 분포를 보여 주고, 원점수 등급컷을 추정합니다.',
    image: ksat,
    background: '#bfe3d6',
    repo: github + 'ksat-statistics',
  },
  {
    name: 'classroom-notifier',
    year: 2022,
    kind: 'Python',
    description:
      'Google 클래스룸의 글이 수정되거나 삭제되면 메일로 알립니다. 클래스룸은 새 글만 알려 주기 때문에 만들었습니다.',
    image: classroomNotifier,
    background: '#ffdf9e',
    repo: github + 'classroom-notifier',
  },
];
