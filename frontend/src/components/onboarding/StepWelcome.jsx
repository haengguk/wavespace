import { SITE_NAME } from '../../brand'
import { Music } from 'lucide-react'
import { StepFrame } from './OnboardingLayout'

export default function StepWelcome({ me }) {
    return (
        <StepFrame
            centered
            title={<><strong className="font-bold">{me.username}</strong>님, {SITE_NAME}에 오신 걸 환영해요!</>}
            description="노래를 듣고 별점과 감상을 남기고, 다른 사람의 감상을 보며 좋아하는 음악을 넓혀 가는 곳이에요. 몇 가지만 정하면 바로 시작할 수 있어요."
        >
            <span className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-mb-accent-soft text-mb-accent" aria-hidden="true">
                <Music className="h-14 w-14" />
            </span>
        </StepFrame>
    )
}
