import useReveal from './useReveal'

// 화면에 들어올 때 한 번 떠오르는 블록 하나. media는 큰 그림·카드용(0.97배에서 커지며 850ms)
export default function Reveal({ as = 'div', media = false, immediate = false, className = '', children, ...rest }) {
    const Tag = as
    const [ref, shown] = useReveal({ immediate })
    return (
        <Tag ref={ref} data-in={shown || undefined} data-media={media || undefined} className={`lv-reveal ${className}`} {...rest}>
            {children}
        </Tag>
    )
}
