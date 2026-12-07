import badgeUrl from '../../assets/apple/listen-on-apple-music-ko-kr.svg'

// Apple 공식 배지는 변형하지 않고 원본 크기 비율 그대로 쓴다. 스토어 주소가 https가 아니면 링크를 만들지 않는다.
export default function AppleMusicLink({ href, className = '' }) {
    if (!href || !/^https:\/\//i.test(href)) return null
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 items-center ${className}`}
        >
            <img src={badgeUrl} alt="Apple Music에서 듣기" width="118" height="27" />
        </a>
    )
}
