import { useRef } from 'react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import { coverAt } from '../../utils/coverUrl'
import { logError } from '../../utils/logError'
import { songPayload, yearOf } from '../../utils/musicReview'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import { ReviewDialog } from '../ui'

// 상세 화면 밖에서 곡·앨범을 바로 평가하는 창. 이미 평가했으면 수정으로 엶.
// picked: { kind: 'song' | 'album', key, title, cover, artist, itunesId, raw, myReview }. myReview는 loadMyStatus 결과
export default function MusicReviewDialog({ picked, onBack, onSaved, onClose }) {
    const toast = useToast()
    // 평가 창이 닫힌 뒤 띄워야 배경막 아래에 가려지지 않음
    const pendingToastRef = useRef(null)
    const { myReview } = picked
    const isAlbum = picked.kind === 'album'

    const submit = async (rating, comment, listen, headline) => {
        const listenFields = listen ? { listenedOn: listen.listenedOn } : {}
        let created = null
        try {
            if (myReview) {
                await api.put(`/api/reviews/${myReview.id}`, { rating, headline, comment })
            } else if (isAlbum) {
                created = (await api.post(`/api/albums/${picked.itunesId}/reviews`, { rating, headline, comment, ...listenFields })).data
            } else {
                created = (await api.post('/api/reviews', { ...songPayload(picked.raw), rating, headline, comment, ...listenFields })).data
            }
        } catch (error) {
            logError('Quick review submit failed', error)
            return error.response?.data?.message
                || (myReview ? '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' : '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        }
        notifyReviewSaved()
        const withText = hasReviewText({ headline, comment })
        const reviewId = myReview?.id ?? created?.id
        pendingToastRef.current = {
            message: reviewSavedMessage({ edited: Boolean(myReview), listened: !myReview && Boolean(listen), withText, removed: created?.removedFromListenLater }),
            action: withText && reviewId ? { label: '리뷰 보기', to: `/reviews/${reviewId}` } : undefined,
        }
        return ''
    }

    const close = () => {
        if (pendingToastRef.current) {
            toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
            pendingToastRef.current = null
            onSaved?.()
        }
        onClose()
    }

    const artist = isAlbum ? picked.raw?.artistName : picked.artist
    const year = isAlbum ? yearOf(picked.raw?.releaseDate) : null
    return (
        <ReviewDialog
            key={picked.key}
            title={myReview ? '평가 수정' : '평가 남기기'}
            target={{
                cover: coverAt(picked.cover, 300),
                title: picked.title,
                sub: [artist, isAlbum ? '앨범' : '곡', year].filter(Boolean).join(' · '),
            }}
            placeholder={isAlbum ? '이 앨범에 대한 생각을 남겨 주세요.' : '이 곡에 대한 생각을 남겨 주세요.'}
            initialRating={Number(myReview?.rating) || 0}
            initialHeadline={myReview?.headline || ''}
            initialComment={myReview?.comment || ''}
            submitLabel={myReview ? '저장' : '평가 등록'}
            withListen={!myReview}
            onBack={onBack}
            onSubmit={submit}
            onClose={close}
        />
    )
}
