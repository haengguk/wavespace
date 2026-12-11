import { useState } from 'react'
import CoverHead from '../layout/CoverHead'
import { artistBannerSrcSet, bannerFocusY } from '../../utils/commons'
import { PHOTO_TONE } from '../../utils/coverTone'

const CONTAINER = 'mx-auto max-w-[1200px] px-5 md:px-10'
// 배경은 화면 폭 전체로 깔리므로 창 폭 기준으로 후보 선택
const BANNER_SIZES = '100vw'

// 머리 맨 위(상단 막대 아래)부터 까는 배경 사진. md부터 머리 전체, 그 아래는 이름 줄까지만 깔고 어두운 머리 색으로 이어짐.
// 어두운 막은 상단 막대·뒤로 줄과 이름 ~ 버튼 줄의 흰 글자 대비 확보
function BannerPhoto({ banner, src, onError }) {
    const [loaded, setLoaded] = useState(null)
    // 캐시에서 바로 뜬 이미지는 onLoad 전에 complete라 페이드 없이 표시
    const markIfComplete = (node) => {
        if (node?.complete && node.naturalWidth > 0) setLoaded(src)
    }
    return (
        <div className="absolute inset-x-0 top-0 h-[330px] overflow-hidden md:h-full">
            <img
                ref={markIfComplete}
                src={src}
                srcSet={artistBannerSrcSet(banner)}
                sizes={BANNER_SIZES}
                alt=""
                decoding="async"
                fetchPriority="high"
                data-loaded={loaded === src ? '' : undefined}
                onLoad={() => setLoaded(src)}
                onError={onError}
                style={{ objectPosition: `50% ${bannerFocusY(banner)}%` }}
                className="mb-poster-img absolute inset-0 h-full w-full object-cover"
            />
            <div aria-hidden="true" className="mb-banner-scrim pointer-events-none absolute inset-0" />
        </div>
    )
}

// 아티스트 머리말. 곡·앨범 상세와 같은 색 머리(상단 막대와 이어진 면, 뒤로 줄 → 그림 | 이름·메타·별점·버튼 줄).
// 배경 사진이 있으면 색 대신 사진을 상단 막대 밑까지 깔고, 없거나 불러오지 못하면 toneSource(아티스트 사진 → 대표 앨범 커버)의 색.
// 원형 초상은 사진이 있을 때만 두고 앨범 커버를 원으로 잘라 사진처럼 쓰지 않음.
// media는 useArtistMedia 결과이고 출처는 정보 카드가 표기. top은 뒤로 줄, actions는 버튼 줄.
// pending(프로필 확인 전)에는 배경이 올 수 있어 사진 머리의 높이를 잡아 두고, 배경이 없다고 정해지면 내용 높이로 줄임
export default function ArtistHero({ artistName, media, pending = false, toneSource, top, meta, score, actions }) {
    const { banner, bannerSrc, failBanner, photo, photoSrc, failPhoto } = media
    const hasBanner = Boolean(banner)
    const tall = hasBanner || pending

    return (
        <CoverHead cover={toneSource} tone={hasBanner ? PHOTO_TONE : undefined} underBar={hasBanner} aria-label={`${artistName} 정보`}>
            {hasBanner && <BannerPhoto banner={banner} src={bannerSrc} onError={failBanner} />}
            <div className={`${CONTAINER} relative ${tall ? 'pb-10 md:pb-16' : 'pb-10 md:pb-12'}`}>
                <div className="flex min-h-14 items-center pt-1">{top}</div>
                {/* 사진 머리의 최소 높이는 곡·앨범 머리의 커버(md 260px, lg 340px)와 같게 맞춤. 모바일 위 여백(56px)은 사진이 보일 자리로,
                    첫 화면(390×844)에 인기 곡 첫 줄이 걸리는 만큼만 */}
                <div className={`mt-2 flex flex-col items-center gap-5 text-center md:mt-3 md:flex-row md:items-end md:gap-8 md:text-left lg:gap-10 ${tall ? 'max-md:pt-14 md:min-h-[260px] lg:min-h-[340px]' : ''}`}>
                    {photo && (
                        <img
                            src={photoSrc}
                            alt={`${artistName} 사진`}
                            onError={failPhoto}
                            className="block h-24 w-24 shrink-0 rounded-full bg-mb-surface-2 object-cover md:h-44 md:w-44 lg:h-[200px] lg:w-[200px]"
                        />
                    )}
                    <div className="w-full min-w-0">
                        <h1 className="text-display-md font-extrabold leading-[1.06] tracking-[-0.04em] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] md:text-display-xl">
                            {artistName}
                        </h1>
                        {meta && <p className="mt-2 text-body text-mb-text-2 md:mt-3 md:text-lead">{meta}</p>}
                        {score}
                        <div className="mt-7">{actions}</div>
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}
