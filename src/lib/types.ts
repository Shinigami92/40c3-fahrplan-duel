export interface Person {
  id?: string;
  name: string;
  bio?: string;
  avatar?: string | null;
}

export interface Talk {
  id: string;
  /** stable number for share codes (public/data/ids.json) */
  n: number;
  url: string;
  title: string;
  speakers: string;
  track: string;
  trackId: string;
  color: string;
  room: string;
  day: number;
  /** ISO time with Hamburg offset, e.g. 2026-12-27T11:35:00+01:00 */
  start: string;
  end: string;
  duration: number;
  language: string;
  abstract: string;
  description: string;
  people?: Person[];
  recorded?: boolean | null;
  hubOnly?: boolean;
}

export interface Tag {
  topics: string[];
  /** -2 strongly critical … 2 enthusiastic, null = not about AI */
  ai: number | null;
  /** 1 accessible, 2 mixed, 3 deep technical */
  level: number;
}

export interface Day {
  n: number;
  /** ISO start of the day's first event */
  date: string;
}

export interface Catalog {
  events: Talk[];
  byId: Record<string, Talk>;
  tag: Record<string, Tag>;
  days: Day[];
  langs: string[];
  rooms: string[];
  mainRooms: string[];
  fetched: string;
  /** old talk id -> current id (public/data/aliases.json), for decisions, codes and backups made before an id changed */
  alias: Record<string, string>;
  /** old talk number -> current id, for share codes made before an id changed */
  aliasN: Map<number, string>;
}

/**
 * Every choice is stored as a decision and replayed in order, so undo is just "drop the last one".
 * - {a,b,w}: duel between a and b, w = winner id or null for neither
 * - {maybe:[a,b]}: decide later
 * - {out}: not for me (drop: removed from the plan)
 * - {back}: bring back
 */
export type Decision =
  | { a: string; b: string; w: string | null }
  | { maybe: [string, string] }
  | { out: string; drop?: boolean }
  | { back: string };

export interface Settings {
  /** default talks per day */
  max: number;
  /** per-day override of max */
  dayMax: Record<number, number>;
  /** break between talks in minutes */
  buf: number;
  /** skip talks below this match % */
  min: number;
  langs: string[] | null;
  days: number[] | null;
  /** null = all Fahrplan rooms; hub-only stages are opt-in */
  rooms: string[] | null;
  /** preference sliders, -2 … 2 */
  p: Record<string, number>;
}

export interface PlanState {
  dec: Decision[];
  /** talks added to the plan by hand; always planned while in the running */
  pin: string[];
  /** "on the fly": options for spontaneous visits, outside the plan and its limits */
  opt: string[];
  set: Settings;
}

export interface Friend {
  id: string;
  /** the sharer's own device id (from their code), so a later code updates them even after a rename */
  pid?: string;
  name: string;
  state: PlanState;
  added: string;
}
