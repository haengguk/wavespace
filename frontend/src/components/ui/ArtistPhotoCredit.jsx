import { FANART_HOME, commonsFilePageUrl, hasArtistMedia, isFanart } from '../../utils/commons'

// 출처가 두 줄로 쌓일 수 있어 윗줄 링크를 가로채지 않는 4px까지만 눌림 영역 확장
const LINK = "relative underline before:absolute before:-inset-1 before:content-[''] hover:text-mb-text"
const isHttps = (url) => typeof url === 'string' && /^https:\/\//i.test(url)

function FanartLink() {
    return <a href={FANART_HOME} target="_blank" rel="noopener noreferrer" className={LINK}>fanart.tv</a>
}

// 자유 라이선스 사진은 작성자 · 라이선스 · 원본 파일 순으로 표기
function CommonsCredit({ media }) {
    const license = media.license || '라이선스 확인'
    return (
        <>
            {media.author || '작성자 미상'} ·{' '}
            {isHttps(media.licenseUrl) ? (
                <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer" className={LINK}>{license}</a>
            ) : license}
            {' · '}
            <a href={commonsFilePageUrl(media.fileName)} target="_blank" rel="noopener noreferrer" className={LINK}>
                Wikimedia Commons
            </a>
        </>
    )
}

const sameMedia = (a, b) => (isFanart(a) ? a.url === b.url : a.fileName === b.fileName)

// 사진과 배경의 출처 표기. 실제로 보이는 것만 넘겨받아 정보 카드 아래에 메타 크기(14px)로 표기.
// 라이선스 표기가 목적이라 연회색 대신 보조 글자색으로 명도 대비 유지.
// 모두 Fanart.tv면 한 줄, 출처가 섞이거나 위키미디어 사진이 둘이면 프로필·배경을 줄로 나눠 각각 표기
export default function ArtistPhotoCredit({ image, banner, className = '' }) {
    const items = [
        { key: 'image', label: '사진', pairedLabel: '프로필', media: image },
        { key: 'banner', label: '배경', pairedLabel: '배경', media: banner },
    ].filter(({ media }) => hasArtistMedia(media))
    if (items.length === 2 && items[0].media.source === items[1].media.source && sameMedia(items[0].media, items[1].media)) {
        items.pop()
    }
    if (items.length === 0) return null

    if (items.every(({ media }) => isFanart(media))) {
        return <p className={`text-sm text-mb-text-2 ${className}`}>이미지: <FanartLink /></p>
    }
    const paired = items.length > 1
    return (
        <p className={`text-sm text-mb-text-2 ${className}`}>
            {items.map(({ key, label, pairedLabel, media }) => (
                <span key={key} className="block leading-6">
                    {paired ? pairedLabel : label}:{' '}
                    {isFanart(media) ? <FanartLink /> : <CommonsCredit media={media} />}
                </span>
            ))}
        </p>
    )
}
