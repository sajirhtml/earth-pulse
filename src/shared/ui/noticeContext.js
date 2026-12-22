import { createContext, useContext } from 'react'

export const NoticeContext = createContext(() => {})

/**
 * Returns a function that shows a short message at the bottom of the screen:
 *   const notice = useNotice()
 *   notice('Saved')                              goes away by itself
 *   notice('You were logged out', { stay: true })  stays until it's dismissed
 */
export const useNotice = () => useContext(NoticeContext)
