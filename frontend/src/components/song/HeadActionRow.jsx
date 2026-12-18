import { Disc3, MoreHorizontal } from 'lucide-react'
import useMediaQuery, { BELOW_XL } from '../../hooks/useMediaQuery'
import { Button, RoundButton } from '../ui'
import { HEAD_PILL } from './headClass'

// 디깅은 화면 이름과 상관없이 그 아티스트에서 시작. 비로그인은 디깅 소개 화면에서 로그인 뒤 같은 주소로 돌아옴.
// 아티스트를 아직 모르면 자리를 지킨 채 비활성
function HeadDig({ label, artistId, round }) {
    const state = artistId ? { to: `/dig?seed=artist:${artistId}` } : { disabled: true }
    if (round) return <RoundButton tone="cover" label={label} caption="디깅" {...state}><Disc3 aria-hidden="true" /></RoundButton>
    return (
        // 로그인 전의 긴 '로그인하고 평가하기'와 둥근 단추 넷까지 한 줄에 들어가는 여백
        <Button variant="coverLine" size="lg" className={`${HEAD_PILL} xl:px-[18px]`} {...state}>
            <Disc3 className="h-4 w-4" aria-hidden="true" />
            {label}
        </Button>
    )
}

// 머리의 동작 줄: 알약 단추(children)와 둥근 단추(tools · 디깅 · 동작 더 보기). 휴대폰은 가운데 두 줄, md부터 한 줄.
// 디깅과 '동작 더 보기'는 곡·앨범·아티스트에서 자리가 어긋나지 않도록 여기서 그림. 디깅은 둥근 단추일 때 늘 '동작 더 보기' 바로 왼쪽이고,
// 이름이 든 알약이 둥근 단추와 한 줄에 들어가는 xl부터는 알약 줄의 마지막.
// 320px처럼 알약 둘이 한 줄에 못 들어가면 각각 전체 폭으로 위아래에 놓임.
// 휴대폰은 둥근 단추(48px) 아래에 이름(26px)이 붙음. 불러오는 동안의 빈 원도 같은 높이를 잡도록 줄에 최소 높이를 두고,
// 세로가 낮아 알약과 한 줄에 놓일 때는 이름이 아니라 원끼리 높이를 맞춤
export default function HeadActionRow({ tools, dig, onMore, moreOpen = false, children }) {
    const round = useMediaQuery(BELOW_XL)
    return (
        <div className="flex flex-col items-center gap-3 md:flex-row md:flex-wrap [@media(max-height:500px)]:min-[480px]:flex-row [@media(max-height:500px)]:min-[480px]:flex-wrap [@media(max-height:500px)]:min-[480px]:max-md:items-start">
            <div className="flex w-full flex-wrap gap-2.5 md:w-auto [@media(max-height:500px)]:min-[480px]:w-auto">
                {children}
                {dig && !round && <HeadDig {...dig} />}
            </div>
            <div className="flex items-start gap-2.5 max-md:min-h-[4.625rem]">
                {tools}
                {dig && round && <HeadDig round {...dig} />}
                {onMore && (
                    <RoundButton tone="cover" label="동작 더 보기" caption="더 보기" aria-haspopup="dialog" menuOpen={moreOpen} onClick={(event) => onMore(event.currentTarget)}>
                        <MoreHorizontal aria-hidden="true" />
                    </RoundButton>
                )}
            </div>
        </div>
    )
}
