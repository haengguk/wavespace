import { Link } from 'react-router-dom'

// 작성 줄과 글 목록 사이의 공지(최대 3줄). 제목만 한 줄로 두고 본문과 댓글은 글 상세에서
export default function CommunityNotices({ notices, listRef }) {
    if (notices.length === 0) return null
    return (
        <section aria-labelledby="community-notices-title" className="-mx-5 border-b border-mb-border py-1.5 md:mx-0">
            <h2 id="community-notices-title" className="sr-only">공지</h2>
            <ul ref={listRef}>
                {notices.map((notice) => (
                    <li key={notice.id} data-row={notice.id}>
                        <Link to={`/board/${notice.id}`} className="group flex min-h-11 items-center gap-3 rounded px-5 text-mb-text md:min-h-10 md:px-0">
                            <span className="shrink-0 text-sm font-bold">공지</span>
                            <span className="min-w-0 flex-1 truncate text-body group-hover:underline">{notice.title}</span>
                            {notice.commentCount > 0 && <span className="shrink-0 text-sm text-mb-text-2">댓글 {notice.commentCount}</span>}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    )
}
