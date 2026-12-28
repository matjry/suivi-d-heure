import {
  DEFAULT_SETTINGS,
  calculateEntry,
  createCsv,
  formatDuration,
  formatSignedDuration,
  getWeekStart,
  hoursToMinutes,
  isDateKey,
  localDateKey,
  summarizeEntries,
  validateEntry
} from './core.js';

const STORAGE_KEY = 'suivi-heures:v1';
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
  formError: byId('formError'),
  submitButton: byId('submitButton'),
  cancelEdit: byId('cancelEdit'),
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
  settingsError: byId('settingsError'),
  installButton: byId('installButton'),
  networkStatus: byId('networkStatus'),
  toast: byId('toast')
};

let data = loadData();
let editingDate = null;
let installPrompt = null;
let toastTimer = null;

function freshData() {
  return { settings: { ...DEFAULT_SETTINGS }, entries: {} };
}

function loadData() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') {
      return freshData();
    }
    const dailyMinutes = Number(parsed.settings?.dailyMinutes);
    const weeklyMinutes = Number(parsed.settings?.weeklyMinutes);
    return {
      settings: {
        dailyMinutes: Number.isFinite(dailyMinutes) && dailyMinutes >= 0 ? dailyMinutes : DEFAULT_SETTINGS.dailyMinutes,
        weeklyMinutes: Number.isFinite(weeklyMinutes) && weeklyMinutes >= 0 ? weeklyMinutes : DEFAULT_SETTINGS.weeklyMinutes
      },
      entries: parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {}
    };
  } catch {
    return freshData();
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
}

function renderSettings() {
  elements.dailyHours.value = String(data.settings.dailyMinutes / 60);
  elements.weeklyHours.value = String(data.settings.weeklyMinutes / 60);
}

function toggleLunchFields() {
  const continuous = elements.continuousDay.checked;
  elements.lunchFields.hidden = continuous;
  elements.lunchStart.disabled = continuous;
  elements.lunchEnd.disabled = continuous;
  elements.lunchStart.required = !continuous;
  elements.lunchEnd.required = !continuous;
}

function resetEntryForm() {
  editingDate = null;
  elements.entryForm.reset();
  elements.entryDate.value = localDateKey();
  elements.submitButton.textContent = 'Enregistrer';
  elements.cancelEdit.hidden = true;
  clearError(elements.formError);
  toggleLunchFields();
  renderSummary();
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

function handleSettingsSubmit(event) {
  event.preventDefault();
  const dailyMinutes = hoursToMinutes(elements.dailyHours.value);
  const weeklyMinutes = hoursToMinutes(elements.weeklyHours.value);
  if (dailyMinutes === null || dailyMinutes <= 0 || dailyMinutes > 1440) {
    showError(elements.settingsError, 'Saisissez une durée quotidienne entre 0 et 24 heures.');
    return;
  }
  if (weeklyMinutes === null || weeklyMinutes <= 0) {
    showError(elements.settingsError, 'Saisissez une durée hebdomadaire supérieure à zéro.');
    return;
  }

  const previousData = data;
  data = { ...data, settings: { dailyMinutes, weeklyMinutes } };
  if (!saveData()) {
    data = previousData;
    showError(elements.settingsError, 'Impossible d’enregistrer les réglages sur cet appareil.');
    return;
  }
  clearError(elements.settingsError);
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
  elements.entryDate.value = localDateKey();
  renderSettings();
  toggleLunchFields();
  renderAll();
  updateNetworkStatus();

  elements.entryForm.addEventListener('submit', handleEntrySubmit);
  elements.entryDate.addEventListener('input', renderSummary);
  elements.continuousDay.addEventListener('change', toggleLunchFields);
  elements.cancelEdit.addEventListener('click', resetEntryForm);
  elements.historyList.addEventListener('click', handleHistoryClick);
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
