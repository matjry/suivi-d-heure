import {
  DEFAULT_SETTINGS,
  calculateEntry,
  createCsv,
  formatDuration,
  formatSignedDuration,
  getFrenchHoliday,
  getMonthGrid,
  getSchedule,
  getWeekStart,
  hoursToMinutes,
  isDateKey,
  localDateKey,
  summarizeEntries,
  validateEntry
} from './core.js';

const STORAGE_KEY = 'suivi-heures:v1';
const LEAVE_LABELS = {
  full: 'Congé — journée entière',
  am: 'Congé — demi-journée le matin',
  pm: 'Congé — demi-journée l’après-midi'
};
const byId = (id) => document.getElementById(id);
const elements = {
  entryForm: byId('entryForm'),
  entryDate: byId('entryDate'),
  startTime: byId('startTime'),
  endTime: byId('endTime'),
  continuousDay: byId('continuousDay'),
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
  emptyHistory: byId('emptyHistory'),
  exportButton: byId('exportButton'),
  settingsForm: byId('settingsForm'),
  dailyHours: byId('dailyHours'),
  weeklyHours: byId('weeklyHours'),
  scheduleEnabled: byId('scheduleEnabled'),
  referenceWeek: byId('referenceWeek'),
  frenchHolidays: byId('frenchHolidays'),
  settingsError: byId('settingsError'),
  installButton: byId('installButton'),
  networkStatus: byId('networkStatus'),
  toast: byId('toast')
};

let data = loadData();
let editingDate = null;
let selectedDate = localDateKey();
let agendaCursor = `${selectedDate.slice(0, 7)}-01`;
let installPrompt = null;
let toastTimer = null;

function freshData() {
  const today = localDateKey();
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      scheduleEnabled: true,
      referenceWeek: getWeekStart(today),
      frenchHolidays: true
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
    const dailyMinutes = Number(parsed.settings?.dailyMinutes);
    const weeklyMinutes = Number(parsed.settings?.weeklyMinutes);
    const leaves = parsed.leaves && typeof parsed.leaves === 'object' && !Array.isArray(parsed.leaves)
      ? Object.fromEntries(Object.entries(parsed.leaves).filter(([date, value]) => isDateKey(date) && Object.hasOwn(LEAVE_LABELS, value)))
      : {};
    return {
      settings: {
        dailyMinutes: Number.isFinite(dailyMinutes) && dailyMinutes >= 0 ? dailyMinutes : DEFAULT_SETTINGS.dailyMinutes,
        weeklyMinutes: Number.isFinite(weeklyMinutes) && weeklyMinutes >= 0 ? weeklyMinutes : DEFAULT_SETTINGS.weeklyMinutes,
        scheduleEnabled: typeof parsed.settings?.scheduleEnabled === 'boolean' ? parsed.settings.scheduleEnabled : defaults.settings.scheduleEnabled,
        referenceWeek: isDateKey(parsed.settings?.referenceWeek) ? parsed.settings.referenceWeek : defaults.settings.referenceWeek,
        frenchHolidays: typeof parsed.settings?.frenchHolidays === 'boolean' ? parsed.settings.frenchHolidays : defaults.settings.frenchHolidays
      },
      entries: parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {},
      leaves
    };
  } catch {
    return defaults;
  }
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

function validEntries() {
  return Object.values(data.entries).filter((entry) => isDateKey(entry.date) && validateEntry(entry).length === 0);
}

function getDayInfo(date) {
  const actual = data.entries[date] && validateEntry(data.entries[date]).length === 0 ? data.entries[date] : null;
  const schedule = getSchedule(date, data.settings);
  const holiday = data.settings.frenchHolidays ? getFrenchHoliday(date) : null;
  const leave = data.leaves[date] || null;
  return {
    date,
    actual,
    schedule,
    holiday,
    leave,
    work: Boolean(actual || schedule?.entry)
  };
}

function scheduleText(schedule) {
  if (!schedule) {
    return '';
  }
  const periods = schedule.periods.map(([start, end]) => `${start}–${end}`).join(' puis ');
  const pause = schedule.pause ? ` • Pause ${schedule.pause[0]}–${schedule.pause[1]}` : '';
  return `Semaine ${schedule.week}${periods ? ` — ${periods}${pause}` : ' — repos'}`;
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
    ? `${formatSignedDuration(week.overtimeMinutes)} d’heures supplémentaires`
    : 'Aucune heure supplémentaire';
  elements.summaryWeekOvertime.classList.toggle('has-overtime', week.overtimeMinutes > 0);
  elements.summaryMonthTitle.textContent = formatMonth(month.key);
  elements.summaryMonthTotal.textContent = formatDuration(month.workedMinutes);
  elements.summaryMonthOvertime.textContent = month.dailyOvertimeMinutes > 0
    ? `${formatSignedDuration(month.dailyOvertimeMinutes)} de dépassement journalier`
    : 'Aucun dépassement journalier';
  elements.summaryMonthOvertime.classList.toggle('has-overtime', month.dailyOvertimeMinutes > 0);
}

