/** The fixed week list: the same tasks every week, in two versions. */
export type WeekVersion = 'normaal' | 'vakantie';
export const WEEK_VERSION_LABEL: Record<WeekVersion, string> = { normaal: 'Gewone week', vakantie: 'Vakantieweek' };
export const WEEKDAYS = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'] as const;

export interface WeekTask {
  id: string;
  title: string;
  group: string;
  note?: string;
  /** 1 = Monday to 7 = Sunday; 0 = every working day. Not used when `date` is set. */
  day: number;
  /** Only on this date, instead of every week. */
  date?: string;
  versions: WeekVersion[];
  order: number;
}

export type WeekTaskState = 'open' | 'done' | 'moved' | 'skipped';

export interface WeekDay {
  date: string;
  /** 1 = Monday to 7 = Sunday. */
  weekday: number;
  version: WeekVersion;
  tasks: (WeekTask & { state: WeekTaskState; from?: string })[];
  /** You answered the question at the end of this day. */
  reviewed: boolean;
}

export interface PlanningSettings {
  /** Time of the question at the end of the day, HH:MM. */
  askAt: string;
  /** Holiday version up to and including this date; after that the normal week returns by itself. */
  holidayUntil?: string;
}

export interface Planning {
  today: string;
  settings: PlanningSettings;
  days: WeekDay[];
  /** The day that still has to be answered: today after `askAt`, or the last day you missed. */
  ask?: WeekDay;
}
