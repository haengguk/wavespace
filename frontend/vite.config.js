import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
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
        // 4KB 미만 마이크로 청크만 상위 공용 청크로 병합해 HTTP 요청 팬아웃 완화.
        // 8KB는 공용 모듈이 페이지 청크에 실려 첫 화면이 다른 화면 코드까지 받음(랜딩 진입 gzip 76→32KiB, 2KB 미만 청크는 둘 다 1개)
        experimentalMinChunkSize: 4000,
        manualChunks(id) {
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
    // 다른 프로그램과 CPU를 나눠 쓸 때 5초 기본값을 넘겨 실패하는 일 방지. 통과하는 테스트의 실행 시간은 그대로
    testTimeout: 10000,
  },
})