function renderDayDetails() {
  const info = getDayInfo(selectedDate);
  const statuses = [];
  if (info.holiday) {
    statuses.push(`Férié : ${info.holiday}`);
  }
  if (info.leave) {
    statuses.push(LEAVE_LABELS[info.leave]);
  }
  if (info.actual) {
    statuses.push(`Journée saisie : ${formatDuration(calculateEntry(info.actual, data.settings.dailyMinutes).workedMinutes)}`);
  }
  if (statuses.length === 0) {
    statuses.push(info.work ? 'Jour de travail prévu' : 'Jour non travaillé');
  }
  elements.selectedDateLabel.textContent = formatFullDate(selectedDate);
  elements.selectedDayStatus.textContent = statuses.join(' • ');
  elements.selectedDaySchedule.textContent = info.holiday || info.leave === 'full'
    ? 'Aucun horaire prérempli.'
    : scheduleText(info.schedule) || (info.actual ? `Horaire saisi : ${info.actual.start}–${info.actual.end}` : 'Aucun horaire alterné configuré.');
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
    const classes = ['agenda-day'];
    let label = '';
    let status = 'Jour non travaillé';
    if (info.holiday) {
      classes.push('holiday');
      label = 'Férié';
      status = `Férié : ${info.holiday}`;
    } else if (info.leave) {
      classes.push(`leave-${info.leave}`);
      label = info.leave === 'full' ? 'Congé' : info.leave === 'am' ? 'AM' : 'PM';
      status = LEAVE_LABELS[info.leave];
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
    const aria = `${formatDate(date)} : ${status}`;
    return `<button type="button" class="${classes.join(' ')}" data-agenda-date="${date}" aria-label="${escapeHtml(aria)}" aria-pressed="${date === selectedDate}">
      <span class="day-number">${Number(date.slice(-2))}</span>
      ${label ? `<span class="day-status-label">${label}</span>` : ''}
      ${info.actual ? '<span class="entry-dot" aria-hidden="true"></span>' : ''}
    </button>`;
  }).join('');
  renderDayDetails();
}

function renderEntry(entry) {
  const calculated = calculateEntry(entry, data.settings.dailyMinutes);
  const pause = entry.continuous
    ? 'Journée continue'
    : `Pause : ${formatDuration(calculated.pauseMinutes)} (${escapeHtml(entry.lunchStart)}–${escapeHtml(entry.lunchEnd)})`;
  const overtime = calculated.overtimeMinutes > 0
    ? `<span class="entry-overtime">${formatSignedDuration(calculated.overtimeMinutes)} de dépassement</span>`
    : '';
  const date = escapeHtml(entry.date);

  return `<article class="entry">
    <div>
      <h4 class="entry-date">${escapeHtml(formatDate(entry.date))}</h4>
      <p class="entry-times">${escapeHtml(entry.start)} → ${escapeHtml(entry.end)}</p>
      <p class="entry-pause">${pause}</p>
    </div>
    <p class="entry-worked">${formatDuration(calculated.workedMinutes)}${overtime}</p>
    <div class="entry-actions">
      <button class="button secondary-button" type="button" data-action="edit" data-date="${date}">Modifier</button>
      <button class="button secondary-button delete-button" type="button" data-action="delete" data-date="${date}">Supprimer</button>
    </div>
  </article>`;
}

function renderHistory() {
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
    const overtimeMinutes = Math.max(0, workedMinutes - data.settings.weeklyMinutes);
    const overtimeText = overtimeMinutes > 0
      ? `${formatSignedDuration(overtimeMinutes)} d’heures supplémentaires`
      : 'Aucune heure supplémentaire';
    return `<section class="week-group">
      <div class="week-header">
        <div>
          <h3>Semaine du ${escapeHtml(formatShortDate(weekStart))}</h3>
          <p>${overtimeText}</p>
        </div>
        <span class="week-total">${formatDuration(workedMinutes)}<small>${weekEntries.length} jour${weekEntries.length > 1 ? 's' : ''}</small></span>
      </div>
      ${weekEntries.map(renderEntry).join('')}
    </section>`;
  }).join('');
}

