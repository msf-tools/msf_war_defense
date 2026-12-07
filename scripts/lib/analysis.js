import { createHash } from 'node:crypto'
import { CRUCIBLE_DIVISIONS, CRUCIBLE_ROOMS } from '../../src/utils/views.js'
import { normalizeWarResponse } from './data.js'

const ANALYSIS_API = 'https://api.marvelstrikeforce.com/game/v1/analysis/'
const ANALYSIS_SCHEMA_VERSION = 1

export const ANALYSIS_FEEDS = [
  { file: 'war-offense.json', source: `${ANALYSIS_API}war/offense`, rooms: ['all'], minSquads: 50 },
  ...Object.keys(CRUCIBLE_DIVISIONS).map((division) => ({
    file: `crucible-defense-${division}.json`,
    source: `${ANALYSIS_API}crucible/defense`,
    division,
    rooms: CRUCIBLE_ROOMS,
    minSquads: 0,
  })),
]

export function analysisRequestUrl(feed, room) {
  const url = new URL(feed.source)
  if (feed.division && feed.division !== 'all') url.searchParams.set('division', feed.division)
  if (room !== 'all') url.searchParams.set('stage', room)
  return url
}

export function analysisTeams(response, crucible = false) {
  if (!Array.isArray(response?.data)) throw new Error('Analysis response must contain a data array')
  if (response.meta?.perTotal !== undefined && response.meta.perTotal !== response.data.length) {
    throw new Error('Analysis response row count does not match its reported total')
  }
  // MSF sometimes includes one aggregate row whose only character ID is blank.
  const squads = response.data.filter((row) => !(row?.squad?.length === 1 && row.squad[0] === ''))
  const rows = crucible ? squads.map((row) => {
    // The live API returns defends/defeats. The published schema calls these wins/losses.
    const wins = row?.defends ?? row?.wins
    const losses = row?.defeats ?? row?.losses
    if (!Number.isSafeInteger(wins) || wins < 0 || !Number.isSafeInteger(losses) || losses < 0) {
      throw new Error('Crucible hold and defeat counts must be non-negative integers')
    }
    return { squad: row.squad, total: wins + losses, wins }
  }) : squads

  return normalizeWarResponse(rows).records.map(({ squad, totalBattles, defensiveWins }) => ({
    squad, total: totalBattles, wins: defensiveWins,
  }))
}

function hashDatasets(datasets) {
  return createHash('sha256').update(JSON.stringify(datasets)).digest('hex')
}

export function validateAnalysisSnapshot(snapshot, feed) {
  if (snapshot?.meta?.schemaVersion !== ANALYSIS_SCHEMA_VERSION ||
      snapshot.meta.source !== feed.source || snapshot.meta.division !== feed.division ||
      Number.isNaN(Date.parse(snapshot.meta.dataAsOf))) {
    throw new Error(`Invalid snapshot metadata in ${feed.file}`)
  }
  if (!snapshot.datasets || Object.keys(snapshot.datasets).length !== feed.rooms.length) {
    throw new Error(`Unexpected room count in ${feed.file}`)
  }
  for (const room of feed.rooms) {
    const teams = snapshot.datasets[room]
    const validated = analysisTeams({ data: teams })
    if (validated.length < feed.minSquads || JSON.stringify(teams) !== JSON.stringify(validated)) {
      throw new Error(`Invalid or incomplete ${feed.file} squad data for room ${room}`)
    }
  }
  if (snapshot.meta.contentHash !== hashDatasets(snapshot.datasets)) {
    throw new Error(`Content hash mismatch in ${feed.file}`)
  }
}

export function buildAnalysisSnapshot(feed, datasets, previous, now = new Date()) {
  const contentHash = hashDatasets(datasets)
  if (feed.minSquads && previous && datasets.all.length < Math.floor(previous.datasets.all.length * 0.6)) {
    throw new Error(`Suspicious squad-count drop in ${feed.file}`)
  }
  const snapshot = {
    meta: {
      schemaVersion: ANALYSIS_SCHEMA_VERSION,
      source: feed.source,
      ...(feed.division ? { division: feed.division } : {}),
      contentHash,
      dataAsOf: previous?.meta.contentHash === contentHash ? previous.meta.dataAsOf : now.toISOString(),
    },
    datasets,
  }
  validateAnalysisSnapshot(snapshot, feed)
  return snapshot
}
