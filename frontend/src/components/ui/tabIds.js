// 탭 묶음(idBase) 하나에는 패널이 하나만 렌더링되므로 모든 탭이 같은 패널을 가리킨다.
export const tabId = (idBase, key) => `${idBase}-tab-${key}`

export const tabPanelProps = (idBase, activeKey) => ({
    role: 'tabpanel',
    id: `${idBase}-panel`,
    'aria-labelledby': tabId(idBase, activeKey),
})
