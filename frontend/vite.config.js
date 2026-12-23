import { env } from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// 배포한 커밋을 /version.json으로 공개. 릴리스 워크플로가 운영 화면이 바뀌었는지 확인하는 데 사용.
// 커밋 값은 Cloudflare Pages 빌드에만 있고 그 밖의 빌드는 unknown
const versionFile = () => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    const revision = env.CF_PAGES_COMMIT_SHA || 'unknown'
    this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ revision })}\n` })
  },
})

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), versionFile()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // 공용 런타임·아이콘을 안정적 캐시 청크로 묶어 1KB 미만 소형 청크 폭증 방지
  build: {
    rollupOptions: {
      output: {
        // 1.5KB 미만 마이크로 청크만 상위 공용 청크로 병합해 요청 팬아웃 완화. 높일수록 공용 모듈이 다른 화면 청크에 실려
        // 첫 화면이 쓰지 않는 코드까지 받음(4KB → 1.5KB: 주요 14화면 첫 진입 JS gzip 평균 190 → 176KiB, 랜딩 173 → 153KiB).
        // components/ui·hooks·utils를 통째로 한 청크에 묶으면 랜딩이 230KiB로 늘어 쓰지 않음
        experimentalMinChunkSize: 1500,
        manualChunks(id) {
          // 글꼴 조각 92개의 선언(gzip 12KiB)은 거의 바뀌지 않으므로 화면 CSS와 파일을 나눠, 배포 뒤 다시 온 사용자가 새로 받지 않게 함
          if (id.endsWith('/src/pretendard.css')) return 'pretendard'
          if (!id.includes('node_modules')) return undefined
          if (id.includes('lucide-react')) return 'vendor-icons'
          if (id.includes('axios')) return 'vendor-axios'
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\') || id.includes('scheduler')) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
  // 테스트 변환에도 적용. 로그 검사는 console 대신 logError 모듈 대체로 확인
  esbuild: {
    drop: ['console', 'debugger'],
  },
  test: {
    environment: 'jsdom',
    pool: 'vmThreads',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/test/setup.js'],
    restoreMocks: true,
    css: false,
    // 다른 프로그램과 CPU·메모리를 나눠 쓸 때 여러 파일이 함께 시간 초과로 실패하는 일 방지. 통과하는 테스트의 실행 시간은 그대로
    testTimeout: 30000,
  },
})
