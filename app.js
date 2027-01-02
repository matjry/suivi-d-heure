import {
  DEFAULT_SETTINGS,
  calculateEntry,
  createCsv,
  formatDuration,
  formatDurationInput,
  formatSignedDuration,
  getAcquiredOvertime,
  getCompensationDayType,
  getDailyHsThreshold,
  getEntryHsMinutes,
  getFrenchHoliday,
  getMonthGrid,
  getSchedule,
  getWeekNumber,
  getWeekStart,
  getEntriesHsMinutes,
  hoursToMinutes,
  isDateKey,
  isOvernightEntry,
  localDateKey,
  shiftTime,
  summarizeEntries,
  validateEntry
} from './core.js?v=23';

const STORAGE_KEY = 'suivi-heures:v1';
const LEAVE_TYPES = ['CA', 'CAS', 'HS', 'RTT'];
const UNIT_LABELS = {
  full: 'journée entière',
  am: 'demi-journée le matin',
  pm: 'demi-journée l’après-midi',
  hours: 'heures de congé'
};
const DEFAULT_LEAVE_DAY_MINUTES = 480;
const DEFAULT_QUOTAS = Object.freeze({ CA: 25, CAS: 2, RTT: 16 });
const CONTRACT_VERSION = 2;
const HS_BALANCE_VERSION = 2;
const byId = (id) => document.getElementById(id);
const elements = {
  tabAgenda: byId('tabAgenda'),
  tabBalances: byId('tabBalances'),
  tabTotals: byId('tabTotals'),
  tabSettings: byId('tabSettings'),
  pageAgenda: byId('pageAgenda'),
  pageBalances: byId('pageBalances'),
  pageTotals: byId('pageTotals'),
  pageSettings: byId('pageSettings'),
  entryForm: byId('entryForm'),
  entryDate: byId('entryDate'),
  startTime: byId('startTime'),
  endTime: byId('endTime'),
  continuousDay: byId('continuousDay'),
  rappelService: byId('rappelService'),
  lunchFields: byId('lunchFields'),
  lunchStart: byId('lunchStart'),
  lunchEnd: byId('lunchEnd'),
  scheduleHint: byId('scheduleHint'),
  formError: byId('formError'),
  submitButton: byId('submitButton'),
  cancelEdit: byId('cancelEdit'),
  agendaMonth: byId('agendaMonth'),
  agendaGrid: byId('agendaGrid'),
  previousMonth: byId('previousMonth'),
  nextMonth: byId('nextMonth'),
  dayDetails: byId('dayDetails'),
  selectedDateLabel: byId('selectedDateLabel'),
  selectedDayStatus: byId('selectedDayStatus'),
  selectedDaySchedule: byId('selectedDaySchedule'),
  leaveForm: byId('leaveForm'),
  leaveType: byId('leaveType'),
  leaveUnit: byId('leaveUnit'),
  leaveHoursField: byId('leaveHoursField'),
  leaveHours: byId('leaveHours'),
  leaveTypeHint: byId('leaveTypeHint'),
  leaveError: byId('leaveError'),
  currentLeave: byId('currentLeave'),
  balancesGrid: byId('balancesGrid'),
  balanceYear: byId('balanceYear'),
  balanceNote: byId('balanceNote'),
  summaryReference: byId('summaryReference'),
  summaryWeekTitle: byId('summaryWeekTitle'),
  summaryWeekTotal: byId('summaryWeekTotal'),
  summaryWeekContract: byId('summaryWeekContract'),
  summaryWeekOvertime: byId('summaryWeekOvertime'),
  summaryMonthTitle: byId('summaryMonthTitle'),
  summaryMonthTotal: byId('summaryMonthTotal'),
  summaryMonthOvertime: byId('summaryMonthOvertime'),
  historyList: byId('historyList'),
  historyCount: byId('historyCount'),
  annualSummaryYears: byId('annualSummaryYears'),
  annualSummaryPanel: byId('annualSummaryPanel'),
  emptyHistory: byId('emptyHistory'),
  exportButton: byId('exportButton'),
  settingsForm: byId('settingsForm'),
  dailyHours: byId('dailyHours'),
  weeklyHours: byId('weeklyHours'),
  scheduleEnabled: byId('scheduleEnabled'),
  referenceWeek: byId('referenceWeek'),
  frenchHolidays: byId('frenchHolidays'),
  leaveDayHours: byId('leaveDayHours'),
  quotaCA: byId('quotaCA'),
  quotaCAS: byId('quotaCAS'),
  quotaRTT: byId('quotaRTT'),
  initialHS: byId('initialHS'),
  initialHSYear: byId('initialHSYear'),
  settingsError: byId('settingsError'),
  installButton: byId('installButton'),
  networkStatus: byId('networkStatus'),
  toast: byId('toast')
};

const pages = [
  { name: 'agenda', tab: elements.tabAgenda, panel: elements.pageAgenda },
  { name: 'balances', tab: elements.tabBalances, panel: elements.pageBalances },
  { name: 'totals', tab: elements.tabTotals, panel: elements.pageTotals },
  { name: 'settings', tab: elements.tabSettings, panel: elements.pageSettings }
];

function showPage(name) {
  for (const page of pages) {
    const active = page.name === name;
    page.tab.classList.toggle('active', active);
    page.tab.setAttribute('aria-selected', String(active));
    page.panel.hidden = !active;
  }
}

let data = loadData();
let editingDate = null;
let selectedDate = localDateKey();
let agendaCursor = `${selectedDate.slice(0, 7)}-01`;
let balanceYear = selectedDate.slice(0, 4);
let annualSummaryYear = '2026';
let annualSummaryOpen = false;
let installPrompt = null;
let toastTimer = null;

function freshData() {
  const today = localDateKey();
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      scheduleEnabled: true,
      referenceWeek: getWeekStart(today),
      frenchHolidays: true,
      leaveDayMinutes: DEFAULT_LEAVE_DAY_MINUTES,
      quotas: { ...DEFAULT_QUOTAS },
      contractVersion: CONTRACT_VERSION,
      hsBalanceVersion: HS_BALANCE_VERSION,
      hsOpeningByYear: {}
    },
    entries: {},
    leaves: {}
  };
}

