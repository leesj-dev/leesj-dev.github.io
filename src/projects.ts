import type { ImageMetadata } from 'astro';
import chronicles from './assets/projects/chronicles.png';
import crossbar from './assets/projects/crossbar.png';
import photoBooth from './assets/projects/ipad-photo-booth.png';
import kakaotalk from './assets/projects/kakaotalk-stats.png';
import kbo from './assets/projects/kbo-live-stats.png';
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
  repo: string;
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
];
