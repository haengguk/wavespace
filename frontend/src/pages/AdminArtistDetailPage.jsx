import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import {
    adminArtistUrl, assignArtistMedia, changeArtistBannerFocus, releaseArtistMedia,
} from '../api/admin'
import { commonsNameOf, photoStateLabel } from '../components/admin/artistMediaLabels'
import { ADMIN_LINK } from '../components/admin/linkClass'
import { ArtistPhotoCredit, BackButton, Button, Card, ErrorNotice, FIELD_CLASS, Skeleton } from '../components/ui'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import {
    artistBannerSrc, artistPhotoUrl, bannerFocusY, commonsFilePageUrl, commonsPhotoUrl,
} from '../utils/commons'
import { artistSubjectPath } from '../utils/reviewSubject'
import NotFoundPage from './NotFoundPage'

const INPUT = `h-11 ${FIELD_CLASS}`
const failMessage = (error) => error.response?.data?.message || '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'

// 실제 아티스트 화면과 같은 기준점으로 자른 배경 미리보기. 띠 비율은 넓은 화면의 머리말(약 3.6:1)
function BannerPreview({ src, focusY, label }) {
    return (
        <div className="aspect-[18/5] overflow-hidden rounded-lg bg-mb-surface-2">
            {src ? (
                <img src={src} alt={label} style={{ objectPosition: `50% ${focusY}%` }} className="h-full w-full object-cover" />
            ) : (
                <div className="flex h-full items-center justify-center text-sm text-mb-text-2">배경 사진 없음</div>
            )}
        </div>
    )
}

function StoredLine({ media, sourceLabel }) {
    if (!media.fileName) return <p className="text-sm text-mb-text-2">{sourceLabel}</p>
    return (
        <p className="text-sm text-mb-text-2">
            {sourceLabel} ·{' '}
            <a href={commonsFilePageUrl(media.fileName)} target="_blank" rel="noopener noreferrer" className="underline hover:text-mb-text">
                {media.fileName}
            </a>
            {media.author ? ` · ${media.author}` : ''}{media.license ? ` · ${media.license}` : ''}
        </p>
    )
}

// 저장 성공 여부를 돌려줘 성공했을 때만 입력칸을 비움
function useMediaAction(onSaved) {
    const [busy, setBusy] = useState(null)
    const [error, setError] = useState(null)
    const [saved, setSaved] = useState(null)
    const run = async (key, request, doneMessage) => {
        setBusy(key)
        setError(null)
        setSaved(null)
        try {
            onSaved(await request())
            setSaved(doneMessage)
            return true
        } catch (requestError) {
            setError(failMessage(requestError))
            return false
        } finally {
            setBusy(null)
        }
    }
    return { busy, error, saved, run }
}

function PhotoSection({ detail, onSaved }) {
    const [input, setInput] = useState('')
    const action = useMediaAction(onSaved)
    const name = commonsNameOf(input)
    const manual = detail.photo.source === 'MANUAL'

    return (
        <Card>
            <h2 className="text-xl font-semibold text-mb-text">프로필 사진</h2>
            <div className="mt-3"><StoredLine media={detail.photo} sourceLabel={photoStateLabel(detail.photo.status, detail.photo.source)} /></div>
            <form
                className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start"
                onSubmit={(event) => {
                    event.preventDefault()
                    action.run('assign', () => assignArtistMedia(detail.id, 'photo', { fileName: input }), '프로필 사진을 지정했습니다.')
                        .then((ok) => ok && setInput(''))
                }}
            >
                <span className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-mb-surface-2">
                    {name && <img src={commonsPhotoUrl(name, 120)} alt="지정할 사진 미리보기" className="h-full w-full object-cover" />}
                </span>
                <label className="min-w-0 flex-1">
                    <span className="mb-1 block text-sm font-semibold text-mb-text">위키미디어 파일 이름 또는 파일 페이지 주소</span>
                    <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={600} placeholder="File:Frank Ocean 2022.jpg" className={INPUT} />
                </label>
                <Button type="submit" className="sm:mt-6" disabled={!name || action.busy !== null}>
                    {action.busy === 'assign' ? '확인하는 중' : '지정'}
                </Button>
            </form>
            {manual && (
                <Button variant="ghost" className="mt-3 -ml-3" disabled={action.busy !== null}
                    onClick={() => action.run('release', () => releaseArtistMedia(detail.id, 'photo'), '지정을 풀었습니다. 다음 수집 때 자동으로 다시 고릅니다.')}>
                    지정 풀기
                </Button>
            )}
            {action.error && <ErrorNotice className="mt-3">{action.error}</ErrorNotice>}
            {action.saved && <p className="mt-3 text-sm text-mb-text-2" role="status">{action.saved}</p>}
        </Card>
    )
}

