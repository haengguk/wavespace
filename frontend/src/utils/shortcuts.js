export const OPEN_SHORTCUTS_EVENT = 'wavespace:open-shortcuts'

export const openShortcutsDialog = () => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))
