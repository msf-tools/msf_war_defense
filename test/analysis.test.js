import assert from 'node:assert/strict'
import test from 'node:test'
import { ANALYSIS_FEEDS, analysisRequestUrl, analysisTeams, buildAnalysisSnapshot, validateAnalysisSnapshot } from '../scripts/lib/analysis.js'
import { CRUCIBLE_DEFAULT_FILTERS, readFilters, writeFilters } from '../src/utils/filters.js'
import { readView, writeView } from '../src/utils/views.js'

test('Crucible counts held and defeated first attacks from live and documented field names', () => {
  const teams = analysisTeams({ data: [
    { squad: ['A'], defends: 5, defeats: 3 },
    { squad: ['B'], wins: 0, losses: 4 },
  ] }, true)
  assert.deepEqual(teams, [
    { squad: ['A'], total: 8, wins: 5 },
    { squad: ['B'], total: 4, wins: 0 },
  ])
  assert.throws(() => analysisTeams({ data: [{ squad: ['A'], defends: 5 }] }, true), /non-negative integers/)
})

test('ignores the observed blank-lineup row while rejecting truncated and malformed feeds', () => {
  const row = { squad: ['A'], total: 8, wins: 5 }
  const blank = { squad: [''], total: 24, wins: 8 }
  assert.deepEqual(analysisTeams({ data: [row, blank], meta: { perTotal: 2 } }), [row])
  assert.throws(() => analysisTeams({ data: [row], meta: { perTotal: 2 } }), /reported total/)
  assert.throws(() => analysisTeams({ data: [{ ...row, squad: ['A', ''] }] }), /empty character ID/)
})

test('requests the selected Crucible division and room and validates their saved datasets', () => {
  const feed = ANALYSIS_FEEDS.find(({ division }) => division === 'diamond')
  const url = analysisRequestUrl(feed, '2')
  assert.equal(url.searchParams.get('division'), 'diamond')
  assert.equal(url.searchParams.get('stage'), '2')
  const datasets = Object.fromEntries(feed.rooms.map((room) => [room, []]))
  const snapshot = buildAnalysisSnapshot(feed, datasets, null)
  assert.doesNotThrow(() => validateAnalysisSnapshot(snapshot, feed))
  snapshot.datasets['2'].push({ squad: ['A'], total: 8, wins: 5 })
  assert.throws(() => validateAnalysisSnapshot(snapshot, feed), /hash mismatch/)
})

test('share links restore the selected analysis mode, room, division, and existing criteria', () => {
  const view = readView('?view=crucible&division=diamond&room=2')
  const filters = readFilters('?include=Pandapool', null, null, CRUCIBLE_DEFAULT_FILTERS)
  assert.equal(filters.minBattles, 10)
  const query = writeView(view, writeFilters(filters, CRUCIBLE_DEFAULT_FILTERS))
  assert.deepEqual(readView(query), view)
  assert.equal(new URLSearchParams(query).get('include'), 'Pandapool')
  assert.equal(new URLSearchParams(query).has('battles'), false)
  assert.equal(readView('?include=PandaPool&battles=1').mode, 'defense')
  assert.deepEqual(readView('?view=unknown&division=bad&room=55'), { mode: 'defense', division: 'all', room: 'all' })
})
