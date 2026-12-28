import { sql } from '@vercel/postgres'
import type { Game } from './game.js'

type Stored = { version: number; game: Game }

const place =
  process.env.VERCEL_ENV === 'production'
    ? 'production'
    : (process.env.VERCEL_URL ?? 'local')

let setup: Promise<unknown> | undefined
function prepare() {
  return (setup ??= sql`
    CREATE TABLE IF NOT EXISTS opposition_games (
      id uuid PRIMARY KEY,
      place text NOT NULL,
      version integer NOT NULL DEFAULT 0,
      state jsonb NOT NULL,
      seen timestamptz NOT NULL DEFAULT now()
    )
  `.catch((error) => {
    setup = undefined
    throw error
  }))
}

const database = {
  async all(): Promise<Game[]> {
    await prepare()
    const { rows } = await sql<{ state: Game }>`
      SELECT state FROM opposition_games
      WHERE place = ${place} AND seen > now() - interval '1 minute'
      ORDER BY seen DESC LIMIT 200
    `
    return rows.map(({ state }) => state)
  },
  async read(id: string): Promise<Stored | undefined> {
    await prepare()
    const { rows } = await sql<{ version: number; state: Game }>`
      SELECT version, state FROM opposition_games
      WHERE id = ${id} AND place = ${place}
    `
    return rows[0] && { version: rows[0].version, game: rows[0].state }
  },
  async add(game: Game) {
    await prepare()
    await sql`
      DELETE FROM opposition_games WHERE seen < now() - interval '5 minutes'
    `
    await sql`
      INSERT INTO opposition_games (id, place, state)
      VALUES (${game.id}, ${place}, ${JSON.stringify(game)}::jsonb)
    `
  },
  /** False if somebody else changed the game first. */
  async write(id: string, version: number, game: Game | null) {
    const { rowCount } = game
      ? await sql`
          UPDATE opposition_games
          SET state = ${JSON.stringify(game)}::jsonb, version = version + 1,
            seen = now()
          WHERE id = ${id} AND version = ${version}
        `
      : await sql`
          DELETE FROM opposition_games
          WHERE id = ${id} AND version = ${version}
        `
    return Boolean(rowCount)
  },
}

/** Lets two browsers on one computer play while developing, without a database. */
const shared = globalThis as { oppositionGames?: Map<string, Stored> }
const games = (shared.oppositionGames ??= new Map())
const memory: typeof database = {
  async all() {
    return Array.from(games.values(), ({ game }) => game)
  },
  async read(id) {
    return games.get(id)
  },
  async add(game) {
    games.set(game.id, { version: 0, game })
  },
  async write(id, version, game) {
    if (games.get(id)?.version !== version) return false
    if (game) games.set(id, { version: version + 1, game })
    else games.delete(id)
    return true
  },
}

export const store = process.env.VERCEL ? database : memory
