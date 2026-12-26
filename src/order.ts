/**
 * 표의 칸마다 기술을 적는 순서. 바탕이 되는 것부터 세부 라이브러리 순이다.
 * 어느 프로젝트에서든 같은 기술은 같은 차례에 온다. 여기 없는 이름은 뒤에 붙는다.
 */
export const order = {
  frontend: [
    // 언어와 프레임워크
    'JavaScript',
    'React',
    'Next.js',
    'TanStack Start',
    'Astro',
    'Svelte',
    'SwiftUI',
    'AppKit',
    'UIKit',
    'Scriptable',
    'Electron',
    'Tauri',
    // 빌드와 앱 구성
    'Vite',
    'PWA',
    // 라우팅과 상태
    'React Router',
    'TanStack Query',
    'Zustand',
    // 스타일과 컴포넌트
    'Tailwind CSS',
    'shadcn/ui',
    'Base UI',
    'Radix UI',
    'Bits UI',
    'PrimeReact',
    // 표, 입력, 알림, 움직임
    'TanStack Table',
    'dnd-kit',
    'Motion',
    // 편집기와 본문
    'Tiptap',
    'KaTeX',
    'MDX',
    // 그래픽, 지도, 미디어
    'WebGL',
    'D3',
    'Recharts',
    'MapLibre GL JS',
    'PMTiles',
    // 처리와 그 밖
    'Web Worker',
    'garu-ko',
    'Sparkle',
  ],
  backend: [
    // 언어와 실행 환경
    'Go',
    'Rust',
    'Node.js',
    'Cloudflare Workers',
    // 프레임워크와 서버
    'Next.js',
    'TanStack Start',
    'Nitro',
    'Hono',
    'Express',
    'Fastify',
    'Huma',
    'hyper',
    'Tokio',
    'Supabase',
    // API, 인증, 검증
    'oRPC',
    'MCP',
    'Better Auth',
    'Zod',
    // 데이터베이스 접근
    'Prisma',
    'Drizzle',
    // 문서, 이미지, 파일 처리
    'MuPDF',
    'PyMuPDF',
    'sharp',
    'libheif-js',
    'Pillow',
    'ExifTool',
    'ImageCaptureCore',
    'docx',
    'Microsoft Word',
    'openpyxl',
    'xlwings',
    'pdfplumber',
    'FontTools',
    'skia-pathops',
    // 수집, 자동화, 연동
    'Selenium',
    'undetected-chromedriver',
    'Appium',
    'Beautiful Soup',
    'discord.py',
    'kakaocli',
    'TypeScript Compiler API',
    'tokscale-core',
    // 계산과 분석
    'NumPy',
    'SciPy',
    'pandas',
    'scikit-learn',
    'PyTorch',
    'Matplotlib',
    'seaborn',
    'VTK',
    'survival',
    'ggplot2',
    'Boost',
    'OpenMP',
    // 로그와 추적
    'OpenTelemetry',
  ],
  data: [
    // 서버 데이터베이스
    'PlanetScale Postgres',
    'Neon Postgres',
    'Supabase Postgres',
    'Cloudflare D1',
    // 객체 저장소
    'AWS S3',
    'Cloudflare R2',
    // 기기 안
    'SQLite',
    'Keychain',
    // 브라우저 안
    'IndexedDB',
    'localStorage',
    'sessionStorage',
    // 파일
    'JSON 파일',
  ],
  hosting: [
    // 코드를 돌리는 곳
    'GitHub Pages',
    'Vercel',
    'Cloud Run',
    'Heroku',
    'Mac 서버',
    'iOS',
    // 앞단과 연결
    'AWS CloudFront',
    'AWS S3',
    'Cloudflare',
    'Tailscale',
    // 묶어서 내보내는 수단
    'Docker',
    'GitHub Releases',
    'npm',
  ],
  services: [
    // 클라우드 자원
    'AWS Route 53',
    'Cloud Scheduler',
    'Pub/Sub',
    'Secret Manager',
    'Artifact Registry',
    'Supabase Realtime',
    // 로그인
    'Google OAuth',
    'GitHub OAuth',
    // 외부 API
    'Google Drive API',
    'Gemini API',
    'Notion API',
    'Google Classroom',
    '네이버 스포츠 API',
    '카카오맵 지하철 API',
    'CrossBar',
    // 알림과 댓글
    'Discord',
    'Web Push',
    '네이버 SMTP',
    'utterances',
    // 분석과 감시
    'Google Analytics',
    'Vercel Analytics',
    'Vercel Speed Insights',
    'PostHog',
    'Better Stack',
    'Cloud Monitoring',
    'Cloud Logging',
    'Cloud Trace',
    // 개발과 CI
    'Chromatic',
    'GitHub Actions',
  ],
};

export function sortStack(column: keyof typeof order, names: string[]) {
  const rank = (name: string) => {
    const at = order[column].indexOf(name);
    return at < 0 ? order[column].length : at;
  };
  return names.toSorted((a, b) => rank(a) - rank(b));
}
