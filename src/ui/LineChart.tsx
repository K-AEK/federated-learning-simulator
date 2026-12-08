import { useState } from 'react';
import { percent } from './format';

export interface Series {
  id: string;
  name: string;
  color: string;
  /** Accuracy before round 1, then after each round. */
  values: number[];
}

interface LineChartProps {
  series: Series[];
  rounds: number;
  width: number;
  height: number;
  label: string;
  highlighted?: string | null;
  markedRound?: number;
  onPickRound?: (round: number) => void;
}

const MARGIN = { top: 10, right: 14, bottom: 26, left: 40 };

export function LineChart(props: LineChartProps) {
  const { series, rounds, width, height, label, highlighted, markedRound, onPickRound } = props;
  const [hovered, setHovered] = useState<number | null>(null);
  const innerWidth = width - MARGIN.left - MARGIN.right;
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const x = (round: number) => MARGIN.left + (round / rounds) * innerWidth;
  const y = (value: number) => MARGIN.top + (1 - value) * innerHeight;
  const known = Math.max(0, ...series.map((s) => s.values.length - 1));
  const dotRound = Math.min(hovered ?? markedRound ?? known, known);

  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        className={onPickRound ? 'clickable' : ''}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const pointer = ((event.clientX - box.left) / box.width) * width;
          const round = Math.round(((pointer - MARGIN.left) / innerWidth) * rounds);
          setHovered(Math.max(0, Math.min(known, round)));
        }}
        onPointerLeave={() => setHovered(null)}
        onClick={() => hovered && onPickRound?.(hovered)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} className="grid" />
            <text x={MARGIN.left - 7} y={y(tick) + 4} textAnchor="end">
              {percent(tick)}
            </text>
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <text key={i} x={x((i * rounds) / 5)} y={height - 8} textAnchor="middle">
            {i === 0 ? 'Start' : (i * rounds) / 5}
          </text>
        ))}
        {hovered !== null && (
          <line x1={x(hovered)} x2={x(hovered)} y1={MARGIN.top} y2={y(0)} className="crosshair" />
        )}
        {series.map((s) => (
          <polyline
            key={s.id}
            points={s.values.map((value, round) => `${x(round)},${y(value)}`).join(' ')}
            stroke={s.color}
            opacity={highlighted && highlighted !== s.id ? 0.18 : 1}
            className="line"
          />
        ))}
        {series.length === 1 && (
          <circle cx={x(dotRound)} cy={y(series[0].values[dotRound])} r={4.5} fill={series[0].color} className="dot" />
        )}
      </svg>
      {hovered !== null && <Tooltip series={series} round={hovered} position={x(hovered) / width} />}
    </div>
  );
}

function Tooltip({ series, round, position }: { series: Series[]; round: number; position: number }) {
  const rows = series
    .filter((s) => s.values.length > round)
    .sort((a, b) => b.values[round] - a.values[round]);
  const side = position > 0.5 ? { right: `${102 - position * 100}%` } : { left: `${position * 100 + 2}%` };
  return (
    <div className="tooltip" style={side}>
      <strong>{round === 0 ? 'Before training' : `Round ${round}`}</strong>
      {rows.map((s) => (
        <span key={s.id}>
          <i style={{ background: s.color }} />
          {s.name} <b>{percent(s.values[round])}</b>
        </span>
      ))}
    </div>
  );
}
