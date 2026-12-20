import React from 'react';

const tree = (name, species, r, height) => ({ name, species, kind: 'tree', values: { r, height } });
const stone = (name, r, offset) => ({ name, kind: 'rock', values: { r, offset } });
const bush = (name, r, offset) => ({ name, kind: 'brush', values: { r, offset } });
const ledge = (name, r, ry, height) => ({ name, kind: 'ledge', values: { r, ry, height, angle: 0 } });

export function inventory(real) {
  return {
    Trees: real
      ? [tree('Pine', 'pine', 0.26, 17), tree('Spruce', 'spruce', 0.32, 13), tree('Birch', 'birch', 0.16, 10)]
      : [tree('Young oak', 'oak', 0.12, 5), tree('Oak', 'oak', 0.26, 9), tree('Old oak', 'oak', 0.52, 15)],
    Boulders: [stone('Fieldstone', 0.55, 0), stone('Half buried', 1.6, -0.65), stone('Glacial', 2.8, 0.4)],
    Bushes: [bush('Low scrub', 0.6, -0.15), bush('Shrub', 1, 0), bush('Thicket', 1.9, 0)],
    Outcrops: [ledge('Shelf', 5, 3, 0.5), ledge('Ridge', 10, 2, 2), ledge('Knoll', 6, 5, 3.5)],
  };
}

function Swatch({ item: { kind, species }, index }) {
  const size = [0.62, 0.8, 1][index];
  return (
    <svg viewBox="0 0 84 50" aria-hidden="true">
      <ellipse cx="42" cy="43" rx="32" ry="4" fill="#c6d7b9" />
      {kind === 'tree' ? (
        <g transform={species === 'oak' ? `translate(42 44) scale(${size}) translate(-42 -44)` : undefined}>
          <path d="M39 44L41 9H43L45 44" fill={species === 'birch' ? '#b7ad97' : '#88644b'} />
          {species === 'spruce' ? (
            <path fill="#275743" d="M42 1L32 19H36L27 29H33L23 39H61L51 29H57L48 19H52Z" />
          ) : species === 'pine' ? (
            <path fill="#367057" d="M42 2L29 16H34L22 25L39 24L43 21L60 24L51 14L55 15Z" />
          ) : (
            <g fill={species === 'birch' ? '#8eb254' : '#538849'}>
              <circle cx="33" cy="22" r="11" />
              <circle cx="51" cy="20" r="12" />
              <circle cx="41" cy="13" r="12" />
            </g>
          )}
        </g>
      ) : (
        <g
          transform={`translate(42 43) scale(${kind === 'ledge' ? 1 : size} ${kind === 'ledge' ? [0.26, 0.55, 0.8][index] : size})`}
        >
          {kind === 'brush' ? (
            <>
              <circle cx="-13" cy="-10" r="11" fill="#417449" />
              <circle cx="13" cy="-12" r="13" fill="#659447" />
              <circle cx="-2" cy="-15" r="15" fill="#80a947" />
            </>
          ) : (
            <>
              <path fill="#778080" d="M-29 0L-23 -18L-5 -30L15 -26L27 -12L30 0Z" />
              <path fill="#abb2a6" d="M-23 -18L-5 -30L15 -26L5 -15Z" />
              <path fill="#555f61" d="M5 -15L15 -26L27 -12L30 0H10Z" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

export default function ObjectLibrary({ real, choose, close }) {
  return (
    <section className="ce-library" aria-label="Object library">
      <div className="ce-row">
        <h2>Object library</h2>
        <button onClick={close} aria-label="Close library">
          ✕
        </button>
      </div>
      {Object.entries(inventory(real)).map(([group, entries]) => (
        <div key={group}>
          <h3>{group}</h3>
          <div className="ce-samples">
            {entries.map((item, i) => (
              <button key={item.name} onClick={() => choose(item)}>
                <Swatch item={item} index={i} />
                {item.name}
                <small>
                  {item.kind === 'tree' ? item.values.height + ' m tall' : 2 * item.values.r + ' m wide'}
                </small>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
