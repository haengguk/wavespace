import FollowSuggestions from '../follow/FollowSuggestions'
import { StepFrame } from './OnboardingLayout'

// 취향 일치는 하루 한 번 계산해 막 가입한 사람에게는 아직 없고 겹치는 장르·최근 활동 순으로 추천되므로, 제목에서 '취향이 비슷한 사람'이라 하지 않음
export default function StepFollow({ onFollowChange }) {
    return (
        <StepFrame
            title="관심 가는 사람을 팔로우해 보세요"
            description="팔로우한 사람의 리뷰가 홈의 팔로잉 탭에 모입니다. 나중에 프로필이나 홈에서도 할 수 있습니다."
        >
            <FollowSuggestions
                size={5}
                onFollowChange={onFollowChange}
                empty={<p className="border-y border-mb-border py-10 text-center text-sm text-mb-text-2">아직 추천할 사람이 없습니다. 다음 단계로 넘어가셔도 됩니다.</p>}
            />
        </StepFrame>
    )
}
