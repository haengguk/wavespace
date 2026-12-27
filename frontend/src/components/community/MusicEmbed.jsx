import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { usePlayerProgress } from '../../context/playerState'
import { coverAt } from '../../utils/coverUrl'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import PreviewButton from '../review/PreviewButton'
import { CoverArt, RoundButton, SubjectSubline } from '../ui'

const SIZES = {
    default: { card: 'max-w-[390px] gap-2.5 rounded-[12px] p-2 pr-2.5', link: 'after:rounded-[12px]', cover: 44, title: 'font-semibold' },
    lg: { card: 'max-w-[440px] gap-3 rounded-[14px] p-2.5 pr-3', link: 'after:rounded-[14px]', cover: 56, title: 'font-bold' },
}

// 카드 아래 선을 따라 차오르는 재생 위치. 초마다 바뀌는 값이라 카드와 나눠 이 선만 다시 그림
function PlayingLine({ trackId }) {
    const { id, current, duration } = usePlayerProgress()
    if (!id || id !== String(trackId) || !duration) return null
    return (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-mb-border">
            <span className="block h-full origin-left bg-mb-accent" style={{ transform: `scaleX(${Math.min(current / duration, 1)})` }} />
        </span>
    )
}

// 글에 첨부한 곡 한 장. 흰 바탕에 1px 선을 두른 작은 카드로 커버 · 곡 · '아티스트 · 곡' · 검정 미리듣기.
// 곡 이름 링크가 카드 전체를 덮고 아티스트 링크와 미리듣기만 그 위층. size lg는 글 상세용이고 재생 위치도 보임.
// onRemove를 주면 글쓰기 중인 첨부라 링크·미리듣기 대신 빼기 단추
export default function MusicEmbed({ source, onRemove, size = 'default', backLabel = '커뮤니티', className = '' }) {
    const subject = reviewSubject(source)
    const target = onRemove ? null : previewTargetOf(source)
    const styles = SIZES[size]
    const titleClass = `block truncate text-title leading-snug text-mb-text ${styles.title}`

    return (
        <div className={`group/embed relative flex items-center border border-mb-border bg-mb-surface ${styles.card} ${className}`}>
            <CoverArt src={coverAt(subject.cover, 200)} alt="" size={styles.cover} shadow="" className="!rounded-[7px]" />
            <div className="min-w-0 flex-1">
                {subject.to && !onRemove ? (
                    <Link
                        to={subject.to}
                        state={{ backLabel }}
                        className={`${titleClass} rounded after:absolute after:inset-0 ${styles.link} after:content-[''] group-hover/embed:underline focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent`}
                    >
                        {subject.title}
                    </Link>
                ) : <p className={titleClass}>{subject.title}</p>}
                <SubjectSubline subject={subject} withKind className="mt-0.5 truncate text-sm text-mb-text-2" />
            </div>
            {target && <PreviewButton target={target} title={subject.title} solid className="z-10 [&[aria-disabled=true]:not(:focus)]:hidden" />}
            {onRemove && (
                <RoundButton tone="plain" label="첨부한 곡 빼기" tooltip="빼기" onClick={onRemove} className="-my-1 -mr-1.5">
                    <X aria-hidden="true" />
                </RoundButton>
            )}
            {size === 'lg' && target && (
                <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[13px]"><PlayingLine trackId={source.songItunesTrackId} /></span>
            )}
        </div>
    )
}
