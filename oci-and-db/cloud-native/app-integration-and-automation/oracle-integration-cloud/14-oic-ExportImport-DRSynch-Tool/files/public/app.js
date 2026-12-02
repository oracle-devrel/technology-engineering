const sides = ['source', 'target'];
const state = Object.fromEntries(sides.map(side => [side, {
  connected: false, activeType: 'integration', artifacts: { integration: [], project: [], connection: [] },
  loaded: { integration: false, project: false, connection: false }, selected: new Map(), query: '', status: ''
}]));

const panels = Object.fromEntries(sides.map(side => [side, document.querySelector(`[data-side="${side}"]`)]));
const alertBox = document.querySelector('#global-alert');
const connectionDialog = document.querySelector('#connection-dialog');
const connectionForm = document.querySelector('#connection-form');
const conflictDialog = document.querySelector('#conflict-dialog');
const progressDialog = document.querySelector('#progress-dialog');
const deleteDialog = document.querySelector('#delete-dialog');
const projectDialog = document.querySelector('#project-dialog');
let syncPlan = null;
let syncJobId = null;
let syncBusy = false;
let connectingSide = null;
let deletingSide = null;
let projectContext = null;

function emptyProjectData() {
  return { integration: [], connection: [], loaded: { integration: false, connection: false } };
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json', ...(options.headers || {}) } : options.headers,
    credentials: 'same-origin'
  });
  if (!response.ok) {
    let payload;
    try { payload = await response.json(); } catch {}
    const error = new Error(payload?.error?.message || `Request failed (${response.status}).`);
    error.code = payload?.error?.code;
    error.details = payload?.error?.details;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

function showError(error) {
  alertBox.textContent = error?.details ? `${error.message} ${error.details}` : (error?.message || 'Something went wrong.');
  alertBox.hidden = false;
  alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearError() { alertBox.hidden = true; alertBox.textContent = ''; }
function key(item) { return `${item.type}:${item.id}`.toLowerCase(); }
function isActivated(item) { return /activ/i.test(String(item.status || '')) && !/deactiv/i.test(String(item.status || '')); }
function iconFor(item) {
  if (item.type === 'project') return '▣';
  if (item.type === 'connection') return '⛓';
  return '⇄';
}

function setConnection(side, connection) {
  syncPlan = null;
  const current = state[side];
  current.connected = Boolean(connection.connected);
  if (current.connected) {
    current.label = connection.label;
    current.baseUrl = connection.baseUrl;
  } else {
    current.label = current.baseUrl = '';
    current.artifacts = { integration: [], project: [], connection: [] };
    current.loaded = { integration: false, project: false, connection: false };
    current.selected.clear();
    if (projectContext?.side === side) {
      projectContext = null;
      if (projectDialog.open) projectDialog.close();
    }
  }
  const panel = panels[side];
  panel.querySelector('[data-role="summary"]').hidden = current.connected;
  panel.querySelector('[data-role="browser"]').hidden = !current.connected;
  const status = panel.querySelector('[data-role="status"]');
  status.textContent = current.connected ? 'Connected' : 'Not connected';
  status.className = `status ${current.connected ? 'connected' : 'disconnected'}`;
  if (current.connected) {
    panel.querySelector('[data-role="connection-label"]').textContent = current.label;
    panel.querySelector('[data-role="connection-url"]').textContent = current.baseUrl;
  }
  render(side);
  updateTransferButtons();
}

function filtered(side) {
  const current = state[side];
  const query = current.query.toLowerCase();
  return current.artifacts[current.activeType].filter(item => {
    const matchesText = !query || `${item.name} ${item.id} ${item.code} ${item.version}`.toLowerCase().includes(query);
    return matchesText && (!current.status || item.status === current.status);
  });
}

function render(side) {
  const current = state[side];
  const panel = panels[side];
  panel.querySelectorAll('[role="tab"]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.type === current.activeType)));
  for (const type of ['integration', 'project', 'connection']) {
    panel.querySelector(`[data-count="${type}"]`).textContent = current.artifacts[type].length;
    panel.querySelector(`[data-summary-count="${type}"]`).textContent = current.artifacts[type].length;
  }
  panel.querySelector('[data-role="selection-count"]').textContent = `${current.selected.size} selected`;
  panel.querySelector('[data-action="delete"]').disabled = current.selected.size === 0;
  const list = panel.querySelector('[data-role="list"]');
  list.replaceChildren();
  if (!current.connected) return;
  if (!current.loaded[current.activeType]) {
    const loading = document.createElement('div'); loading.className = 'loading'; loading.textContent = 'Loading artifacts…'; list.append(loading); return;
  }
  const items = filtered(side);
  if (!items.length) {
    const empty = document.createElement('div'); empty.className = 'empty-state'; empty.textContent = current.query || current.status ? 'No artifacts match these filters.' : `No ${current.activeType}s found.`; list.append(empty); return;
  }
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const row = document.createElement('div'); row.className = 'artifact-row';
    const selectable = item.type !== 'connection';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = selectable && current.selected.has(key(item)); checkbox.disabled = !selectable; checkbox.setAttribute('aria-label', selectable ? `Select ${item.name}` : `${item.name} is not transferable`);
    checkbox.addEventListener('change', () => { checkbox.checked ? current.selected.set(key(item), item) : current.selected.delete(key(item)); render(side); updateTransferButtons(); });
    const icon = document.createElement('span'); icon.className = 'artifact-icon'; icon.textContent = iconFor(item); icon.setAttribute('aria-hidden', 'true');
    const info = document.createElement('span');
    const name = document.createElement('strong'); name.className = 'artifact-name'; name.textContent = item.name || item.id;
    const meta = document.createElement('small'); meta.className = 'artifact-meta'; meta.textContent = [item.code || item.id, item.version].filter(Boolean).join(' · ');
    info.append(name, meta);
    const status = document.createElement('span'); status.className = 'pill'; status.textContent = item.status || 'unknown';
    const actions = document.createElement('span'); actions.className = 'row-actions';
    if (item.type === 'project') {
      const contents = document.createElement('button');
      contents.className = 'mini-button';
      contents.type = 'button';
      contents.textContent = 'View contents';
      contents.addEventListener('click', () => openProjectDialog(side, item));
      actions.append(contents);
    }
    if (item.type === 'integration') {
      const activation = document.createElement('button');
      const action = isActivated(item) ? 'deactivate' : 'activate';
      activation.className = 'mini-button';
      activation.type = 'button';
      activation.textContent = action === 'activate' ? 'Activate' : 'Deactivate';
      activation.addEventListener('click', () => changeActivation(side, item, action, activation));
      actions.append(activation);
    }
    if (item.type === 'connection') {
      const connectionCheck = document.createElement('button');
      connectionCheck.className = 'mini-button';
      connectionCheck.type = 'button';
      connectionCheck.textContent = 'Check state';
      connectionCheck.addEventListener('click', () => checkConnectionState(side, item, connectionCheck));
      actions.append(connectionCheck);
    }
    row.append(checkbox, icon, info, status, actions); fragment.append(row);
  }
  list.append(fragment);
}

function updateStatusFilter(side) {
  const select = panels[side].querySelector('[data-role="filter"]');
  const value = select.value;
  const statuses = [...new Set(state[side].artifacts[state[side].activeType].map(item => item.status).filter(Boolean))].sort();
  select.replaceChildren(new Option('All statuses', ''), ...statuses.map(status => new Option(status, status)));
  select.value = statuses.includes(value) ? value : '';
  state[side].status = select.value;
}

async function loadArtifacts(side, type, { quiet = false } = {}) {
  if (!state[side].connected) return;
  state[side].loaded[type] = false;
  render(side);
  try {
    const payload = await api(`/api/artifacts?side=${side}&type=${type}`);
    state[side].artifacts[type] = payload.items;
    const valid = new Set([...state[side].artifacts.integration, ...state[side].artifacts.project].map(key));
    for (const selectedKey of state[side].selected.keys()) if (!valid.has(selectedKey)) state[side].selected.delete(selectedKey);
    state[side].loaded[type] = true;
    updateStatusFilter(side);
    render(side);
  } catch (error) {
    state[side].loaded[type] = true;
    render(side);
    if (!quiet) showError(error);
  }
}

async function loadAll(side) { await Promise.all(['integration', 'project', 'connection'].map(type => loadArtifacts(side, type))); }

async function changeActivation(side, item, action, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = action === 'activate' ? 'Activating…' : 'Deactivating…';
  try {
    await api(`/api/integrations/${encodeURIComponent(item.id)}/activation`, {
      method: 'POST',
      body: JSON.stringify({
        side,
        action,
        integration: { id: item.id, code: item.code, version: item.version, name: item.name }
      })
    });
    clearError();
    await Promise.all([
      loadArtifacts(side, 'integration', { quiet: true }),
      loadHistory(),
      projectContext?.side === side && projectContext.activeType === 'integration' ? loadProjectArtifacts(projectContext, 'integration', { quiet: true }) : Promise.resolve()
    ]);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

async function checkConnectionState(side, item, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const result = await api(`/api/connections/${encodeURIComponent(item.id)}/state`, {
      method: 'POST',
      body: JSON.stringify({ side })
    });
    item.status = result.status || item.status;
    clearError();
    await Promise.all([loadArtifacts(side, 'connection', { quiet: true }), loadHistory()]);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

async function checkProjectConnectionState(context, item, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const result = await api(`/api/projects/${encodeURIComponent(context.project.id)}/connections/${encodeURIComponent(item.id)}/state`, {
      method: 'POST',
      body: JSON.stringify({ side: context.side })
    });
    item.status = result.status || item.status;
    clearError();
    await Promise.all([loadProjectArtifacts(context, 'connection', { quiet: true }), loadHistory()]);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

function renderProjectItems(items, context) {
  const list = document.querySelector('#project-list');
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = `No ${context.activeType}s were returned for this project.`;
    list.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'project-item';
    const info = document.createElement('div');
    const name = document.createElement('strong'); name.textContent = item.name || item.id;
    const meta = document.createElement('small'); meta.textContent = [item.code || item.id, item.version].filter(Boolean).join(' · ');
    info.append(name, meta);
    const status = document.createElement('span'); status.className = 'pill'; status.textContent = item.status || 'unknown';
    const button = document.createElement('button'); button.className = 'mini-button'; button.type = 'button';
    if (context.activeType === 'integration') {
      const action = isActivated(item) ? 'deactivate' : 'activate';
      button.textContent = action === 'activate' ? 'Activate' : 'Deactivate';
      button.addEventListener('click', () => changeActivation(context.side, item, action, button));
    } else {
      button.textContent = 'Check state';
      button.addEventListener('click', () => checkProjectConnectionState(context, item, button));
    }
    row.append(info, status, button);
    fragment.append(row);
  }
  list.append(fragment);
}

function updateProjectTabs() {
  document.querySelectorAll('[data-project-type]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.projectType === projectContext?.activeType)));
}

async function loadProjectArtifacts(context, type = context.activeType, { quiet = false } = {}) {
  const status = document.querySelector('#project-status');
  const label = type === 'connection' ? 'connections' : 'integrations';
  context.data.loaded[type] = false;
  status.textContent = `Loading project ${label}…`;
  try {
    const segment = type === 'connection' ? 'connections' : 'integrations';
    const payload = await api(`/api/projects/${encodeURIComponent(context.project.id)}/${segment}?side=${context.side}`);
    context.data[type] = payload.items;
    context.data.loaded[type] = true;
    renderProjectItems(context.data[context.activeType], context);
    const activeItems = context.data[context.activeType];
    status.textContent = `${activeItems.length} ${context.activeType}${activeItems.length === 1 ? '' : 's'} in this project.`;
  } catch (error) {
    context.data.loaded[type] = true;
    status.textContent = `Could not load project ${label}.`;
    document.querySelector('#project-list').replaceChildren();
    if (!quiet) showError(error);
  }
}

function openProjectDialog(side, project) {
  projectContext = { side, project, activeType: 'integration', data: emptyProjectData() };
  document.querySelector('#project-title').textContent = project.name || project.id;
  document.querySelector('#project-subtitle').textContent = `Viewing project artifacts inside ${project.name || project.id} on instance ${side === 'source' ? 'A' : 'B'}.`;
  document.querySelector('#project-list').replaceChildren();
  updateProjectTabs();
  if (!projectDialog.open) projectDialog.showModal();
  loadProjectArtifacts(projectContext, 'integration');
}

function openConnection(side) {
  connectingSide = side;
  connectionForm.reset();
  connectionForm.querySelector('[name="authType"]').dispatchEvent(new Event('change'));
  document.querySelector('#connection-title').textContent = `Connect instance ${side === 'source' ? 'A' : 'B'}`;
  document.querySelector('#connection-error').hidden = true;
  connectionDialog.showModal();
  connectionForm.querySelector('[name="label"]').focus();
}

connectionForm.querySelector('[name="authType"]').addEventListener('change', event => {
  const authType = event.target.value;
  const group = authType === 'oauth_client_credentials' ? 'oauth' : authType;
  connectionForm.querySelectorAll('[data-auth]').forEach(el => { el.hidden = el.dataset.auth !== group; });
  connectionForm.querySelector('[name="username"]').required = authType === 'basic';
  connectionForm.querySelector('[name="password"]').required = authType === 'basic';
  connectionForm.querySelector('[name="token"]').required = authType === 'bearer';
  for (const name of ['tokenUrl', 'clientId', 'clientSecret', 'scope']) connectionForm.querySelector(`[name="${name}"]`).required = authType === 'oauth_client_credentials';
});

connectionForm.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(connectionForm);
  const submit = document.querySelector('#connection-submit');
  const errorBox = document.querySelector('#connection-error');
  submit.disabled = true; submit.textContent = 'Validating…'; errorBox.hidden = true;
  try {
    const authType = data.get('authType');
    const payload = {
      label: data.get('label'), baseUrl: data.get('baseUrl'), instanceName: data.get('instanceName'), authType,
      username: authType === 'basic' ? data.get('username') : '',
      secret: authType === 'basic' ? data.get('password') : (authType === 'bearer' ? data.get('token') : ''),
      tokenUrl: authType === 'oauth_client_credentials' ? data.get('tokenUrl') : '',
      clientId: authType === 'oauth_client_credentials' ? data.get('clientId') : '',
      clientSecret: authType === 'oauth_client_credentials' ? data.get('clientSecret') : '',
      scope: authType === 'oauth_client_credentials' ? data.get('scope') : ''
    };
    const result = await api(`/api/connections/${connectingSide}`, { method: 'POST', body: JSON.stringify(payload) });
    connectionForm.reset();
    setConnection(connectingSide, { ...result, connected: true });
    connectionDialog.close();
    clearError();
    await loadAll(connectingSide);
  } catch (error) {
    errorBox.textContent = error.details ? `${error.message} ${error.details}` : error.message;
    errorBox.hidden = false;
  } finally { submit.disabled = false; submit.textContent = 'Validate & connect'; }
});

connectionDialog.querySelectorAll('[data-close],.close-button').forEach(button => button.addEventListener('click', () => { connectionForm.reset(); connectionDialog.close(); }));

for (const side of sides) {
  const panel = panels[side];
  panel.querySelector('[data-action="connect"]').addEventListener('click', () => openConnection(side));
  panel.querySelector('[data-action="disconnect"]').addEventListener('click', async () => {
    try { await api(`/api/connections/${side}`, { method: 'DELETE', body: '{}' }); setConnection(side, { connected: false }); } catch (error) { showError(error); }
  });
  panel.querySelectorAll('[role="tab"]').forEach(tab => tab.addEventListener('click', () => { state[side].activeType = tab.dataset.type; state[side].status = ''; updateStatusFilter(side); render(side); }));
  panel.querySelector('[data-role="search"]').addEventListener('input', event => { state[side].query = event.target.value; render(side); });
  panel.querySelector('[data-role="filter"]').addEventListener('change', event => { state[side].status = event.target.value; render(side); });
  panel.querySelector('[data-action="refresh"]').addEventListener('click', () => loadArtifacts(side, state[side].activeType));
  panel.querySelector('[data-action="select-all"]').addEventListener('click', () => {
    if (state[side].activeType === 'connection') return;
    const items = filtered(side); const allSelected = items.length && items.every(item => state[side].selected.has(key(item)));
    for (const item of items) allSelected ? state[side].selected.delete(key(item)) : state[side].selected.set(key(item), item);
    render(side); updateTransferButtons();
  });
  panel.querySelector('[data-action="delete"]').addEventListener('click', () => openDeleteDialog(side));
}

function updateTransferButtons() {
  document.querySelector('#sync-preview').disabled = syncBusy || !(state.source.connected && state.target.connected);
  document.querySelector('#to-target').disabled = !(state.source.connected && state.target.connected && state.source.selected.size);
  document.querySelector('#to-source').disabled = !(state.source.connected && state.target.connected && state.target.selected.size);
  document.querySelector('#refresh-all').disabled = !state.source.connected && !state.target.connected;
}

function resolveConflicts(conflicts) {
  return new Promise(resolve => {
    const list = document.querySelector('#conflict-list'); list.replaceChildren();
    for (const item of conflicts) {
      const row = document.createElement('div'); row.className = 'conflict-row';
      const info = document.createElement('div');
      const strong = document.createElement('strong'); strong.textContent = item.name;
      const small = document.createElement('small'); small.textContent = `${item.type} · ${item.id}`;
      info.append(strong, small);
      const select = document.createElement('select'); select.dataset.key = key(item); select.setAttribute('aria-label', `Action for ${item.name}`);
      select.append(new Option('Overwrite', 'overwrite'), new Option('Skip', 'skip'));
      row.append(info, select); list.append(row);
    }
    const form = document.querySelector('#conflict-form');
    const cancel = form.querySelector('[data-conflict-cancel]');
    const cleanup = value => { form.removeEventListener('submit', submit); cancel.removeEventListener('click', cancelHandler); conflictDialog.close(); resolve(value); };
    const submit = event => { event.preventDefault(); cleanup(Object.fromEntries([...list.querySelectorAll('select')].map(select => [select.dataset.key, select.value]))); };
    const cancelHandler = () => cleanup(null);
    form.addEventListener('submit', submit); cancel.addEventListener('click', cancelHandler); conflictDialog.showModal();
  });
}

async function beginTransfer(from) {
  clearError();
  const items = [...state[from].selected.values()];
  try {
    const checked = await api('/api/transfers/conflicts', { method: 'POST', body: JSON.stringify({ from, items }) });
    let resolutions = {};
    if (checked.conflicts.length) {
      resolutions = await resolveConflicts(checked.conflicts);
      if (!resolutions) return;
    }
    const job = await api('/api/transfers', { method: 'POST', body: JSON.stringify({ from, items, resolutions }) });
    await watchJob(job.id, from);
  } catch (error) { showError(error); }
}

async function watchJob(id, from, synchronization = false) {
  document.querySelector('#progress-title').textContent = synchronization ? 'Synchronizing primary → DR' : 'Moving artifacts';
  const status = document.querySelector('#progress-status');
  const bar = document.querySelector('#progress-bar');
  const results = document.querySelector('#progress-results');
  const close = document.querySelector('#progress-close');
  bar.style.width = '0%'; results.replaceChildren(); close.disabled = true; status.textContent = 'Preparing transfer…'; progressDialog.showModal();
  let complete = false;
  while (!complete) {
    await new Promise(resolve => setTimeout(resolve, 450));
    let job;
    try { job = await api(`/api/${synchronization ? 'synchronizations' : 'transfers'}/${id}`); } catch (error) { progressDialog.close(); throw error; }
    const percent = job.total ? Math.round(job.completed / job.total * 100) : 0;
    bar.style.width = `${percent}%`;
    status.textContent = job.current ? `${job.current.phase[0].toUpperCase()}${job.current.phase.slice(1)} ${job.current.name} (${job.completed}/${job.total})` : `${job.completed} of ${job.total} complete`;
    results.replaceChildren(...job.results.map(result => {
      const row = document.createElement('div'); row.className = 'result-row';
      const name = document.createElement('span'); name.textContent = result.artifact.name;
      const outcome = document.createElement('span'); outcome.className = `result-${result.status}`; outcome.textContent = result.status;
      const detail = document.createElement('small'); detail.textContent = result.message;
      name.append(document.createElement('br'), detail);
      row.append(name, outcome); return row;
    }));
    complete = ['completed', 'completed_with_errors'].includes(job.status);
    if (complete) {
      status.textContent = job.status === 'completed' ? `Transfer complete: ${job.completed} artifact(s) processed.` : 'Transfer finished with one or more errors. Review the results below.';
      if (synchronization) status.textContent = job.error || (job.status === 'completed' ? 'Synchronization complete. Validate DR connections before activation.' : 'Synchronization finished with errors. Review each result.');
      close.disabled = false;
      if (synchronization) {
        document.querySelector('#sync-status').textContent = status.textContent;
        syncJobId = null; syncBusy = false;
        document.querySelector('#sync-resume').hidden = true;
      }
      state[from].selected.clear(); render(from); updateTransferButtons();
      const destination = from === 'source' ? 'target' : 'source';
      await Promise.all([loadAll(destination), loadHistory()]);
    }
  }
}

document.querySelector('#to-target').addEventListener('click', () => beginTransfer('source'));
document.querySelector('#to-source').addEventListener('click', () => beginTransfer('target'));
progressDialog.addEventListener('cancel', event => { if (document.querySelector('#progress-close').disabled) event.preventDefault(); });
document.querySelector('#progress-close').addEventListener('click', () => progressDialog.close());
document.querySelector('#refresh-all').addEventListener('click', () => Promise.all(sides.filter(side => state[side].connected).map(loadAll)));

async function loadHistory() {
  try {
    const payload = await api('/api/audit?limit=100');
    const entries = payload.items;
    const body = document.querySelector('#history-body'); body.replaceChildren();
    if (!entries.length) {
      const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 5; cell.className = 'empty-cell'; cell.textContent = 'No activity yet.'; row.append(cell); body.append(row); return;
    }
    for (const item of entries) {
      const row = document.createElement('tr');
      const location = item.action === 'delete'
        ? `Deleted from ${item.side}`
        : item.action === 'activation'
          ? `${item.side} state change`
          : item.direction;
      const values = [new Date(item.timestamp).toLocaleString(), `${item.artifactType}: ${item.artifactId}`, location, item.status, item.message];
      values.forEach((value, index) => { const cell = document.createElement('td'); cell.textContent = value; if (index === 3) cell.className = `result-${item.status}`; row.append(cell); });
      body.append(row);
    }
  } catch (error) { showError(error); }
}

document.querySelector('#refresh-history').addEventListener('click', loadHistory);

function openDeleteDialog(side) {
  deletingSide = side;
  const items = [...state[side].selected.values()];
  const list = document.querySelector('#delete-list');
  list.replaceChildren(...items.map(item => {
    const row = document.createElement('div'); row.className = 'delete-row';
    const name = document.createElement('strong'); name.textContent = item.name;
    const detail = document.createElement('small'); detail.textContent = `${item.type} · ${item.id}`;
    row.append(name, detail); return row;
  }));
  document.querySelector('#delete-confirm').checked = false;
  document.querySelector('#delete-title').textContent = `Delete ${items.length} artifact${items.length === 1 ? '' : 's'} from instance ${side === 'source' ? 'A' : 'B'}?`;
  deleteDialog.showModal();
}

document.querySelector('[data-delete-cancel]').addEventListener('click', () => deleteDialog.close());
document.querySelectorAll('[data-project-close]').forEach(button => button.addEventListener('click', () => {
  projectContext = null;
  if (projectDialog.open) projectDialog.close();
}));
document.querySelector('#project-refresh').addEventListener('click', () => {
  if (projectContext) loadProjectArtifacts(projectContext);
});
document.querySelectorAll('[data-project-type]').forEach(tab => tab.addEventListener('click', () => {
  if (!projectContext) return;
  projectContext.activeType = tab.dataset.projectType;
  updateProjectTabs();
  if (projectContext.data.loaded[projectContext.activeType]) {
    renderProjectItems(projectContext.data[projectContext.activeType], projectContext);
    const items = projectContext.data[projectContext.activeType];
    document.querySelector('#project-status').textContent = `${items.length} ${projectContext.activeType}${items.length === 1 ? '' : 's'} in this project.`;
  } else {
    loadProjectArtifacts(projectContext);
  }
}));
document.querySelector('#delete-form').addEventListener('submit', async event => {
  event.preventDefault();
  const side = deletingSide;
  const items = [...state[side].selected.values()];
  deleteDialog.close();
  try {
    const job = await api('/api/deletions', { method: 'POST', body: JSON.stringify({ side, items }) });
    await watchDeletion(job.id, side);
  } catch (error) { showError(error); }
});

async function watchDeletion(id, side) {
  const title = document.querySelector('#progress-title');
  const status = document.querySelector('#progress-status');
  const bar = document.querySelector('#progress-bar');
  const results = document.querySelector('#progress-results');
  const close = document.querySelector('#progress-close');
  title.textContent = 'Deleting artifacts';
  bar.style.width = '0%'; results.replaceChildren(); close.disabled = true; status.textContent = 'Preparing deletion…'; progressDialog.showModal();
  let complete = false;
  while (!complete) {
    await new Promise(resolve => setTimeout(resolve, 450));
    let job;
    try { job = await api(`/api/deletions/${id}`); } catch (error) { progressDialog.close(); throw error; }
    const percent = job.total ? Math.round(job.completed / job.total * 100) : 0;
    bar.style.width = `${percent}%`;
    status.textContent = job.current ? `Deleting ${job.current.name} (${job.completed}/${job.total})` : `${job.completed} of ${job.total} complete`;
    results.replaceChildren(...job.results.map(result => {
      const row = document.createElement('div'); row.className = 'result-row';
      const name = document.createElement('span'); name.textContent = result.artifact.name;
      const outcome = document.createElement('span'); outcome.className = `result-${result.status}`; outcome.textContent = result.status;
      row.append(name, outcome); return row;
    }));
    complete = ['completed', 'completed_with_errors'].includes(job.status);
    if (complete) {
      status.textContent = job.status === 'completed' ? `Deletion complete: ${job.completed} artifact(s) processed.` : 'Deletion finished with one or more errors. Review the results below.';
      close.disabled = false;
      state[side].selected.clear(); render(side); updateTransferButtons();
      await Promise.all([loadAll(side), loadHistory()]);
    }
  }
}
document.querySelector('#toggle-history').addEventListener('click', event => {
  const content = document.querySelector('#history-content');
  const expanded = event.currentTarget.getAttribute('aria-expanded') === 'true';
  event.currentTarget.setAttribute('aria-expanded', String(!expanded));
  event.currentTarget.textContent = expanded ? 'Show history' : 'Hide history';
  content.hidden = expanded;
});

async function initialize() {
  try {
    const connections = await api('/api/connections');
    sides.forEach(side => setConnection(side, connections[side]));
    await Promise.all([...sides.filter(side => state[side].connected).map(loadAll), loadHistory()]);
  } catch (error) { showError(error); }
}

initialize();


const syncDialog = document.querySelector('#sync-dialog');
document.querySelector('#sync-cancel').addEventListener('click', () => syncDialog.close());
document.querySelector('#sync-preview').addEventListener('click', async () => {
  clearError(); syncBusy = true; updateTransferButtons();
  const status = document.querySelector('#sync-status');
  status.textContent = 'Reading primary and DR inventories…';
  try {
    syncPlan = await api('/api/synchronizations/preview', { method: 'POST', body: JSON.stringify({ scope: document.querySelector('#sync-scope').value }) });
    const describe = instance => `${instance.label || instance.baseUrl} (${instance.baseUrl}${instance.instanceName ? ' · ' + instance.instanceName : ''})`;
    document.querySelector('#sync-direction').textContent = `Primary: ${describe(syncPlan.primary)} → DR: ${describe(syncPlan.dr)}`;
    const counts = Object.fromEntries(['create', 'replace', 'blocked', 'retain'].map(action => [action, syncPlan.rows.filter(row => row.action === action).length]));
    document.querySelector('#sync-summary').textContent = `${counts.create} to create · ${counts.replace} to replace · ${counts.blocked} blocked · ${counts.retain} DR-only retained`;
    document.querySelector('#sync-rows').replaceChildren(...syncPlan.rows.map(item => {
      const row = document.createElement('div'); row.className = 'sync-row';
      const name = document.createElement('strong'); name.textContent = `${item.action.toUpperCase()} · ${item.artifact.name}`;
      const detail = document.createElement('small'); detail.textContent = `${item.artifact.type} · ${item.artifact.id} — ${item.message}`;
      row.append(name, detail); return row;
    }));
    document.querySelector('#sync-confirm').checked = false;
    document.querySelector('#save-sync-consent').checked = false;
    document.querySelector('#sync-error').hidden = true;
    document.querySelector('#sync-start').disabled = counts.create + counts.replace === 0;
    status.textContent = syncPlan.rows.length ? 'Preview ready for review.' : 'No artifacts found in the selected scope.';
    syncDialog.showModal();
  } catch (error) { status.textContent = 'Preview failed.'; showError(error); }
  finally { syncBusy = false; updateTransferButtons(); }
});

document.querySelector('#sync-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!syncPlan || syncBusy) return;
  syncBusy = true; updateTransferButtons();
  document.querySelector('#sync-start').disabled = true;
  try {
    const job = await api('/api/synchronizations', { method: 'POST', body: JSON.stringify({ planId: syncPlan.id }) });
    syncJobId = job.id; syncPlan = null;
    document.querySelector('#sync-resume').hidden = false;
    syncDialog.close();
    await watchJob(job.id, 'source', true);
  } catch (error) {
    if (syncDialog.open) {
      const message = document.querySelector('#sync-error'); message.textContent = error.message; message.hidden = false;
    } else showError(error);
  } finally {
    syncBusy = Boolean(syncJobId); updateTransferButtons();
    document.querySelector('#sync-start').disabled = false;
  }
});
document.querySelector('#sync-resume').addEventListener('click', async () => {
  if (!syncJobId || progressDialog.open) return;
  try { await watchJob(syncJobId, 'source', true); } catch (error) { showError(error); }
});


function scheduleEditor(container, initial = { frequency: 'manual', time: '00:00', day: 1 }) {
  const form = document.createElement('div'); form.className = 'sync-controls schedule-editor';
  const label = (text, control) => { const element = document.createElement('label'); element.textContent = text; element.append(control); form.append(element); return element; };
  const frequency = document.createElement('select');
  for (const [value, text] of [['manual', 'Manual only'], ['hourly', 'Hourly (on the hour)'], ['daily', 'Daily'], ['weekly', 'Weekly']]) frequency.append(new Option(text, value));
  frequency.value = initial.frequency; label('Frequency', frequency);
  const time = document.createElement('input'); time.type = 'time'; time.value = initial.time;
  const timeLabel = label('Local time', time);
  const day = document.createElement('select');
  ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].forEach((text, value) => day.append(new Option(text, String(value))));
  day.value = String(initial.day); const dayLabel = label('Local day', day);
  const timeZone = document.createElement('select');
  const zones = new Set(['UTC', initial.timeZone || 'UTC', ...(Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : ['America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'])]);
  for (const zone of [...zones].sort()) timeZone.append(new Option(zone.replaceAll('_', ' '), zone));
  timeZone.value = initial.timeZone || 'UTC'; label('Timezone', timeZone);
  const update = () => { timeLabel.hidden = !['daily', 'weekly'].includes(frequency.value); dayLabel.hidden = frequency.value !== 'weekly'; };
  frequency.addEventListener('change', update); update(); container.append(form);
  return () => ({ frequency: frequency.value, time: time.value || '00:00', day: Number(day.value), timeZone: timeZone.value });
}
const newJobSchedule = scheduleEditor(document.querySelector('#new-sync-schedule'));
function scheduledTime(instant, timeZone = 'UTC') {
  return `${new Intl.DateTimeFormat(undefined, { timeZone, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'shortOffset' }).format(new Date(instant))} (${timeZone})`;
}
let loadingSchedules = false;
async function loadSchedules() {
  if (loadingSchedules) return;
  loadingSchedules = true;
  try {
    const { items } = await api('/api/sync-schedules');
    const container = document.querySelector('#saved-sync-jobs');
    const cards = items.map(job => {
      const card = document.createElement('article'); card.className = 'saved-sync-card';
      const title = document.createElement('h4'); title.textContent = job.name;
      const direction = document.createElement('p'); direction.textContent = `${job.primary.label || job.primary.baseUrl} → ${job.dr.label || job.dr.baseUrl} · ${job.scope}`;
      direction.title = `${job.primary.baseUrl} (${job.primary.instanceName || ''}) → ${job.dr.baseUrl} (${job.dr.instanceName || ''})`;
      const status = document.createElement('p'); status.textContent = `${job.running ? 'Running' : job.enabled ? 'Scheduled' : 'Paused / manual'} · ${job.schedule.frequency} · ${job.schedule.timeZone || 'UTC'}${job.nextRunAt ? ' · Next: ' + scheduledTime(job.nextRunAt, job.schedule.timeZone) : ''}`;
      const actions = document.createElement('div'); actions.className = 'sync-controls';
      const button = (text, action, disabled = false) => {
        const element = document.createElement('button'); element.type = 'button'; element.className = 'button ghost'; element.textContent = text; element.disabled = disabled;
        element.addEventListener('click', async () => { element.disabled = true; clearError(); try { await action(); await loadSchedules(); } catch (error) { showError(error); element.disabled = disabled; } }); actions.append(element);
      };
      button('Run now', () => api(`/api/sync-schedules/${job.id}/run`, { method: 'POST', body: '{}' }), Boolean(job.running));
      button(job.enabled ? 'Pause schedule' : 'Resume schedule', () => api(`/api/sync-schedules/${job.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !job.enabled }) }), job.schedule.frequency === 'manual');
      button('Delete saved job', async () => {
        if (!window.confirm(`Delete saved job "${job.name}" and its stored credentials? OIC artifacts will be retained.`)) return;
        await api(`/api/sync-schedules/${job.id}`, { method: 'DELETE', body: '{}' });
      }, Boolean(job.running));
      const edit = document.createElement('details'); const summary = document.createElement('summary'); summary.textContent = 'Edit schedule'; edit.append(summary);
      const getSchedule = scheduleEditor(edit, job.schedule);
      const save = document.createElement('button'); save.type = 'button'; save.className = 'button ghost'; save.textContent = 'Apply schedule';
      save.addEventListener('click', async () => {
        save.disabled = true;
        try { const schedule = getSchedule(); await api(`/api/sync-schedules/${job.id}`, { method: 'PATCH', body: JSON.stringify({ schedule, enabled: schedule.frequency !== 'manual' }) }); await loadSchedules(); }
        catch (error) { showError(error); save.disabled = false; }
      }); edit.append(save);
      const history = document.createElement('details'); const historyTitle = document.createElement('summary'); historyTitle.textContent = `Run history (${job.runs.length})`; history.append(historyTitle);
      for (const run of job.runs) {
        const entry = document.createElement('details'); const heading = document.createElement('summary'); heading.textContent = `${scheduledTime(run.startedAt, run.timeZone || 'UTC')} · ${run.status}`; entry.append(heading);
        if (run.finishedAt) { const finished = document.createElement('p'); finished.textContent = `Finished: ${scheduledTime(run.finishedAt, run.timeZone || 'UTC')}`; entry.append(finished); }
        if (run.error) { const error = document.createElement('p'); error.textContent = run.error; entry.append(error); }
        for (const result of run.results || []) { const detail = document.createElement('p'); detail.textContent = `${result.artifact.name}: ${result.status} — ${result.message}`; entry.append(detail); }
        history.append(entry);
      }
      if (job.running) { const started = document.createElement('span'); started.textContent = `Started: ${scheduledTime(job.running.startedAt, job.running.timeZone || 'UTC')}`; status.append(document.createElement('br'), started); }
      card.append(title, direction, status, actions, edit, history); return card;
    });
    if (!cards.length) { const empty = document.createElement('p'); empty.textContent = 'No saved jobs. Preview a synchronization to save it.'; cards.push(empty); }
    container.replaceChildren(...cards);
  } catch (error) { showError(error); }
  finally { loadingSchedules = false; }
}
document.querySelector('#save-sync-job').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (!syncPlan) return;
  const errorBox = document.querySelector('#sync-error');
  if (!document.querySelector('#sync-confirm').checked) { errorBox.textContent = 'Review and acknowledge the destination and replacement actions first.'; errorBox.hidden = false; return; }
  button.disabled = true;
  try {
    await api('/api/sync-schedules', { method: 'POST', body: JSON.stringify({ planId: syncPlan.id, name: document.querySelector('#saved-sync-name').value, schedule: newJobSchedule(), acknowledged: document.querySelector('#save-sync-consent').checked }) });
    syncDialog.close();
    document.querySelector('#sync-status').textContent = 'Synchronization job saved. Manage its schedule and view results below.';
    await loadSchedules();
  } catch (error) { errorBox.textContent = error.message; errorBox.hidden = false; }
  finally { button.disabled = false; }
});
document.querySelector('#refresh-schedules').addEventListener('click', loadSchedules);
loadSchedules();
setInterval(() => {
  // Do not replace schedule fields or expanded history while the user is inspecting them.
  if (!document.hidden && !document.querySelector('#saved-sync-jobs details[open]') && !document.querySelector('#saved-sync-jobs')?.contains(document.activeElement)) loadSchedules();
}, 15_000);