function loadData() {
  const defaults = freshData();
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') {
      return defaults;
    }
    const storedDailyMinutes = Number(parsed.settings?.dailyMinutes);
    const storedContractVersion = Number(parsed.settings?.contractVersion) || 1;
    const dailyMinutes = Number.isFinite(storedDailyMinutes) && storedDailyMinutes >= 0
      ? storedDailyMinutes
      : DEFAULT_SETTINGS.dailyMinutes;
    const migratedDailyMinutes = storedContractVersion < CONTRACT_VERSION && dailyMinutes === 420
      ? DEFAULT_SETTINGS.dailyMinutes
      : dailyMinutes;
    const weeklyMinutes = Number(parsed.settings?.weeklyMinutes);
    const storedLeaveDay = Number(parsed.settings?.leaveDayMinutes);
    const leaveDayMinutes = Number.isFinite(storedLeaveDay) && storedLeaveDay > 0 && storedLeaveDay <= 1440
      ? storedLeaveDay
      : defaults.settings.leaveDayMinutes;
    const quotas = Object.fromEntries(Object.keys(DEFAULT_QUOTAS).map((type) => [
      type,
      quotaValue(parsed.settings?.quotas?.[type], defaults.settings.quotas[type])
    ]));
    const hsOpeningByYear = migrateHsOpening(parsed.settings?.hsOpeningByYear);
    const storedHsBalanceVersion = Number(parsed.settings?.hsBalanceVersion) || 1;
    if (storedHsBalanceVersion < HS_BALANCE_VERSION) {
      for (const [date, minutes] of Object.entries(migrateLegacyHsAcquired(parsed.hsAcquired))) {
        const year = date.slice(0, 4);
        hsOpeningByYear[year] = (hsOpeningByYear[year] || 0) + minutes;
      }
    }
    return {
      settings: {
        dailyMinutes: migratedDailyMinutes,
        weeklyMinutes: Number.isFinite(weeklyMinutes) && weeklyMinutes >= 0 ? weeklyMinutes : DEFAULT_SETTINGS.weeklyMinutes,
        contractVersion: CONTRACT_VERSION,
        scheduleEnabled: typeof parsed.settings?.scheduleEnabled === 'boolean' ? parsed.settings.scheduleEnabled : defaults.settings.scheduleEnabled,
        referenceWeek: isDateKey(parsed.settings?.referenceWeek) ? parsed.settings.referenceWeek : defaults.settings.referenceWeek,
        frenchHolidays: typeof parsed.settings?.frenchHolidays === 'boolean' ? parsed.settings.frenchHolidays : defaults.settings.frenchHolidays,
        leaveDayMinutes,
        quotas,
        hsBalanceVersion: HS_BALANCE_VERSION,
        hsOpeningByYear
      },
      entries: parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {},
      leaves: migrateLeaves(parsed.leaves, leaveDayMinutes)
    };
  } catch {
    return defaults;
  }
}

function quotaValue(value, fallback) {
  const text = String(value ?? '').trim();
  const parsed = Number(text.replace(',', '.'));
  return text && Number.isFinite(parsed) && parsed >= 0 && parsed <= 365 ? parsed : fallback;
}

function migrateLeaves(value, leaveDayMinutes) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const leaves = {};
  for (const [date, entry] of Object.entries(value)) {
    if (!isDateKey(date)) {
      continue;
    }
    if (typeof entry === 'string' && ['full', 'am', 'pm'].includes(entry)) {
      leaves[date] = {
        type: entry === 'full' ? 'CA' : 'HS',
        unit: entry,
        minutes: entry === 'full' ? leaveDayMinutes : Math.round(leaveDayMinutes / 2)
      };
    } else if (entry && typeof entry === 'object' && LEAVE_TYPES.includes(entry.type) && Object.hasOwn(UNIT_LABELS, entry.unit)) {
      const minutes = Number(entry.minutes);
      if (Number.isFinite(minutes) && minutes > 0) {
        leaves[date] = { type: entry.unit === 'full' ? entry.type : 'HS', unit: entry.unit, minutes };
      }
    }
  }
  return leaves;
}

function migrateHsOpening(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([year, minutes]) => {
    const parsed = Number(minutes);
    return /^\d{4}$/.test(year) && Number.isFinite(parsed) && parsed >= 0;
  }).map(([year, minutes]) => [year, Number(minutes)]));
}

function migrateLegacyHsAcquired(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([date, minutes]) => {
    const parsed = Number(minutes);
    return isDateKey(date) && Number.isFinite(parsed) && parsed > 0;
  }).map(([date, minutes]) => [date, Number(minutes)]));
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 3200);
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function clearError(element) {
  element.textContent = '';
  element.hidden = true;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[character]);
}

function formatDate(dateKey) {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date(`${dateKey}T12:00:00`));
}

function formatFullDate(dateKey) {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(`${dateKey}T12:00:00`));
}

function formatShortDate(dateKey) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short'
  }).format(new Date(`${dateKey}T12:00:00`));
}

