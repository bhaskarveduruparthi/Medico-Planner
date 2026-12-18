import { DayProgress, GtResult, PlanDay, Settings } from './models';

/** Local calendar date as YYYY-MM-DD (not UTC – an evening log in India must land on the right day). */
export function todayIso(d = new Date()): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseIso(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
    const d = parseIso(iso);
    d.setDate(d.getDate() + n);
    return todayIso(d);
}

export function daysBetween(a: string, b: string): number {
    return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function fmtDate(iso: string | null | undefined, withWeekday = false): string {
    if (!iso) return '';
    const d = parseIso(iso);
    const s = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
    return withWeekday ? `${WEEKDAYS[d.getDay()]}, ${s}` : s;
}

export function monthName(m: number): string {
    return MONTHS_LONG[m];
}

export function uuid(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}

/** Colour key for a plan day: grand tests and buffers override the revision colour. */
export function dayKind(day: PlanDay): 'r1' | 'r2' | 'r3' | 'r4' | 'gt' | 'buffer' {
    if (day.dayType === 'Grand Test') return 'gt';
    if (day.dayType.startsWith('Buffer')) return 'buffer';
    return `r${day.rev}` as 'r1' | 'r2' | 'r3' | 'r4';
}

export const REV_NAMES = ['', 'R1 Comprehensive', 'R2 Consolidation', 'R3 Intensive', 'R4 Final'];

export const SUBJECT_ABBR: Record<string, string> = {
    Anatomy: 'ANAT',
    Physiology: 'PHYS',
    Biochemistry: 'BIOC',
    Pathology: 'PATH',
    Pharmacology: 'PHAR',
    Microbiology: 'MICR',
    'Forensic Medicine (FMT)': 'FMT',
    'Community Medicine (PSM)': 'PSM',
    'General Medicine': 'MED',
    Dermatology: 'DERM',
    Psychiatry: 'PSY',
    'General Surgery': 'SURG',
    Orthopaedics: 'ORTH',
    Anaesthesia: 'ANES',
    Radiology: 'RADIO',
    'Obstetrics & Gynaecology (OBG)': 'OBG',
    Paediatrics: 'PED',
    ENT: 'ENT',
    Ophthalmology: 'OPH'
};

/** Short label for a day in the month grid. */
export function shortLabel(day: PlanDay): string {
    if (day.gt) return day.gt;
    if (day.dayType.startsWith('Buffer')) return 'Buffer';
    const names = [...new Set(day.blocks.map((b) => SUBJECT_ABBR[b.subject] ?? b.subject))];
    if (names.length) return names.join(' ');
    return day.subjects;
}

/** Parse "S1 08:45–11:45: ANAT – x\nS2 ..." or "09:00–12:30 GT | 14:00–17:30 Analysis" into slots. */
export function sessionSlots(plan: string | null): { time: string; text: string }[] {
    if (!plan) return [];
    const parts = plan.split(/\n|\s\|\s/).map((s) => s.trim()).filter(Boolean);
    return parts.map((p) => {
        const m = p.match(/^(S\d\s)?(\d{2}:\d{2}–\d{2}:\d{2}):?\s*(.*)$/);
        if (m) return { time: (m[1] ?? '') + m[2], text: m[3] };
        return { time: '', text: p };
    });
}

/** Split "Anatomy: A (x); B (y)\nPhysiology: ...\nFocus: ..." into subject sections. */
export function topicSections(text: string | null): { title: string; items: string[] }[] {
    if (!text) return [];
    return text.split('\n').map((line) => {
        const idx = line.indexOf(':');
        if (idx > 0 && idx < 40 && !/^\d\)/.test(line)) {
            const title = line.slice(0, idx).trim();
            const rest = line.slice(idx + 1).trim();
            return { title, items: splitTopLevel(rest) };
        }
        return { title: '', items: [line.trim()] };
    });
}

function splitTopLevel(s: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of s) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ';' && depth === 0) {
            out.push(cur.trim());
            cur = '';
        } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

/** Same rule as the workbook's Completion % column. */
export function completion(day: PlanDay, p: DayProgress | undefined): number {
    if (!p) return 0;
    if (p.status === 'Yes') return 1;
    if (p.mcqAttempted == null && p.hours == null) return p.status === 'Partial' ? 0.5 : 0;
    const h = day.plannedHours ? Math.min(1, (p.hours ?? 0) / day.plannedHours) : 0;
    if (day.mcqTarget > 0) return Math.min(1, 0.5 * Math.min(1, (p.mcqAttempted ?? 0) / day.mcqTarget) + 0.5 * h);
    return Math.min(1, h);
}

export function gtScore(g: GtResult | undefined, s: Settings): number | null {
    if (!g || g.correct == null) return null;
    return g.correct * s.marksCorrect - (g.incorrect ?? 0) * s.marksNegative;
}

export function gtAccuracy(g: GtResult | undefined): number | null {
    if (!g || g.correct == null) return null;
    const att = g.correct + (g.incorrect ?? 0);
    return att ? g.correct / att : null;
}

export function pct(v: number | null | undefined, digits = 0): string {
    if (v == null || isNaN(v)) return '–';
    return `${(v * 100).toFixed(digits)}%`;
}

export function num(v: unknown): number | null {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
}
