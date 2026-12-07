#!/usr/bin/env node

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { ANALYSIS_FEEDS, validateAnalysisSnapshot } from './lib/analysis.js'
import { validateExistingSnapshot } from './lib/data.js'

try {
  const path = resolve('public/data/war-defense.json')
  const snapshot = JSON.parse(await readFile(path, 'utf8'))
  validateExistingSnapshot(snapshot)
  console.log(
    `Valid War Defense snapshot: ${snapshot.meta.squadCount} squads, ${snapshot.meta.characterCount} characters, ` +
    `${(snapshot.meta.portraitCoverage * 100).toFixed(1)}% portrait coverage.`,
  )
  for (const feed of ANALYSIS_FEEDS) {
    const analysis = JSON.parse(await readFile(resolve('public/data', feed.file), 'utf8'))
    validateAnalysisSnapshot(analysis, feed)
    console.log(`Valid ${feed.file}: ${analysis.datasets.all.length} squads in its overall view.`)
  }
} catch (error) {
  console.error(`Snapshot validation failed: ${error.message}`)
  process.exitCode = 1
}