function formatMonth(monthKey) {
  const text = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric'
  }).format(new Date(`${monthKey}-01T12:00:00`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function leaveDescription(entry) {
  const unit = entry.unit === 'hours' ? formatDuration(entry.minutes) : UNIT_LABELS[entry.unit];
  return `${entry.type} — ${unit}`;
}

function formatDays(minutes) {
  const days = Math.round((minutes / data.settings.leaveDayMinutes) * 100) / 100;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(days)} j`;
}

function validEntries() {
  return Object.values(data.entries).filter((entry) => isDateKey(entry.date) && validateEntry(entry).length === 0);
}

function getDayInfo(date) {
  const actual = data.entries[date] && validateEntry(data.entries[date]).length === 0 ? data.entries[date] : null;
  const schedule = getSchedule(date, data.settings);
  const holiday = data.settings.frenchHolidays ? getFrenchHoliday(date) : null;
  const leaveEntry = data.leaves[date] || null;
  const leave = leaveEntry?.unit || null;
  return {
    date,
    actual,
    schedule,
    holiday,
    leave,
    leaveEntry,
    work: Boolean(actual || schedule?.entry)
  };
}

function compensationDayText(date, rappel = false) {
  const type = getCompensationDayType(date, data.settings);
  if (type === 'holiday') {
    return 'Férié : toutes les heures travaillées à 200 %';
  }
  if (type === 'legal') {
    return 'Repos légal (RL) : toutes les heures travaillées à 200 %';
  }
  if (type === 'compensator') {
    return 'Repos compensateur (RC) : toutes les heures travaillées à 150 %';
  }
  const dailyThreshold = getDailyHsThreshold(date, data.settings);
  if (rappel) {
    return `Rappel : 100 % après ${formatDuration(dailyThreshold)} travaillées, sauf RC 150 % et RL/férié 200 % selon la date de l’heure`;
  }
  return `Après ${formatDuration(dailyThreshold)} travaillées : jour 100 % • nuit 150 % • RC 150 % • RL/férié 200 % selon la date de l’heure`;
}

function scheduleText(schedule) {
  if (!schedule) {
    return '';
  }
  const periods = schedule.periods.map(([start, end]) => `${start}–${end}`).join(' puis ');
  const pause = schedule.pause ? ` • Pause ${schedule.pause[0]}–${schedule.pause[1]}` : '';
  return `Semaine ${schedule.week}${periods ? ` — ${periods}${pause}` : ' — repos'}`;
}

function proposedScheduleText(info) {
  if (info.holiday || info.leave === 'full') {
    return 'Aucun horaire prérempli.';
  }
  const base = scheduleText(info.schedule) || (info.actual ? `Horaire saisi : ${info.actual.start}–${info.actual.end}` : 'Aucun horaire alterné configuré.');
  if (!info.leaveEntry) {
    return base;
  }
  const planned = plannedEntry(info.date);
  return planned ? `${base} • Proposé : ${planned.start}–${planned.end}` : 'Saisie manuelle des heures travaillées nécessaire.';
}

function renderSummary() {
  const referenceDate = isDateKey(elements.entryDate.value) ? elements.entryDate.value : localDateKey();
  const summary = summarizeEntries(validEntries(), data.settings, referenceDate);
  const { week, month } = summary;

  elements.summaryReference.textContent = `Totaux pour la période contenant le ${formatDate(referenceDate)}.`;
  elements.summaryWeekTitle.textContent = `Semaine du ${formatShortDate(week.start)}`;
  elements.summaryWeekTotal.textContent = formatDuration(week.workedMinutes);
  elements.summaryWeekContract.textContent = `Objectif : ${formatDuration(week.contractMinutes)}`;
  elements.summaryWeekOvertime.textContent = week.overtimeMinutes > 0
    ? `${formatSignedDuration(week.overtimeMinutes)} de HS`
    : 'Aucune HS';
  elements.summaryWeekOvertime.classList.toggle('has-overtime', week.overtimeMinutes > 0);
  elements.summaryMonthTitle.textContent = formatMonth(month.key);
  elements.summaryMonthTotal.textContent = formatDuration(month.workedMinutes);
  elements.summaryMonthOvertime.textContent = month.dailyOvertimeMinutes > 0
    ? `${formatSignedDuration(month.dailyOvertimeMinutes)} de HS`
    : 'Aucune HS';
  elements.summaryMonthOvertime.classList.toggle('has-overtime', month.dailyOvertimeMinutes > 0);
}

function getFirstBalanceYear(fallbackYear) {
  const years = [Number(fallbackYear)];
  for (const date of [...Object.keys(data.entries), ...Object.keys(data.leaves)]) {
    const year = Number(date.slice(0, 4));
    if (Number.isInteger(year) && year > 0) {
      years.push(year);
    }
  }
  for (const year of Object.keys(data.settings.hsOpeningByYear)) {
    const value = Number(year);
    if (Number.isInteger(value) && value > 0) {
      years.push(value);
    }
  }
  return Math.min(...years);
}

function getYearBalances(year) {
  const firstYear = getFirstBalanceYear(year);
  const entries = validEntries();
  const cache = new Map();
  const types = [...Object.keys(DEFAULT_QUOTAS), 'HS'];
  const used = (type, targetYear) => Object.entries(data.leaves)
    .filter(([date, entry]) => date.slice(0, 4) === String(targetYear) && entry.type === type)
    .reduce((total, [, entry]) => total + entry.minutes, 0);

  function remaining(type, targetYear) {
    if (targetYear < firstYear) {
      return 0;
    }
    const key = `${type}:${targetYear}`;
    if (cache.has(key)) {
      return cache.get(key);
    }
    const carry = type === 'RTT' ? 0 : Math.max(0, remaining(type, targetYear - 1));
    let value;
    if (type === 'HS') {
      value = getAcquiredOvertime(entries, data.settings, targetYear) +
        (data.settings.hsOpeningByYear[targetYear] || 0) + carry - used(type, targetYear);
    } else {
      const quota = Math.round(data.settings.quotas[type] * data.settings.leaveDayMinutes);
      value = quota + carry - used(type, targetYear);
    }
    cache.set(key, value);
    return value;
  }

  const carry = Object.fromEntries(types.map((type) => [
    type,
    type === 'RTT' ? 0 : Math.max(0, remaining(type, year - 1))
  ]));
  const remainingByType = Object.fromEntries(types.map((type) => [type, remaining(type, year)]));
  return { carry, remaining: remainingByType, used: (type) => used(type, year) };
}

function renderBalances() {
  const year = balanceYear;
  const balances = getYearBalances(year);
  const used = balances.used;
  const cards = Object.keys(DEFAULT_QUOTAS).map((type) => {
    const quotaMinutes = Math.round(data.settings.quotas[type] * data.settings.leaveDayMinutes);
    const usedMinutes = used(type);
    const carryMinutes = balances.carry[type];
    const remaining = balances.remaining[type];
    const carryText = carryMinutes > 0 ? ` + ${formatDays(carryMinutes)} report` : '';
    return {
      type,
      value: formatDays(remaining),
      detail: `restants • ${formatDays(quotaMinutes)} autorisés${carryText} • ${formatDays(usedMinutes)} posés`,
      negative: remaining < 0
    };
  });
  const automaticAcquired = getAcquiredOvertime(validEntries(), data.settings, year);
  const openingAcquired = data.settings.hsOpeningByYear[year] || 0;
  const carryAcquired = balances.carry.HS;
  const carryText = carryAcquired > 0 ? ` + ${formatDuration(carryAcquired)} report` : '';
  const usedHS = used('HS');
  const remainingHS = balances.remaining.HS;
  cards.push({
    type: 'HS',
    value: formatSignedDuration(remainingHS),
    detail: `restants • ${formatDuration(automaticAcquired)} calculées + ${formatDuration(openingAcquired)} initiales${carryText} • ${formatDuration(usedHS)} posées`,
    negative: remainingHS < 0
  });

  elements.balanceYear.textContent = year;
  elements.balancesGrid.innerHTML = cards.map((card) => `<article class="balance-item${card.negative ? ' negative' : ''}">
    <h3>${card.type}</h3>
    <span class="balance-value">${escapeHtml(card.value)}</span>
    <p class="balance-detail">${escapeHtml(card.detail)}</p>
  </article>`).join('');
  elements.balanceNote.textContent = `Conversion : 1 journée = ${formatDuration(data.settings.leaveDayMinutes)}. Reports automatiques CA/CAS/HS de l’année précédente, RTT sans report. HS = calculées + report + solde initial − posées. Jour normal : après ${formatDuration(data.settings.dailyMinutes)} travaillées, ou après 7 h 25 le samedi prévu, sans seuil hebdomadaire ni calcul hors plage. RL/férié : 200 % • RC : 150 % • jour : 100 % • nuit : 150 % • rappel hors repos : 100 %.`;
}

function renderDayDetails() {
  clearError(elements.leaveError);
  const info = getDayInfo(selectedDate);
  const statuses = [];
  if (info.holiday) {
    statuses.push(`Férié : ${info.holiday}`);
  }
  if (info.leaveEntry) {
    statuses.push(leaveDescription(info.leaveEntry));
  }
  if (info.actual) {
    statuses.push(`Journée saisie : ${formatDuration(calculateEntry(info.actual, data.settings.dailyMinutes).workedMinutes)}`);
  }
  if (info.actual?.rappel) {
    statuses.push('Rappel au service');
  }
  if (info.actual || getCompensationDayType(selectedDate, data.settings) !== 'normal') {
    statuses.push(compensationDayText(selectedDate, info.actual?.rappel));
  }
  if (statuses.length === 0) {
    statuses.push(info.work ? 'Jour de travail prévu' : 'Jour non travaillé');
  }
  elements.selectedDateLabel.textContent = formatFullDate(selectedDate);
  elements.selectedDayStatus.textContent = statuses.join(' • ');
  elements.selectedDaySchedule.textContent = proposedScheduleText(info);
  elements.currentLeave.innerHTML = info.leaveEntry ? `<div class="leave-current-item">
    <span><strong>${escapeHtml(leaveDescription(info.leaveEntry))}</strong></span>
    <button type="button" data-remove-leave="${selectedDate}">Retirer</button>
  </div>` : '';
}

function renderAgenda() {
  const monthKey = agendaCursor.slice(0, 7);
  const today = localDateKey();
  elements.agendaMonth.textContent = formatMonth(monthKey);
  elements.agendaGrid.innerHTML = getMonthGrid(monthKey).map((date) => {
    if (!date.startsWith(monthKey)) {
      return '<span class="agenda-day empty" aria-hidden="true"></span>';
    }
    const info = getDayInfo(date);
    const dayType = getCompensationDayType(date, data.settings);
    const classes = ['agenda-day'];
    let label = '';
    let status = 'Jour non travaillé';
    if (info.holiday) {
      classes.push('holiday');
      label = 'Férié';
      status = `Férié : ${info.holiday}`;
    } else if (info.leaveEntry) {
      classes.push(`leave-${info.leave}`);
      const suffix = info.leave === 'am' ? ' AM' : info.leave === 'pm' ? ' PM' : info.leave === 'hours' ? ' H' : '';
      label = `${info.leaveEntry.type}${suffix}`;
      status = leaveDescription(info.leaveEntry);
    } else if (dayType === 'legal') {
      classes.push('rest-legal');
      label = 'RL';
      status = 'Repos légal';
    } else if (dayType === 'compensator') {
      classes.push('rest-compensator');
      label = 'RC';
      status = 'Repos compensateur';
    } else if (info.work) {
      status = 'Jour travaillé';
    }
    if (info.work && !info.holiday && info.leave !== 'full') {
      classes.push('work');
    }
    if (date === selectedDate) {
      classes.push('selected');
    }
    if (date === today) {
      classes.push('today');
    }
    const gesttEligible = info.actual && isGesttEligible(info.actual);
    const gesttLabel = gesttEligible ? (info.actual.gestt ? 'GESTT rempli' : 'GESTT non rempli') : '';
    const gesttClass = info.actual?.gestt ? 'gestt-done' : 'gestt-missing';
    const aria = `${formatDate(date)} : ${status}${gesttLabel ? ` • ${gesttLabel}` : ''}`;
    return `<button type="button" class="${classes.join(' ')}" data-agenda-date="${date}" aria-label="${escapeHtml(aria)}" aria-pressed="${date === selectedDate}">
      <span class="day-number">${Number(date.slice(-2))}</span>
      ${label ? `<span class="day-status-label">${label}</span>` : ''}
      ${gesttEligible ? `<span class="entry-dot ${gesttClass}" aria-hidden="true"></span>` : ''}
    </button>`;
  }).join('');
  renderDayDetails();
}

function renderEntry(entry, hsMinutes = getEntryHsMinutes(entry, data.settings)) {
  const calculated = calculateEntry(entry, data.settings.dailyMinutes);
  const pause = entry.continuous
    ? 'Journée continue'
    : `Pause : ${formatDuration(calculated.pauseMinutes)} (${escapeHtml(entry.lunchStart)}–${escapeHtml(entry.lunchEnd)})`;
  const overtime = hsMinutes > 0
    ? `<span class="entry-overtime">${formatSignedDuration(hsMinutes)} de HS</span>`
    : '';
  const date = escapeHtml(entry.date);
  const endLabel = isOvernightEntry(entry) ? `${entry.end} (lendemain)` : entry.end;
  const gesttEligible = isGesttEligible(entry);
  const gestt = gesttEligible && Boolean(entry.gestt);

  return `<article class="entry">
    <div>
      <h4 class="entry-date">${escapeHtml(formatDate(entry.date))}</h4>
      <p class="entry-times">${escapeHtml(entry.start)} → ${escapeHtml(endLabel)}</p>
      <p class="entry-pause">${pause}${entry.rappel ? ' • Rappel au service' : ''}</p>
    </div>
    <p class="entry-worked">${formatDuration(calculated.workedMinutes)}${overtime}</p>
    <div class="entry-footer">
      <div class="entry-actions">
        <button class="button secondary-button" type="button" data-action="edit" data-date="${date}">Modifier</button>
        <button class="button secondary-button delete-button" type="button" data-action="delete" data-date="${date}">Supprimer</button>
      </div>
      ${gesttEligible ? `<label class="gestt-control${gestt ? ' checked' : ''}">
        <input type="checkbox" data-gestt-date="${date}"${gestt ? ' checked' : ''}>
        <span>GESTT</span>
      </label>` : ''}
    </div>
  </article>`;
}

function getAnnualSummaryYears() {
  const years = new Set(['2026', balanceYear, selectedDate.slice(0, 4)]);
  for (const date of [...Object.keys(data.entries), ...Object.keys(data.leaves)]) {
    if (isDateKey(date)) {
      years.add(date.slice(0, 4));
    }
  }
  for (const year of Object.keys(data.settings.hsOpeningByYear)) {
    if (/^\d{4}$/.test(year)) {
      years.add(year);
    }
  }
  return [...years].filter((year) => /^\d{4}$/.test(year)).sort((a, b) => b.localeCompare(a));
}

function getAnnualSummary(year) {
  const entries = validEntries().filter((entry) => entry.date.startsWith(year));
  const workedMinutes = entries.reduce((total, entry) => (
    total + calculateEntry(entry, data.settings.dailyMinutes).workedMinutes
  ), 0);
  const acquiredHsMinutes = entries.reduce((total, entry) => (
    total + getEntryHsMinutes(entry, data.settings)
  ), 0);
  const usedHsMinutes = Object.entries(data.leaves)
    .filter(([date, entry]) => date.startsWith(year) && entry.type === 'HS')
    .reduce((total, [, entry]) => total + (Number(entry.minutes) || 0), 0);
  const gesttCount = entries.filter((entry) => entry.gestt && isGesttEligible(entry)).length;
  return { days: entries.length, workedMinutes, acquiredHsMinutes, usedHsMinutes, gesttCount };
}

function renderAnnualSummary() {
  const years = getAnnualSummaryYears();
  if (!years.includes(annualSummaryYear)) {
    annualSummaryYear = years[0];
    annualSummaryOpen = false;
  }
  elements.annualSummaryYears.innerHTML = years.map((year) => {
    const open = annualSummaryOpen && year === annualSummaryYear;
    return `<button type="button" class="button secondary-button compact-button annual-year-button${open ? ' active' : ''}" data-annual-year="${year}" aria-controls="annualSummaryPanel" aria-expanded="${open}">${year}</button>`;
  }).join('');

  const open = annualSummaryOpen && years.includes(annualSummaryYear);
  elements.annualSummaryPanel.hidden = !open;
  if (!open) {
    elements.annualSummaryPanel.innerHTML = '';
    return;
  }
  const summary = getAnnualSummary(annualSummaryYear);
  elements.annualSummaryPanel.innerHTML = `<h3>Bilan ${annualSummaryYear}</h3>
    <dl class="annual-summary-grid">
      <div><dt>Jours travaillés</dt><dd>${summary.days}</dd></div>
      <div><dt>Heures travaillées</dt><dd>${formatDuration(summary.workedMinutes)}</dd></div>
      <div><dt>HS acquises</dt><dd>${formatDuration(summary.acquiredHsMinutes)}</dd></div>
      <div><dt>HS posées</dt><dd>${formatDuration(summary.usedHsMinutes)}</dd></div>
      <div><dt>GESTT remplis</dt><dd>${summary.gesttCount}</dd></div>
    </dl>
    <p class="annual-summary-note">HS acquises avec majorations. GESTT correspond aux cases cochées.</p>`;
}

function handleAnnualSummaryClick(event) {
  const button = event.target.closest('button[data-annual-year]');
  if (!button || !/^\d{4}$/.test(button.dataset.annualYear)) {
    return;
  }
  const year = button.dataset.annualYear;
  annualSummaryOpen = annualSummaryYear === year ? !annualSummaryOpen : true;
  annualSummaryYear = year;
  renderAnnualSummary();
}

function renderHistory() {
  renderAnnualSummary();
  const entries = validEntries().sort((a, b) => b.date.localeCompare(a.date));
  const count = entries.length;
  elements.historyCount.textContent = count === 0
    ? 'Les semaines apparaissent ici après votre première saisie.'
    : `${count} journée${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''} sur cet appareil.`;
  elements.emptyHistory.hidden = count > 0;
  elements.exportButton.disabled = count === 0;

  const groups = new Map();
  for (const entry of entries) {
    const weekStart = getWeekStart(entry.date);
    if (!groups.has(weekStart)) {
      groups.set(weekStart, []);
    }
    groups.get(weekStart).push(entry);
  }

  elements.historyList.innerHTML = [...groups.entries()].map(([weekStart, weekEntries]) => {
    const workedMinutes = weekEntries.reduce((total, entry) => total + calculateEntry(entry, data.settings.dailyMinutes).workedMinutes, 0);
    const overtimeMinutes = getEntriesHsMinutes(weekEntries, data.settings);
    const overtimeText = overtimeMinutes > 0
      ? `${formatSignedDuration(overtimeMinutes)} de HS`
      : 'Aucune HS';
    return `<section class="week-group">
      <div class="week-header">
        <div>
          <h3>Semaine ${getWeekNumber(weekStart)} — du ${escapeHtml(formatShortDate(weekStart))}</h3>
          <p>${overtimeText}</p>
        </div>
        <span class="week-total">${formatDuration(workedMinutes)}<small>${weekEntries.length} jour${weekEntries.length > 1 ? 's' : ''}</small></span>
      </div>
      ${weekEntries.map((entry) => renderEntry(entry)).join('')}
    </section>`;
  }).join('');
}

function renderAll() {
  renderSummary();
  renderHistory();
  renderAgenda();
  renderBalances();
}

function renderSettings() {
  elements.dailyHours.value = formatDurationInput(data.settings.dailyMinutes);
  elements.weeklyHours.value = formatDurationInput(data.settings.weeklyMinutes);
  elements.scheduleEnabled.checked = data.settings.scheduleEnabled;
  elements.referenceWeek.value = data.settings.referenceWeek;
  elements.frenchHolidays.checked = data.settings.frenchHolidays;
  elements.leaveDayHours.value = formatDurationInput(data.settings.leaveDayMinutes);
  elements.quotaCA.value = String(data.settings.quotas.CA);
  elements.quotaCAS.value = String(data.settings.quotas.CAS);
  elements.quotaRTT.value = String(data.settings.quotas.RTT);
  updateInitialHsField();
}

function updateInitialHsField() {
  elements.initialHSYear.textContent = balanceYear;
  elements.initialHS.value = formatDurationInput(data.settings.hsOpeningByYear[balanceYear] || 0);
}

function toggleLunchFields() {
  const continuous = elements.continuousDay.checked;
  elements.lunchFields.hidden = continuous;
  elements.lunchStart.disabled = continuous;
  elements.lunchEnd.disabled = continuous;
  elements.lunchStart.required = !continuous;
  elements.lunchEnd.required = !continuous;
}

function plannedEntry(date) {
  const info = getDayInfo(date);
  if (info.holiday || info.leave === 'full' || !info.schedule?.entry) {
    return null;
  }
  const entry = { ...info.schedule.entry };
  if (!info.leaveEntry) {
    return entry;
  }
  if (info.leave === 'am' || info.leave === 'pm') {
    const { periods, pause } = info.schedule;
    if (info.leave === 'am') {
      entry.start = periods.length > 1 ? periods[1][0] : pause?.[1] || periods[0][0];
      entry.end = periods[periods.length - 1][1];
    } else {
      entry.start = periods[0][0];
      entry.end = periods.length > 1 ? periods[0][1] : pause?.[0] || periods[periods.length - 1][1];
    }
    entry.continuous = true;
    entry.lunchStart = '';
    entry.lunchEnd = '';
  }
  if (info.leave === 'hours') {
    entry.end = shiftTime(entry.end, -info.leaveEntry.minutes);
    if (!entry.end || validateEntry(entry).length > 0) {
      return null;
    }
  }
  return entry;
}

function isGesttEligible(entry) {
  if (typeof entry.gesttEligible === 'boolean') {
    return entry.gesttEligible;
  }
  const planned = plannedEntry(entry.date);
  if (!planned) {
    return true;
  }
  return entry.start !== planned.start ||
    entry.end !== planned.end ||
    Boolean(entry.continuous) !== Boolean(planned.continuous) ||
    (entry.lunchStart || '') !== (planned.lunchStart || '') ||
    (entry.lunchEnd || '') !== (planned.lunchEnd || '');
}

function updateScheduleHint() {
  const date = elements.entryDate.value;
  if (!isDateKey(date)) {
    elements.scheduleHint.textContent = '';
    return;
  }
  const info = getDayInfo(date);
  const hints = [];
  if (info.holiday) {
    hints.push(`Férié : ${info.holiday}`);
  }
  if (info.leaveEntry) {
    hints.push(leaveDescription(info.leaveEntry));
  }
  const scheduled = scheduleText(info.schedule);
  if (scheduled && !info.holiday && info.leave !== 'full') {
    hints.push(scheduled);
  }
  if (info.leave === 'hours') {
    hints.push(plannedEntry(date)
      ? `Fin proposée ajustée de ${formatDuration(info.leaveEntry.minutes)}.`
      : 'Saisie manuelle des heures travaillées nécessaire.');
  }
  if (info.actual) {
    hints.push('Journée déjà enregistrée');
  }
  elements.scheduleHint.textContent = hints.join(' • ');
}

function applyDateToForm(date) {
  if (!isDateKey(date)) {
    return;
  }
  const entry = data.entries[date] || plannedEntry(date);
  elements.startTime.value = entry?.start || '';
  elements.endTime.value = entry?.end || '';
  elements.continuousDay.checked = Boolean(entry?.continuous);
  elements.rappelService.checked = Boolean(entry?.rappel);
  elements.lunchStart.value = entry?.lunchStart || '';
  elements.lunchEnd.value = entry?.lunchEnd || '';
  toggleLunchFields();
  updateScheduleHint();
  renderSummary();
}

function selectDate(date, updateForm = true) {
  if (!isDateKey(date)) {
    return;
  }
  selectedDate = date;
  agendaCursor = `${date.slice(0, 7)}-01`;
  const nextYear = date.slice(0, 4);
  if (nextYear !== balanceYear) {
    balanceYear = nextYear;
    updateInitialHsField();
  }
  if (updateForm) {
    elements.entryDate.value = date;
    if (!editingDate) {
      applyDateToForm(date);
    } else {
      updateScheduleHint();
      renderSummary();
    }
  }
  renderAgenda();
  renderBalances();
}

function changeMonth(amount) {
  const date = new Date(`${agendaCursor}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  agendaCursor = date.toISOString().slice(0, 10);
  selectedDate = agendaCursor;
  const nextYear = agendaCursor.slice(0, 4);
  if (nextYear !== balanceYear) {
    balanceYear = nextYear;
    updateInitialHsField();
  }
  renderAgenda();
  renderBalances();
}

function resetEntryForm() {
  editingDate = null;
  elements.entryForm.reset();
  const today = localDateKey();
  elements.entryDate.value = today;
  elements.submitButton.textContent = 'Enregistrer';
  elements.cancelEdit.hidden = true;
  clearError(elements.formError);
  selectDate(today, true);
}

function startEdit(date) {
  const entry = data.entries[date];
  if (!entry) {
    return;
  }
  showPage('agenda');
  editingDate = date;
  elements.entryDate.value = entry.date;
  elements.startTime.value = entry.start;
  elements.endTime.value = entry.end;
  elements.continuousDay.checked = Boolean(entry.continuous);
  elements.rappelService.checked = Boolean(entry.rappel);
  elements.lunchStart.value = entry.lunchStart || '';
  elements.lunchEnd.value = entry.lunchEnd || '';
  elements.submitButton.textContent = 'Mettre à jour';
  elements.cancelEdit.hidden = false;
  clearError(elements.formError);
  toggleLunchFields();
  selectDate(date, false);
  updateScheduleHint();
  renderSummary();
  elements.entryForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function handleEntrySubmit(event) {
  event.preventDefault();
  const entry = {
    date: elements.entryDate.value,
    start: elements.startTime.value,
    end: elements.endTime.value,
    continuous: elements.continuousDay.checked,
    rappel: elements.rappelService.checked,
    lunchStart: elements.lunchStart.value,
    lunchEnd: elements.lunchEnd.value
  };
  const gesttEligible = isGesttEligible(entry);
  const gestt = gesttEligible && Boolean(
    data.entries[elements.entryDate.value]?.gestt ||
    (editingDate && data.entries[editingDate]?.gestt)
  );
  entry.gestt = gestt;
  entry.gesttEligible = gesttEligible;
  const errors = validateEntry(entry);
  if (errors.length > 0) {
    showError(elements.formError, errors.join(' '));
    return;
  }
  if (data.entries[entry.date] && editingDate !== entry.date && !window.confirm('Une journée existe déjà à cette date. Voulez-vous la remplacer ?')) {
    return;
  }

  const previousData = data;
  const nextEntries = { ...data.entries };
  if (editingDate && editingDate !== entry.date) {
    delete nextEntries[editingDate];
  }
  nextEntries[entry.date] = entry;
  data = { ...data, entries: nextEntries };
  if (!saveData()) {
    data = previousData;
    showError(elements.formError, 'Impossible d’enregistrer sur cet appareil. Vérifiez l’espace de stockage du navigateur.');
    return;
  }

  const message = editingDate ? 'Journée mise à jour.' : 'Journée enregistrée.';
  renderAll();
  resetEntryForm();
  showToast(message);
}

function handleHistoryClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }
  const { action, date } = button.dataset;
  if (action === 'edit') {
    startEdit(date);
    return;
  }
  if (action === 'delete' && window.confirm(`Supprimer la journée du ${formatDate(date)} ?`)) {
    const previousData = data;
    const nextEntries = { ...data.entries };
    delete nextEntries[date];
    data = { ...data, entries: nextEntries };
    if (!saveData()) {
      data = previousData;
      showToast('La suppression a échoué.');
      return;
    }
    if (editingDate === date) {
      resetEntryForm();
    }
    renderAll();
    showToast('Journée supprimée.');
  }
}

