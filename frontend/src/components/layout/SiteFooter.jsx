import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/authState'
import { SITE_NAME } from '../../brand'
import { OPERATOR, operatorValue } from '../../legal/operator'
import BrandLogo from './BrandLogo'
import { openShortcutsDialog } from '../../utils/shortcuts'
import { KOPIS_ATTRIBUTION } from '../../utils/concert'

const LINKS = [
    { name: '음악', to: '/songs' },
    { name: '공연', to: '/concerts' },
    { name: '커뮤니티', to: '/community' },
    { name: '회원', to: '/members' },
]
const LOGIN_LINK = { name: '로그인', to: '/login' }
const LEGAL_LINKS = [
    { name: '개인정보처리방침', to: '/privacy' },
    { name: '이용약관', to: '/terms' },
]
const LINK_CLASS = 'inline-flex h-11 min-w-11 items-center justify-center rounded px-2 font-semibold hover:text-mb-text'

export default function SiteFooter() {
    const { pathname } = useLocation()
    const { user } = useAuth()
    if (pathname.startsWith('/welcome')) return null
    const links = user ? LINKS : [...LINKS, LOGIN_LINK]

    return (
        <footer className="border-t border-mb-border">
            {/* 1024px 미만은 하단 탭 막대가 바로 밑에 붙으므로 마지막 줄(약관 링크)과의 사이 여유 확보 */}
            <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pb-14 pt-8 text-sm text-mb-text-2 lg:pb-8 md:flex-row md:items-start md:justify-between md:px-6">
                <div>
                    <BrandLogo height={22} />
                    <p className="mt-1">곡 정보·앨범 이미지·미리듣기는 Apple에서 제공합니다.</p>
                    <p>공연 정보 {KOPIS_ATTRIBUTION}</p>
                    <p>세트리스트는 setlist.fm에서 제공합니다.</p>
                    <p>권리 침해 신고: {operatorValue(OPERATOR.rightsContactEmail, '연락처')}</p>
                    <p>&copy; 2026 {SITE_NAME}</p>
                </div>
                <nav aria-label="바로가기">
                    <ul className="flex flex-wrap gap-x-2">
                        {links.map((link) => (
                            <li key={link.to}>
                                <Link to={link.to} className={LINK_CLASS}>{link.name}</Link>
                            </li>
                        ))}
                    </ul>
                    <ul className="flex flex-wrap gap-x-2">
                        {LEGAL_LINKS.map((link) => (
                            <li key={link.to}>
                                <Link to={link.to} className={LINK_CLASS}>{link.name}</Link>
                            </li>
                        ))}
                        <li className="hidden md:block">
                            <button type="button" onClick={openShortcutsDialog} className={LINK_CLASS}>
                                단축키
                                <kbd className="mb-kbd ml-1.5 bg-mb-surface">?</kbd>
                            </button>
                        </li>
                    </ul>
                </nav>
            </div>
        </footer>
    )
}
