const state = {
  token: localStorage.getItem('tb_token') || null,
  user: JSON.parse(localStorage.getItem('tb_user') || 'null'),
  authMode: 'login',
  currentBoardId: null,
  boardData: null,
  draggedTaskId: null,
  activeTaskId: null
};

// DOM Elements
const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const dashboardView = document.getElementById('dashboard-view');
const boardView = document.getElementById('board-view');

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const authForm = document.getElementById('auth-form');
const nameField = document.getElementById('name-field');
const authName = document.getElementById('auth-name');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authSubmit = document.getElementById('auth-submit');
const authError = document.getElementById('auth-error');

const currentUserName = document.getElementById('current-user-name');
const currentBoardTitle = document.getElementById('current-board-title');
const btnBackDashboard = document.getElementById('btn-back-dashboard');
const btnLogout = document.getElementById('btn-logout');

const boardsGrid = document.getElementById('boards-grid');
const boardsError = document.getElementById('boards-error');
const btnOpenNewBoard = document.getElementById('btn-open-new-board');

const columnsContainer = document.getElementById('columns-container');
const boardError = document.getElementById('board-error');
const filterSearch = document.getElementById('filter-search');
const filterPriority = document.getElementById('filter-priority');
const filterAssignee = document.getElementById('filter-assignee');
const btnClearFilters = document.getElementById('btn-clear-filters');
const btnOpenAddColumn = document.getElementById('btn-open-add-column');
const btnOpenMembers = document.getElementById('btn-open-members');
const btnDeleteBoard = document.getElementById('btn-delete-board');

// Modals & Forms
const formCreateBoard = document.getElementById('form-create-board');
const formAddColumn = document.getElementById('form-add-column');
const formTask = document.getElementById('form-task');
const taskModalTitle = document.getElementById('task-modal-title');
const taskIdInput = document.getElementById('task-id');
const taskColumnIdInput = document.getElementById('task-column-id');
const taskTitleInput = document.getElementById('task-title');
const taskDescInput = document.getElementById('task-desc');
const taskPriorityInput = document.getElementById('task-priority');
const taskDueDateInput = document.getElementById('task-due-date');
const taskAssigneeInput = document.getElementById('task-assignee');
const btnDeleteTask = document.getElementById('btn-delete-task');

const taskCommentsSection = document.getElementById('task-comments-section');
const commentsList = document.getElementById('comments-list');
const formComment = document.getElementById('form-comment');
const commentInput = document.getElementById('comment-input');

const formAddMember = document.getElementById('form-add-member');
const memberEmailInput = document.getElementById('member-email');
const membersList = document.getElementById('members-list');

// Helper: API Request
async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    logout();
    throw new Error(data.error || 'Session expired. Please log in again.');
  }

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideError(el) {
  el.textContent = '';
  el.classList.add('hidden');
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// Modal close triggers
document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});

document.querySelectorAll('.modal').forEach((modal) => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });
});

// Auth Switch & Submit
function setAuthMode(mode) {
  state.authMode = mode;
  hideError(authError);
  if (mode === 'login') {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    nameField.classList.add('hidden');
    authName.required = false;
    authSubmit.textContent = 'Login';
  } else {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    nameField.classList.remove('hidden');
    authName.required = true;
    authSubmit.textContent = 'Create Account';
  }
}

tabLogin.addEventListener('click', () => setAuthMode('login'));
tabRegister.addEventListener('click', () => setAuthMode('register'));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError(authError);

  const payload = {
    email: authEmail.value.trim(),
    password: authPassword.value
  };
  if (state.authMode === 'register') {
    payload.name = authName.value.trim();
  }

  const endpoint = state.authMode === 'login' ? '/api/auth/login' : '/api/auth/register';

  try {
    const data = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('tb_token', data.token);
    localStorage.setItem('tb_user', JSON.stringify(data.user));
    authForm.reset();
    showApp();
  } catch (err) {
    showError(authError, err.message);
  }
});

function logout() {
  state.token = null;
  state.user = null;
  state.currentBoardId = null;
  state.boardData = null;
  localStorage.removeItem('tb_token');
  localStorage.removeItem('tb_user');
  appView.classList.add('hidden');
  authView.classList.remove('hidden');
}

btnLogout.addEventListener('click', logout);