function handleHistoryChange(event) {
  const checkbox = event.target.closest('input[data-gestt-date]');
  if (!checkbox) {
    return;
  }
  const date = checkbox.dataset.gesttDate;
  const entry = data.entries[date];
  if (!entry) {
    return;
  }
  const previousData = data;
  const entries = { ...data.entries, [date]: { ...entry, gestt: checkbox.checked } };
  data = { ...data, entries };
  if (!saveData()) {
    data = previousData;
    renderAll();
    showToast('La mise à jour de GESTT a échoué.');
    return;
  }
  renderAll();
  showToast(checkbox.checked ? 'GESTT coché pour cette journée.' : 'GESTT décoché pour cette journée.');
}

function handleAgendaClick(event) {
  const button = event.target.closest('button[data-agenda-date]');
  if (button) {
    selectDate(button.dataset.agendaDate, true);
  }
}

function updateLeaveTypeOptions() {
  const hs = elements.leaveType.value === 'HS';
  const current = elements.leaveUnit.value || 'full';
  elements.leaveUnit.innerHTML = `<option value="full">Journée entière</option>${hs ? '<option value="am">Demi-journée matin</option><option value="pm">Demi-journée après-midi</option><option value="hours">Heures de congé</option>' : ''}`;
  elements.leaveUnit.value = hs && ['full', 'am', 'pm', 'hours'].includes(current) ? current : 'full';
  elements.leaveTypeHint.textContent = hs
    ? 'HS : journée entière, demi-journée ou heures.'
    : 'CA, CAS et RTT : journée entière uniquement.';
  toggleLeaveHours();
}

