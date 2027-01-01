/** Where the scripts are that all Stay Put Games share. */
export const ACCOUNT_PAGE: string = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account'
/** One of them. Fails if it can't be reached. */
export const fromStudio = <T>(path: string): Promise<T> => import(/* @vite-ignore */ new URL(path, ACCOUNT_PAGE).href)
/** Fails unless a script and everything it imports can be reached. Safari loads a script again that couldn't be, but never one that imports another that couldn't be. */
export async function reach(url: string, seen = new Set<string>()) {
  if (seen.has(url)) return
  seen.add(url)
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  const parts = (await answer.text()).matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)
  await Promise.all(Array.from(parts, ([, part]) => reach(new URL(part, url).href, seen)))
}

/** A copy of the game on this computer. */
export const LOCAL = import.meta.env.DEV || (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname))

/** Developer features are only for admins and for local copies. To anyone else they mean nothing: https://github.com/michaeldrotar/stay-put-games#admin-pages */
export async function mayDevelop(): Promise<boolean> {
  if (LOCAL) return true
  return fromStudio<{ isAdmin(): boolean | Promise<boolean> }>('admin/is-admin.js').then((it) => it.isAdmin()).catch(() => false)
}
