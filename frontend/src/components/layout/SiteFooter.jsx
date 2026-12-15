import { Fragment } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SITE_NAME } from '../../brand'
import { RIGHTS_CONTACT_EMAIL, operatorValue } from '../../legal/contact'
import { openShortcutsDialog } from '../../utils/shortcuts'
import { KOPIS_ATTRIBUTION } from '../../utils/concert'

const LEGAL_LINKS = [
    { name: '개인정보처리방침', to: '/privacy' },
    { name: '이용약관', to: '/terms' },
]
// 보이는 글자는 12px, 눌림 영역은 가상 요소로 위아래 10px씩 넓혀 40px
const LINK_CLASS = "relative inline-flex items-center text-mb-text underline-offset-2 hover:underline before:absolute before:-inset-y-2.5 before:-inset-x-1 before:content-['']"

// 저작권·출처·권리 신고 문장은 고지라 문구 그대로. 사이를 모두 가운뎃점으로 나눠 문장 끝 마침표는 쓰지 않음
const NOTICES = [
    '곡 정보·앨범 이미지·미리듣기는 Apple에서 제공합니다',
    `공연 정보 ${KOPIS_ATTRIBUTION}`,
    '세트리스트는 setlist.fm에서 제공합니다',
    `권리 침해 신고: ${operatorValue(RIGHTS_CONTACT_EMAIL, '연락처')}`,
]

// 기관 이름은 '(재)' 뒤나 글자 사이에서 갈라지지 않고 통째로 다음 줄로
const UNBROKEN = '(재)예술경영지원센터'

function NoticeText({ children }) {
    const at = children.indexOf(UNBROKEN)
    if (at < 0) return children
    return (
        <>
            {children.slice(0, at)}
            <span className="whitespace-nowrap">{UNBROKEN}</span>
            {children.slice(at + UNBROKEN.length)}
        </>
    )
}

function Divider({ className = '' }) {
    return <span aria-hidden="true" className={`mx-2.5 h-3 w-px shrink-0 bg-mb-border md:mx-3 ${className}`} />
}

// 작은 글자 고지. 음악·공연 같은 바로가기는 머리·하단 탭과 겹쳐 두지 않음. 메타 글자 14px 하한에서 푸터만 예외.
// 768px 미만은 저작권과 약관 링크를 첫 줄에 모으고 고지를 한 문단으로 이어 높이를 줄이며, 그 이상은 저작권 · 고지 · 링크 세 줄
export default function SiteFooter() {
    const { pathname } = useLocation()
    if (pathname.startsWith('/welcome')) return null

    return (
        <footer className="border-t border-mb-border">
            {/* 1024px 미만은 하단 탭 막대가 바로 밑에 붙으므로 마지막 줄과의 사이 여유 확보 */}
            <div className="mx-auto grid max-w-[1200px] grid-cols-[auto_minmax(0,1fr)] gap-y-1.5 px-5 pb-14 pt-4 text-[11px] leading-4 text-mb-text-2 md:block md:px-10 md:pt-5 md:text-xs md:leading-5 lg:pb-6">
                <p>&copy; 2026 <span className="font-semibold text-mb-text">{SITE_NAME}</span></p>
                <p className="col-span-2 row-start-2 md:mt-1 md:break-keep">
                    {NOTICES.map((notice, index) => (
                        <Fragment key={notice}>
                            {/* 768px 이상은 문장 덩어리째 줄바꿈. 가운뎃점은 앞 문장에 붙여 줄 맨 앞에 오지 않게 함 */}
                            <span className="md:inline-block">
                                <NoticeText>{notice}</NoticeText>
                                {index < NOTICES.length - 1 && <span aria-hidden="true">&nbsp;·</span>}
                            </span>
                            {' '}
                        </Fragment>
                    ))}
                </p>
                <ul className="col-start-2 row-start-1 flex flex-wrap items-center md:mt-2.5">
                    {LEGAL_LINKS.map((link, index) => (
                        <li key={link.to} className="flex items-center">
                            <Divider className={index === 0 ? 'md:hidden' : ''} />
                            <Link to={link.to} className={LINK_CLASS}>{link.name}</Link>
                        </li>
                    ))}
                    <li className="hidden items-center md:flex">
                        <Divider />
                        <button type="button" onClick={openShortcutsDialog} className={LINK_CLASS}>단축키</button>
                    </li>
                </ul>
            </div>
        </footer>
    )
}
