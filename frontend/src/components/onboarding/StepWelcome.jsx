import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { SITE_NAME } from '../../brand'
import { logError } from '../../utils/logError'
import { Avatar } from '../ui'
import { StepFrame } from './OnboardingLayout'

// 가운데 칸부터 좌우로 번갈아 채움. 가장 인기 있는 곡이 가운데
const SLOTS = [0, -1, 1, -2, 2, -3, 3]

// 인기 곡 표지 부채(모양은 index.css .mb-cover-arc). 받는 동안은 같은 자리에 회색 칸, 표지가 없으면 부채 없이 아바타만
function CoverArc({ covers }) {
    if (covers && covers.length === 0) return null
    const slots = covers ? SLOTS.slice(0, covers.length) : SLOTS
    return (
        <div aria-hidden="true" className="mb-cover-arc w-full">
            {slots.map((slot, index) => {
                const props = {
                    'data-outer': Math.abs(slot) === 3 ? '' : undefined,
                    style: { '--i': slot, '--d': Math.abs(slot), zIndex: 10 - Math.abs(slot) },
                }
                return covers ? (
                    <img
                        key={slot}
                        {...props}
                        src={covers[index].replace('100x100', '300x300')}
                        alt=""
                        decoding="async"
                        className="rounded-xl bg-mb-surface-2 object-cover shadow-md outline outline-1 outline-offset-[-1px] outline-black/[0.08]"
                    />
                ) : (
                    <span key={slot} {...props} className="rounded-xl bg-mb-surface-2" />
                )
            })}
        </div>
    )
}

export default function StepWelcome({ me }) {
    const [covers, setCovers] = useState(null)

    useEffect(() => {
        let active = true
        api.get('/api/songs/popular?size=16&page=0')
            .then((response) => {
                if (!active) return
                // 같은 앨범의 곡은 표지가 같아 겹치지 않도록 주소로 거름
                const urls = [...new Set((response.data.content || []).map((song) => song.imageUrl).filter(Boolean))]
                setCovers(urls.slice(0, SLOTS.length))
            })
            .catch((error) => {
                logError('환영 화면 표지를 불러오지 못했습니다.', error)
                if (active) setCovers([])
            })
        return () => { active = false }
    }, [])

    return (
        <StepFrame
            centered
            title={<><strong className="font-bold">{me.username}</strong>님, {SITE_NAME}에 오신 것을 환영합니다</>}
            description="노래를 듣고 별점과 리뷰를 남기며, 다른 리스너의 리뷰를 통해 좋아하는 음악을 넓혀 가는 곳입니다. 몇 가지만 정하면 바로 시작할 수 있습니다."
        >
            <CoverArc covers={covers} />
            {/* 부채 아래쪽에 겹쳐 앉는 아바타. 흰 테두리는 감싼 칸의 여백이 맡음 */}
            <span className={`relative z-20 rounded-full bg-mb-surface p-1 ${covers?.length === 0 ? '' : '-mt-9 sm:-mt-10'}`}>
                <Avatar name={me.username} path={me.avatarPath} size={88} />
            </span>
        </StepFrame>
    )
}
