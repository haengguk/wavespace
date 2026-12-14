import useInView from './useInView'

// 화면에 들어올 때 한 번 떠오르는 블록. 관찰기가 없거나 움직임 줄이기면 처음부터 보임
export default function Reveal({ as = 'div', className = '', children, ...rest }) {
    const Tag = as
    const [ref, seen] = useInView({ threshold: 0.15 })
    return (
        <Tag ref={ref} data-in={seen || undefined} className={`lv-reveal ${className}`} {...rest}>
            {children}
        </Tag>
    )
}
