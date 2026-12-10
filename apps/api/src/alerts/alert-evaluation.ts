import type { Telemetry } from '../telemetry/entities/telemetry.entity.js';

export function sustainedConditionMet(
  samples: Telemetry[],
  cutoff: number,
  through: number,
  predicate: (sample: Telemetry) => boolean,
  maxGapMs: number,
): boolean {
  let since: number | null = null;
  let previousAt: number | null = null;
  for (const sample of samples) {
    const at = new Date(sample.timestamp).getTime();
    if (at > through) break;
    const matches = predicate(sample);
    if (!matches || (previousAt != null && at - previousAt > maxGapMs)) since = matches ? at : null;
    else if (since == null) since = at;
    previousAt = at;
  }
  return since != null && since <= cutoff;
}