function showApp() {
  authView.classList.add('hidden');
  appView.classList.remove('hidden');
  currentUserName.textContent = state.user?.name || '';
  showDashboard();
}

// Dashboard View
async function showDashboard() {
  state.currentBoardId = null;
  state.boardData = null;
  currentBoardTitle.classList.add('hidden');
  btnBackDashboard.classList.add('hidden');
  boardView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  hideError(boardsError);

  try {
    const { boards } = await apiFetch('/api/boards');
    renderBoards(boards);
  } catch (err) {
    showError(boardsError, err.message);
  }
}

function renderBoards(boards) {
  if (!boards.length) {
    boardsGrid.innerHTML = '<p class="muted">No boards yet. Click "+ New Board" to get started.</p>';
    return;
  }

  boardsGrid.innerHTML = boards
    .map(
      (b) => `
      <div class="board-card" data-board-id="${b.id}">
        <div>
          <h3>${escapeHtml(b.name)}</h3>
          <p class="muted">${escapeHtml(b.description || 'No description')}</p>
        </div>
        <div class="board-card-meta">
          <span>Role: <strong>${escapeHtml(b.role)}</strong></span>
          <span>${b.task_count} tasks</span>
        </div>
      </div>
    `
    )
    .join('');

  boardsGrid.querySelectorAll('.board-card').forEach((card) => {
    card.addEventListener('click', () => openBoard(Number(card.dataset.boardId)));
  });
}

btnBackDashboard.addEventListener('click', showDashboard);
btnOpenNewBoard.addEventListener('click', () => openModal('modal-board'));

formCreateBoard.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('board-name').value.trim();
  const description = document.getElementById('board-desc').value.trim();
  if (!name) return;

  try {
    const { board } = await apiFetch('/api/boards', {
      method: 'POST',
      body: JSON.stringify({ name, description })
    });
    formCreateBoard.reset();
    closeModal('modal-board');
    openBoard(board.id);
  } catch (err) {
    showError(boardsError, err.message);
  }
});

// Board View & Filtering
async function openBoard(boardId) {
  state.currentBoardId = boardId;
  dashboardView.classList.add('hidden');
  boardView.classList.remove('hidden');
  btnBackDashboard.classList.remove('hidden');
  currentBoardTitle.classList.remove('hidden');
  hideError(boardError);

  await loadBoardDetails();
}

async function loadBoardDetails() {
  try {
    const data = await apiFetch(`/api/boards/${state.currentBoardId}`);
    state.boardData = data;
    currentBoardTitle.textContent = data.board.name;

    if (data.currentUserRole === 'owner') {
      btnDeleteBoard.classList.remove('hidden');
    } else {
      btnDeleteBoard.classList.add('hidden');
    }

    populateMemberDropdowns(data.members);
    await refreshTasksWithFilters();
  } catch (err) {
    showError(boardError, err.message);
  }
}
function renderBoardMemberAvatars(members) {
  const avatarContainer = document.getElementById('board-member-avatars');
  if (!avatarContainer) return;

  avatarContainer.innerHTML = (members || [])
    .map(
      (m) => `<span class="avatar-badge" title="${escapeHtml(m.name)} (${escapeHtml(m.role)})">${escapeHtml(getInitials(m.name))}</span>`
    )
    .join('');
}
function populateMemberDropdowns(members) {
  const currentFilterVal = filterAssignee.value;
  filterAssignee.innerHTML = `
    <option value="">All Members</option>
    <option value="me">Assigned to Me</option>
    ${members
      .map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`)
      .join('')}
  `;
  filterAssignee.value = currentFilterVal;

  taskAssigneeInput.innerHTML = `
    <option value="">Unassigned</option>
    ${members
      .map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`)
      .join('')}
  `;
}

async function refreshTasksWithFilters() {
  if (!state.currentBoardId || !state.boardData) return;
  hideError(boardError);

  const params = new URLSearchParams();
  if (filterSearch.value.trim()) params.set('q', filterSearch.value.trim());
  if (filterPriority.value) params.set('priority', filterPriority.value);
  if (filterAssignee.value) params.set('assignee', filterAssignee.value);

  const queryString = params.toString();
  const url = queryString
    ? `/api/boards/${state.currentBoardId}/tasks?${queryString}`
    : `/api/boards/${state.currentBoardId}/tasks`;

  try {
    const { tasks } = await apiFetch(url);
    state.boardData.tasks = tasks;
    renderColumnsAndTasks(state.boardData.columns, tasks);
  } catch (err) {
    showError(boardError, err.message);
  }
}

