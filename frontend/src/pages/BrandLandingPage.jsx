import { Suspense, lazy } from 'react'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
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

// 브랜드 랜딩(/landing). 로그인 여부와 상관없이 열리고, 비로그인 첫 화면 연결 전까지 검색 노출 막음
export default function BrandLandingPage() {
    useDocumentTitle('들은 음악을 기록하고, 취향이 닮은 사람과 나누세요')
    useNoIndex()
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
