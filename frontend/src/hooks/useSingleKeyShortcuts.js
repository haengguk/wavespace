import { useSyncExternalStore } from 'react'
import { singleKeysEnabled, subscribeSingleKeys } from '../utils/shortcuts'

export default function useSingleKeyShortcuts() {
    return useSyncExternalStore(subscribeSingleKeys, singleKeysEnabled, () => true)
}
