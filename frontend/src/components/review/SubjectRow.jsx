import { Link } from 'react-router-dom'
import { previewTargetOf } from '../../utils/reviewPreview'
import { SubjectArt, SubjectSubline } from '../ui'
import PreviewButton from './PreviewButton'

const ROW_LINK = "block truncate rounded text-lead font-bold leading-snug text-mb-text after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// 곡·앨범·아티스트 행. 제목 링크가 행 전체를 덮고 아티스트 링크와 미리듣기 단추만 그 위층.
// 들을 수 있는지는 iTunes에 물어야 알 수 있어(목록에서 미리 물으면 호출 제한) 일단 보이고, 없다고 확인되면 감춤.
// 초점을 받은 단추는 사라지면 초점을 잃으므로 벗어날 때 감춤
// source는 리뷰나 게시글 응답, linkState는 제목 링크로 넘길 이동 상태
export default function SubjectRow({ source, subject, linkState, className = '' }) {
    const target = previewTargetOf(source)
    const round = subject.imageShape === 'round'
    return (
        <div className={`relative flex items-center gap-3.5 md:gap-4 ${className}`}>
            <span className="relative h-[60px] w-[60px] shrink-0 md:h-[72px] md:w-[72px]">
                <SubjectArt
                    shape={subject.imageShape}
                    name={subject.title}
                    src={subject.cover?.replace('100x100', '200x200')}
                    photo={subject.photo}
                    shadow="shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    className={`h-full w-full ${round ? '!ring-0' : ''}`}
                />
                {/* 커버는 CoverArt가 윤곽선을 그리고, 원형 사진의 안쪽 고리는 그림 아래로 깔려 위에 겹침 */}
                {round && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/[0.08]" />}
            </span>
            <div className="min-w-0 flex-1">
                {subject.to
                    ? <Link to={subject.to} state={linkState} className={ROW_LINK}>{subject.title}</Link>
                    : <p className="truncate text-lead font-bold leading-snug text-mb-text">{subject.title}</p>}
                <SubjectSubline subject={subject} withKind className="mt-0.5 truncate text-sm text-mb-text-2" />
            </div>
            {target && <PreviewButton target={target} title={subject.title} variant="round" className="z-10 [&[aria-disabled=true]:not(:focus)]:hidden" />}
        </div>
    )
}
