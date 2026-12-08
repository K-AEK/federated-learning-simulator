import type { InitialState, RoundResult } from '../core/simulation';
import { vehicleName } from './format';

const WIDTH = 340;
const HEIGHT = 250;
const PADDING = 14;

interface CompassProps {
  initial: InitialState;
  result: RoundResult | undefined;
  selectedClient: number | null;
  onSelectClient: (id: number) => void;
}

/** Every update of a round as an arrow from the previous global model. */
export function Compass({ initial, result, selectedClient, onSelectClient }: CompassProps) {
  if (!result) return <p className="empty">Appears once vehicles upload their first updates.</p>;

  const { clients, aggregate } = result.projection;
  const points = [...clients, aggregate, [0, 0]];
  const range = (axis: 0 | 1) => {
    const values = points.map((point) => point[axis]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    return { middle: (min + max) / 2, span: max - min || 1 };
  };
  const horizontal = range(0);
  const vertical = range(1);
  const scale = Math.min((WIDTH - 2 * PADDING) / horizontal.span, (HEIGHT - 2 * PADDING) / vertical.span);
  const place = (point: readonly number[]) => ({
    x: WIDTH / 2 + (point[0] - horizontal.middle) * scale,
    y: HEIGHT / 2 - (point[1] - vertical.middle) * scale,
  });
  const origin = place([0, 0]);
  const target = place(aggregate);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="compass"
      role="img"
      aria-label={`Direction of each vehicle's update in round ${result.round}`}
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0 L10 5 L0 10 Z" />
        </marker>
      </defs>
      {clients.map((point, id) => {
        const { x, y } = place(point);
        const { isAttacker } = initial.clients[id];
        const { selected } = result.clients[id];
        const status = selected ? (isAttacker ? 'fooled' : 'kept') : 'dropped';
        return (
          <g
            key={id}
            className={`${status} ${selectedClient === id ? 'active' : ''}`}
            onClick={() => onSelectClient(id)}
          >
            <title>{`${vehicleName(id)}${isAttacker ? ' (attacker)' : ''}, ${selected ? 'kept' : 'dropped'}`}</title>
            <line x1={origin.x} y1={origin.y} x2={x} y2={y} />
            <circle cx={x} cy={y} r={9} />
            <text x={x} y={y + 4}>
              {id + 1}
            </text>
          </g>
        );
      })}
      <line x1={origin.x} y1={origin.y} x2={target.x} y2={target.y} className="result" markerEnd="url(#arrow)" />
      <circle cx={origin.x} cy={origin.y} r={4} className="origin" />
    </svg>
  );
}