function toggleLeaveHours() {
  const hours = elements.leaveType.value === 'HS' && elements.leaveUnit.value === 'hours';
  elements.leaveHoursField.hidden = !hours;
  elements.leaveHours.required = hours;
}

function handleLeaveSubmit(event) {
  event.preventDefault();
  const type = elements.leaveType.value;
  const unit = elements.leaveUnit.value;
  if (!LEAVE_TYPES.includes(type) || !Object.hasOwn(UNIT_LABELS, unit)) {
    showError(elements.leaveError, 'Choisissez un type et une durée de congé valides.');
    return;
  }
  if (type !== 'HS' && unit !== 'full') {
    showError(elements.leaveError, 'CA, CAS et RTT sont réservées à la journée entière. Seuls les HS acceptent une demi-journée ou des heures.');
    return;
  }
  let minutes = unit === 'full' ? data.settings.leaveDayMinutes : Math.round(data.settings.leaveDayMinutes / 2);
  if (unit === 'hours') {
    minutes = hoursToMinutes(elements.leaveHours.value);
    if (minutes === null || minutes <= 0 || minutes > 1440) {
      showError(elements.leaveError, 'Saisissez une durée valide au format HH:MM, supérieure à zéro et ne dépassant pas 24:00.');
      return;
    }
  }
  const info = getDayInfo(selectedDate);
  if (info.holiday) {
    showError(elements.leaveError, 'Ce jour est déjà férié.');
    return;
  }
  if (data.leaves[selectedDate] && !window.confirm('Un congé existe déjà à cette date. Voulez-vous le remplacer ?')) {
    return;
  }

  const previousData = data;
  const leaves = { ...data.leaves, [selectedDate]: { type, unit, minutes } };
  data = { ...data, leaves };
  if (!saveData()) {
    data = previousData;
    showError(elements.leaveError, 'Impossible d’enregistrer le congé.');
    return;
  }
  clearError(elements.leaveError);
  elements.leaveHours.value = '';
  if (!editingDate) {
    applyDateToForm(selectedDate);
  }
  renderAll();
  showToast('Congé ajouté à l’agenda.');
}

