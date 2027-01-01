// 反馈层：对练命中停顿参考值、单次结算、真实轨迹刃迹采样。
import { TEMPLATE_IDS } from '../../../../art-source/weapons/swords/two-handed.mjs';

export const HITSTOP_MS = Object.freeze({
  [TEMPLATE_IDS.heavy]: Object.freeze({ normal: 65, finisher: 110, charged: 90 }),
  [TEMPLATE_IDS.wind]: Object.freeze({ normal: 45, finisher: 85 }),
});

const HIT_KINDS = Object.freeze(['normal', 'finisher', 'charged']);

export function hitStopFor(templateId, kind = 'normal') {
  const table = HITSTOP_MS[templateId];
  if (!table) throw new RangeError(`unknown template for hit stop: ${String(templateId)}`);
  if (!HIT_KINDS.includes(kind)) throw new RangeError(`unknown hit kind: ${String(kind)}`);
  return table[kind] ?? 0;
}

export const EMPTY_FEEDBACK_STATE = Object.freeze({ entries: Object.freeze({}) });

export function resolveHit(state, event = {}) {
  const base = state && state.entries ? state : EMPTY_FEEDBACK_STATE;
  const {
    targetId,
    attackId,
    templateId,
    kind = 'normal',
    contact = false,
    source = 'blade',
    effectsEnabled = true,
    soundEnabled = true,
    shakeEnabled = true,
    nowMs = 0,
  } = event;
  if (!Number.isFinite(nowMs)) throw new RangeError('nowMs must be finite');
  if (!contact) {
    return Object.freeze({
      state: base,
      applied: false,
      reason: 'empty-swing',
      hitStopMs: 0,
      targetId: targetId ?? null,
      attackId: attackId ?? null,
      source,
    });
  }
  if (targetId === undefined || targetId === null || attackId === undefined || attackId === null) {
    throw new RangeError('contact hit requires attackId and targetId');
  }
  const key = `${String(attackId)}::${String(targetId)}`;
  if (base.entries[key]) {
    return Object.freeze({
      state: base,
      applied: false,
      reason: 'duplicate',
      hitStopMs: 0,
      targetId,
      attackId,
      source,
    });
  }
  const hitStopMs = hitStopFor(templateId, kind);
  const entry = Object.freeze({
    attackId,
    targetId,
    source,
    kind,
    hitStopMs,
    atMs: nowMs,
    effectsEnabled: Boolean(effectsEnabled),
    soundEnabled: Boolean(soundEnabled),
    shakeEnabled: Boolean(shakeEnabled),
  });
  const nextState = Object.freeze({
    entries: Object.freeze({ ...base.entries, [key]: entry }),
  });
  return Object.freeze({
    state: nextState,
    applied: true,
    reason: 'hit',
    hitStopMs,
    targetId,
    attackId,
    source,
    events: Object.freeze({
      sound: soundEnabled ? Object.freeze({ type: 'hit', material: 'blade', atMs: nowMs }) : null,
      shake: shakeEnabled ? (kind === 'normal' ? 1 : 2) : 0,
      flash: effectsEnabled ? 1 : 0,
    }),
  });
}

export function sampleBladeTrail(frames, options = {}) {
  if (!Array.isArray(frames)) throw new RangeError('frames must be an array');
  const segments = options.segments ?? 4;
  if (!Number.isInteger(segments) || segments < 1) {
    throw new RangeError('segments must be a positive integer');
  }
  const out = [];
  for (const frame of frames) {
    if (!frame || !frame.rig || !frame.rig.weapon) continue;
    const { bladeRoot, tip } = frame.rig.weapon;
    if (![bladeRoot.x, bladeRoot.y, tip.x, tip.y].every(Number.isFinite)) {
      throw new RangeError('non-finite blade anchors');
    }
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      points.push(
        Object.freeze({
          x: bladeRoot.x + (tip.x - bladeRoot.x) * t,
          y: bladeRoot.y + (tip.y - bladeRoot.y) * t,
        }),
      );
    }
    out.push(
      Object.freeze({
        phase: frame.phase ?? 0,
        time: frame.time ?? 0,
        root: Object.freeze({ x: bladeRoot.x, y: bladeRoot.y }),
        tip: Object.freeze({ x: tip.x, y: tip.y }),
        points: Object.freeze(points),
      }),
    );
  }
  return Object.freeze(out);
}
