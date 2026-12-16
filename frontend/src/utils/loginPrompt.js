import { withObjectParticle } from './korean'
import { formatRating } from './rating'

// 비로그인이 누른 동작별로 로그인 화면에 보일 한 줄. target은 '이 곡'·'이 앨범'·'이 아티스트'처럼 가리키는 말
export const loginMessage = {
    like: (target) => `로그인하면 ${target}에 좋아요를 남길 수 있습니다.`,
    addToList: (target) => `로그인하면 ${withObjectParticle(target)} 리스트에 담을 수 있습니다.`,
    listenLater: (target) => `로그인하면 ${withObjectParticle(target)} 나중에 듣기에 담을 수 있습니다.`,
    listen: () => '로그인하면 들은 날을 기록할 수 있습니다.',
    rate: (target) => `로그인하면 ${withObjectParticle(target)} 평가할 수 있습니다.`,
    resumeRating: (rating) => `로그인하면 ${rating > 0 ? `${formatRating(rating)}점 평가를` : '평가를'} 이어서 할 수 있습니다.`,
    follow: (username) => `로그인하면 ${withObjectParticle(`${username}님`)} 팔로우할 수 있습니다.`,
}

// 로그인 화면에 넘길 state. subject는 안내 줄에 보일 대상
// ({ title, cover } 또는 { title, photo, shape: 'round' }, 회원은 { member: { username, avatarPath } }).
// 평가(rateLoginState)와 달리 안내만 하고, 로그인 뒤 동작을 대신 실행하거나 평가 창을 열지 않음
export const loginPromptState = (location, subject, message) => ({ from: location, prompt: { ...subject, message } })
