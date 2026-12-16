// 머리의 동작 줄: 알약 단추(children)와 둥근 단추(tools). 휴대폰은 가운데 두 줄, md부터 한 줄.
// 320px처럼 알약 둘이 한 줄에 못 들어가면 각각 전체 폭으로 위아래에 놓임.
// 휴대폰은 둥근 단추(48px) 아래에 이름(26px)이 붙음. 불러오는 동안의 빈 원도 같은 높이를 잡도록 줄에 최소 높이를 두고,
// 세로가 낮아 알약과 한 줄에 놓일 때는 이름이 아니라 원끼리 높이를 맞춤
export default function HeadActionRow({ tools, children }) {
    return (
        <div className="flex flex-col items-center gap-3 md:flex-row md:flex-wrap [@media(max-height:500px)]:min-[480px]:flex-row [@media(max-height:500px)]:min-[480px]:flex-wrap [@media(max-height:500px)]:min-[480px]:max-md:items-start">
            <div className="flex w-full flex-wrap gap-2.5 md:w-auto [@media(max-height:500px)]:min-[480px]:w-auto">{children}</div>
            <div className="flex items-start gap-2.5 max-md:min-h-[4.625rem]">{tools}</div>
        </div>
    )
}
