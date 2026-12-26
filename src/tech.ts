import { faAws } from '@fortawesome/free-brands-svg-icons';
import * as brands from 'simple-icons';

const byTitle = new Map(Object.values(brands).map((icon) => [icon.title, icon]));

/** 표에 적는 이름이 상표 이름과 다른 것. */
const titles: Record<string, string> = {
  'MapLibre GL JS': 'MapLibre',
  'TanStack Query': 'React Query',
  'TanStack Start': 'TanStack',
  'TanStack Table': 'TanStack',
  'Supabase Postgres': 'Supabase',
  'Supabase Realtime': 'Supabase',
  'Neon Postgres': 'Neon',
  'PlanetScale Postgres': 'PlanetScale',
  'Cloudflare D1': 'Cloudflare',
  'Cloudflare R2': 'Cloudflare',
  'Vercel Analytics': 'Vercel',
  'Vercel Speed Insights': 'Vercel',
  'GitHub Pages': 'GitHub',
  'GitHub Releases': 'GitHub',
  'GitHub OAuth': 'GitHub',
  utterances: 'GitHub',
  'Google OAuth': 'Google',
  'Google Drive API': 'Google Drive',
  'Gemini API': 'Google Gemini',
  'Cloud Run': 'Google Cloud',
  'Cloud Scheduler': 'Google Cloud',
  'Cloud Monitoring': 'Google Cloud',
  'Secret Manager': 'Google Cloud',
  'Artifact Registry': 'Google Cloud',
  'Pub/Sub': 'Google Pub/Sub',
  'Notion API': 'Notion',
  'discord.py': 'Discord',
  'Cloud Trace': 'Google Cloud',
  'Cloud Logging': 'Google Cloud',
  hyper: 'Rust',
  seaborn: 'Python',
  sessionStorage: 'HTML5',
  UIKit: 'Apple',
  // 작은 저장소로만 알려진 것은 GitHub 로고를 쓴다.
  CrossBar: 'GitHub',
  Comlink: 'GitHub',
  fflate: 'GitHub',
  'garu-ko': 'GitHub',
  Huma: 'GitHub',
  KeyboardShortcuts: 'GitHub',
  kakaocli: 'GitHub',
  'libheif-js': 'GitHub',
  'skia-pathops': 'GitHub',
  'tokscale-core': 'GitHub',
  'undetected-chromedriver': 'GitHub',
  // 따로 로고가 없는 것은 그 언어나 표준의 로고를 쓴다.
  'Beautiful Soup': 'Python',
  openpyxl: 'Python',
  pdfplumber: 'Python',
  Matplotlib: 'Python',
  Pillow: 'Python',
  Requests: 'Python',
  VTK: 'Python',
  survival: 'R',
  ggplot2: 'R',
  Sparkle: 'Swift',
  Nitro: 'TypeScript',
  'TypeScript Compiler API': 'TypeScript',
  'dnd-kit': 'JavaScript',
  Motion: 'JavaScript',
  PapaParse: 'JavaScript',
  Recharts: 'JavaScript',
  MuPDF: 'C',
  zstd: 'C',
  'JSON 파일': 'JSON',
  IndexedDB: 'HTML5',
  localStorage: 'HTML5',
  'Web Worker': 'HTML5',
  'Web Push': 'HTML5',
  MCP: 'Model Context Protocol',
  SwiftUI: 'Swift',
  AppKit: 'Apple',
  Scriptable: 'iOS',
  ImageCaptureCore: 'Apple',
  Keychain: 'Apple',
  'Mac 서버': 'Apple',
  iOS: 'Apple',
  '네이버 스포츠 API': 'Naver',
  '네이버 SMTP': 'Naver',
  '카카오맵 지하철 API': 'Kakao',
};

const files = import.meta.glob<string>('./assets/tech/*', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
/** Simple Icons에 없어 공식 로고를 따로 둔 것. color가 있으면 모양만 쓰고 그 색으로 칠한다. */
const logos: Record<string, { file: string; color?: string } | undefined> = {
  'Bits UI': { file: 'bits-ui.svg', color: 'var(--color-foreground)' },
  ExifTool: { file: 'exiftool.svg', color: 'var(--color-foreground)' },
  FontTools: { file: 'fonttools.png' },
  Heroku: { file: 'heroku.svg', color: '#7a5fd0' },
  KaTeX: { file: 'katex.png', color: 'var(--color-foreground)' },
  OpenMP: { file: 'openmp.png' },
  PMTiles: { file: 'protomaps.svg' },
  PyMuPDF: { file: 'pymupdf.png' },
  Tiptap: { file: 'tiptap.png', color: 'var(--color-foreground)' },
  Zustand: { file: 'zustand.png' },
  oRPC: { file: 'orpc.svg' },
  xlwings: { file: 'xlwings.png' },
};
export function techLogo(name: string) {
  const logo = logos[name];
  return logo && { url: files[`./assets/tech/${logo.file}`], color: logo.color };
}

/** 검정이나 흰색에 가까운 상표는 글자색으로 그려, 밝은 화면과 어두운 화면에서 모두 보이게 한다. */
function tint(hex: string) {
  const channels = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const spread = Math.max(...channels) - Math.min(...channels);
  return spread < 40
    ? 'var(--color-foreground)'
    : `color-mix(in oklab, #${hex} 85%, var(--color-foreground))`;
}

/** Simple Icons에 없으면 undefined. */
export function techIcon(name: string) {
  if (name.startsWith('AWS ')) {
    const [width, height, , , path] = faAws.icon;
    return { path: String(path), viewBox: `0 0 ${width} ${height}`, color: tint('ff9900') };
  }
  const icon = byTitle.get(titles[name] ?? name);
  return icon && { path: icon.path, viewBox: '0 0 24 24', color: tint(icon.hex) };
}