function BannerSection({ detail, onSaved }) {
    const [input, setInput] = useState('')
    const [focus, setFocus] = useState(detail.banner.source === 'MANUAL' ? detail.banner.focusY : 20)
    const action = useMediaAction(onSaved)
    const name = commonsNameOf(input)
    const previewSrc = name ? commonsPhotoUrl(name, 1280) : detail.banner.fileName ? commonsPhotoUrl(detail.banner.fileName, 1280) : null
    const manual = detail.banner.source === 'MANUAL'

    return (
        <Card>
            <h2 className="text-xl font-semibold text-mb-text">배경 사진</h2>
            <div className="mt-3"><StoredLine media={detail.banner} sourceLabel={photoStateLabel(detail.banner.status, detail.banner.source)} /></div>
            <div className="mt-4"><BannerPreview src={previewSrc} focusY={focus} label="지정할 배경 미리보기" /></div>
            <label className="mt-4 block">
                <span className="mb-1 flex justify-between text-sm font-semibold text-mb-text">
                    세로 초점 <span className="font-normal tabular-nums text-mb-text-2">{focus}%</span>
                </span>
                <input
                    type="range"
                    min={0}
                    max={100}
                    value={focus}
                    onChange={(event) => setFocus(Number(event.target.value))}
                    className="mb-range w-full"
                    style={{ '--mb-range-fill': `${focus}%` }}
                />
            </label>
            <form
                className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(event) => {
                    event.preventDefault()
                    action.run('assign', () => assignArtistMedia(detail.id, 'banner', { fileName: input, focusY: focus }), '배경 사진을 지정했습니다.')
                        .then((ok) => ok && setInput(''))
                }}
            >
                <label className="min-w-0 flex-1">
                    <span className="mb-1 block text-sm font-semibold text-mb-text">새 배경 파일(비우면 지금 사진의 초점만 바꿈)</span>
                    <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={600} placeholder="File:Frank Ocean Lollapalooza 2012.jpg" className={INPUT} />
                </label>
                {name ? (
                    <Button type="submit" disabled={action.busy !== null}>{action.busy === 'assign' ? '확인하는 중' : '지정'}</Button>
                ) : (
                    <Button type="button" variant="secondary" disabled={!detail.banner.fileName || action.busy !== null}
                        onClick={() => action.run('focus', () => changeArtistBannerFocus(detail.id, focus), '초점을 저장했습니다.')}>
                        초점 저장
                    </Button>
                )}
            </form>
            {manual && (
                <Button variant="ghost" className="mt-3 -ml-3" disabled={action.busy !== null}
                    onClick={() => action.run('release', () => releaseArtistMedia(detail.id, 'banner'), '지정을 풀었습니다. 다음 수집 때 자동으로 다시 고릅니다.')}>
                    지정 풀기
                </Button>
            )}
            {action.error && <ErrorNotice className="mt-3">{action.error}</ErrorNotice>}
            {action.saved && <p className="mt-3 text-sm text-mb-text-2" role="status">{action.saved}</p>}
        </Card>
    )
}

