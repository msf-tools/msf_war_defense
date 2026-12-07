export const CRUCIBLE_DIVISIONS = Object.freeze({
  all: 'All divisions',
  bronze: 'Bronze',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
  master: 'Master',
})

export const CRUCIBLE_ROOMS = Object.freeze(['all', '1', '2', '3', '4', '5', '6'])

export const VIEW_LABELS = Object.freeze({
  defense: { tab: 'War Defense', rate: 'Defend rate', wins: 'Defensive wins', battles: 'Total battles', teams: 'Defensive teams' },
  offense: { tab: 'War Offense', rate: 'Attack win rate', wins: 'Attack wins', battles: 'Total attacks', teams: 'Offensive teams' },
  crucible: { tab: 'Cosmic Crucible', rate: 'First-attack hold rate', wins: 'First attacks held', battles: 'First attacks', teams: 'Crucible defenses' },
})

export function readView(search) {
  const params = new URLSearchParams(search)
  const view = params.get('view')
  const division = params.get('division')
  const room = params.get('room')
  return {
    mode: Object.hasOwn(VIEW_LABELS, view) ? view : 'defense',
    division: Object.hasOwn(CRUCIBLE_DIVISIONS, division) ? division : 'all',
    room: CRUCIBLE_ROOMS.includes(room) ? room : 'all',
  }
}

export function writeView({ mode, division, room }, filterQuery) {
  const params = new URLSearchParams(filterQuery)
  if (mode !== 'defense') params.set('view', mode)
  if (mode === 'crucible' && division !== 'all') params.set('division', division)
  if (mode === 'crucible' && room !== 'all') params.set('room', room)
  return params.toString()
}

export function getSquadKey(ids) {
  return [...ids].sort().join('|')
}

export function winRate(wins, battles) {
  return battles ? Math.round(wins / battles * 1000) / 10 : 0
}
