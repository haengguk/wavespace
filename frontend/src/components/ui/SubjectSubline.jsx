import { Fragment } from 'react'
import { SUBJECT_KIND_LABEL } from '../../utils/reviewSubject'
import ArtistLink from './ArtistLink'

// reviewSubject 결과의 보조 줄. 곡은 '아티스트(· 곡)', 앨범은 '앨범 · 아티스트'이며 아티스트만 링크
export default function SubjectSubline({ subject, withKind = false, className = '' }) {
    const kind = SUBJECT_KIND_LABEL[subject.kind]
    const artist = subject.artist && <ArtistLink name={subject.artist.name} to={subject.artist.to} />
    let parts
    if (subject.kind === 'ALBUM') parts = [kind, artist]
    else if (subject.kind === 'SONG') parts = withKind ? [artist, kind] : [artist]
    else parts = [subject.sub]
    const shown = parts.filter(Boolean)
    if (shown.length === 0) return null
    return (
        <p className={className}>
            {shown.map((part, index) => (
                <Fragment key={index}>
                    {index > 0 && ' · '}
                    {part}
                </Fragment>
            ))}
        </p>
    )
}
