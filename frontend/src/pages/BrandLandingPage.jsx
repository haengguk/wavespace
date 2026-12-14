import { Suspense, lazy } from 'react'
import useDocumentTitle from '../hooks/useDocumentTitle'
import ClosingScene from '../components/landing/ClosingScene'
import FeatureGallery from '../components/landing/FeatureGallery'
import HeroStage from '../components/landing/HeroStage'
import InkParagraph from '../components/landing/InkParagraph'
import LandingHeader from '../components/landing/LandingHeader'
import useLandingData from '../components/landing/useLandingData'
import '../components/landing/landing.css'

// 첫 화면 아래 두 장은 따로 받아 첫 코드 묶음을 줄임. 받는 동안 같은 아이디·높이 자리로 앵커와 배치 유지
const DigScene = lazy(() => import('../components/landing/DigScene'))
const TasteChapter = lazy(() => import('../components/landing/TasteChapter'))

// 비로그인 첫 화면(/). 탭 제목은 정적 index.html과 같은 기본 제목(검색·공유 미리보기와 일치)
export default function BrandLandingPage() {
    useDocumentTitle(null)
    const { tracks, concert, status } = useLandingData()

    return (
        <div className="lv-root bg-mb-bg">
            <LandingHeader />
            <HeroStage tracks={tracks} status={status} />
            <InkParagraph />
            <FeatureGallery tracks={tracks} concert={concert} status={status} />
            <Suspense fallback={<div id="dig" aria-hidden="true" className="min-h-[760px]" />}>
                <DigScene tracks={tracks} status={status} />
            </Suspense>
            <Suspense fallback={<div id="taste" aria-hidden="true" className="min-h-[900px]" />}>
                <TasteChapter tracks={tracks} status={status} />
            </Suspense>
            <ClosingScene tracks={tracks} />
        </div>
    )
}
