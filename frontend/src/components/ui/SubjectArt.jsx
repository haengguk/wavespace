import { artistPhotoPreviewUrl, artistPhotoUrl, hasArtistMedia, photoCreditText } from '../../utils/commons'
import Avatar from './Avatar'
import CoverArt from './CoverArt'

// 작은 원(2배 화소 112px 안팎)은 120, 큰 원은 330. 위키미디어 표준 썸네일 폭만 요청
const isSmall = (size) => typeof size === 'number' && size <= 60

// 리뷰 대상 이미지. 아티스트(round)는 찾은 사진(Fanart.tv 또는 위키미디어), 없으면 이름 첫 글자 원. 곡·앨범은 커버.
// 사진 크레딧은 올리면 뜨는 툴팁으로 표기하고, 전체 표기는 링크로 이어지는 아티스트 화면이 맡음.
// size가 없으면 className 너비를 따르는 유동 크기
export default function SubjectArt({ shape = 'square', name = '', src, photo, size, shadow, priority = false, className = '' }) {
    if (shape === 'round') {
        const hasPhoto = hasArtistMedia(photo)
        return (
            <Avatar
                monogram
                name={name}
                photoUrl={hasPhoto ? artistPhotoUrl(photo, isSmall(size) ? 120 : 330) : null}
                previewUrl={isSmall(size) ? null : artistPhotoPreviewUrl(photo)}
                title={hasPhoto ? photoCreditText(photo) : undefined}
                priority={priority}
                size={size ?? null}
                className={className}
            />
        )
    }
    return <CoverArt src={src} alt="" size={size} priority={priority} shadow={shadow} className={className} />
}
