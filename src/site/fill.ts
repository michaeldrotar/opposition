import { FIRST, LAST, LEVELS, MANY } from '../core/bots'

const capital = (word: string) => word[0].toUpperCase() + word.slice(1)
/** What the pages say about the AIs. `star` is one of them, as an example. */
const WORDS: Record<string, string> = { many: MANY, first: FIRST, last: LAST, First: capital(FIRST), star: LEVELS[4].name }

/** Put these words into a page while the site is built, so that it can be read without JavaScript. */
export const fill = (html: string) =>
  html.replace(/\{\{(\w+)\}\}/g, (_, word: string) => {
    if (!(word in WORDS)) throw new Error(`Nothing to put in place of {{${word}}}`)
    return WORDS[word]
  })
