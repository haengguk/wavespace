import { describe, expect, it } from 'vitest'
import { normalizeLoginId, validateLoginId, validatePassword, validateUsername } from './credentialRules'
import { validateEmail } from './emailRules'

// 백엔드 LoginIdFormatValidator·UsernameFormatValidator·PasswordFormatValidator·EmailFormat과 같은 판정
describe('validateLoginId', () => {
    it('영문 소문자·숫자·밑줄 4~30자만 통과', () => {
        ;['wave', 'wave_space1', 'a'.repeat(30)].forEach((value) => {
            expect(validateLoginId(value)).toBe('')
        })
        ;['abc', 'a'.repeat(31), 'Wave', '파도아이디', 'wave-space', 'wave space', 'a@b.c'].forEach((value) => {
            expect(validateLoginId(value)).toMatch(/^아이디는 /)
        })
        expect(validateLoginId('')).toBe('아이디를 입력해 주세요.')
    })

    it('대문자는 소문자로 받아 줌', () => {
        expect(normalizeLoginId('Wave_Space')).toBe('wave_space')
    })
})

describe('validateUsername', () => {
    it('한글·영문·숫자·밑줄 2~20자만 통과', () => {
        ;['ab', '파도', 'wave_space1', '가'.repeat(20)].forEach((value) => {
            expect(validateUsername(value)).toBe('')
        })
        ;['a', 'a'.repeat(21), 'wave space', 'wave-space', 'ㅎㅎ', 'wave!', '😀😀'].forEach((value) => {
            expect(validateUsername(value)).not.toBe('')
        })
    })

    it('빈 값은 입력 안내', () => {
        expect(validateUsername('')).toBe('사용자 이름을 입력해 주세요.')
    })

    it('안내가 늘 보이는 칸이라 규칙을 되풀이하지 않고 어긋난 점만 알림', () => {
        expect(validateUsername('a')).toBe('사용자 이름을 2자 이상 입력해 주세요.')
        expect(validateUsername('a'.repeat(21))).toBe('사용자 이름은 20자까지 사용할 수 있습니다.')
        expect(validateUsername('wave space')).toBe('사용자 이름에 쓸 수 없는 문자나 공백이 있습니다.')
    })
})

describe('아이디·비밀번호 형식 오류 문구', () => {
    it('안내가 없을 수 있는 화면에는 규칙 전체를 알림(아이디는 서버 문구와 같은 표기)', () => {
        expect(validateLoginId('a')).toBe('아이디는 4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.')
        expect(validatePassword('a')).toBe('비밀번호는 8~72자로 입력해 주세요.')
    })

    it('안내가 늘 보이는 화면에는 어긋난 점만 알림', () => {
        const brief = { hintVisible: true }
        expect(validateLoginId('abc', brief)).toBe('아이디를 4자 이상 입력해 주세요.')
        expect(validateLoginId('a'.repeat(31), brief)).toBe('아이디는 30자까지 사용할 수 있습니다.')
        expect(validateLoginId('파도', brief)).toBe('아이디에 쓸 수 없는 문자나 공백이 있습니다.')
        expect(validatePassword('a'.repeat(7), brief)).toBe('비밀번호를 8자 이상 입력해 주세요.')
        expect(validatePassword('a'.repeat(73), brief)).toBe('비밀번호는 72자까지 사용할 수 있습니다.')
        ;['wave', ''].forEach((value) => expect(validateLoginId(value, brief)).toBe(validateLoginId(value)))
        ;['가'.repeat(25), ''].forEach((value) => expect(validatePassword(value, brief)).toBe(validatePassword(value)))
    })
})

describe('validatePassword', () => {
    it('8~72자', () => {
        expect(validatePassword('a'.repeat(8))).toBe('')
        expect(validatePassword('a'.repeat(72))).toBe('')
        expect(validatePassword('a'.repeat(7))).toMatch(/^비밀번호는 /)
        expect(validatePassword('a'.repeat(73))).toMatch(/^비밀번호는 /)
        expect(validatePassword('')).toBe('비밀번호를 입력해 주세요.')
    })

    it('글자 수는 코드 포인트, 72바이트를 넘으면 거절', () => {
        // 한글은 3바이트라 24자(72바이트)까지
        expect(validatePassword('가'.repeat(24))).toBe('')
        expect(validatePassword('가'.repeat(25))).toMatch(/너무 깁니다/)
        // 이모지 2개는 서로게이트 4칸이지만 2글자
        expect(validatePassword('😀😀abcdef')).toBe('')
        expect(validatePassword('😀abcdef')).toMatch(/^비밀번호는 /)
    })
})

describe('validateEmail', () => {
    it('느슨한 형식과 254자 제한, 앞뒤 공백 무시', () => {
        expect(validateEmail('  user@example.com ')).toBe('')
        expect(validateEmail('')).toBe('이메일을 입력해 주세요.')
        expect(validateEmail('   ')).toBe('이메일을 입력해 주세요.')
        ;['user', 'user@', 'user@example', 'us er@example.com'].forEach((value) => {
            expect(validateEmail(value)).toBe('올바른 이메일 주소를 입력해 주세요.')
        })
        const local = 'a'.repeat(64)
        const domain = `${'b'.repeat(185)}.com`
        expect(validateEmail(`${local}@${domain}`)).toBe('')
        expect(validateEmail(`${local}@b${domain}`)).toBe('올바른 이메일 주소를 입력해 주세요.')
    })
})
