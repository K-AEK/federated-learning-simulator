export const percent = (value: number): string => `${Math.round(value * 100)}%`;

export function bytes(value: number): string {
  return value < 1e6 ? `${Math.round(value / 1e3)} kB` : `${(value / 1e6).toFixed(1)} MB`;
}

export const vehicleName = (id: number): string => `Vehicle ${id + 1}`;
