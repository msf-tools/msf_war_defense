import { useEffect, useMemo, useState } from 'react'
import FilterPanel from './components/FilterPanel.jsx'
import ResultsToolbar from './components/ResultsToolbar.jsx'
import TeamCard from './components/TeamCard.jsx'
import { useWarData } from './hooks/useWarData.js'
import {
  buildCharacterTraitMap,
  countActiveFilters,
  CRUCIBLE_DEFAULT_FILTERS,
  DEFAULT_FILTERS,
  filterTeams,
  readFilters,
  sortTeams,
  writeFilters,
} from './utils/filters.js'
import { CRUCIBLE_DIVISIONS, CRUCIBLE_ROOMS, VIEW_LABELS, getSquadKey, readView, writeView } from './utils/views.js'

const PAGE_SIZE = 60
const METADATA_FIELDS = [
  ['traits', 'roster'],
  ['invisibleTraits', 'hidden'],
  ['eventTraits', 'event'],
]

function formatFreshness(timestamp) {
  if (!timestamp) return 'Unknown refresh date'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(timestamp))
}

function filterDefaults(mode) {
  return mode === 'crucible' ? CRUCIBLE_DEFAULT_FILTERS : DEFAULT_FILTERS
}

export default function App() {
  const [view, setView] = useState(() => readView(window.location.search))
  const defaults = filterDefaults(view.mode)
  const [filters, setFilters] = useState(() => readFilters(window.location.search, null, null, defaults))
  const { catalog, catalogMeta, catalogError, comparison, meta, error, loading, teams } = useWarData(view)
  const labels = VIEW_LABELS[view.mode]
  const isCrucible = view.mode === 'crucible'
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const characters = useMemo(() => {
    if (!catalog) return []
    return [...catalog].sort((a, b) => a.name.localeCompare(b.name))
  }, [catalog])

  const tags = useMemo(() => {
    const byId = new Map()
    characters.forEach((character) => {
      METADATA_FIELDS.forEach(([field, type]) => {
        ;(character[field] || []).forEach((trait) => {
          const existing = byId.get(trait.id) || {
            id: trait.id,
            name: trait.name,
            characterIds: new Set(),
            types: new Set(),
          }
          existing.characterIds.add(character.id)
          existing.types.add(type)
          byId.set(trait.id, existing)
        })
      })
    })
    return [...byId.values()].map((tag) => ({
      id: tag.id,
      name: tag.name,
      characterCount: tag.characterIds.size,
      types: [...tag.types].sort(),
    })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  }, [characters])

  const characterTraits = useMemo(() => buildCharacterTraitMap(characters), [characters])

  const results = useMemo(
    () => sortTeams(filterTeams(teams, filters, characterTraits), filters.sort),
    [characterTraits, teams, filters],
  )

  useEffect(() => {
    const query = writeView(view, writeFilters(filters, defaults))
    const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    window.history.replaceState(null, '', url)
  }, [defaults, filters, view])

  function updateFilters(nextFilters) {
    setFilters(nextFilters)
    setVisibleCount(PAGE_SIZE)
  }

  function updateView(partial) {
    const nextView = { ...view, ...partial }
    if (nextView.mode !== view.mode && filters.minBattles === defaults.minBattles) {
      setFilters({ ...filters, minBattles: filterDefaults(nextView.mode).minBattles })
    }
    setView(nextView)
    setVisibleCount(PAGE_SIZE)
  }

  function resetFilters() {
    updateFilters({ ...defaults })
  }

  const shownResults = results.slice(0, visibleCount)

  return (
    <>
      <header className="hero">
        <div className="hero__glow" />
        <div className="shell hero__content">
          <nav aria-label="Site identity">
            <a className="brand" href={import.meta.env.BASE_URL}>
              <span className="brand__mark" aria-hidden="true">W</span>
              <span>MSF <strong>War Defense</strong></span>
            </a>
            <a className="source-link" href="https://developer.marvelstrikeforce.com/beta/msf-api.json">MSF Developer API <span aria-hidden="true">↗</span></a>
          </nav>
          <div className="hero__copy">
            <h1>War &amp; <span>Crucible</span></h1>
            <p>Compare squad performance over the past 30 days in Marvel Strike Force.</p>
          </div>
          {!loading && meta && catalogMeta && (
            <div className="snapshot-strip">
              <div><span className="pulse" /><span><strong>{labels.tab} snapshot</strong><small>Snapshot updated {formatFreshness(meta.dataAsOf || meta.warDataAsOf || meta.generatedAt)}</small><small>Character catalog as of {formatFreshness(catalogMeta.characterDataAsOf || catalogMeta.sourceDataAsOf || catalogMeta.generatedAt)}</small>{catalogMeta.characterOverrideCount > 0 && <small>{catalogMeta.characterOverrideCount} newer official-site records checked {formatFreshness(catalogMeta.characterOverrideDataAsOf)}</small>}</span></div>
              <div><strong>{teams.length.toLocaleString()}</strong><small>Squads tracked</small></div>
              <div><strong>{catalogMeta.characterCount.toLocaleString()}</strong><small>Characters mapped</small></div>
            </div>
          )}
        </div>
      </header>

      <main className="shell main-content">
        <div className="analysis-nav">
          <div className="analysis-nav__modes" role="group" aria-label="Analysis mode">
            {Object.entries(VIEW_LABELS).map(([mode, item]) => (
              <button key={mode} type="button" aria-pressed={view.mode === mode} onClick={() => updateView({ mode })}>
                {item.tab}
              </button>
            ))}
          </div>
          {isCrucible && (
            <div className="analysis-nav__scope">
              <label>
                Division
                <select value={view.division} onChange={(event) => updateView({ division: event.target.value })}>
                  {Object.entries(CRUCIBLE_DIVISIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>
                Room
                <select value={view.room} onChange={(event) => updateView({ room: event.target.value })}>
                  {CRUCIBLE_ROOMS.map((room) => <option key={room} value={room}>{room === 'all' ? 'All rooms' : `Room ${room}`}</option>)}
                </select>
              </label>
            </div>
          )}
        </div>
        {loading ? (
          <div className="empty-state" role="status">
            <h2>Loading {labels.tab}…</h2>
          </div>
        ) : (catalogError || error) ? (
          <div className="empty-state" role="alert">
            <h2>{labels.tab} data could not be loaded</h2>
            <p>{(catalogError || error).message}. Try refreshing the page.</p>
          </div>
        ) : (
          <>
            <FilterPanel
              characters={characters}
              tags={tags}
              filters={filters}
              rateLabel={labels.rate}
              battleLabel={isCrucible ? 'first attacks' : view.mode === 'offense' ? 'attacks' : 'battles'}
              onChange={updateFilters}
              onReset={resetFilters}
            />
            <section className="results" aria-labelledby="results-heading">
              <ResultsToolbar
                shown={shownResults.length}
                total={results.length}
                filters={filters}
                labels={labels}
                activeCount={countActiveFilters(filters, defaults)}
                onSort={(sort) => updateFilters({ ...filters, sort })}
              />
              {isCrucible && <p className="results-note">First-attack holds include canceled attacks in Scopely’s data.</p>}
              {results.length ? (
                <>
                  <div className="team-grid">
                    {shownResults.map((team, index) => {
                      const key = getSquadKey(team.characters.map((character) => character.id))
                      return (
                        <TeamCard
                          key={key}
                          team={team}
                          rank={index + 1}
                          labels={labels}
                          comparison={comparison?.get(key)}
                          comparisonLabel={view.mode === 'offense' ? 'War defend rate' : 'War attack win rate'}
                        />
                      )
                    })}
                  </div>
                  {shownResults.length < results.length && (
                    <div className="load-more">
                      <button type="button" className="button" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                        Show more teams
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <h3>{teams.length ? 'No squads match these filters' : 'No squads recorded for this view'}</h3>
                  {teams.length > 0 && (
                    <button type="button" className="button" onClick={resetFilters}>Reset filters</button>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer>
        <div className="shell">
          <p>Community analysis tool. Not affiliated with or endorsed by Scopely.</p>
          <p>Data from the MSF Developer API. <a href={`${import.meta.env.BASE_URL}privacy.html`}>Privacy policy</a></p>
        </div>
      </footer>
    </>
  )
}