function renderAll() {
  renderSummary();
  renderHistory();
  renderAgenda();
}

function renderSettings() {
  elements.dailyHours.value = String(data.settings.dailyMinutes / 60);
  elements.weeklyHours.value = String(data.settings.weeklyMinutes / 60);
  elements.scheduleEnabled.checked = data.settings.scheduleEnabled;
  elements.referenceWeek.value = data.settings.referenceWeek;
  elements.frenchHolidays.checked = data.settings.frenchHolidays;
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
  if (!info.leave) {
    return entry;
  }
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
  return entry;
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
  if (info.leave) {
    hints.push(LEAVE_LABELS[info.leave]);
  }
  const scheduled = scheduleText(info.schedule);
  if (scheduled && !info.holiday && info.leave !== 'full') {
    hints.push(scheduled);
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
}

function changeMonth(amount) {
  const date = new Date(`${agendaCursor}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  agendaCursor = date.toISOString().slice(0, 10);
  selectedDate = agendaCursor;
  renderAgenda();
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
  editingDate = date;
  elements.entryDate.value = entry.date;
  elements.startTime.value = entry.start;
  elements.endTime.value = entry.end;
  elements.continuousDay.checked = Boolean(entry.continuous);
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
    lunchStart: elements.lunchStart.value,
    lunchEnd: elements.lunchEnd.value
  };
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

function handleAgendaClick(event) {
  const button = event.target.closest('button[data-agenda-date]');
  if (button) {
    selectDate(button.dataset.agendaDate, true);
  }
}

function handleLeaveClick(event) {
  const button = event.target.closest('button[data-leave]');
  if (!button) {
    return;
  }
  const value = button.dataset.leave;
  const info = getDayInfo(selectedDate);
  if (value !== 'remove' && info.holiday) {
    showToast('Ce jour est déjà férié.');
    return;
  }
  if (value === 'remove' && !info.leave) {
    showToast('Aucun congé à retirer pour cette date.');
    return;
  }

  const previousData = data;
  const leaves = { ...data.leaves };
  if (value === 'remove') {
    delete leaves[selectedDate];
  } else {
    leaves[selectedDate] = value;
  }
  data = { ...data, leaves };
  if (!saveData()) {
    data = previousData;
    showToast('Impossible d’enregistrer le congé.');
    return;
  }
  if (!editingDate) {
    applyDateToForm(selectedDate);
  }
  renderAll();
  showToast(value === 'remove' ? 'Congé retiré.' : 'Congé ajouté à l’agenda.');
}

function handleSettingsSubmit(event) {
  event.preventDefault();
  const dailyMinutes = hoursToMinutes(elements.dailyHours.value);
  const weeklyMinutes = hoursToMinutes(elements.weeklyHours.value);
  const scheduleEnabled = elements.scheduleEnabled.checked;
  const referenceWeek = elements.referenceWeek.value;
  const frenchHolidays = elements.frenchHolidays.checked;
  if (dailyMinutes === null || dailyMinutes <= 0 || dailyMinutes > 1440) {
    showError(elements.settingsError, 'Saisissez une durée quotidienne supérieure à zéro et ne dépassant pas 24 heures.');
    return;
  }
  if (weeklyMinutes === null || weeklyMinutes <= 0) {
    showError(elements.settingsError, 'Saisissez une durée hebdomadaire supérieure à zéro.');
    return;
  }
  if (scheduleEnabled && !isDateKey(referenceWeek)) {
    showError(elements.settingsError, 'Choisissez une date valide pour la semaine A de référence.');
    return;
  }

  const previousData = data;
  data = {
    ...data,
    settings: { ...data.settings, dailyMinutes, weeklyMinutes, scheduleEnabled, referenceWeek, frenchHolidays }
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
  renderSettings();
  applyDateToForm(today);
  renderAll();
  updateNetworkStatus();

  elements.entryForm.addEventListener('submit', handleEntrySubmit);
  elements.entryDate.addEventListener('input', () => selectDate(elements.entryDate.value, true));
  elements.continuousDay.addEventListener('change', toggleLunchFields);
  elements.cancelEdit.addEventListener('click', resetEntryForm);
  elements.historyList.addEventListener('click', handleHistoryClick);
  elements.agendaGrid.addEventListener('click', handleAgendaClick);
  elements.dayDetails.addEventListener('click', handleLeaveClick);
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
      navigator.serviceWorker.register('./sw.js').catch(() => {
        showToast('Le mode hors ligne n’a pas pu être activé.');
      });
    }, { once: true });
  }
}

initialize();
