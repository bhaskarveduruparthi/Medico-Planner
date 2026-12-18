export interface Block {
    i: number;
    subject: string;
    topics: string;
    hours: number;
}

export interface PlanDay {
    row: number;
    date: string;
    weekday: string;
    dayNo: number;
    rev: number;
    cycle: string;
    dayType: string;
    subjects: string;
    topics: string;
    sessionPlan: string;
    mcqTarget: number;
    pyqTarget: number;
    imageTarget: number;
    gt: string | null;
    gtAnalysis: string | null;
    buffer: boolean;
    plannedHours: number;
    remarks: string | null;
    topicsShort: string | null;
    blocks: Block[];
}

export interface PlanGt {
    row: number;
    no: string;
    date: string;
    weekday: string;
    cycle: string;
}

export interface PlanSubject {
    row: number;
    no: number;
    name: string;
    group: string;
    windows: (string | null)[];
}

export interface ScheduleSlot {
    time: string;
    activity: string | null;
    duration: string | null;
}

export interface Plan {
    title: string;
    examDate: string;
    startDate: string;
    endDate: string;
    days: PlanDay[];
    gts: PlanGt[];
    subjects: PlanSubject[];
    cycles: { name: string; dates: string; gts: string; focus: string }[];
    assumptions: string[];
    schedule: { name: string; slots: ScheduleSlot[] }[];
    howto: string[];
    abbreviations: string;
    lists: {
        subjects: string[];
        mistakeCategories: string[];
        priority: string[];
        status: string[];
        source: string[];
    };
}

export type DayStatus = 'Yes' | 'Partial' | 'No' | null;

export interface DayProgress {
    date: string;
    topicsCompleted: string | null;
    mcqAttempted: number | null;
    mcqCorrect: number | null;
    pyqDone: number | null;
    imageDone: number | null;
    hours: number | null;
    status: DayStatus;
    remarks: string | null;
    blocksDone: number[];
    updatedAt?: string | null;
}

export interface GtResult {
    no: string;
    correct: number | null;
    incorrect: number | null;
    rank: string | null;
    conceptual: number | null;
    knowledgeGap: number | null;
    silly: number | null;
    incorrectGuess: number | null;
    misinterpretation: number | null;
    timeMgmt: number | null;
    weakSubjects: string | null;
    analysisDone: boolean;
    actionPoints: string | null;
}

export type SubjectState = 'Not Started' | 'In Progress' | 'Completed';

export interface SubjectStatus {
    subject: string;
    rev: number;
    status: SubjectState;
    completedOn: string | null;
}

export interface ErrorEntry {
    id: string;
    dateIdentified: string | null;
    source: string | null;
    subject: string | null;
    topic: string | null;
    category: string | null;
    questionRef: string | null;
    correctConcept: string | null;
    reason: string | null;
    priority: string | null;
    revisitedOn: string | null;
    resolved: boolean;
    createdAt?: string | null;
}

export interface Settings {
    marksCorrect: number;
    marksNegative: number;
    questionsPerGt: number;
}

export interface UserData {
    progress: Record<string, DayProgress>;
    gts: Record<string, GtResult>;
    subjects: SubjectStatus[];
    errors: ErrorEntry[];
    settings: Settings;
}

export const GT_MISTAKES: { key: keyof GtResult; label: string }[] = [
    { key: 'conceptual', label: 'Conceptual' },
    { key: 'knowledgeGap', label: 'Knowledge gap' },
    { key: 'silly', label: 'Silly' },
    { key: 'incorrectGuess', label: 'Incorrect guess' },
    { key: 'misinterpretation', label: 'Misread question' },
    { key: 'timeMgmt', label: 'Time management' }
];
