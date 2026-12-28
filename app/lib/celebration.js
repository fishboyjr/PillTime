// Which celebration plays after a dose is saved. Pure logic, no drawing.
//
//   Dec 1-25    Santa's sleigh
//   Dec 26-31   New Year's countdown: stops one number closer each day,
//               and never reaches zero (6 on Dec 26, 1 on Dec 31)
//   Jan 1-7     the household's first dose of the year drops the ball to
//               zero; every other dose plays "Happy New Year"
//   otherwise   the dog-head hyperspace
//
// Dates are the day the dose was given, in the household's time zone, so
// both phones agree on when the year starts.
import { partsInTz } from './schedule.js';

export const COUNTDOWN_FROM_DAY = 26;
export const NEW_YEAR_THROUGH_DAY = 7;

function countsForYear(entry, year, tz) {
  return entry.type === 'given' && !entry.undone_at &&
    partsInTz(Date.parse(entry.at), tz).y === year;
}

// state: the shared state just after the dose was saved.
// at: when the dose was given (ISO string).
export function pickCelebration(state, at) {
  const tz = state.timezone;
  const p = partsInTz(Date.parse(at), tz);
  if (p.m === 12 && p.d >= COUNTDOWN_FROM_DAY) {
    return { kind: 'countdown', daysLeft: 32 - p.d, year: p.y + 1 };
  }
  if (p.m === 12) return { kind: 'santa' };
  if (p.m === 1 && p.d <= NEW_YEAR_THROUGH_DAY) {
    // The saved dose is in the log already, so "first" means it is alone.
    // An undone dose does not count: logging it again drops the ball again.
    const doses = (state.log || []).filter((e) => countsForYear(e, p.y, tz));
    return { kind: doses.length <= 1 ? 'balldrop' : 'newyear', year: p.y };
  }
  return { kind: 'hyperspace' };
}
