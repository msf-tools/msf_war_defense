import CharacterPortrait from './CharacterPortrait.jsx'

export default function TeamCard({ team, rank, labels, comparison, comparisonLabel }) {
  return (
    <article className="team-card">
      <div className="team-card__topline">
        <span className="team-card__rank">#{rank}</span>
        <div className="rate-block">
          <strong>{team.rate.toFixed(1)}%</strong>
          <span>{labels.rate}</span>
        </div>
      </div>
      <div className="team-card__portraits" aria-label={team.characters.map((character) => character.name).join(', ')}>
        {team.characters.map((character) => <CharacterPortrait key={character.id} character={character} />)}
      </div>
      <dl className="team-card__stats">
        <div>
          <dt>{labels.wins}</dt>
          <dd>{team.wins.toLocaleString()}</dd>
        </div>
        <div>
          <dt>{labels.battles}</dt>
          <dd>{team.totalBattles.toLocaleString()}</dd>
        </div>
      </dl>
      {comparison && (
        <p className="team-card__comparison">
          <strong>{comparisonLabel}</strong> {comparison.rate.toFixed(1)}% · {comparison.totalBattles.toLocaleString()} battles
        </p>
      )}
    </article>
  )
}
