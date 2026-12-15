import { useState } from 'react'
import { artistBannerSrc, artistPhotoUrl } from '../../utils/commons'

// 머리말 사진·배경과 정보 카드의 출처 표기가 같은 상태를 보도록 한곳에서 관리.
// 불러오지 못한 사진은 화면에서도 출처에서도 빠짐. 프로필이 오기 전에는 사진·배경 모두 없음
export default function useArtistMedia(profile) {
    const [failedPhoto, setFailedPhoto] = useState(null)
    const [failedBanner, setFailedBanner] = useState(null)

    const photo = profile?.image ?? null
    const photoSrc = artistPhotoUrl(photo)
    const shownPhoto = photoSrc && failedPhoto !== photoSrc ? photo : null

    const banner = profile?.banner ?? null
    const bannerSrc = artistBannerSrc(banner)
    const shownBanner = bannerSrc && failedBanner !== bannerSrc ? banner : null

    return {
        photo: shownPhoto,
        photoSrc: shownPhoto ? photoSrc : null,
        banner: shownBanner,
        bannerSrc: shownBanner ? bannerSrc : null,
        failPhoto: () => setFailedPhoto(photoSrc),
        failBanner: () => setFailedBanner(bannerSrc),
    }
}
