import { useState } from 'react'
import { Avatar, CoverArt, Skeleton } from '../ui'
import { artistBannerSrcSet, bannerFocusY } from '../../utils/commons'

const PORTRAIT = 'h-24 w-24 rounded-full sm:h-40 sm:w-40 md:h-44 md:w-44'
const CONTAINER = 'mx-auto max-w-[1200px] px-4 md:px-6'
// 배경은 화면 폭 전체로 깔리므로 창 폭 기준으로 후보 선택
const BANNER_SIZES = '100vw'

function Portrait({ artistName, loading, media, coverUrl }) {
    if (loading) {
        return (
            <>
                <Skeleton circle width={96} height={96} className="sm:hidden" />
                <Skeleton circle width={160} height={160} className="hidden sm:block md:hidden" />
                <Skeleton circle width={176} height={176} className="hidden md:block" />
            </>
        )
    }
    if (media.photo) {
        return (
            <img
                src={media.photoSrc}
                alt={`${artistName} 사진`}
                onError={media.failPhoto}
                className={`${PORTRAIT} block bg-mb-surface-2 object-cover`}
            />
        )
    }
    if (coverUrl) return <CoverArt src={coverUrl} alt="" className={PORTRAIT} />
    return <Avatar name={artistName} size={null} className="w-24 sm:w-40 md:w-44" />
}

// 아티스트 머리말. 배경이 있으면 내비게이션 바로 아래 화면 폭 전체 사진 띠 안쪽 아래에 사진·이름·평가를 올리고,
// 글자 묶음 높이만큼 아래쪽에 어두운 막을 깔아 흰 글자 대비 확보. 이름과 부딪히는 1024px 미만은 평가 묶음을 띠 아래 밝은 바탕으로 내림.
// 배경이 없거나 불러오지 못하면 밝은 바탕의 기존 머리말. media는 useArtistMedia 결과이고 출처는 정보 카드가 표기.
// renderActions(onImage)는 평가 통계·버튼을 사진 위(흰 글자)와 밝은 바탕 중 어디에 그릴지 받아 그림
export default function ArtistHero({ artistName, loading, media, coverUrl, renderActions }) {
    const [loadedBanner, setLoadedBanner] = useState(null)
    const { banner, bannerSrc, failBanner } = media
    const portrait = <Portrait artistName={artistName} loading={loading} media={media} coverUrl={coverUrl} />

    if (!banner) {
        return (
            <header className="border-b border-mb-border bg-mb-surface">
                <div className={`${CONTAINER} py-8`}>
                    <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                        <div className="flex items-center gap-4 sm:gap-6">
                            <div className="shrink-0 rounded-full">{portrait}</div>
                            <h1 className="min-w-0 text-headline font-bold leading-tight text-mb-text [overflow-wrap:anywhere] sm:text-display">
                                {artistName}
                            </h1>
                        </div>
                        <div className="w-full lg:w-[320px] lg:shrink-0">{renderActions(false)}</div>
                    </div>
                </div>
            </header>
        )
    }

    // 캐시에서 바로 뜬 이미지는 onLoad 전에 complete라 페이드 없이 표시
    const markIfComplete = (node) => {
        if (node?.complete && node.naturalWidth > 0) setLoadedBanner(bannerSrc)
    }

    return (
        <header>
            {/* 모바일 360px에서는 첫 화면을 과도하게 점유하지 않도록 240px 하한, 넓은 화면에서는 480px 상한 */}
            <div className="relative h-[clamp(240px,42vw,480px)] overflow-hidden bg-mb-text">
                <img
                    ref={markIfComplete}
                    src={bannerSrc}
                    srcSet={artistBannerSrcSet(banner)}
                    sizes={BANNER_SIZES}
                    alt=""
                    decoding="async"
                    fetchPriority="high"
                    data-loaded={loadedBanner === bannerSrc ? '' : undefined}
                    onLoad={() => setLoadedBanner(bannerSrc)}
                    onError={failBanner}
                    style={{ objectPosition: `50% ${bannerFocusY(banner)}%` }}
                    className="mb-poster-img absolute inset-0 h-full w-full object-cover"
                />
                <div aria-hidden="true" className="mb-banner-scrim pointer-events-none absolute inset-x-0 bottom-0" />
                <div className="absolute inset-x-0 bottom-0">
                    <div className={`${CONTAINER} flex items-end justify-between gap-8 pb-6`}>
                        <div className="flex min-w-0 flex-col items-start gap-3 md:flex-row md:items-end md:gap-6">
                            <div className="shrink-0 rounded-full">{portrait}</div>
                            <h1 className="min-w-0 text-headline font-bold leading-tight text-white [overflow-wrap:anywhere] md:pb-2 md:text-display">
                                {artistName}
                            </h1>
                        </div>
                        <div className="hidden w-[320px] shrink-0 lg:block">{renderActions(true)}</div>
                    </div>
                </div>
            </div>
            <div className={`${CONTAINER} pt-6 lg:hidden`}>{renderActions(false)}</div>
        </header>
    )
}
