// ============================================
// Daily Service — food, water, sugar and supply for one person's day
// Used by the Daily page and by chat, so both follow the same rules
// ============================================

import { Injectable } from '@nestjs/common';
import { HealthStatus, Severity, TimelineEventType, VitalType } from '@maate/database';
import { format, getISODay } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

import { PrismaService } from '../../common/database/database.module';
import { TimelineService } from '../timeline/timeline.service';

import { AnalyticsService } from '../health/analytics.service';
import { minutesOf, runsOn, snoozedUntil, timesTaken } from '../reminder/doses';

import { Command, Read, SugarWhen } from './commands';
import { Dose, labAnswer, Lab, Line, whatNow } from './companion';
import type { FoodItem } from './food';
import { REFILL_DAYS, supply } from './supply';

const ACTIVITY: Record<string, number> = { SEDENTARY: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725 };
const TIMES = /Times taken: ([\d:, ]+)/;

/** What an "undo" has to put back */
type Undo =
  | { kind: 'food' | 'water' | 'vital'; ids: string[] }
  | { kind: 'dose'; logId: string; before: { response: any; notes: string | null } | null };

interface Done {
  content: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class DailyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly timeline: TimelineService,
    private readonly records?: AnalyticsService,
  ) {}

  /** Noon of the person's own day. Stored as a date, it stays that day also just after midnight. */
  async noon(userId: string): Promise<Date> {
    return new Date((await this.dayStart(userId)).getTime() + 43_200_000);
  }

  /** Midnight on the person's own clock */
  async dayStart(userId: string): Promise<Date> {
    return (await this.clock(userId)).start;
  }

  private async clock(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true, fullName: true, dateOfBirth: true, gender: true, heightCm: true, weightKg: true },
    });
    const zone = user?.timezone || 'Asia/Kolkata';
    const local = toZonedTime(new Date(), zone);
    const date = format(local, 'yyyy-MM-dd');
    return { user, local, date, start: fromZonedTime(`${date}T00:00:00`, zone) };
  }

  private plan(userId: string) {
    return this.prisma.carePlan.findUnique({ where: { userId } });
  }

  async savePlan(userId: string, data: Record<string, any>) {
    return this.prisma.carePlan.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  }

  async glassMl(userId: string): Promise<number> {
    const w = await this.prisma.waterReminder.findUnique({ where: { userId } });
    return w?.glassSizeMl ?? 250;
  }

  async today(userId: string) {
    const { user, date, start } = await this.clock(userId);
    const since = { gte: start };
    const [plan, food, water, goal, sugar, weight, meds] = await Promise.all([
      this.plan(userId),
      this.prisma.foodLog.findMany({ where: { userId, loggedAt: since }, orderBy: { loggedAt: 'asc' } }),
      this.prisma.waterLog.findMany({ where: { userId, loggedAt: since }, orderBy: { loggedAt: 'asc' } }),
      this.prisma.waterReminder.findUnique({ where: { userId } }),
      this.prisma.vitalSign.findMany({
        where: { userId, type: VitalType.BLOOD_SUGAR },
        orderBy: { measuredAt: 'desc' },
        take: 14,
      }),
      this.prisma.vitalSign.findFirst({
        where: { userId, type: VitalType.WEIGHT },
        orderBy: { measuredAt: 'desc' },
      }),
      this.prisma.medicineReminder.findMany({ where: { userId, isActive: true, deletedAt: null } }),
    ]);

    return {
      date,
      plan: plan ?? {
        tracks: ['food', 'water', 'sugar'],
        activity: 'SEDENTARY',
        dailyKcal: null,
        sugarBeforeMax: null,
        sugarAfterMax: null,
        dietNotes: null,
      },
      food: { items: food, kcal: food.reduce((n, f) => n + f.kcal, 0), ...kcalTarget(plan, user, weight?.value, date) },
      water: {
        ml: water.reduce((n, w) => n + w.ml, 0),
        goalMl: goal?.dailyGoalMl ?? 2000,
        glassMl: goal?.glassSizeMl ?? 250,
        ownGoal: !!goal,
      },
      sugar: sugar.map((s) => ({ id: s.id, value: s.value, status: s.status, when: s.notes, at: s.measuredAt, today: s.measuredAt >= start })),
      supply: meds.map((m) => {
        const s = supply(m, date);
        return {
          id: m.id,
          name: m.medicineName,
          dosage: m.dosage,
          stockUnits: m.stockUnits,
          unitsPerDose: m.unitsPerDose,
          expiresOn: m.expiresOn,
          ...s,
          order: s.expired || (s.daysLeft !== null && s.daysLeft <= REFILL_DAYS),
        };
      }),
    };
  }

  /** Every dose of today, in order */
  async doses(userId: string): Promise<Dose[]> {
    const { local, date, start } = await this.clock(userId);
    const [meds, logs] = await Promise.all([
      this.prisma.medicineReminder.findMany({ where: { userId, isActive: true, deletedAt: null } }),
      this.prisma.reminderLog.findMany({
        where: { userId, reminderType: 'MEDICINE', scheduledAt: { gte: start } },
      }),
    ]);
    return meds
      .filter((m) => runsOn(m, getISODay(local), date))
      .flatMap((m) => {
        const taken = timesTaken(m, logs);
        const snoozed = snoozedUntil(m, logs) > Date.now();
        // A time that had passed when the medicine was added is not a dose anybody missed
        const added = m.createdAt.getTime() - start.getTime();
        return m.timesOfDay
          .filter((t) => taken.includes(t) || added < minutesOf(t) * 60_000)
          .map((time) => ({ name: m.medicineName, time, taken: taken.includes(time), snoozed }));
      })
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  /** What matters right now, from everything we know about this person */
  async now(userId: string): Promise<Line[]> {
    const [{ local }, t, doses, goal, labs] = await Promise.all([
      this.clock(userId),
      this.today(userId),
      this.doses(userId),
      this.prisma.waterReminder.findUnique({ where: { userId } }),
      this.labs(userId),
    ]);
    const clock = local.getHours() * 60 + local.getMinutes();
    const from = minutesOf(goal?.activeStart ?? '07:00');
    const to = minutesOf(goal?.activeEnd ?? '21:00');
    const part = Math.min(1, Math.max(0, (clock - from) / Math.max(1, to - from)));
    return whatNow({
      clock,
      doses,
      hasMedicines: t.supply.length > 0,
      tracks: t.plan.tracks,
      kcal: t.food.kcal,
      target: t.food.target,
      meals: t.food.items.length,
      dietNotes: t.plan.dietNotes,
      water: { ml: t.water.ml, goalMl: t.water.goalMl, dueMl: part * t.water.goalMl },
      sugar: t.sugar.filter((s) => s.today),
      order: t.supply.filter((s) => s.order),
      labs: latest(labs),
    });
  }

  private async labs(userId: string): Promise<Lab[]> {
    return (await this.records?.labReadings(userId, undefined, new Date())) ?? [];
  }

  /** For the AI: the newest value of each test */
  async labsInWords(userId: string): Promise<string[]> {
    return latest(await this.labs(userId))
      .slice(0, 30)
      .map((l) => `${l.name} ${l.value} ${l.unit} (${l.date}${l.isAbnormal ? ', outside the usual range' : ''})`);
  }

  /** One line for the AI, so "what can I have for dinner" knows about lunch. */
  async inWords(userId: string): Promise<string> {
    const [t, doses] = await Promise.all([this.today(userId), this.doses(userId)]);
    const sugar = t.sugar.filter((s) => s.today).map((s) => `${s.value} mg/dL${s.when ? ` (${s.when})` : ''}`);
    return [
      t.food.items.length
        ? `ate ${t.food.items.map((f) => `${f.quantity} ${f.unit} ${f.name}`).join(', ')}, about ${t.food.kcal} kcal`
        : 'no food logged',
      t.food.target ? `daily calories ${t.food.target}` : '',
      `water ${t.water.ml} of ${t.water.goalMl} ml`,
      sugar.length ? `sugar ${sugar.join(', ')}` : 'no sugar reading',
      doses.length
        ? `medicines today: ${doses.map((d) => `${d.name} ${d.time} ${d.taken ? 'taken' : 'not marked as taken'}`).join(', ')}`
        : '',
      t.plan.dietNotes ? `diet notes: ${t.plan.dietNotes}` : 'no diet notes',
    ]
      .filter(Boolean)
      .join('; ');
  }

  async addFood(userId: string, items: FoodItem[]) {
    return this.prisma.$transaction(items.map((i) => this.prisma.foodLog.create({ data: { userId, ...i } })));
  }

  async removeFood(userId: string, id: string) {
    const { count } = await this.prisma.foodLog.deleteMany({ where: { id, userId } });
    return { success: count > 0 };
  }

  async addWater(userId: string, ml: number) {
    return this.prisma.waterLog.create({ data: { userId, ml } });
  }

  async removeLastWater(userId: string) {
    const { start } = await this.clock(userId);
    const last = await this.prisma.waterLog.findFirst({
      where: { userId, loggedAt: { gte: start } },
      orderBy: { loggedAt: 'desc' },
    });
    if (last) await this.prisma.waterLog.deleteMany({ where: { id: last.id, userId } });
    return { success: !!last };
  }

  /** Null when they have had enough for this time of day. */
  async waterNudge(userId: string): Promise<string | null> {
    const [{ local, start }, goal] = await Promise.all([
      this.clock(userId),
      this.prisma.waterReminder.findUnique({ where: { userId } }),
    ]);
    if (!goal) return null;
    const { _sum } = await this.prisma.waterLog.aggregate({
      where: { userId, loggedAt: { gte: start } },
      _sum: { ml: true },
    });
    const had = _sum.ml ?? 0;
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const from = mins(goal.activeStart);
    const part = (local.getHours() * 60 + local.getMinutes() - from) / Math.max(1, mins(goal.activeEnd) - from);
    // The glass this reminder is for is due now
    const due = Math.min(goal.dailyGoalMl, Math.max(0, part) * goal.dailyGoalMl + 1);
    if (had >= due) return null;
    return had
      ? `You have had ${had} of ${goal.dailyGoalMl} ml. Time for a glass.`
      : 'No water written down yet today. Time for a glass.';
  }

  async addSugar(userId: string, value: number, when?: SugarWhen) {
    const plan = await this.plan(userId);
    const max =
      (when === 'BEFORE_FOOD' ? plan?.sugarBeforeMax : when === 'AFTER_FOOD' ? plan?.sugarAfterMax : null) ?? 180;
    const status: HealthStatus =
      value < 54 || value >= 300 ? 'CRITICAL' : value < 70 ? 'LOW' : value > max ? 'HIGH' : 'NORMAL';
    const words = when === 'BEFORE_FOOD' ? 'Before food' : when === 'AFTER_FOOD' ? 'After food' : null;
    const saved = await this.addVital(userId, VitalType.BLOOD_SUGAR, value, 'mg/dL', status, words);
    return { ...saved, advice: sugarAdvice(value, status) };
  }

  private async addVital(
    userId: string,
    type: VitalType,
    value: number,
    unit: string,
    status: HealthStatus,
    notes?: string | null,
    valueSecondary?: number,
  ) {
    const vital = await this.prisma.vitalSign.create({
      data: { userId, type, value, valueSecondary, unit, status, notes, source: 'MANUAL', measuredAt: new Date() },
    });
    await this.timeline.recordEvent({
      userId,
      type: TimelineEventType.VITAL_RECORDED,
      title: `${type.replace(/_/g, ' ')}: ${value}${valueSecondary ? `/${valueSecondary}` : ''} ${unit}`,
      description: notes || 'Recorded by hand',
      severity: status === 'CRITICAL' ? Severity.CRITICAL : status === 'NORMAL' ? Severity.MILD : Severity.MODERATE,
      refResourceType: 'VitalSign',
      refResourceId: vital.id,
      occurredAt: vital.measuredAt,
      metadata: { vitalType: type, value, valueSecondary, unit, status },
    });
    return vital;
  }

  // ─── Chat ───────────────────────────────────

  /** Do what the message asks. Null means it was not for us after all. */
  async carryOut(userId: string, read: Read, sessionId?: string): Promise<Done | null> {
    const said: string[] = [];
    const undo: Undo[] = [];
    const links: { title: string; url: string }[] = [];

    for (const c of read.commands) {
      const done = await this.one(userId, c, sessionId);
      if (!done) return null;
      said.push(done.say);
      if (done.undo) undo.push(done.undo);
      if (done.links) links.push(...done.links);
    }
    if (read.left.length)
      said.push(
        `I did not save “${read.left.join('”, “')}”. If it was food, tell me the calories too, like “${read.left[0]} 300 calories”.`,
      );
    const member = undo.length
      ? await this.prisma.familyMember.findUnique({ where: { id: userId }, select: { fullName: true } })
      : null;
    return {
      content: (member ? `For ${member.fullName}. ` : '') + said.join('\n'),
      metadata: { ...(undo.length && { undo }), ...(links.length && { links }) },
    };
  }

  private async one(
    userId: string,
    c: Command,
    sessionId?: string,
  ): Promise<{ say: string; undo?: Undo; links?: { title: string; url: string }[] } | null> {
    switch (c.kind) {
      case 'sugar': {
        if (c.value < 20 || c.value > 700) return { say: `Sugar ${c.value} does not look right, so I did not save it.` };
        const s = await this.addSugar(userId, c.value, c.when);
        const when = s.notes ? `, ${s.notes.toLowerCase()}` : '';
        return { say: `Saved: sugar ${c.value} mg/dL${when}.${s.advice ? ` ${s.advice}` : ''}`, undo: { kind: 'vital', ids: [s.id] } };
      }
      case 'pressure': {
        if (c.high < 60 || c.high > 280 || c.low < 30 || c.low > 180 || c.low >= c.high)
          return { say: `Blood pressure ${c.high}/${c.low} does not look right, so I did not save it.` };
        const urgent = c.high >= 180 || c.low >= 120;
        const status = urgent ? 'CRITICAL' : c.high >= 140 || c.low >= 90 ? 'HIGH' : c.high < 90 || c.low < 60 ? 'LOW' : 'NORMAL';
        const v = await this.addVital(userId, VitalType.BLOOD_PRESSURE, c.high, 'mmHg', status, null, c.low);
        return {
          say:
            `Saved: blood pressure ${c.high}/${c.low}.` +
            (urgent
              ? ' That is very high. Sit quietly for five minutes and measure again. If it stays this high, call your doctor now. With chest pain, breathlessness, weakness or trouble speaking, call 112.'
              : ''),
          undo: { kind: 'vital', ids: [v.id] },
        };
      }
      case 'weight': {
        if (c.kg < 20 || c.kg > 300) return { say: `Weight ${c.kg} kg does not look right, so I did not save it.` };
        const v = await this.addVital(userId, VitalType.WEIGHT, c.kg, 'kg', 'NORMAL');
        return { say: `Saved: weight ${c.kg} kg.`, undo: { kind: 'vital', ids: [v.id] } };
      }
      case 'water': {
        if (c.ml < 20 || c.ml > 3000) return { say: `${c.ml} ml of water does not look right, so I did not save it.` };
        const w = await this.addWater(userId, c.ml);
        const { water } = await this.today(userId);
        return { say: `Saved: ${c.ml} ml of water. ${water.ml} of ${water.goalMl} ml today.`, undo: { kind: 'water', ids: [w.id] } };
      }
      case 'food': {
        const saved = await this.addFood(userId, c.items);
        const { food, plan } = await this.today(userId);
        const list = c.items.map((i) => `${i.quantity} ${i.unit} ${i.name}, ${i.estimated ? 'about ' : ''}${i.kcal} kcal`);
        return {
          say: `Saved: ${list.join('; ')}. ${food.kcal}${food.target ? ` of ${food.target}` : ''} kcal today.${plan.dietNotes ? `\nYour diet plan says: ${plan.dietNotes.slice(0, 200)}` : ''}`,
          undo: { kind: 'food', ids: saved.map((f) => f.id) },
        };
      }
      case 'took':
        return this.took(userId, c.text);
      case 'order':
        return this.order(userId, c.text);
      case 'today': {
        const [t, doses] = await Promise.all([this.today(userId), this.doses(userId)]);
        const sugar = t.sugar.filter((s) => s.today);
        const open = doses.filter((d) => !d.taken);
        return {
          say: [
            ...(doses.length
              ? [
                  `Medicines: ${doses.length - open.length} of ${doses.length} taken.${open.length ? ` Open: ${open.map((d) => `${d.name} ${d.time}`).join(', ')}.` : ''}`,
                ]
              : []),
            `Food: about ${t.food.kcal}${t.food.target ? ` of ${t.food.target}` : ''} kcal.`,
            `Water: ${t.water.ml} of ${t.water.goalMl} ml.`,
            sugar.length
              ? `Sugar: ${sugar.map((s) => `${s.value}${s.when ? ` ${s.when.toLowerCase()}` : ''}`).join(', ')} mg/dL.`
              : 'Sugar: nothing written down today.',
          ].join('\n'),
        };
      }
      case 'next': {
        const lines = await this.now(userId);
        return { say: lines.length ? lines.map((l) => l.text).join('\n') : 'Everything is done for now.' };
      }
      case 'medicines': {
        const [doses, { supply: meds }] = await Promise.all([this.doses(userId), this.today(userId)]);
        if (!meds.length) return { say: 'There are no medicines in your list yet. Add them under The week, or add a prescription.' };
        const today = new Set(doses.map((d) => d.name));
        return {
          say: [
            ...doses.map((d) => `${d.time} ${d.name}: ${d.taken ? 'taken' : 'open'}.`),
            ...meds.filter((m) => !today.has(m.name)).map((m) => `${m.name}: nothing due today.`),
          ].join('\n'),
        };
      }
      case 'plan': {
        const { plan, food } = await this.today(userId);
        if (!plan.dietNotes && !food.target)
          return { say: 'There is no diet plan yet. Add what your doctor or dietitian told you.', links: [{ title: 'Add the plan', url: '/daily' }] };
        return {
          say: [
            plan.dietNotes && `Your diet plan: ${plan.dietNotes}`,
            food.target && `Calories: ${food.target} a day${food.source === 'ESTIMATE' ? ', worked out from your age, height and weight' : ''}. ${food.kcal} so far today.`,
          ]
            .filter(Boolean)
            .join('\n'),
        };
      }
      case 'camera':
        return {
          say: 'Show me the strip. I read it and compare it with your list.',
          links: [{ title: 'Start the camera', url: '/check' }],
        };
      case 'lab': {
        const say = labAnswer(c.name, await this.labs(userId));
        return say ? { say, links: [{ title: 'See the papers', url: '/records' }] } : null;
      }
      case 'not_today':
        return { say: 'I can only write things down for today, so I did not save that.' };
      case 'undo':
        return this.undo(userId, sessionId);
    }
  }

  private async took(userId: string, text: string) {
    const { local, date, start } = await this.clock(userId);
    const meds = await this.prisma.medicineReminder.findMany({ where: { userId, isActive: true, deletedAt: null } });
    const word = (name: string) => name.toLowerCase().replace(/^(tab|cap|syp|inj)\.?\s+/, '').split(/[\s\d]/)[0]!;
    const named = meds.filter((m) => word(m.medicineName).length > 3 && new RegExp(`\\b${word(m.medicineName).replace(/\W/g, '')}\\b`).test(text));
    if (!named.length) {
      if (!/\b(medicines?|tablets?|pills?|dawa|dawai|dose)\b/.test(text)) return null;
      return {
        say: meds.length
          ? `Which one? You have ${meds.map((m) => m.medicineName).join(', ')}. Nothing is marked yet.`
          : 'There are no medicines in your list yet. Add them under The week, then I can mark them.',
      };
    }
    if (named.length > 1) return { say: `Tell me one at a time, please: ${named.map((m) => m.medicineName).join(', ')}. Nothing is marked yet.` };

    const med = named[0]!;
    const log = await this.prisma.reminderLog.findFirst({
      where: { userId, reminderId: med.id, scheduledAt: { gte: start } },
      orderBy: { scheduledAt: 'desc' },
    });
    const times = [...med.timesOfDay].sort();
    const noted = log?.notes?.match(TIMES)?.[1]?.split(',').map((t) => t.trim());
    const already = log?.response === 'TAKEN' ? (noted ?? times) : [];
    const now = format(local, 'HH:mm');
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    // The dose closest to now that is not ticked off yet
    const time = times
      .filter((t) => !already.includes(t))
      .sort((a, b) => Math.abs(mins(a) - mins(now)) - Math.abs(mins(b) - mins(now)))[0];
    if (times.length && !time)
      return { say: `${med.medicineName} is already marked as taken for today. If you took it twice by mistake, call your doctor or pharmacist.` };

    const all = times.filter((t) => already.includes(t) || t === time);
    const data = {
      response: 'TAKEN' as const,
      respondedAt: new Date(),
      notes: times.length > 1 ? `Times taken: ${all.join(', ')}` : null,
    };
    const saved = log
      ? await this.prisma.reminderLog.update({ where: { id: log.id }, data })
      : await this.prisma.reminderLog.create({
          data: { userId, reminderId: med.id, reminderType: 'MEDICINE', scheduledAt: new Date(), deliveredAt: new Date(), ...data },
        });
    await this.timeline.recordEvent({
      userId,
      type: TimelineEventType.MEDICATION_STARTED,
      title: `Dose Taken: ${med.medicineName}`,
      description: `Told in chat, ${date} ${now}`,
      severity: Severity.MILD,
      refResourceType: 'ReminderLog',
      refResourceId: saved.id,
      occurredAt: new Date(),
      metadata: { reminderId: med.id, medicineName: med.medicineName, response: 'TAKEN' },
    });
    return {
      say: `Marked: ${med.medicineName}${time ? `, the ${time} dose` : ''}, taken.`,
      undo: { kind: 'dose' as const, logId: saved.id, before: log ? { response: log.response, notes: log.notes } : null },
    };
  }

  private async order(userId: string, text: string) {
    const { supply: meds } = await this.today(userId);
    const named = meds.filter((m) => m.name.toLowerCase().split(/[\s\d]/).some((w) => w.length > 3 && text.includes(w)));
    const list = named.length ? named : meds.filter((m) => m.order);
    if (!list.length)
      return {
        say: meds.length
          ? `Which one? You have ${meds.map((m) => m.name).join(', ')}.`
          : 'There are no medicines in your list yet. Add them under The week first.',
      };
    return {
      say: `${list.map((m) => m.name).join(', ')}: open a pharmacy below. You place the order there, and they may ask for the prescription.`,
      links: list.flatMap((m) => pharmacies(m.name).map((p) => ({ title: list.length > 1 ? `${m.name}, ${p.title}` : p.title, url: p.url }))),
    };
  }

  private async undo(userId: string, sessionId?: string) {
    const last = sessionId
      ? await this.prisma.chatMessage.findFirst({
          where: { sessionId, role: 'ASSISTANT', session: { userId }, metadata: { path: ['undo', '0', 'kind'], not: 'null' } },
          orderBy: { createdAt: 'desc' },
        })
      : null;
    const meta = last?.metadata as { undo?: Undo[] } | null;
    if (!last || !meta?.undo?.length) return { say: 'There is nothing to take back in this conversation.' };

    for (const u of meta.undo) {
      if (u.kind === 'dose') {
        if (u.before) await this.prisma.reminderLog.updateMany({ where: { id: u.logId, userId }, data: u.before });
        else await this.prisma.reminderLog.deleteMany({ where: { id: u.logId, userId } });
        await this.prisma.timelineEvent.deleteMany({ where: { userId, refResourceId: u.logId, description: { startsWith: 'Told in chat' } } });
        continue;
      }
      const where = { userId, id: { in: u.ids } };
      if (u.kind === 'food') await this.prisma.foodLog.deleteMany({ where });
      else if (u.kind === 'water') await this.prisma.waterLog.deleteMany({ where });
      else {
        await this.prisma.vitalSign.deleteMany({ where });
        await this.prisma.timelineEvent.deleteMany({ where: { userId, refResourceId: { in: u.ids } } });
      }
    }
    const { undo: _done, ...rest } = meta;
    await this.prisma.chatMessage.update({ where: { id: last.id }, data: { metadata: { ...rest, undone: true } } });
    return { say: 'Taken back. It is no longer saved.' };
  }
}

