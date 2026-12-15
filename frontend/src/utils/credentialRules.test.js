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
            expect(validateUsername(value)).toMatch(/^사용자 이름은 /)
        })
    })

    it('빈 값은 입력 안내', () => {
        expect(validateUsername('')).toBe('사용자 이름을 입력해 주세요.')
    })

    it('형식 오류는 서버 문구와 같은 표기', () => {
        expect(validateUsername('a')).toBe('사용자 이름은 2~20자의 한글, 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.')
        expect(validateLoginId('a')).toBe('아이디는 4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.')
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
