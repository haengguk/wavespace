import { ArrowUpRight } from 'lucide-react'
import { musicSearchLinks } from '../../utils/musicSearch'
import AppleMusicLink from './AppleMusicLink'

// 곡·앨범·아티스트의 듣는 곳. Apple Music은 그 음악으로 바로 가는 공식 배지,
// Spotify·YouTube Music은 검색 결과로 가므로 '듣기' 대신 '찾기'
export default function ListenLinks({ appleMusicUrl, artist, title }) {
    const links = musicSearchLinks(artist, title)
    return (
        <>
            <AppleMusicLink href={appleMusicUrl} />
            {links.length > 0 && (
                <div className="flex flex-wrap gap-x-4">
                    {links.map(({ key, name, href }) => (
                        <a
                            key={key}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mb-ext inline-flex min-h-11 items-center gap-0.5 rounded text-sm font-semibold text-mb-text hover:underline"
                        >
                            {name}에서 찾기
                            <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5 shrink-0 text-mb-text-2" aria-hidden="true" />
                            <span className="sr-only">(새 창)</span>
                        </a>
                    ))}
                </div>
            )}
        </>
    )
}
