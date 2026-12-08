import type { ClientInfo, SimulationConfig } from '../core/simulation';
import { STAGES, stageIndex } from '../state/stages';
import type { SimulationView } from '../state/useSimulation';
import { useStageProgress } from '../state/useStageProgress';
import { percent, vehicleName } from './format';
import { filtersUrl } from './images';

const WIDTH = 900;
const HEIGHT = 540;
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 };
const ROAD = { rx: 352, ry: 196 };
/** Where uploads wait while the server decides. */
const GATE = { rx: 224, ry: 118 };
const BAR = { width: 5, gap: 1, height: 28 };
const PACKET = 30;

interface Point {
  x: number;
  y: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const between = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

function onEllipse({ rx, ry }: { rx: number; ry: number }, angle: number): Point {
  return { x: CENTER.x + rx * Math.cos(angle), y: CENTER.y + ry * Math.sin(angle) };
}

/** Angles that space vehicles evenly along the road rather than around the centre. */
function evenAngles(count: number): number[] {
  const STEPS = 720;
  const lengths = [0];
  for (let i = 1; i <= STEPS; i++) {
    const a = onEllipse(ROAD, ((i - 1) / STEPS) * 2 * Math.PI);
    const b = onEllipse(ROAD, (i / STEPS) * 2 * Math.PI);
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return Array.from({ length: count }, (_, i) => {
    const target = ((i + 0.5) / count) * lengths[STEPS];
    return (lengths.findIndex((length) => length >= target) / STEPS) * 2 * Math.PI - Math.PI / 2;
  });
}

interface FleetSceneProps {
  view: SimulationView;
  config: SimulationConfig;
  speed: number;
  selectedClient: number | null;
  onSelectClient: (id: number | null) => void;
}

export function FleetScene({ view, config, speed, selectedClient, onSelectClient }: FleetSceneProps) {
  const { initial, result, results, round } = view;
  const progress = useStageProgress({
    key: `${round}/${view.stage}`,
    running: view.mode !== 'paused' && result !== undefined,
    done: view.stageDone,
    duration: STAGES[view.stage].duration / speed,
    onFinish: view.finishStage,
  });
  if (!initial) return <div className="scene-loading">Preparing the fleet…</div>;

  const stage = STAGES[view.stage].id;
  const previous = results[round - 2];
  const hasNewModel = stage === 'evaluate' || (stage === 'aggregate' && progress >= 1);
  const globalFilters = hasNewModel && result ? result.filters : (previous?.filters ?? initial.filters);
  const oldAccuracy = (previous?.metrics ?? initial.baseline).accuracy;
  const accuracy =
    stage === 'evaluate' && result ? lerp(oldAccuracy, result.metrics.accuracy, ease(progress)) : oldAccuracy;
  const angles = evenAngles(initial.clients.length);

  return (
    <svg
      className="scene"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="group"
      aria-label="Vehicles on a ring road around the aggregation server"
      onClick={() => onSelectClient(null)}
    >
      <ellipse cx={CENTER.x} cy={CENTER.y} {...ROAD} className="road" />
      <ellipse cx={CENTER.x} cy={CENTER.y} {...ROAD} className="road-line" />
      <text x={WIDTH - 14} y={HEIGHT - 14} className="scene-note">
        Bars: images per sign type
      </text>
      {stage === 'select' && <ellipse cx={CENTER.x} cy={CENTER.y} {...GATE} className="gate" />}

      {initial.clients.map((client) => (
        <Vehicle
          key={client.id}
          client={client}
          angle={angles[client.id]}
          largestClass={Math.max(...initial.clients.flatMap((c) => c.classCounts))}
          training={stage === 'train' ? progress : null}
          verdict={
            result && (view.stage > stageIndex('select') || (stage === 'select' && progress > 0.4))
              ? result.clients[client.id].selected
              : null
          }
          active={selectedClient === client.id}
          onSelect={() => onSelectClient(client.id)}
        />
      ))}

      <g className="server">
        <rect x={CENTER.x - 70} y={CENTER.y - 84} width={140} height={168} rx={10} />
        <image
          href={filtersUrl(globalFilters)}
          x={CENTER.x - 54}
          y={CENTER.y - 70}
          width={108}
          height={108}
          className="pixelated"
        />
        <text x={CENTER.x} y={CENTER.y + 56} className="server-label">
          Global model
        </text>
        <text x={CENTER.x} y={CENTER.y + 75} className="server-accuracy">
          {percent(accuracy)} accurate
        </text>
      </g>

      {result &&
        initial.clients.map(({ id }) => {
          const car = onEllipse(ROAD, angles[id]);
          const gate = onEllipse(GATE, angles[id]);
          const { selected, weight, filters } = result.clients[id];
          const t = ease(progress);
          if (stage === 'broadcast' && progress > 0 && progress < 1) {
            return <Packet key={id} at={between(CENTER, car, t)} filters={globalFilters} />;
          }
          if (stage === 'upload') {
            return <Packet key={id} at={between(car, gate, t)} filters={filters} />;
          }
          if (stage === 'select') {
            const decided = clamp((progress - 0.4) / 0.3);
            return (
              <Packet
                key={id}
                at={gate}
                filters={filters}
                verdict={decided > 0 ? selected : undefined}
                opacity={selected ? 1 : lerp(1, 0.3, decided)}
              />
            );
          }
          if (stage === 'aggregate' && selected && progress < 1) {
            const size = PACKET * (0.7 + Math.min(1.1, weight * config.numClients * 0.3));
            return (
              <Packet
                key={id}
                at={between(gate, CENTER, ease(clamp((progress - 0.35) / 0.65)))}
                filters={filters}
                verdict
                size={size}
                label={progress < 0.4 ? percent(weight) : undefined}
              />
            );
          }
          return null;
        })}
    </svg>
  );
}

interface PacketProps {
  at: Point;
  filters: Float32Array;
  size?: number;
  opacity?: number;
  verdict?: boolean;
  label?: string;
}

/** Model weights in transit. */
function Packet({ at, filters, size = PACKET, opacity = 1, verdict, label }: PacketProps) {
  const status = verdict === undefined ? '' : verdict ? 'kept' : 'dropped';
  return (
    <g transform={`translate(${at.x} ${at.y})`} opacity={opacity} className={`packet ${status}`}>
      <rect x={-size / 2 - 3} y={-size / 2 - 3} width={size + 6} height={size + 6} rx={4} />
      <image
        href={filtersUrl(filters)}
        x={-size / 2}
        y={-size / 2}
        width={size}
        height={size}
        className="pixelated"
      />
      {label && (
        <text y={at.y < CENTER.y ? -size / 2 - 9 : size / 2 + 18} className="packet-label">
          {label}
        </text>
      )}
    </g>
  );
}

interface VehicleProps {
  client: ClientInfo;
  angle: number;
  largestClass: number;
  /** Local training progress, or null outside the training stage. */
  training: number | null;
  /** Whether the server kept this vehicle's update, once decided. */
  verdict: boolean | null;
  active: boolean;
  onSelect: () => void;
}

function Vehicle({ client, angle, largestClass, training, verdict, active, onSelect }: VehicleProps) {
  const position = onEllipse(ROAD, angle);
  const heading = (Math.atan2(ROAD.ry * Math.cos(angle), -ROAD.rx * Math.sin(angle)) * 180) / Math.PI;
  const status = verdict === null ? '' : verdict ? 'kept' : 'dropped';
  const barsWidth = client.classCounts.length * (BAR.width + BAR.gap);
  // Keep the data bars outside the ring road, clear of the uploads inside it.
  const bars = {
    x: Math.cos(angle) * 64 - barsWidth / 2,
    y: Math.sin(angle) * 52 + BAR.height / 2,
  };
  const name = `${vehicleName(client.id)}${client.isAttacker ? ', attacker' : ''}, ${client.samples} images`;

  return (
    <g
      transform={`translate(${position.x} ${position.y})`}
      className={`vehicle ${status} ${active ? 'active' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-pressed={active}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect();
      }}
    >
      <title>{name}</title>
      <circle r={36} className="hit-area" />
      <g transform={`rotate(${heading})`}>
        <rect x={-31} y={-15} width={62} height={30} rx={10} className="car-body" />
        <rect x={12} y={-11} width={8} height={22} rx={3} className="car-glass" />
        <rect x={-24} y={-10} width={5} height={20} rx={2} className="car-glass" />
      </g>
      <text y={7} className="car-number">
        {client.id + 1}
      </text>
      {client.isAttacker && (
        <g transform="translate(20 -20)" className="attacker-badge">
          <path d="M0 -9 L9.5 7.5 L-9.5 7.5 Z" />
          <text y={6}>!</text>
        </g>
      )}
      {training !== null && (
        <g transform="translate(-20 21)">
          <rect width={40} height={5} rx={2.5} className="progress-track" />
          <rect width={40 * training} height={5} rx={2.5} className="progress-fill" />
        </g>
      )}
      <g transform={`translate(${bars.x} ${bars.y})`} className="data-bars">
        {client.classCounts.map((count, classId) => {
          const height = count ? Math.max(2, (count / largestClass) * BAR.height) : 0.75;
          return (
            <rect
              key={classId}
              x={classId * (BAR.width + BAR.gap)}
              y={-height}
              width={BAR.width}
              height={height}
            />
          );
        })}
      </g>
    </g>
  );
}
