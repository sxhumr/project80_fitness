/** Positions for rows sorted by XP, highest first. Equal XP shares a position: 1, 1, 3. */
export function positions(rows: readonly { xp: number }[]): number[] {
  return rows.map((row) => rows.findIndex((r) => r.xp === row.xp) + 1)
}
