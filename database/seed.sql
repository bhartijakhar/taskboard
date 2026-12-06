PRAGMA foreign_keys = ON;

-- 1. Seed 2 Users (Password for both: Password@123)
-- bcrypt hash generated with 10 salt rounds
INSERT OR IGNORE INTO users (id, name, email, password_hash) VALUES
  (1, 'Riya Sharma', 'riya@taskboard.local', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW'),
  (2, 'Aarav Mehta', 'aarav@taskboard.local', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW');

-- 2. Seed 1 Board
INSERT OR IGNORE INTO boards (id, name, description, owner_id) VALUES
  (1, 'Internship Sprint Board', 'Core MVP tasks, drag-and-drop testing, and API verification', 1);

-- 3. Seed Board Members (Owner + Member)
INSERT OR IGNORE INTO board_members (id, board_id, user_id, role) VALUES
  (1, 1, 1, 'owner'),
  (2, 1, 2, 'member');

-- 4. Seed 3 Default Columns
INSERT OR IGNORE INTO columns (id, board_id, name, position) VALUES
  (1, 1, 'To Do', 0),
  (2, 1, 'In Progress', 1),
  (3, 1, 'Done', 2);

-- 5. Seed 8 Sample Tasks across columns
INSERT OR IGNORE INTO tasks (id, board_id, column_id, title, description, priority, due_date, assignee_id, created_by, position) VALUES
  (1, 1, 1, 'Design SQLite schema and foreign keys', 'Define users, boards, board_members, columns, tasks, and comments tables', 'High', '2026-12-04', 1, 1, 0),
  (2, 1, 1, 'Implement JWT login and register endpoints', 'Hash passwords with bcrypt and protect private routes', 'High', '2026-12-07', 1, 1, 1),
  (3, 1, 1, 'Add member invite and role checks', 'Allow board owner to add/remove members and enforce 403 for non-members', 'Medium', '2026-12-09', 2, 1, 2),
  (4, 1, 1, 'Build search and filter bar on board', 'Filter tasks by keyword, priority, and assignee', 'Low', '2026-12-12', 2, 1, 3),
  (5, 1, 2, 'Implement task drag-and-drop position sync', 'Persist column_id and position via PATCH /api/tasks/:id/move', 'High', '2026-12-05', 1, 1, 0),
  (6, 1, 2, 'Create task detail modal with comments', 'Edit priority, due date, assignee, and post task comments', 'Medium', '2026-12-08', 2, 1, 1),
  (7, 1, 3, 'Initialize Git repo and push base code', 'Set up .gitignore, .env.example, and README.md', 'Medium', '2026-12-03', 1, 1, 0),
  (8, 1, 3, 'Verify default columns on board creation', 'Ensure To Do, In Progress, and Done are created automatically', 'Low', '2026-12-02', 2, 1, 1);

-- 6. Seed Sample Comments
INSERT OR IGNORE INTO comments (id, task_id, user_id, content) VALUES
  (1, 5, 1, 'Drag-and-drop between columns is working; next checking position updates inside the same column.'),
  (2, 6, 2, 'Modal layout ready, wiring comment delete button for comment author next.');