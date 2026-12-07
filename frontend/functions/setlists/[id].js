import { withOgMeta } from '../_lib/handler.js'

export const onRequestGet = (context) => withOgMeta(context, 'setlists')
