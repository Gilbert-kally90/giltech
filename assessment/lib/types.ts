// Shapes of the Firestore documents the learner app reads.

export interface ItemOption { id: string; text: string }

export interface ItemPart {
  partNo: number;
  prompt: string | null;
  interaction: 'single_choice' | 'drag_to_target';
  options: ItemOption[];
  points: number;
}

export interface Item {
  itemCode: string;
  test: string;
  version: number;
  instruction: string | null;
  stem: string;
  stimulus: { description: string; mediaPath: string; altText: string } | null;
  parts: ItemPart[];
  maxScore: number;
  asksReasoning?: boolean;   // Gilly Tech reasoning box; none of the seed items use it yet
}

export interface Test { code: string; name: string; itemCodes: string[]; maxScore: number; questionnaireId?: string | null }

export interface Assignment {
  classId: string;
  teacherUid: string;
  testCode: string;
  title?: string;
  opensAt?: string;           // ISO date-time
  closesAt?: string;
  timeLimitMin?: number | null;
}

export interface QOption { label: string; edia_value: string | null }
export interface Question {
  code: string;
  text: string;
  type: 'single_choice' | 'number' | 'grid_single_choice';
  options?: QOption[];
  rows?: string[];
}
export interface Questionnaire { intro?: string; transition?: string; questions: Question[] }

// What is saved per item in attempts/{id}/itemLogs/{itemCode}
export interface SavedLog {
  answers: (string | null)[];
  reasoningText: string | null;
  events: { t: number; type: string; part?: number; value?: string | null; prev?: string | null; extra?: string }[];
  answeredAt: number;
  itemVersion: number;
}