/** Oldest first in, so the last one of a name is the newest */
const latest = (labs: Lab[]) => [...new Map(labs.map((l) => [l.name.toLowerCase(), l])).values()];

export function pharmacies(name: string) {
  const q = encodeURIComponent(name);
  return [
    { title: 'Tata 1mg', url: `https://www.1mg.com/search/all?name=${q}` },
    { title: 'PharmEasy', url: `https://pharmeasy.in/search/all?name=${q}` },
    { title: 'Apollo Pharmacy', url: `https://www.apollopharmacy.in/search-medicines/${q}` },
  ];
}

/** The doctor's number, or the Mifflin-St Jeor estimate for staying at the same weight. */
export function kcalTarget(
  plan: { dailyKcal: number | null; activity: string } | null,
  user: { dateOfBirth: Date | null; gender: string | null; heightCm: number | null; weightKg: number | null } | null,
  latestWeight: number | undefined,
  today: string,
): { target: number | null; source: 'OWN' | 'ESTIMATE' | null; missing: string[] } {
  if (plan?.dailyKcal) return { target: plan.dailyKcal, source: 'OWN', missing: [] };
  const kg = latestWeight ?? user?.weightKg;
  const missing = [
    !user?.dateOfBirth && 'date of birth',
    user?.gender !== 'MALE' && user?.gender !== 'FEMALE' && 'gender',
    !user?.heightCm && 'height',
    !kg && 'weight',
  ].filter((m): m is string => !!m);
  if (missing.length) return { target: null, source: null, missing };
  const age = Math.floor((Date.parse(today) - user!.dateOfBirth!.getTime()) / 31_557_600_000);
  // The formula was made for adults
  if (age < 18) return { target: null, source: null, missing: [] };
  const rest = 10 * kg! + 6.25 * user!.heightCm! - 5 * age + (user!.gender === 'MALE' ? 5 : -161);
  return {
    target: Math.round((rest * (ACTIVITY[plan?.activity ?? 'SEDENTARY'] ?? 1.2)) / 50) * 50,
    source: 'ESTIMATE',
    missing: [],
  };
}

function sugarAdvice(value: number, status: string): string | null {
  if (value < 70)
    return `${value < 54 ? 'That is dangerously low.' : 'That is low.'} Take something sweet now, such as three teaspoons of sugar in water or half a glass of juice. Measure again after 15 minutes, and repeat if it is still under 70. If the person is confused, cannot swallow or faints, give nothing by mouth and call 112.`;
  if (value >= 300)
    return 'That is very high. Call your doctor today. With vomiting, fast breathing, confusion or drowsiness, call 112.';
  return status === 'HIGH' ? 'That is above the limit. If it keeps happening, tell your doctor.' : null;
}
