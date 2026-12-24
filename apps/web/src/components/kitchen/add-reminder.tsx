// ============================================
// Maate Web — Add a reminder
// A medicine, a meal, or water
// ============================================

'use client';

import { Choices } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Field, Select } from '@/components/ui/field';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { BOXES, boxOf } from '@/lib/boxes';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';

const FREQUENCY = ['ONCE_DAILY', 'ONCE_DAILY', 'TWICE_DAILY', 'THRICE_DAILY', 'FOUR_TIMES'];
const NEXT = ['08:00', '14:00', '20:00', '22:00'];

export function AddReminder({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [kind, setKind] = useState<'medication' | 'water' | 'meal'>('medication');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [med, setMed] = useState({ name: '', dosage: '', meal: 'ANY', note: '' });
  const [times, setTimes] = useState(['08:00']);
  const [meal, setMeal] = useState({ type: 'BREAKFAST', time: '08:30', notes: '' });
  const [water, setWater] = useState({
    goal: '2000',
    every: '90',
    start: '07:00',
    end: '21:00',
    glass: '250',
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'medication' && !med.name.trim()) {
      setError('Name is required');
      return;
    }
    try {
      setSaving(true);
      if (kind === 'medication') {
        const timesOfDay = [...new Set(times.filter(Boolean))].sort();
        await apiClient.post('/reminders', {
          medicineName: med.name,
          dosage: med.dosage,
          frequency: FREQUENCY[timesOfDay.length] ?? 'CUSTOM',
          timesOfDay,
          mealRelation: med.meal,
          instructions: med.note,
        });
      } else if (kind === 'meal') {
        await apiClient.post('/reminders/meal', {
          mealType: meal.type,
          scheduledTime: meal.time,
          dietaryNotes: meal.notes,
        });
      } else {
        await apiClient.post('/reminders/water', {
          dailyGoalMl: parseInt(water.goal),
          intervalMinutes: parseInt(water.every),
          activeStart: water.start,
          activeEnd: water.end,
          glassSizeMl: parseInt(water.glass),
          isActive: true,
        });
      }
      toast({ title: 'Saved', description: 'Reminder created.' });
      onOpenChange(false);
      onSaved();
      setMed({ name: '', dosage: '', meal: 'ANY', note: '' });
      setTimes(['08:00']);
      setMeal((m) => ({ ...m, notes: '' }));
      setError('');
    } catch (err: any) {
      const m = err.response?.data?.message;
      toast({
        title: 'Create reminder failed',
        description: (Array.isArray(m) ? m[0] : m) || err.message,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const boxes = [...new Set(times.filter(Boolean).map((t) => BOXES[boxOf(t)]!.name))];

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>What should Maate remember?</DrawerTitle>
          <DrawerDescription>A medicine, water, or a meal.</DrawerDescription>
        </DrawerHeader>
        <form onSubmit={save}>
          <div className="space-y-5 px-7 pt-4">
            <Choices
              label="Kind of reminder"
              options={[
                { id: 'medication', label: 'Medication' },
                { id: 'water', label: 'Water Goal' },
                { id: 'meal', label: 'Meal Time' },
              ]}
              value={kind}
              onChange={setKind}
            />

            {kind === 'medication' && (
              <>
                <Field
                  label="Medicine Name"
                  value={med.name}
                  error={error}
                  onChange={(e) => {
                    setMed({ ...med, name: e.target.value });
                    setError('');
                  }}
                  placeholder="e.g. Metformin 500mg"
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    label="Dosage"
                    value={med.dosage}
                    onChange={(e) => setMed({ ...med, dosage: e.target.value })}
                    placeholder="e.g. 1 tablet"
                  />
                  <Select
                    label="Meal Relation"
                    value={med.meal}
                    onChange={(e) => setMed({ ...med, meal: e.target.value })}
                  >
                    <option value="ANY">Any Time</option>
                    <option value="BEFORE_MEAL">Before Meal</option>
                    <option value="AFTER_MEAL">After Meal</option>
                    <option value="WITH_MEAL">With Meal</option>
                    <option value="EMPTY_STOMACH">Empty Stomach</option>
                  </Select>
                </div>
                <fieldset>
                  <legend className="label">Scheduled Time</legend>
                  <div className="flex flex-wrap gap-2">
                    {times.map((t, i) => (
                      <span key={i} className="flex items-center">
                        <input
                          type="time"
                          className="field !w-[170px]"
                          aria-label={`Time ${i + 1}`}
                          value={t}
                          required
                          onChange={(e) =>
                            setTimes(times.map((x, j) => (j === i ? e.target.value : x)))
                          }
                        />
                        {times.length > 1 && (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Remove ${t}`}
                            onClick={() => setTimes(times.filter((_, j) => j !== i))}
                          >
                            <X size={18} />
                          </button>
                        )}
                      </span>
                    ))}
                    {times.length < 4 && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setTimes([...times, NEXT.find((t) => !times.includes(t)) ?? '12:00'])
                        }
                      >
                        <Plus size={18} aria-hidden="true" />
                        Another time
                      </Button>
                    )}
                  </div>
                  {boxes.length > 0 && (
                    <p className="small mt-2">
                      Goes into {boxes.length === 1 ? 'the box' : 'the boxes'}{' '}
                      {boxes.join(' and ').toLowerCase()}.
                    </p>
                  )}
                </fieldset>
                <Field
                  label="Special Instructions"
                  value={med.note}
                  onChange={(e) => setMed({ ...med, note: e.target.value })}
                  placeholder="e.g. Take with water"
                />
              </>
            )}

            {kind === 'meal' && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Select
                    label="Meal Type"
                    value={meal.type}
                    onChange={(e) => setMeal({ ...meal, type: e.target.value })}
                  >
                    <option value="BREAKFAST">Breakfast</option>
                    <option value="LUNCH">Lunch</option>
                    <option value="SNACK">Snack</option>
                    <option value="DINNER">Dinner</option>
                  </Select>
                  <Field
                    label="Scheduled Time"
                    type="time"
                    required
                    value={meal.time}
                    onChange={(e) => setMeal({ ...meal, time: e.target.value })}
                  />
                </div>
                <Field
                  label="Dietary Notes"
                  value={meal.notes}
                  onChange={(e) => setMeal({ ...meal, notes: e.target.value })}
                  placeholder="e.g. Low sodium, high protein"
                />
              </>
            )}

            {kind === 'water' && (
              <div className="grid gap-5 sm:grid-cols-2">
                {(
                  [
                    ['goal', 'Daily Goal (ml)', 'number'],
                    ['every', 'Interval (minutes)', 'number'],
                    ['start', 'Start Time', 'time'],
                    ['end', 'End Time', 'time'],
                    ['glass', 'Glass Size (ml)', 'number'],
                  ] as const
                ).map(([key, label, type]) => (
                  <Field
                    key={key}
                    label={label}
                    type={type}
                    required
                    value={water[key]}
                    onChange={(e) => setWater({ ...water, [key]: e.target.value })}
                  />
                ))}
              </div>
            )}
          </div>
          <DrawerFooter className="mt-3">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Reminder'}
            </Button>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
