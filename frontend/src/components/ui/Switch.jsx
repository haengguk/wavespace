// 켜고 끄는 설정 스위치(46×28). 이름은 부르는 쪽의 label[htmlFor]이나 aria-labelledby.
// 투명한 실제 체크박스를 스위치 위에 겹쳐 44px 눌림 영역과 키보드 조작을 그대로 씀
export default function Switch({ checked, onChange, className = '', ...rest }) {
    return (
        <span className={`relative flex h-11 w-14 shrink-0 items-center justify-end ${className}`}>
            <input
                type="checkbox"
                role="switch"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                {...rest}
                className="peer absolute inset-0 z-[1] m-0 h-full w-full cursor-pointer appearance-none opacity-0"
            />
            <span
                aria-hidden="true"
                className="relative h-7 w-[46px] rounded-full bg-[var(--mb-fill-deep)] transition-colors duration-200 after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:transition-transform after:duration-[var(--mb-spring-lead-time)] after:ease-[var(--mb-spring-lead)] after:content-[''] peer-checked:bg-mb-accent peer-checked:after:translate-x-[18px] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mb-accent"
            />
        </span>
    )
}
