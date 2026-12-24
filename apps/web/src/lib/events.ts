// ============================================
// Maate Web — Events of the health story
// ============================================

export interface StoryEvent {
  id: string;
  eventType: string;
  title: string;
  description?: string | null;
  metadata?: any;
  severity?: 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL' | null;
  occurredAt: string;
  isPinned: boolean;
  refResourceType?: string | null;
  refResourceId?: string | null;
  document?: {
    id: string;
    title?: string | null;
    documentType?: string;
    fileUrl?: string | null;
  } | null;
}

export type Group = 'report' | 'medication' | 'diagnosis' | 'visit' | 'surgery' | 'reminder';

const TYPES: Record<string, [label: string, group: Group]> = {
  DOCUMENT_UPLOADED: ['Document', 'report'],
  LAB_RESULT: ['Lab Report', 'report'],
  AI_INSIGHT: ['AI insight', 'report'],
  VITAL_RECORDED: ['Vital Sign', 'report'],
  PRESCRIPTION_ADDED: ['Prescription', 'medication'],
  MEDICATION_STARTED: ['Medication', 'medication'],
  MEDICATION_STOPPED: ['Med Skipped', 'medication'],
  SYMPTOM_REPORTED: ['Symptom', 'diagnosis'],
  CONDITION_DIAGNOSED: ['Diagnosis', 'diagnosis'],
  CONDITION_RESOLVED: ['Resolved', 'diagnosis'],
  APPOINTMENT: ['Appointment', 'visit'],
  DOCTOR_VISIT: ['Doctor Note', 'visit'],
  HOSPITALIZATION: ['Hospital', 'visit'],
  VACCINATION: ['Vaccination', 'visit'],
  SURGERY: ['Surgery', 'surgery'],
  MILESTONE: ['Routine', 'reminder'],
};

export const eventLabel = (type: string) => TYPES[type]?.[0] ?? 'Routine';
export const eventGroup = (type: string): Group => TYPES[type]?.[1] ?? 'reminder';

export function eventMeta(e: StoryEvent): Record<string, any> {
  if (typeof e.metadata !== 'string') return e.metadata ?? {};
  try {
    return JSON.parse(e.metadata) ?? {};
  } catch {
    return {};
  }
}

/** Who or what an event came from, when the record says so. */
export function eventSource(e: StoryEvent): string {
  const m = eventMeta(e);
  return m.providerName || m.doctorName || m.labName || m.dosage || '';
}

export function eventReading(e: StoryEvent): string {
  const m = eventMeta(e);
  if (m.value === undefined || m.value === null) return '';
  return `${m.value}${m.valueSecondary ? `/${m.valueSecondary}` : ''} ${m.unit || ''}`.trim();
}

export function matches(e: StoryEvent, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [e.title, e.description, eventSource(e), eventLabel(e.eventType), e.document?.title].some(
    (t) => t?.toLowerCase().includes(q),
  );
}

export function byYear(events: StoryEvent[]): [year: string, events: StoryEvent[]][] {
  const years = new Map<string, StoryEvent[]>();
  for (const e of events) {
    const y = String(new Date(e.occurredAt).getFullYear());
    years.set(y, [...(years.get(y) ?? []), e]);
  }
  return [...years].sort((a, b) => Number(b[0]) - Number(a[0]));
}
