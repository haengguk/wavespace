import { useId, useState } from 'react'
import { coverAt } from '../../utils/coverUrl'
import { CoverArt, Skeleton } from '../ui'

const FAN = 5
// 첫 곡이 가운데 맨 앞, 다음 곡부터 왼쪽·오른쪽으로 번갈아 바깥 칸
const SLOTS = [0, -1, 1, -2, 2]
// 맨 앞 커버는 시작하면 카드가 쓰는 크기와 같은 주소라 카드 커버가 바로 뜸
const fanCover = (url, front) => coverAt(url, front ? 600 : 300)

// 시작 전 고른 곡 묶음을 커버 부채꼴로. 처음 그릴 때는 그대로, 조건을 바꿔 묶음이 바뀔 때만 새 부채꼴이 올라옴
function DigFan({ songs, placeholder = false }) {
    const shown = placeholder ? Array.from({ length: FAN }, () => null) : songs.slice(0, FAN)
    const key = placeholder ? 'placeholder' : shown.map((song) => song.itunesTrackId).join(',')
    const [seen, setSeen] = useState({ key, swapped: false })
    if (seen.key !== key) setSeen({ key, swapped: seen.key !== 'placeholder' })

    return (
        <div
            key={key}
            className="mb-dig-fan [@media(max-height:500px)]:![--fan-drop:4px] [@media(max-height:500px)]:![--fan-size:60px] [@media(max-height:500px)]:![--fan-spread:24px]"
            data-swapped={seen.swapped || undefined}
            aria-hidden="true"
        >
            {shown.map((song, order) => {
                const slot = SLOTS[order]
                return (
                    <div
                        key={song?.itunesTrackId ?? order}
                        className="mb-dig-fan-cover"
                        style={{ '--k': slot, '--ak': Math.abs(slot), zIndex: FAN - Math.abs(slot) }}
                    >
                        {song
                            ? <CoverArt src={fanCover(song.imageUrl, order === 0)} alt="" priority={order === 0} className="w-full" />
                            : <div className="aspect-square w-full rounded-[10px] bg-mb-surface-2" />}
                    </div>
                )
            })}
        </div>
    )
}

// 디깅 시작 전 화면 틀. 커버 부채꼴 → 준비 문장 → 조건 도구 → 시작 단추 → 안내 순의 한 열.
// 높이 500px 이하(확대한 화면·가로로 든 휴대폰)는 부채꼴을 줄여 준비 문장 왼쪽에 두고 간격을 좁혀 시작 단추까지 한 화면에.
// 불러오는 중·조건을 바꾸는 중·고를 곡이 없을 때·실패했을 때도 같은 틀이라, 조건 도구가 다시 그려지지 않아 고른 칩에 초점이 남음.
// busy는 조건을 바꿔 새 묶음을 받는 중. 이전 부채꼴과 문장을 흐리게 두고 시작 단추 자리는 부르는 쪽이 상태 문구로 바꿈
export default function DigReady({ songs = [], loading = false, busy = false, title = null, description = null, picker = null, action = null, notes = null }) {
    const titleId = useId()
    const fan = loading || songs.length > 0
    return (
        <section aria-labelledby={title ? titleId : undefined} aria-busy={loading || busy || undefined}>
            <div className={`transition-opacity duration-200 ${busy ? 'opacity-50' : ''} ${fan ? '[@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-4' : ''}`}>
                <div className={fan ? '[@media(max-height:500px)]:w-48 [@media(max-height:500px)]:shrink-0' : ''}>{fan && <DigFan songs={songs} placeholder={loading && songs.length === 0} />}</div>
                <div className={fan ? 'mt-4 [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1' : ''}>
                    {title
                        ? <h2 id={titleId} className="break-keep text-headline-sm font-bold leading-snug tracking-[-0.02em] text-mb-text">{title}</h2>
                        : loading && <Skeleton height={30} width="72%" />}
                </div>
                <div>{description && <div className="mt-2 text-body text-mb-text-2">{description}</div>}</div>
            </div>
            <div>{picker && <div className="mt-5 [@media(max-height:500px)]:mt-3">{picker}</div>}</div>
            <div>{action && <div className="mt-6 [@media(max-height:500px)]:mt-3">{action}</div>}</div>
            <div>{notes && <div className="mt-3 space-y-1 text-sm text-mb-text-2">{notes}</div>}</div>
        </section>
    )
}