function FanartSection({ fanart }) {
    const state = !fanart.enabled ? '키가 없어 쓰지 않음'
        : fanart.status === 'FOUND' ? '있음' : fanart.status === 'NONE' ? '등록된 이미지 없음' : '확인 전'
    return (
        <Card>
            <h2 className="text-xl font-semibold text-mb-text">Fanart.tv</h2>
            <p className="mt-3 text-sm text-mb-text-2">{state} · 관리자가 지정한 사진이 Fanart.tv보다 앞섭니다.</p>
            {(fanart.thumbUrl || fanart.backgroundUrl) && (
                <div className="mt-3 flex gap-3">
                    {fanart.thumbUrl && <img src={fanart.thumbUrl} alt="Fanart.tv 프로필 사진" className="h-20 w-20 rounded-full bg-mb-surface-2 object-cover" />}
                    {fanart.backgroundUrl && <img src={fanart.backgroundUrl} alt="Fanart.tv 배경 사진" className="h-20 min-w-0 flex-1 rounded bg-mb-surface-2 object-cover" />}
                </div>
            )}
        </Card>
    )
}

// 한 아티스트의 저장된 사진(출처별)과 지금 화면에 나가는 모습을 보고, 위키미디어 파일을 직접 지정·해제
export default function AdminArtistDetailPage() {
    const { artistId } = useParams()
    const fetched = useRetainedData(adminArtistUrl(artistId), 'Failed to fetch admin artist')
    const [saved, setSaved] = useState(null)
    const detail = saved ?? fetched.data
    useDocumentTitle(detail ? `${detail.name} · 아티스트 관리` : '아티스트 관리')

    // 없는 아티스트 번호도 회원 상세처럼 404 화면
    if (fetched.forbidden || (fetched.errorStatus === 404 && !detail)) return <NotFoundPage />

    return (
        <div className="pt-6">
            <BackButton to="/admin/artists" label="아티스트 목록" />
            {fetched.error && !detail && (
                <div className="mt-6 flex items-center gap-2">
                    <ErrorNotice>아티스트 정보를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="px-3" onClick={fetched.retry}>다시 시도</Button>
                </div>
            )}
            {!detail && !fetched.error && (
                <div className="mt-4" aria-busy="true"><Skeleton height={40} width={240} /><Skeleton height={200} className="mt-6" /></div>
            )}
            {detail && (
                <>
                    <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                        <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">{detail.name}</h1>
                        <Link to={artistSubjectPath(detail.name, detail.itunesArtistId)} className={`-mb-2 inline-flex min-h-11 items-center gap-1 rounded text-sm ${ADMIN_LINK}`}>
                            아티스트 화면 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                    </div>
                    <p className="mt-1 text-sm tabular-nums text-mb-text-2">
                        iTunes {detail.itunesArtistId}{detail.wikidataId ? ` · ${detail.wikidataId}` : ' · 위키데이터 연결 없음'}{detail.musicbrainzId ? ` · MBID ${detail.musicbrainzId}` : ' · MBID 없음'}
                    </p>

                    <section aria-labelledby="shown-heading" className="mt-6">
                        <h2 id="shown-heading" className="text-xl font-semibold text-mb-text">지금 보이는 모습</h2>
                        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                            <span className="h-28 w-28 shrink-0 overflow-hidden rounded-full bg-mb-surface-2">
                                {detail.shownImage && <img src={artistPhotoUrl(detail.shownImage)} alt={`${detail.name} 프로필 사진`} className="h-full w-full object-cover" />}
                            </span>
                            <div className="min-w-0 flex-1">
                                <BannerPreview src={artistBannerSrc(detail.shownBanner)} focusY={bannerFocusY(detail.shownBanner)} label={`${detail.name} 배경 사진`} />
                            </div>
                        </div>
                        <ArtistPhotoCredit image={detail.shownImage} banner={detail.shownBanner} className="mt-2" />
                    </section>

                    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <PhotoSection detail={detail} onSaved={setSaved} />
                        <BannerSection detail={detail} onSaved={setSaved} />
                    </div>
                    <div className="mt-4"><FanartSection fanart={detail.fanart} /></div>
                </>
            )}
        </div>
    )
}
