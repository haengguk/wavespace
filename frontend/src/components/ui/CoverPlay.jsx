import PlayButton from './PlayButton'

// 커버 오른쪽 아래에 겹치는 미리듣기 단추. 자리는 className으로 정하고, 커버 링크 안에 넣지 않고 형제로 둠.
// 마우스는 커버(.group)에 올리거나 초점·재생 중일 때, 터치 기기는 늘 보임. preview는 useSongPreview 결과
export default function CoverPlay({ preview, title, className = '' }) {
    return (
        <span className={`rounded-full bg-mb-surface transition-opacity duration-150 group-hover:opacity-100 has-[:focus-visible]:opacity-100 ${preview.playing ? '' : '[@media(hover:hover)_and_(pointer:fine)]:opacity-0'} ${className}`}>
            <PlayButton
                playing={preview.playing}
                loaded={preview.loaded}
                onClick={preview.toggle}
                aria-label={preview.playing ? `${title} 미리듣기 일시정지` : `${title} 미리듣기`}
                className="shadow-sm ring-1 ring-black/10"
            />
        </span>
    )
}