function handleLeaveClick(event) {
  const button = event.target.closest('button[data-remove-leave]');
  if (!button) {
    return;
  }
  const date = button.dataset.removeLeave;
  if (!data.leaves[date]) {
    showToast('Aucun congé à retirer pour cette date.');
    return;
  }
  const previousData = data;
  const leaves = { ...data.leaves };
  delete leaves[date];
  data = { ...data, leaves };
  if (!saveData()) {
    data = previousData;
    showToast('Impossible de retirer le congé.');
    return;
  }
  if (date === selectedDate && !editingDate) {
    applyDateToForm(date);
  }
  renderAll();
  showToast('Congé retiré.');
}

function handleSettingsSubmit(event) {
  event.preventDefault();
  const dailyMinutes = hoursToMinutes(elements.dailyHours.value);
  const weeklyMinutes = hoursToMinutes(elements.weeklyHours.value);
  const scheduleEnabled = elements.scheduleEnabled.checked;
  const referenceWeek = elements.referenceWeek.value;
  const frenchHolidays = elements.frenchHolidays.checked;
  const leaveDayMinutes = hoursToMinutes(elements.leaveDayHours.value);
  const initialHSMinutes = hoursToMinutes(elements.initialHS.value || 0);
  const quotas = {
    CA: quotaValue(elements.quotaCA.value, null),
    CAS: quotaValue(elements.quotaCAS.value, null),
    RTT: quotaValue(elements.quotaRTT.value, null)
  };
  if (dailyMinutes === null || dailyMinutes <= 0 || dailyMinutes > 1440) {
    showError(elements.settingsError, 'Saisissez une durée quotidienne valide au format HH:MM, supérieure à zéro et ne dépassant pas 24:00.');
    return;
  }
  if (weeklyMinutes === null || weeklyMinutes <= 0) {
    showError(elements.settingsError, 'Saisissez une durée hebdomadaire valide au format HH:MM, supérieure à zéro.');
    return;
  }
  if (scheduleEnabled && !isDateKey(referenceWeek)) {
    showError(elements.settingsError, 'Choisissez une date valide pour la semaine A de référence.');
    return;
  }
  if (leaveDayMinutes === null || leaveDayMinutes <= 0 || leaveDayMinutes > 1440) {
    showError(elements.settingsError, 'Saisissez une valeur valide au format HH:MM pour la journée de congé.');
    return;
  }
  if (Object.values(quotas).some((value) => value === null)) {
    showError(elements.settingsError, 'Saisissez des quotas annuels valides pour CA, CAS et RTT.');
    return;
  }
  if (initialHSMinutes === null) {
    showError(elements.settingsError, 'Saisissez un solde initial HS valide au format HH:MM, supérieur ou égal à zéro.');
    return;
  }

  const previousData = data;
  data = {
    ...data,
    settings: {
      ...data.settings,
      dailyMinutes,
      weeklyMinutes,
      scheduleEnabled,
      referenceWeek,
      frenchHolidays,
      leaveDayMinutes,
      quotas,
      hsBalanceVersion: HS_BALANCE_VERSION,
      hsOpeningByYear: { ...data.settings.hsOpeningByYear, [balanceYear]: initialHSMinutes }
    }
  };
  if (!saveData()) {
    data = previousData;
    showError(elements.settingsError, 'Impossible d’enregistrer les réglages sur cet appareil.');
    return;
  }
  clearError(elements.settingsError);
  if (!editingDate) {
    applyDateToForm(elements.entryDate.value);
  }
  renderAll();
  showToast('Réglages enregistrés.');
}

