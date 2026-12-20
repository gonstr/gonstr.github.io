import React, { useEffect, useState } from 'react';
import { golfers, localTotals } from './localRound';
import { portraits } from './localGolfers';
import { relative } from './scorecard';

export function Score({ throws, par }) {
  if (throws == null) return '–';
  const result = throws === 1 ? 'Hole in one' : [
    'Albatross', 'Eagle', 'Birdie', 'Par', 'Bogey', 'Double bogey', 'Triple bogey', 'Quadruple bogey or worse',
  ][Math.max(0, Math.min(7, throws - par + 3))];
  return <span className="hole-score" data-score={result} title={result} aria-label={throws + ' · ' + result}>{throws}</span>;
}

let photos;
export function Picker({ onBack, onPlay, course, lobby, solo = false }) {
  const [preview, setPreview] = useState(false);
  const fullPath = lobby ? lobby.preview : preview;
  const [selected, setSelected] = useState([]);
  const [images, setImages] = useState(photos);
  useEffect(() => {
    if (images) return;
    const frame = requestAnimationFrame(() => {
      try {
        photos = portraits(golfers);
        setImages(photos);
      } catch {
        setImages([]);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [images]);
  function toggle(golfer) {
    if (solo) {
      setSelected([golfer]);
      return;
    }
    setSelected((list) => list.includes(golfer) ? list.filter((p) => p !== golfer) : [...list, golfer]);
  }
  return (
    <div className="flight-game golf-menu local-picker" role="dialog" aria-label={solo ? 'Singleplayer' : lobby ? 'Online multiplayer' : 'Local multiplayer'}>
      <section>
        <button className="local-back" onClick={onBack}>← {lobby ? 'Main menu' : 'Courses'}</button>
        <h1>{solo || lobby ? 'Choose your golfer' : 'Choose your golfers'}</h1>
        <p>{course} · {solo ? 'Pick one golfer for your round.' : lobby ? 'Invite up to three friends. Each player picks one golfer.' : 'Pick 2–4 golfers in tee order. Take turns on this computer.'}</p>
        {lobby?.banner}
        {solo && selected[0]?.directorsView && (
          <label className="aim-choice">
            <strong>Aim guide</strong>
            <select value={preview ? 'full' : 'short'} onChange={e => setPreview(e.target.value === 'full')}>
              <option value="short">Short guide · Director’s Cut ×3</option>
              <option value="full">Flight path · Toggle anytime</option>
            </select>
          </label>
        )}
        {!solo && (
          <div className="aim-choice">
            <strong>Aim guide for everyone</strong>
            {lobby && lobby.seat !== 0 ? (
              <span>{fullPath ? 'Flight path' : 'Short guide'} · Host’s choice</span>
            ) : (
              <select aria-label="Aim guide for everyone" value={fullPath ? 'full' : 'short'}
                onChange={(event) => (lobby ? lobby.setPreview : setPreview)(event.target.value === 'full')}>
                <option value="full">Flight path</option>
                <option value="short">Short guide</option>
              </select>
            )}
          </div>
        )}
        <div className="golfers">
          {golfers.map((g, i) => {
            const position = lobby ? lobby.picks.indexOf(i) : selected.indexOf(g);
            return (
              <button key={g.name} aria-pressed={position >= 0} disabled={lobby ? position >= 0 : !solo && selected.length >= 4 && position < 0}
                onClick={() => lobby ? lobby.pick(i) : toggle(g)}
                style={{ '--accent': g.color }}>
                <span className="portrait">
                  {images?.[i] && <img alt="" src={images[i]} />}
                  <b>{position < 0 ? '+' : solo ? '✓' : 'P' + (position + 1)}</b>
                </span>
                <strong>{g.name}</strong>
                <small>{g.title}</small>
                <span>Power <b>{g.power}%</b></span>
                <span title="Time to hit a target power compared with Tom. Higher means a slower meter.">
                  Consistency <b>{g.consistency}%</b>
                </span>
                <span>Putt range <b>{g.puttRange} m</b></span>
                <span className="player-perks">
                  {g.mulligan && <span>2 mulligans per round</span>}
                  {g.perks.map((perk) => <span key={perk}>{perk}</span>)}
                </span>
              </button>
            );
          })}
        </div>
        {lobby ? lobby.footer : <div className="local-start">
          <span aria-live="polite">{selected.map((g) => g.name).join(' → ') || 'Select a golfer to start'}</span>
          <button disabled={selected.length < (solo ? 1 : 2)} onClick={() => onPlay(selected, preview)}>Start round →</button>
        </div>}
      </section>
    </div>
  );
}

export function LocalStatus({ game, lineup, onScores, busy }) {
  const scores = localTotals(game);
  return (
    <button className="local-status" title="Scorecard · C" onClick={onScores} disabled={busy}>
      <strong aria-live="polite">{lineup[game.turn].name}’s turn <kbd>C</kbd></strong>
      {lineup.map((g, i) => (
        <span key={g.name} aria-current={i === game.turn}>
          <b style={{ color: g.color }}>{g.name}</b>
          <span>{game.players[i].done && '✓ '}{game.players[i].shots}</span>
          <span>{relative(scores[i], 0)}</span>
        </span>
      ))}
    </button>
  );
}

export function LocalScores({ game, lineup, par, final = false }) {
  const scores = localTotals(game);
  const winners = lineup.filter((_, i) => scores[i] === Math.min(...scores));
  return (
    <>
      {final && <h2>{winners.map((g) => g.name).join(' & ')} {winners.length === 1 ? 'wins!' : 'tie!'}</h2>}
      <table className="local-scores">
        <thead><tr><th>Hole</th><th>Par</th>{lineup.map((g) => <th key={g.name}>{g.name}</th>)}</tr></thead>
        <tbody>
          {game.rows.map((row, index) => (
            <tr key={index}>
              <th>{index + 1}</th><td>{row.par}</td>
              {row.scores.map((n, i) => <td key={i}><Score throws={n} par={row.par} /></td>)}
            </tr>
          ))}
          {!game.complete && (
            <tr><th>{game.rows.length + 1}</th><td>{par}</td>
              {game.players.map((p, i) => <td key={i}>{p.done ? <Score throws={p.shots} par={par} /> : p.shots}</td>)}
            </tr>
          )}
        </tbody>
        <tfoot><tr><th colSpan="2">To par</th>{scores.map((n, i) => <td key={i}>{relative(n, 0)}</td>)}</tr></tfoot>
      </table>
    </>
  );
}
