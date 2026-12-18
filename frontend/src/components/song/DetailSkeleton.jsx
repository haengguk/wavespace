import useMediaQuery, { BELOW_XL } from '../../hooks/useMediaQuery'
import DetailCoverHead from './DetailCoverHead'
import HeadActionRow from './HeadActionRow'
import { HEAD_META, HEAD_PILL, HEAD_SCORE, HEAD_TITLE } from './headClass'

// 공용 Skeleton과 같은 색·나타나는 속도. 머리 글자 크기에 맞춰 자리를 잡아야 해서 칸은 직접 그림.
// 머리 안에서는 --mb-border가 진한 머리 선 색으로 바뀌므로 바뀌지 않는 헤어라인 색
const FILL = 'bg-[var(--mb-hairline)] [animation:mb-skeleton-in_var(--mb-dur-5)_var(--mb-ease-enter)_200ms_both] motion-reduce:[animation-duration:1ms]'

// 글자 줄 하나의 자리. 글자 크기 클래스를 그대로 받아 실제 줄과 높이가 같음
function Line({ className, width }) {
    return <div className={className}><span className={`inline-block h-[0.8em] max-w-full rounded-md ${FILL}`} style={{ width }} /></div>
}

// 곡·앨범 상세를 불러오는 동안. 실제 머리와 같은 틀에 같은 크기의 자리만 그려, 불러온 뒤 커버와 단추가 움직이지 않음.
// top은 뒤로 줄, metaLines는 좁은 폭에서 정보 줄이 차지하는 줄 수, tools는 디깅을 뺀 둥근 단추 수,
// digLabel은 디깅 알약의 이름(보이지 않게 넣어 실제 단추와 폭을 맞춤)
export default function DetailSkeleton({ label, top, metaLines = 1, tools = 3, digLabel = '이 앨범에서 디깅' }) {
    // 디깅은 HeadActionRow처럼 xl 미만은 둥근 단추, 이상은 알약
    const roundDig = useMediaQuery(BELOW_XL)
    return (
        <div className="pb-8 md:pb-16" aria-busy="true">
            <DetailCoverHead
                label={label}
                top={top}
                art={<div className={`aspect-square w-full rounded-[10px] ${FILL}`} />}
                actions={(
                    <div aria-hidden="true">
                        <HeadActionRow tools={Array.from({ length: roundDig ? tools + 1 : tools }, (_, index) => <span key={index} className={`h-12 w-12 rounded-full ${FILL}`} />)}>
                            <span className={`h-12 rounded-full ${HEAD_PILL} ${FILL}`} />
                            <span className={`h-12 rounded-full ${HEAD_PILL} ${FILL}`} />
                            {!roundDig && <span className={`inline-flex h-12 items-center whitespace-nowrap rounded-full pl-[42px] pr-[18px] text-title font-semibold text-transparent ${FILL}`}>{digLabel}</span>}
                        </HeadActionRow>
                    </div>
                )}
            >
                <div aria-hidden="true">
                    <Line className={HEAD_TITLE} width="62%" />
                    <Line className="mt-3 text-section md:text-headline-sm [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-section" width="34%" />
                    <Line className={HEAD_META} width="56%" />
                    {metaLines > 1 && <Line className="text-body md:text-lead lg:hidden [@media(max-height:500px)]:md:hidden" width="44%" />}
                    <div className={HEAD_SCORE}><span className={`h-6 w-44 rounded-md ${FILL}`} /></div>
                </div>
            </DetailCoverHead>
            <div className="mx-auto max-w-[1200px] px-5 md:px-10" aria-hidden="true">
                <div className="mt-8 flex h-9 items-center md:mt-10"><span className={`h-6 w-36 rounded-md ${FILL}`} /></div>
                <div className={`mt-4 h-[150px] rounded-[18px] ${FILL}`} />
            </div>
        </div>
    )
}