filterSearch.addEventListener('input', refreshTasksWithFilters);
filterPriority.addEventListener('change', refreshTasksWithFilters);
filterAssignee.addEventListener('change', refreshTasksWithFilters);

btnClearFilters.addEventListener('click', () => {
  filterSearch.value = '';
  filterPriority.value = '';
  filterAssignee.value = '';
  refreshTasksWithFilters();
});
function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isTaskOverdue(task, columns) {
  if (!task.due_date || !columns || !columns.length) return false;
  const lastColumn = columns[columns.length - 1];
  if (lastColumn && task.column_id === lastColumn.id) return false;

  const todayStr = new Date().toISOString().slice(0, 10);
  return task.due_date < todayStr;
}
function renderColumnsAndTasks(columns, tasks) {
  const isOwner = state.boardData?.currentUserRole === 'owner';

  columnsContainer.innerHTML = columns
    .map((col, colIndex) => {
      const colTasks = tasks.filter((t) => t.column_id === col.id);

      return `
        <div class="column-card" data-column-id="${col.id}">
          <div class="column-header">
            <span class="column-title" data-rename-col="${col.id}" title="Click to rename">${escapeHtml(col.name)}</span>
            <div style="display:flex;align-items:center;gap:0.35rem;">
              <span class="column-count">${colTasks.length}</span>
              ${
                colIndex > 0
                  ? `<button type="button" class="icon-btn" data-move-col-id="${col.id}" data-move-col-pos="${colIndex - 1}" title="Move Left">&larr;</button>`
                  : ''
              }
              ${
                colIndex < columns.length - 1
                  ? `<button type="button" class="icon-btn" data-move-col-id="${col.id}" data-move-col-pos="${colIndex + 1}" title="Move Right">&rarr;</button>`
                  : ''
              }
              ${
                isOwner
                  ? `<button type="button" class="icon-btn" data-delete-col="${col.id}" title="Delete Column">&times;</button>`
                  : ''
              }
            </div>
          </div>

          <div class="task-list" data-drop-column="${col.id}">
            ${colTasks
              .map((task) => {
                const overdue = isTaskOverdue(task, columns);
                const assigneeBadge = task.assignee_name
                  ? `<span class="avatar-badge avatar-sm" title="${escapeHtml(task.assignee_name)}">${escapeHtml(getInitials(task.assignee_name))}</span>`
                  : `<span class="muted">Unassigned</span>`;

                return `
                  <div class="task-card ${overdue ? 'task-overdue' : ''}" draggable="true" data-task-id="${task.id}">
                    <div class="task-title">${escapeHtml(task.title)}</div>
                    <div class="task-meta">
                      <span class="priority-badge priority-${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
                      ${assigneeBadge}
                    </div>
                    ${
                      task.due_date
                        ? `<div class="task-meta"><span class="${overdue ? 'overdue-text' : ''}">Due: ${escapeHtml(task.due_date)}${overdue ? ' (Overdue)' : ''}</span></div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="column-footer">
            <button type="button" class="btn btn-ghost btn-sm full-width" data-add-task-col="${col.id}">+ Add Task</button>
          </div>
        </div>
      `;
    })
    .join('');

  attachBoardEvents();
}

function attachBoardEvents() {
  // Add task buttons
  document.querySelectorAll('[data-add-task-col]').forEach((btn) => {
    btn.addEventListener('click', () => openNewTaskModal(Number(btn.dataset.addTaskCol)));
  });

  // Open task modal on card click
  document.querySelectorAll('.task-card').forEach((card) => {
    card.addEventListener('click', () => openEditTaskModal(Number(card.dataset.taskId)));

    card.addEventListener('dragstart', (e) => {
      state.draggedTaskId = Number(card.dataset.taskId);
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      state.draggedTaskId = null;
      document.querySelectorAll('.task-list').forEach((list) => list.classList.remove('drag-over'));
    });
  });

  // Drag-and-drop drop targets
  document.querySelectorAll('.task-list').forEach((list) => {
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      list.classList.add('drag-over');
    });

    list.addEventListener('dragleave', () => {
      list.classList.remove('drag-over');
    });

    list.addEventListener('drop', async (e) => {
      e.preventDefault();
      list.classList.remove('drag-over');
      if (!state.draggedTaskId) return;

      const targetColumnId = Number(list.dataset.dropColumn);
      const cardsInList = Array.from(list.querySelectorAll('.task-card')).filter(
        (c) => Number(c.dataset.taskId) !== state.draggedTaskId
      );
      const targetPosition = cardsInList.length;

      try {
        await apiFetch(`/api/tasks/${state.draggedTaskId}/move`, {
          method: 'PATCH',
          body: JSON.stringify({ columnId: targetColumnId, position: targetPosition })
        });
        await refreshTasksWithFilters();
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });

  // Rename column
  document.querySelectorAll('[data-rename-col]').forEach((titleEl) => {
    titleEl.addEventListener('click', async () => {
      const colId = Number(titleEl.dataset.renameCol);
      const col = state.boardData?.columns.find((c) => c.id === colId);
      if (!col) return;

      const nextName = prompt('Rename column:', col.name);
      if (!nextName || !nextName.trim() || nextName.trim() === col.name) return;

      try {
        await apiFetch(`/api/columns/${colId}`, {
          method: 'PUT',
          body: JSON.stringify({ name: nextName.trim() })
        });
        await loadBoardDetails();
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });

  // Delete column
  document.querySelectorAll('[data-delete-col]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const colId = Number(btn.dataset.deleteCol);
      if (!confirm('Delete this empty column?')) return;

      try {
        await apiFetch(`/api/columns/${colId}`, { method: 'DELETE' });
        await loadBoardDetails();
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });
  document.querySelectorAll('[data-move-col-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const colId = Number(btn.dataset.moveColId);
      const nextPos = Number(btn.dataset.moveColPos);

      try {
        await apiFetch(`/api/columns/${colId}`, {
          method: 'PUT',
          body: JSON.stringify({ position: nextPos })
        });
        await loadBoardDetails();
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });
}

// Column Modal
btnOpenAddColumn.addEventListener('click', () => openModal('modal-column'));

formAddColumn.addEventListener('submit', async (e) => {
  e.preventDefault();
  const colNameInput = document.getElementById('column-name');
  const name = colNameInput.value.trim();
  if (!name || !state.currentBoardId) return;

  try {
    await apiFetch(`/api/boards/${state.currentBoardId}/columns`, {
      method: 'POST',
      body: JSON.stringify({ name })
    });
    colNameInput.value = '';
    closeModal('modal-column');
    await loadBoardDetails();
  } catch (err) {
    showError(boardError, err.message);
  }
});

// Delete Board
btnDeleteBoard.addEventListener('click', async () => {
  if (!state.currentBoardId) return;
  if (!confirm('Delete this board and all its tasks permanently?')) return;

  try {
    await apiFetch(`/api/boards/${state.currentBoardId}`, { method: 'DELETE' });
    showDashboard();
  } catch (err) {
    showError(boardError, err.message);
  }
});

// Task Modal (Create & Edit + Comments)
function openNewTaskModal(columnId) {
  state.activeTaskId = null;
  taskModalTitle.textContent = 'New Task';
  formTask.reset();
  taskIdInput.value = '';
  taskColumnIdInput.value = String(columnId);
  taskPriorityInput.value = 'Medium';
  btnDeleteTask.classList.add('hidden');
  taskCommentsSection.classList.add('hidden');
  openModal('modal-task');
}

async function openEditTaskModal(taskId) {
  try {
    const { task, comments } = await apiFetch(`/api/tasks/${taskId}`);
    state.activeTaskId = task.id;
    taskModalTitle.textContent = 'Edit Task';
    taskIdInput.value = String(task.id);
    taskColumnIdInput.value = String(task.column_id);
    taskTitleInput.value = task.title;
    taskDescInput.value = task.description || '';
    taskPriorityInput.value = task.priority;
    taskDueDateInput.value = task.due_date || '';
    taskAssigneeInput.value = task.assignee_id ? String(task.assignee_id) : '';

    btnDeleteTask.classList.remove('hidden');
    taskCommentsSection.classList.remove('hidden');
    renderComments(comments);
    openModal('modal-task');
  } catch (err) {
    showError(boardError, err.message);
  }
}

function renderComments(comments) {
  if (!comments.length) {
    commentsList.innerHTML = '<p class="muted">No comments yet.</p>';
    return;
  }

  commentsList.innerHTML = comments
    .map(
      (c) => `
      <div class="comment-item">
        <div class="comment-header">
          <strong>${escapeHtml(c.author_name)}</strong>
          <div>
            <span>${escapeHtml(c.created_at)}</span>
            ${
              c.user_id === state.user?.id
                ? `<button type="button" class="icon-btn" data-delete-comment="${c.id}" title="Delete">&times;</button>`
                : ''
            }
          </div>
        </div>
        <div>${escapeHtml(c.content)}</div>
      </div>
    `
    )
    .join('');

  commentsList.querySelectorAll('[data-delete-comment]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const commentId = Number(btn.dataset.deleteComment);
      try {
        await apiFetch(`/api/comments/${commentId}`, { method: 'DELETE' });
        const { comments: updated } = await apiFetch(`/api/tasks/${state.activeTaskId}`);
        renderComments(updated);
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });
}

formTask.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: taskTitleInput.value.trim(),
    description: taskDescInput.value.trim(),
    priority: taskPriorityInput.value,
    due_date: taskDueDateInput.value || null,
    assignee_id: taskAssigneeInput.value ? Number(taskAssigneeInput.value) : null
  };

  if (!payload.title) return;

  try {
    if (state.activeTaskId) {
      await apiFetch(`/api/tasks/${state.activeTaskId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      const colId = Number(taskColumnIdInput.value);
      await apiFetch(`/api/columns/${colId}/tasks`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }

    closeModal('modal-task');
    await refreshTasksWithFilters();
  } catch (err) {
    showError(boardError, err.message);
  }
});

btnDeleteTask.addEventListener('click', async () => {
  if (!state.activeTaskId) return;
  if (!confirm('Delete this task?')) return;

  try {
    await apiFetch(`/api/tasks/${state.activeTaskId}`, { method: 'DELETE' });
    closeModal('modal-task');
    await refreshTasksWithFilters();
  } catch (err) {
    showError(boardError, err.message);
  }
});

formComment.addEventListener('submit', async (e) => {
  e.preventDefault();
  const content = commentInput.value.trim();
  if (!content || !state.activeTaskId) return;

  try {
    await apiFetch(`/api/tasks/${state.activeTaskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });
    commentInput.value = '';
    const { comments } = await apiFetch(`/api/tasks/${state.activeTaskId}`);
    renderComments(comments);
  } catch (err) {
    showError(boardError, err.message);
  }
});

// Members Modal
btnOpenMembers.addEventListener('click', () => {
  if (!state.boardData) return;
  const isOwner = state.boardData.currentUserRole === 'owner';
  if (isOwner) {
    formAddMember.classList.remove('hidden');
  } else {
    formAddMember.classList.add('hidden');
  }
  renderMembersList(state.boardData.members, isOwner);
  openModal('modal-members');
});

function renderMembersList(members, isOwner) {
  membersList.innerHTML = members
    .map(
      (m) => `
      <li class="member-item">
        <div>
          <strong>${escapeHtml(m.name)}</strong>
          <div class="muted">${escapeHtml(m.email)} &middot; ${escapeHtml(m.role)}</div>
        </div>
        ${
          isOwner && m.role !== 'owner'
            ? `<button type="button" class="btn btn-danger btn-sm" data-remove-member="${m.id}">Remove</button>`
            : ''
        }
      </li>
    `
    )
    .join('');

  membersList.querySelectorAll('[data-remove-member]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const userId = Number(btn.dataset.removeMember);
      try {
        await apiFetch(`/api/boards/${state.currentBoardId}/members/${userId}`, {
          method: 'DELETE'
        });
        await loadBoardDetails();
        renderMembersList(state.boardData.members, isOwner);
      } catch (err) {
        showError(boardError, err.message);
      }
    });
  });
}

formAddMember.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = memberEmailInput.value.trim();
  if (!email || !state.currentBoardId) return;

  try {
    await apiFetch(`/api/boards/${state.currentBoardId}/members`, {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    memberEmailInput.value = '';
    await loadBoardDetails();
    renderMembersList(state.boardData.members, true);
  } catch (err) {
    showError(boardError, err.message);
  }
});

// Initial Boot
if (state.token && state.user) {
  showApp();
} else {
  authView.classList.remove('hidden');
}