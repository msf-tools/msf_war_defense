import { readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadEnvFile } from 'node:process'
import {
  ANALYSIS_FEEDS, analysisRequestUrl, analysisTeams, buildAnalysisSnapshot, validateAnalysisSnapshot,
} from './lib/analysis.js'
import { createMsfClient } from './lib/fetch.js'

try {
  loadEnvFile()
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

function serialize({ meta, datasets }) {
  const rooms = Object.entries(datasets).map(([room, teams]) => {
    const rows = teams.map((team) => `      ${JSON.stringify(team)}`).join(',\n')
    return `    ${JSON.stringify(room)}: [${rows ? `\n${rows}\n    ` : ''}]`
  })
  return `{\n  "meta": ${JSON.stringify(meta)},\n  "datasets": {\n${rooms.join(',\n')}\n  }\n}\n`
}

async function refreshFeed(feed, request) {
  const path = resolve('public/data', feed.file)
  let previous = null
  try {
    previous = JSON.parse(await readFile(path, 'utf8'))
    validateAnalysisSnapshot(previous, feed)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  try {
    const datasets = {}
    for (const room of feed.rooms) {
      const response = await request(analysisRequestUrl(feed, room))
      datasets[room] = analysisTeams(response, Boolean(feed.division))
    }
    const snapshot = buildAnalysisSnapshot(feed, datasets, previous)
    if (snapshot.meta.contentHash === previous?.meta.contentHash) {
      console.log(`Validated ${feed.file}; squad data is unchanged.`)
      return
    }

    await writeFile(`${path}.tmp`, serialize(snapshot), { mode: 0o644 })
    await rename(`${path}.tmp`, path)
    console.log(`Wrote ${feed.file} with ${datasets.all.length} squads in its overall view.`)
  } catch (error) {
    if (!previous) throw error
    console.warn(`::warning::${feed.file} refresh failed; kept the previous validated snapshot. ${error.message}`)
  }
}

try {
  const request = await createMsfClient()
  for (const feed of ANALYSIS_FEEDS) await refreshFeed(feed, request)
} catch (error) {
  console.error(`Analysis refresh failed. ${error.message}`)
  process.exitCode = 1
}
