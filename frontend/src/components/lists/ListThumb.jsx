import { useState } from 'react'
import { Music } from 'lucide-react'
import { coverAt } from '../../utils/coverUrl'
import { mediaUrl } from '../../utils/media'

const COVER_COUNT = 4

// 좁은 목록 줄에서 리스트를 알아보게 하는 104×56 그림. 배너가 있으면 배너, 없거나 못 불러오면 앞 커버 네 장을 겹친 띠.
// 띠가 네 장일 때 폭이 배너와 같아(56 + 16×3) 어느 쪽이든 제목이 같은 세로선에서 시작.
// 휴대폰에서 다섯 칸 격자로 바뀌는 .mb-fan은 쓰지 않음. 줄 바탕색이 바뀌면 부모가 --fan-gap으로 겹친 경계색을 맞춤
export default function ListThumb({ bannerPath, covers = [] }) {
    const [failedUrl, setFailedUrl] = useState(null)
    const bannerUrl = mediaUrl(bannerPath)

    if (bannerUrl && bannerUrl !== failedUrl) {
        return (
            <img
                src={bannerUrl}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setFailedUrl(bannerUrl)}
                className="h-14 w-[104px] shrink-0 rounded-md bg-mb-surface-2 object-cover outline outline-1 outline-offset-[-1px] outline-black/[0.08]"
            />
        )
    }

    return (
        <span aria-hidden="true" className="flex w-[104px] shrink-0 [--fan-size:56px] [--fan-step:16px]">
            {covers.length === 0 ? (
                <span className="mb-fan-item flex items-center justify-center bg-mb-surface-2 text-mb-text-2">
                    <Music className="h-5 w-5" />
                </span>
            ) : covers.slice(0, COVER_COUNT).map((cover, index, shown) => (
                <img
                    key={`${cover}-${index}`}
                    src={coverAt(cover, 200)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    style={{ zIndex: shown.length - index }}
                    className="mb-fan-item bg-mb-surface-2 object-cover"
                />
            ))}
        </span>
    )
}
