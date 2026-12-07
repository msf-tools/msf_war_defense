import { useEffect, useMemo, useState } from 'react'
import { getSquadKey, winRate } from '../utils/views.js'

const EMPTY_TEAMS = []

function useSnapshot(path, collection) {
  const [state, setState] = useState(null)

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/${path}`, {
          cache: 'no-cache',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`Data request failed (${response.status})`)
        const data = await response.json()
        if (!data[collection] || !data.meta) throw new Error('Data snapshot has an unsupported shape')
        if (!controller.signal.aborted) setState({ path, data, error: null })
      } catch (error) {
        if (!controller.signal.aborted) setState({ path, data: null, error })
      }
    }
    load()
    return () => controller.abort()
  }, [path, collection])

  return state?.path === path ? state : { data: null, error: null, loading: Boolean(path) }
}

function readableName(id) {
  return id.replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim()
}

function hydrateTeams(rows, characters) {
  const characterById = new Map(characters.map((character) => [character.id, character]))
  return rows.map(({ squad, total, wins }) => ({
    characters: squad.map((id) => characterById.get(id) || { id, name: readableName(id), portrait: null }),
    totalBattles: total,
    wins,
    rate: winRate(wins, total),
  }))
}

export function useWarData({ mode, division, room }) {
  const isCrucible = mode === 'crucible'
  const defense = useSnapshot('war-defense.json', 'teams')
  const offense = useSnapshot(isCrucible ? null : 'war-offense.json', 'datasets')
  const crucible = useSnapshot(isCrucible ? `crucible-defense-${division}.json` : null, 'datasets')
  const active = { defense, offense, crucible }[mode]
  const catalog = defense.data?.characters
  const defenseRows = defense.data?.teams
  const defenseTeams = useMemo(() => defenseRows?.map((team) => ({
    characters: team.characters,
    totalBattles: team.totalBattles,
    wins: team.defensiveWins,
    rate: team.defendRate,
  })) || EMPTY_TEAMS, [defenseRows])
  const offenseRows = offense.data?.datasets.all
  const offenseTeams = useMemo(() => catalog && offenseRows
    ? hydrateTeams(offenseRows, catalog)
    : EMPTY_TEAMS, [catalog, offenseRows])
  const roomRows = crucible.data?.datasets[room]
  const roomTeams = useMemo(() => catalog && roomRows
    ? hydrateTeams(roomRows, catalog)
    : EMPTY_TEAMS, [catalog, roomRows])
  const comparisonTeams = mode === 'offense' ? defenseTeams : offenseTeams
  const comparison = useMemo(() => new Map(comparisonTeams.map((team) => [
    getSquadKey(team.characters.map((character) => character.id)), team,
  ])), [comparisonTeams])

  return {
    catalog,
    catalogMeta: defense.data?.meta,
    catalogError: defense.error,
    meta: active.data?.meta,
    error: active.error,
    loading: Boolean(defense.loading || active.loading),
    teams: { defense: defenseTeams, offense: offenseTeams, crucible: roomTeams }[mode],
    comparison: isCrucible ? null : comparison,
  }
}
