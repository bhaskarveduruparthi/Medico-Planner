import { Plan, PlanDay } from './models';

export type RoutineDay = 'study' | 'test' | 'buffer';

export interface RoutineSlot {
    id: string;
    start: string | null; // "07:00"
    end: string | null; // "08:00"
    label: string | null; // used when there is no start time, e.g. "Evening"
    activity: string;
    tag: 's1' | 's2' | null; // the slot that holds today's Session 1 / Session 2 subjects
}

export type Routine = Record<RoutineDay, RoutineSlot[]>;

export const ROUTINE_DAYS: { key: RoutineDay; label: string; short: string }[] = [
    { key: 'study', label: 'Study day', short: 'Study' },
    { key: 'test', label: 'Test day', short: 'Test' },
    { key: 'buffer', label: 'Buffer day', short: 'Buffer' }
];

export function routineDayOf(day: PlanDay): RoutineDay {
    if (day.dayType === 'Grand Test') return 'test';
    if (day.dayType.startsWith('Buffer')) return 'buffer';
    return 'study';
}

/** The routine as written in the workbook's "Plan and Schedule" sheet. */
export function defaultRoutine(plan: Plan): Routine {
    const out: Routine = { study: [], test: [], buffer: [] };
    for (const block of plan.schedule) {
        const key: RoutineDay = block.name.startsWith('STUDY') ? 'study' : block.name.startsWith('GRAND') ? 'test' : 'buffer';
        out[key] = block.slots.map((s, i) => {
            const range = s.time.match(/^(\d{2}:\d{2})–(\d{2}:\d{2})$/);
            const single = s.time.match(/^(\d{2}:\d{2})( onwards)?$/);
            const activity = s.activity ?? '';
            return {
                id: `${key}-${i}`,
                start: range ? range[1] : single ? single[1] : null,
                end: range ? range[2] : null,
                label: range || single ? null : s.time,
                activity,
                tag: key === 'study' && /^Session 1/.test(activity) ? 's1' : key === 'study' && /^Session 2/.test(activity) ? 's2' : null
            };
        });
    }
    return out;
}

export function toMinutes(t: string | null): number | null {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
}

export function slotTime(s: RoutineSlot): string {
    if (s.start && s.end) return `${s.start}–${s.end}`;
    if (s.start) return s.start;
    return s.label ?? '';
}

export function slotDuration(s: RoutineSlot): string {
    const a = toMinutes(s.start);
    let b = toMinutes(s.end);
    if (a == null || b == null) return '';
    if (b <= a) b += 24 * 60;
    const m = b - a;
    if (m < 60) return `${m} min`;
    const h = m / 60;
    return `${Number.isInteger(h) ? h : h.toFixed(1).replace(/\.0$/, '')} h`;
}

export function isNowSlot(s: RoutineSlot, now = new Date()): boolean {
    const a = toMinutes(s.start);
    const b = toMinutes(s.end);
    if (a == null || b == null) return false;
    const m = now.getHours() * 60 + now.getMinutes();
    return b > a ? m >= a && m < b : m >= a || m < b;
}

/** Slots with a time first, in time order; slots without one keep their order at the end. */
export function sortSlots(slots: RoutineSlot[]): RoutineSlot[] {
    const timed = slots.filter((s) => s.start).sort((x, y) => (toMinutes(x.start) ?? 0) - (toMinutes(y.start) ?? 0));
    return [...timed, ...slots.filter((s) => !s.start)];
}

/** Span of the day, e.g. "07:00–22:30". */
export function routineSpan(slots: RoutineSlot[]): string {
    const times = slots.flatMap((s) => [toMinutes(s.start), toMinutes(s.end)]).filter((x): x is number => x != null);
    if (!times.length) return '';
    const f = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    return `${f(Math.min(...times))}–${f(Math.max(...times))}`;
}

/** Today's subjects for Session 1 and 2, from the plan's session text ("S1 08:45–11:45: ANAT – x"). */
export function sessionContent(day: PlanDay): { s1: string | null; s2: string | null } {
    const out: { s1: string | null; s2: string | null } = { s1: null, s2: null };
    for (const part of (day.sessionPlan ?? '').split(/\n|\s\|\s/)) {
        const m = part.trim().match(/^S([12])\s+\d{2}:\d{2}–\d{2}:\d{2}:?\s*(.*)$/);
        if (m && m[2]) out[m[1] === '1' ? 's1' : 's2'] = m[2];
    }
    return out;
}
