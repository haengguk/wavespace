import { Button } from '../ui'
import FollowSuggestions from '../follow/FollowSuggestions'
import { StepFrame } from './OnboardingLayout'

export default function StepCommunity({ onSkip }) {
    return (
        <StepFrame
            title="취향이 비슷한 사람을 팔로우해 보세요"
            description="팔로우한 사람의 리뷰와 글이 홈의 친구 탭에 모입니다. 나중에 프로필이나 홈에서도 할 수 있습니다."
            aside={<Button variant="ghost" onClick={onSkip}>건너뛰기</Button>}
        >
            <FollowSuggestions
                size={5}
                empty={<p className="rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-10 text-center text-sm text-mb-text-2">아직 추천할 사람이 없습니다. 다음 단계로 넘어가셔도 됩니다.</p>}
            />
        </StepFrame>
    )
}
