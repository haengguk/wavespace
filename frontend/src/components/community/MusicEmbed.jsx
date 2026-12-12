import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import PreviewButton from '../review/PreviewButton'
import { CoverArt, RoundButton, SubjectSubline } from '../ui'

const TITLE = 'block truncate text-[15px] font-semibold leading-snug text-mb-text'

// 글에 첨부한 곡 한 장. 경계선 없는 회색 면(mb-tile이라 안쪽 단추 채움은 한 단계 진하게)에 커버 · 곡 · '아티스트 · 곡' · 미리듣기.
// 피드에서는 곡 이름 링크가 면 전체를 덮고 아티스트 링크와 미리듣기만 그 위층.
// onRemove를 주면 글쓰기 중인 첨부라 링크·미리듣기 대신 빼기 단추
export default function MusicEmbed({ source, onRemove, className = '' }) {
    const subject = reviewSubject(source)
    const target = onRemove ? null : previewTargetOf(source)

    return (
        <div className={`mb-tile group/embed relative flex max-w-[480px] items-center gap-3 !rounded-[12px] p-2.5 ${className}`}>
            <CoverArt src={subject.cover?.replace('100x100', '200x200')} alt="" size={52} className="!rounded-[8px]" />
            <div className="min-w-0 flex-1">
                {subject.to && !onRemove ? (
                    <Link
                        to={subject.to}
                        state={{ backLabel: '커뮤니티' }}
                        className={`${TITLE} rounded after:absolute after:inset-0 after:rounded-[12px] after:content-[''] group-hover/embed:underline focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent`}
                    >
                        {subject.title}
                    </Link>
                ) : <p className={TITLE}>{subject.title}</p>}
                <SubjectSubline subject={subject} withKind className="mt-0.5 truncate text-[13px] text-mb-text-2 [&_a]:relative [&_a]:z-10" />
            </div>
            {target && (
                <PreviewButton target={target} title={subject.title} variant="subtle" className="z-10 mr-0.5 [&[aria-disabled=true]:not(:focus)]:hidden" />
            )}
            {onRemove && (
                <RoundButton tone="plain" label="첨부한 곡 빼기" tooltip="빼기" onClick={onRemove} className="-my-1 shrink-0">
                    <X aria-hidden="true" />
                </RoundButton>
            )}
        </div>
    )
}
