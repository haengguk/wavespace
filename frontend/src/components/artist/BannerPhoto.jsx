import { useState } from 'react'
import { artistBannerSrcSet, bannerFocusY } from '../../utils/commons'

// 배경은 화면 폭 전체로 깔리므로 창 폭 기준으로 후보 선택
const BANNER_SIZES = '100vw'

// 상단 막대(64px + 아래 선 1px) 밑까지 올려 까는 배경 사진. 머리의 여백을 바꾸지 않고 사진만 올려, 늦게 붙어도 머리가 움직이지 않음.
// 기본은 아티스트 화면: md부터 머리 전체, 그 아래는 이름 줄까지만 깔고 어두운 머리 색으로 이어짐. 세로가 낮은 화면은 이름이 사진 가운데 오므로 전체에.
// compact는 글이 사진 전체에 놓이는 낮은 머리(리뷰 상세)라 모든 폭에서 머리 전체에 고르게 어두운 막
export default function BannerPhoto({ banner, src, onError, compact = false }) {
    const [loaded, setLoaded] = useState(null)
    // 캐시에서 바로 뜬 이미지는 onLoad 전에 complete라 페이드 없이 표시
    const markIfComplete = (node) => {
        if (node?.complete && node.naturalWidth > 0) setLoaded(src)
    }
    const height = compact
        ? 'h-[calc(100%+65px)]'
        : 'h-[330px] md:h-[calc(100%+65px)] [@media(max-height:500px)]:h-[calc(100%+65px)]'
    return (
        <div className={`absolute inset-x-0 -top-[65px] overflow-hidden bg-mb-cover ${height}`}>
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
            <div aria-hidden="true" className={`${compact ? 'mb-banner-scrim-compact' : 'mb-banner-scrim'} pointer-events-none absolute inset-0`} />
        </div>
    )
}