function exportCsv() {
  const entries = validEntries();
  if (entries.length === 0) {
    showToast('Aucune journée à exporter.');
    return;
  }
  const blob = new Blob(['\uFEFF', createCsv(entries, data.settings)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `suivi-heures-${localDateKey()}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  showToast('Export CSV préparé.');
}

function updateNetworkStatus() {
  const online = navigator.onLine;
  elements.networkStatus.textContent = online ? 'En ligne' : 'Hors ligne';
  elements.networkStatus.classList.toggle('offline', !online);
}

async function handleInstall() {
  if (!installPrompt) {
    return;
  }
  installPrompt.prompt();
  const choice = await installPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    showToast('Application installée.');
  }
  installPrompt = null;
  elements.installButton.hidden = true;
}

function initialize() {
  const today = localDateKey();
  elements.entryDate.value = today;
  showPage('agenda');
  renderSettings();
  if (!elements.leaveType.value) {
    elements.leaveType.value = 'CA';
  }
  if (!elements.leaveUnit.value) {
    elements.leaveUnit.value = 'full';
  }
  updateLeaveTypeOptions();
  applyDateToForm(today);
  renderAll();
  updateNetworkStatus();

  elements.tabAgenda.addEventListener('click', () => showPage('agenda'));
  elements.tabBalances.addEventListener('click', () => showPage('balances'));
  elements.tabTotals.addEventListener('click', () => showPage('totals'));
  elements.tabSettings.addEventListener('click', () => showPage('settings'));
  elements.entryForm.addEventListener('submit', handleEntrySubmit);
  elements.entryDate.addEventListener('input', () => selectDate(elements.entryDate.value, true));
  elements.continuousDay.addEventListener('change', toggleLunchFields);
  elements.cancelEdit.addEventListener('click', resetEntryForm);
  elements.historyList.addEventListener('click', handleHistoryClick);
  elements.historyList.addEventListener('change', handleHistoryChange);
  elements.annualSummaryYears.addEventListener('click', handleAnnualSummaryClick);
  elements.agendaGrid.addEventListener('click', handleAgendaClick);
  elements.currentLeave.addEventListener('click', handleLeaveClick);
  elements.leaveForm.addEventListener('submit', handleLeaveSubmit);
  elements.leaveType.addEventListener('change', updateLeaveTypeOptions);
  elements.leaveUnit.addEventListener('change', toggleLeaveHours);
  elements.previousMonth.addEventListener('click', () => changeMonth(-1));
  elements.nextMonth.addEventListener('click', () => changeMonth(1));
  elements.settingsForm.addEventListener('submit', handleSettingsSubmit);
  elements.exportButton.addEventListener('click', exportCsv);
  elements.installButton.addEventListener('click', handleInstall);
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    elements.installButton.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    elements.installButton.hidden = true;
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js?v=23').catch(() => {
        showToast('Le mode hors ligne n’a pas pu être activé.');
      });
    }, { once: true });
  }
}

initialize();
