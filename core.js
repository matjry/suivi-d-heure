export const DEFAULT_SETTINGS = Object.freeze({
  dailyMinutes: 480,
  weeklyMinutes: 2340
});

export function parseTime(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function shiftTime(value, difference) {
  const minutes = parseTime(value);
  if (minutes === null) {
    return null;
  }
  const shifted = minutes + difference;
  if (shifted < 0 || shifted >= 1440) {
    return null;
  }
  const hours = Math.floor(shifted / 60);
  const remainder = shifted % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function localDateKey(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function addDays(dateKey, amount) {
  if (!isDateKey(dateKey)) {
    throw new RangeError('Date invalide');
  }
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function getWeekStart(dateKey) {
  if (!isDateKey(dateKey)) {
    throw new RangeError('Date invalide');
  }
  const date = new Date(`${dateKey}T00:00:00Z`);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return addDays(dateKey, -daysSinceMonday);
}

export function getAlternatingWeek(dateKey, referenceWeek) {
  if (!isDateKey(dateKey) || !isDateKey(referenceWeek)) {
    return null;
  }
  const weekStart = getWeekStart(dateKey);
  const referenceStart = getWeekStart(referenceWeek);
  const difference = Date.parse(`${weekStart}T00:00:00Z`) - Date.parse(`${referenceStart}T00:00:00Z`);
  const weekDifference = Math.round(difference / 604800000);
  return ((weekDifference % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

export function getSchedule(dateKey, settings = {}) {
  if (!settings.scheduleEnabled || !isDateKey(dateKey)) {
    return null;
  }
  const week = getAlternatingWeek(dateKey, settings.referenceWeek);
  if (!week) {
    return null;
  }
  const day = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  let periods = [];
  let pause = null;

  if (week === 'A' && day >= 1 && day <= 5) {
    periods = [['08:00', '18:00']];
    pause = ['12:00', '14:00'];
  } else if (week === 'A' && day === 6) {
    periods = [['09:50', '13:00'], ['13:45', '18:00']];
    pause = ['13:00', '13:45'];
  } else if (week === 'B' && day >= 2 && day <= 4) {
    periods = [['08:00', '18:00']];
    pause = ['12:00', '14:00'];
  } else if (week === 'B' && day === 5) {
    periods = [['08:00', '17:25']];
    pause = ['12:00', '14:00'];
  }

  const entry = periods.length > 0 ? {
    date: dateKey,
    start: periods[0][0],
    end: periods[periods.length - 1][1],
    continuous: false,
    lunchStart: pause[0],
    lunchEnd: pause[1]
  } : null;
  return { week, periods, pause, entry };
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getFrenchHoliday(dateKey) {
  if (!isDateKey(dateKey)) {
    return null;
  }
  const year = Number(dateKey.slice(0, 4));
  const easter = easterSunday(year);
  const holidays = {
    [`${year}-01-01`]: 'Jour de l’an',
    [addDays(easter, 1)]: 'Lundi de Pâques',
    [`${year}-05-01`]: 'Fête du Travail',
    [`${year}-05-08`]: 'Victoire 1945',
    [addDays(easter, 39)]: 'Ascension',
    [addDays(easter, 50)]: 'Lundi de Pentecôte',
    [`${year}-07-14`]: 'Fête nationale',
    [`${year}-08-15`]: 'Assomption',
    [`${year}-11-01`]: 'Toussaint',
    [`${year}-11-11`]: 'Armistice 1918',
    [`${year}-12-25`]: 'Noël'
  };
  return holidays[dateKey] || null;
}

export function getMonthGrid(monthKey) {
  if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new RangeError('Mois invalide');
  }
  const firstDay = `${monthKey}-01`;
  if (!isDateKey(firstDay)) {
    throw new RangeError('Mois invalide');
  }
  const start = getWeekStart(firstDay);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function formatDuration(minutes) {
  const rounded = Math.round(Number(minutes) || 0);
  const sign = rounded < 0 ? '-' : '';
  const absolute = Math.abs(rounded);
  const hours = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  return `${sign}${hours} h ${String(remainder).padStart(2, '0')}`;
}

export function formatSignedDuration(minutes) {
  const rounded = Math.round(Number(minutes) || 0);
  return rounded > 0 ? `+${formatDuration(rounded)}` : formatDuration(rounded);
}

export function formatDurationInput(minutes) {
  const rounded = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function hoursToMinutes(value) {
  const text = String(value ?? '').trim();
  const duration = /^(\d+):([0-5]\d)$/.exec(text);
  if (duration) {
    const minutes = Number(duration[1]) * 60 + Number(duration[2]);
    return Number.isSafeInteger(minutes) ? minutes : null;
  }
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) {
    return null;
  }
  const hours = Number(text.replace(',', '.'));
  if (!Number.isFinite(hours) || hours < 0) {
    return null;
  }
  const minutes = Math.round(hours * 60);
  return Number.isSafeInteger(minutes) ? minutes : null;
}

function getEntryTimeline(entry = {}) {
  const start = parseTime(entry.start);
  const rawEnd = parseTime(entry.end);
  if (start === null || rawEnd === null) {
    return null;
  }
  const rawLunchStart = parseTime(entry.lunchStart);
  const rawLunchEnd = parseTime(entry.lunchEnd);
  return {
    start,
    end: rawEnd < start ? rawEnd + 1440 : rawEnd,
    lunchStart: rawLunchStart === null ? null : rawLunchStart < start ? rawLunchStart + 1440 : rawLunchStart,
    lunchEnd: rawLunchEnd === null ? null : rawLunchEnd < start ? rawLunchEnd + 1440 : rawLunchEnd
  };
}

export function isOvernightEntry(entry = {}) {
  const start = parseTime(entry.start);
  const end = parseTime(entry.end);
  return start !== null && end !== null && end < start;
}

export function validateEntry(entry = {}) {
  const errors = [];
  const start = parseTime(entry.start);
  const end = parseTime(entry.end);
  const lunchStart = parseTime(entry.lunchStart);
  const lunchEnd = parseTime(entry.lunchEnd);
  const timeline = getEntryTimeline(entry);

  if (!isDateKey(entry.date)) {
    errors.push('La date est invalide.');
  }
  if (start === null) {
    errors.push("L’heure d’arrivée est invalide.");
  }
  if (end === null) {
    errors.push("L’heure de départ est invalide.");
  }
  if (start !== null && end !== null && end === start) {
    errors.push('L’heure de départ doit être différente de l’heure d’arrivée.');
  }

  if (!entry.continuous) {
    if (lunchStart === null || lunchEnd === null) {
      errors.push('Renseignez le début et la fin de la pause, ou cochez « Journée continue ».');
    } else if (timeline) {
      if (timeline.lunchEnd <= timeline.lunchStart) {
        errors.push('La fin de la pause doit être postérieure à son début.');
      }
      if (timeline.lunchStart < timeline.start || timeline.lunchStart > timeline.end ||
        timeline.lunchEnd < timeline.start || timeline.lunchEnd > timeline.end) {
        errors.push('La pause doit être comprise entre l’arrivée et le départ.');
      }
    }
  }

  if (timeline && timeline.end > timeline.start) {
    const pause = !entry.continuous && timeline.lunchStart !== null && timeline.lunchEnd !== null && timeline.lunchEnd > timeline.lunchStart
      ? timeline.lunchEnd - timeline.lunchStart
      : 0;
    if (timeline.end - timeline.start - pause <= 0) {
      errors.push('La durée travaillée doit être supérieure à zéro.');
    }
  }

  return [...new Set(errors)];
}

export function calculateEntry(entry, dailyContractMinutes = DEFAULT_SETTINGS.dailyMinutes) {
  const timeline = getEntryTimeline(entry);
  if (!timeline) {
    return { pauseMinutes: 0, workedMinutes: 0, overtimeMinutes: 0 };
  }
  const pauseMinutes = !entry.continuous && timeline.lunchStart !== null && timeline.lunchEnd !== null
    ? Math.max(0, timeline.lunchEnd - timeline.lunchStart)
    : 0;
  const workedMinutes = Math.max(0, timeline.end - timeline.start - pauseMinutes);
  const overtimeMinutes = Math.max(0, workedMinutes - dailyContractMinutes);
  return { pauseMinutes, workedMinutes, overtimeMinutes };
}

export function summarizeEntries(entries, settings, referenceDate) {
  const contracts = { ...DEFAULT_SETTINGS, ...settings };
  const validEntries = entries.filter((entry) => isDateKey(entry.date) && validateEntry(entry).length === 0);
  const weekStart = getWeekStart(referenceDate);
  const weekEnd = addDays(weekStart, 6);
  const monthKey = referenceDate.slice(0, 7);
  const weekEntries = validEntries.filter((entry) => entry.date >= weekStart && entry.date <= weekEnd);
  const monthEntries = validEntries.filter((entry) => entry.date.startsWith(monthKey));
  const weekWorked = weekEntries.reduce((total, entry) => total + calculateEntry(entry, contracts.dailyMinutes).workedMinutes, 0);
  const monthWorked = monthEntries.reduce((total, entry) => total + calculateEntry(entry, contracts.dailyMinutes).workedMinutes, 0);
  const monthDailyOvertime = sumWeeklyHsMinutes(monthEntries, contracts);

  return {
    week: {
      start: weekStart,
      end: weekEnd,
      workedMinutes: weekWorked,
      contractMinutes: contracts.weeklyMinutes,
      overtimeMinutes: getWeeklyHsMinutes(weekEntries, contracts)
    },
    month: {
      key: monthKey,
      workedMinutes: monthWorked,
      dailyOvertimeMinutes: monthDailyOvertime
    }
  };
}

export function getCompensationDayType(dateKey, settings = {}) {
  if (!isDateKey(dateKey)) {
    return 'normal';
  }
  if (settings.frenchHolidays && getFrenchHoliday(dateKey)) {
    return 'holiday';
  }
  const day = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  if (day === 0) {
    return 'legal';
  }
  if (day === 1 || day === 6) {
    const hasAlternatingSchedule = settings.scheduleEnabled && isDateKey(settings.referenceWeek);
    if (hasAlternatingSchedule && getSchedule(dateKey, settings)?.entry) {
      return 'normal';
    }
    return 'compensator';
  }
  return 'normal';
}

function getWorkIntervals(entry) {
  const timeline = getEntryTimeline(entry);
  if (!timeline || timeline.end <= timeline.start) {
    return [];
  }
  const hasValidPause = !entry.continuous && timeline.lunchStart !== null && timeline.lunchEnd !== null &&
    timeline.lunchEnd > timeline.lunchStart && timeline.lunchStart >= timeline.start &&
    timeline.lunchStart <= timeline.end && timeline.lunchEnd >= timeline.start && timeline.lunchEnd <= timeline.end;
  if (!hasValidPause) {
    return [[timeline.start, timeline.end]];
  }
  return [
    [timeline.start, timeline.lunchStart],
    [timeline.lunchEnd, timeline.end]
  ].filter(([start, end]) => end > start);
}

function getScheduledIntervals(date, dayIndex, contracts) {
  const type = getCompensationDayType(date, contracts);
  if (type === 'holiday') {
    return [];
  }
  if (!contracts.scheduleEnabled || !isDateKey(contracts.referenceWeek)) {
    return type === 'legal' || type === 'compensator' ? [] : null;
  }
  const schedule = getSchedule(date, contracts);
  const periods = schedule?.periods || [];
  const pause = schedule?.pause;
  const dayStart = dayIndex * 1440;
  return periods.flatMap(([start, end]) => {
    const startMinute = parseTime(start);
    const endMinute = parseTime(end);
    if (!pause) {
      return [[dayStart + startMinute, dayStart + endMinute]];
    }
    const pauseStart = parseTime(pause[0]);
    const pauseEnd = parseTime(pause[1]);
    const intervals = [];
    if (startMinute < pauseStart) {
      intervals.push([dayStart + startMinute, dayStart + Math.min(pauseStart, endMinute)]);
    }
    if (endMinute > pauseEnd) {
      intervals.push([dayStart + Math.max(pauseEnd, startMinute), dayStart + endMinute]);
    }
    return intervals.filter(([intervalStart, intervalEnd]) => intervalEnd > intervalStart);
  });
}

export function getEntryHsMinutes(entry, settings = {}) {
  return getWeeklyHsMinutes([entry], settings);
}

export function getWeeklyHsMinutes(entries, settings = {}) {
  const contracts = { ...DEFAULT_SETTINGS, ...settings };
  const sorted = entries
    .filter((entry) => isDateKey(entry.date) && validateEntry(entry).length === 0)
    .sort((a, b) => a.date.localeCompare(b.date) || (parseTime(a.start) ?? 0) - (parseTime(b.start) ?? 0));
  let weeklyMinute = 0;
  let total = 0;

  for (const entry of sorted) {
    let entryMinute = 0;
    let cachedDay = -1;
    let cachedType = 'normal';
    let cachedSchedule = null;
    for (const [start, end] of getWorkIntervals(entry)) {
      for (let point = start; point < end; point += 1) {
        const dayIndex = Math.floor(point / 1440);
        if (dayIndex !== cachedDay) {
          cachedDay = dayIndex;
          const date = addDays(entry.date, dayIndex);
          cachedType = getCompensationDayType(date, contracts);
          cachedSchedule = getScheduledIntervals(date, dayIndex, contracts);
        }
        const minuteOfDay = point - cachedDay * 1440;
        const night = minuteOfDay >= 1320 || minuteOfDay < 300;
        const inNormalTime = cachedSchedule === null
          ? entryMinute < contracts.dailyMinutes
          : cachedSchedule.some(([start, end]) => point >= start && point < end);
        if (!inNormalTime || weeklyMinute >= contracts.weeklyMinutes) {
          let rate = 1;
          if (cachedType === 'holiday' || cachedType === 'legal') {
            rate = 2;
          } else if (cachedType === 'compensator') {
            rate = 1.5;
          } else if (!entry.rappel && night) {
            rate = 1.5;
          }
          total += rate;
        }
        entryMinute += 1;
        weeklyMinute += 1;
      }
    }
  }
  return Math.round(total);
}

function sumWeeklyHsMinutes(entries, contracts) {
  const weeks = new Map();
  for (const entry of entries) {
    if (!isDateKey(entry.date) || validateEntry(entry).length > 0) {
      continue;
    }
    const weekStart = getWeekStart(entry.date);
    if (!weeks.has(weekStart)) {
      weeks.set(weekStart, []);
    }
    weeks.get(weekStart).push(entry);
  }
  return [...weeks.values()].reduce(
    (total, weekEntries) => total + getWeeklyHsMinutes(weekEntries, contracts),
    0
  );
}

export function getAcquiredOvertime(entries, settings, year) {
  const contracts = { ...DEFAULT_SETTINGS, ...settings };
  const yearEntries = entries.filter((entry) => (
    isDateKey(entry.date) && getWeekStart(entry.date).startsWith(year)
  ));
  return sumWeeklyHsMinutes(yearEntries, contracts);
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function createCsv(entries, settings = DEFAULT_SETTINGS) {
  const contracts = { ...DEFAULT_SETTINGS, ...settings };
  const rows = [[
    'Date',
    'Arrivée',
    'Départ',
    'Journée continue',
    'Pause début',
    'Pause fin',
    'Pause (minutes)',
    'Travaillé (minutes)',
    'HS (minutes)'
  ]];
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let currentWeek = null;
  let weekEntries = [];
  let previousHs = 0;

  for (const entry of sorted) {
    const week = isDateKey(entry.date) ? getWeekStart(entry.date) : null;
    if (week !== currentWeek) {
      currentWeek = week;
      weekEntries = [];
      previousHs = 0;
    }
    let entryHs = 0;
    if (week) {
      weekEntries.push(entry);
      const currentHs = getWeeklyHsMinutes(weekEntries, contracts);
      entryHs = currentHs - previousHs;
      previousHs = currentHs;
    }
    const calculated = calculateEntry(entry, contracts.dailyMinutes);
    rows.push([
      entry.date,
      entry.start,
      entry.end,
      entry.continuous ? 'oui' : 'non',
      entry.continuous ? '' : entry.lunchStart,
      entry.continuous ? '' : entry.lunchEnd,
      calculated.pauseMinutes,
      calculated.workedMinutes,
      entryHs
    ]);
  }

  return `${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
