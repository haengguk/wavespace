import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import ClosingScene from '../components/landing/ClosingScene'
import DigScene from '../components/landing/DigScene'
import FeatureGallery from '../components/landing/FeatureGallery'
import HeroStage from '../components/landing/HeroStage'
import InkParagraph from '../components/landing/InkParagraph'
import LandingHeader from '../components/landing/LandingHeader'
import TasteChapter from '../components/landing/TasteChapter'
import useLandingData from '../components/landing/useLandingData'
import '../components/landing/landing.css'

// 브랜드 랜딩(/landing). 로그인 여부와 상관없이 열리고, 비로그인 첫 화면 연결 전까지 검색 노출 막음
export default function BrandLandingPage() {
    useDocumentTitle('들은 음악을 기록하고, 취향이 닮은 사람과 나누세요')
    useNoIndex()
    const { tracks, concert } = useLandingData()

    return (
        <div className="lv-root bg-white">
            <LandingHeader />
            <HeroStage tracks={tracks} />
            <InkParagraph />
            <FeatureGallery tracks={tracks} concert={concert} />
            <DigScene tracks={tracks} />
            <TasteChapter tracks={tracks} />
            <ClosingScene tracks={tracks} />
        </div>
    )
}
