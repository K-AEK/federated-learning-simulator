export const STAGES = [
  { id: 'broadcast', name: 'Broadcast', duration: 1600 },
  { id: 'train', name: 'Train locally', duration: 2400 },
  { id: 'upload', name: 'Upload', duration: 1600 },
  { id: 'select', name: 'Select', duration: 2600 },
  { id: 'aggregate', name: 'Aggregate', duration: 1800 },
  { id: 'evaluate', name: 'Evaluate', duration: 1800 },
] as const;

export type StageId = (typeof STAGES)[number]['id'];

export const LAST_STAGE = STAGES.length - 1;

export const stageIndex = (id: StageId): number => STAGES.findIndex((stage) => stage.id === id);
