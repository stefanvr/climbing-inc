// The types of the plan record (data/maintained/plan.json). Domain module: no DOM.
export interface Goal { id: string; text: string }
export interface QuarterGoals { id: string; quarter: string; goals: Goal[] }
export interface Rule { id: string; text: string }
export interface Strategy {
  theme: string;
  year_plan: { year: number; year_goal: string; quarter_goals: QuarterGoals[] };
  how_it_works: Rule[];
}
export interface TestValue { id: string; kind: "ladder" | "own"; side_quest?: string; unit?: string; per_side?: string }
export interface Habit { id: string; exercise: string }
export interface ProgramSideQuest { id: string; side_quest: string; habits: Habit[]; set?: string }
export interface WarmupRoutine { id: string; title: string; items: { id: string; exercise: string }[] }
export interface Program { test_values: TestValue[]; side_quests: ProgramSideQuest[]; warmup_routines: WarmupRoutine[] }
export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";
export type ActivityKind = "climbing" | "fitness" | "test";
export interface Session { focus?: string }
export interface RhythmWeek { id: string; week: string; sessions: Partial<Record<Weekday, Session>> }
export interface Rhythm { id: string; activity_type: "climbing" | "fitness"; from: string; weeks: RhythmWeek[] }
export interface ScheduleSideQuest { id: string; side_quest: string; micro_exercise_days: Weekday[] }
export interface Cycle { test_every_weeks: number; test_day: Weekday; test_replaces: string; review: string }
export interface Schedule {
  weekly_routine: Record<Weekday, ActivityKind | null>;
  rhythms: Rhythm[];
  side_quests: ScheduleSideQuest[];
  cycle: Cycle;
}
export interface Dose { reps?: number; target?: number; edge_mm?: number; kg?: number }
export interface Activation { id: string; date: string; change: "start" | "dose" | "stop"; side_quest: string; habit?: string; exercise?: string; dose?: Dose }
export interface PlanningEntry { id: string; kind: "note"; from: string; until?: string; text: string }
export interface TestEntry { id: string; kind: "test" | "skip"; from: string; text?: string }
export interface WarmupDose { date: string; item: string; dose: Dose }
export interface DrillEntry { id: string; kind: "drills"; week: string; items?: { id: string }[]; text?: string }
export interface Planning { activations: Activation[]; entries: (PlanningEntry | TestEntry | DrillEntry)[]; warmup_doses?: WarmupDose[] }
export type Stage = "learning" | "refining" | "validating" | "familiar" | "not-a-priority";
export interface Evaluation { id: string; date: string; skill: string; stage: Stage; reason?: string }
export interface Progression { evaluations: Evaluation[] }
export interface Plan { strategy: Strategy; program?: Program; schedule?: Schedule; planning?: Planning; progression?: Progression }
