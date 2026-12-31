/** The name on the board and in the browser tab. */
export const NAME = 'Triplo'

/** Running from the Android app, which has a single window. The address is the one Android sets aside for this. */
export const INSTALLED = typeof location !== 'undefined' && location.hostname === 'appassets.androidplatform.net'
