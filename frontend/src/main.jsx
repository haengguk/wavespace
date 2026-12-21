import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import ErrorBoundary from './components/layout/ErrorBoundary'
import './pretendard.css'
import './index.css'
import App from './App.jsx'
import { scheduleBootSplashFallback } from './utils/bootSplash'
import { startPagePrefetch } from './utils/pagePrefetch'

// 공급자·머리글 렌더 중 예외로 App이 마운트되지 못해도 시작 화면이 남지 않도록 렌더 전에 예약
scheduleBootSplashFallback()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)

// 다음 화면의 코드를 미리 받기
startPagePrefetch()
