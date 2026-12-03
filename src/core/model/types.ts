/** Core data model for MeetingLedger. Framework-agnostic, no UI imports. */

export type TranscriptFormat = 'txt' | 'vtt' | 'srt';

export interface Meeting {
  id: string;
  title: string;
  date: string; // ISO date
  sourceFile?: string;
  format?: TranscriptFormat;
  tags: string[];
  createdAt: string; // ISO datetime
}

export interface Utterance {
  id: string;
  meetingId: string;
  speaker: string;
  startMs: number; // milliseconds from meeting start
  endMs?: number;
  text: string;
  index: number; // order within meeting
}

export type DecisionType = 'decision' | 'action' | 'question' | 'note';

export interface Provenance {
  utteranceId: string;
  speaker: string;
  startMs: number;
  quote: string; // source quote
}

export interface Decision {
  id: string;
  meetingId: string;
  type: DecisionType;
  text: string;
  status: 'proposed' | 'confirmed' | 'superseded';
  provenance: Provenance;
  tags: string[];
  createdAt: string;
}

export interface ActionItem {
  id: string;
  meetingId: string;
  text: string;
  assignee?: string;
  dueDate?: string; // ISO date
  status: 'open' | 'in_progress' | 'done' | 'cancelled';
  provenance: Provenance;
  taskId?: string; // link to Task
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: 'open' | 'in_progress' | 'done' | 'cancelled';
  assignee?: string;
  dueDate?: string;
  tags: string[];
  sourceActionId?: string; // link back to ActionItem
  createdAt: string;
  updatedAt: string;
}

export interface Ledger {
  meeting: Meeting;
  utterances: Utterance[];
  decisions: Decision[];
  actionItems: ActionItem[];
  tasks: Task[];
}
