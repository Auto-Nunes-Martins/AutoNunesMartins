import {
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarYears,
  endOfDay,
} from 'date-fns';
import type { Recurrence } from '@anm/types';

/**
 * Shift a date by the given number of recurrence periods. NONE copies the date.
 *
 * date-fns `addMonths` handles month overflow correctly: Jan 31 → Feb 28/29.
 */
export function shiftRecurrence(date: Date, recurrence: Recurrence, periods = 1): Date {
  switch (recurrence) {
    case 'WEEKLY':
      return addWeeks(date, periods);
    case 'MONTHLY':
      return addMonths(date, periods);
    case 'ANNUAL':
      return addYears(date, periods);
    case 'NONE':
      return new Date(date);
  }
}

/** Find the first upcoming cycle using the original due date as the anchor. */
export function periodsUntilNextOccurrence(
  dueDate: Date,
  recurrence: Exclude<Recurrence, 'NONE'>,
  completedAt: Date,
): number {
  const todayEnd = endOfDay(completedAt);
  const elapsedPeriods =
    recurrence === 'WEEKLY'
      ? Math.floor(differenceInCalendarDays(todayEnd, dueDate) / 7)
      : recurrence === 'MONTHLY'
        ? differenceInCalendarMonths(todayEnd, dueDate)
        : differenceInCalendarYears(todayEnd, dueDate);
  const periods = Math.max(1, elapsedPeriods);
  return shiftRecurrence(dueDate, recurrence, periods) > todayEnd ? periods : periods + 1;
}
