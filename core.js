export const DEFAULT_SETTINGS = Object.freeze({
  dailyMinutes: 420,
  weeklyMinutes: 2100
});

export function parseTime(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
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

export function hoursToMinutes(value) {
  const text = String(value ?? '').trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) {
    return null;
  }
  const hours = Number(text.replace(',', '.'));
  if (!Number.isFinite(hours) || hours < 0 || hours > 168) {
    return null;
  }
  return Math.round(hours * 60);
}

export function validateEntry(entry = {}) {
  const errors = [];
  const start = parseTime(entry.start);
  const end = parseTime(entry.end);
  const lunchStart = parseTime(entry.lunchStart);
  const lunchEnd = parseTime(entry.lunchEnd);

  if (!isDateKey(entry.date)) {
    errors.push('La date est invalide.');
  }
  if (start === null) {
    errors.push("L’heure d’arrivée est invalide.");
  }
  if (end === null) {
    errors.push("L’heure de départ est invalide.");
  }
  if (start !== null && end !== null && end <= start) {
    errors.push('L’heure de départ doit être postérieure à l’heure d’arrivée.');
  }

  if (!entry.continuous) {
    if (lunchStart === null || lunchEnd === null) {
      errors.push('Renseignez le début et la fin de la pause, ou cochez « Journée continue ».');
    } else {
      if (lunchEnd <= lunchStart) {
        errors.push('La fin de la pause doit être postérieure à son début.');
      }
      if (start !== null && end !== null && (lunchStart < start || lunchEnd > end)) {
        errors.push('La pause doit être comprise entre l’arrivée et le départ.');
      }
    }
  }

  if (start !== null && end !== null && end > start) {
    const pause = !entry.continuous && lunchStart !== null && lunchEnd !== null && lunchEnd > lunchStart
      ? lunchEnd - lunchStart
      : 0;
    if (end - start - pause <= 0) {
      errors.push('La durée travaillée doit être supérieure à zéro.');
    }
  }

  return [...new Set(errors)];
}

export function calculateEntry(entry, dailyContractMinutes = DEFAULT_SETTINGS.dailyMinutes) {
  const start = parseTime(entry.start) ?? 0;
  const end = parseTime(entry.end) ?? 0;
  const lunchStart = parseTime(entry.lunchStart) ?? 0;
  const lunchEnd = parseTime(entry.lunchEnd) ?? 0;
  const pauseMinutes = entry.continuous ? 0 : Math.max(0, lunchEnd - lunchStart);
  const workedMinutes = Math.max(0, end - start - pauseMinutes);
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
  const monthDailyOvertime = monthEntries.reduce((total, entry) => total + calculateEntry(entry, contracts.dailyMinutes).overtimeMinutes, 0);

  return {
    week: {
      start: weekStart,
      end: weekEnd,
      workedMinutes: weekWorked,
      contractMinutes: contracts.weeklyMinutes,
      overtimeMinutes: Math.max(0, weekWorked - contracts.weeklyMinutes)
    },
    month: {
      key: monthKey,
      workedMinutes: monthWorked,
      dailyOvertimeMinutes: monthDailyOvertime
    }
  };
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
    'Dépassement (minutes)'
  ]];
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  for (const entry of sorted) {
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
      calculated.overtimeMinutes
    ]);
  }

  return `${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
