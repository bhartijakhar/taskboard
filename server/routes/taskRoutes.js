const express = require('express');
const db = require('../config/db');
const authenticateToken = require('../middleware/auth');
const { requireBoardMember } = require('../middleware/boardAccess');

const router = express.Router();
router.use(authenticateToken);

// Helper to verify user is a member of the task's board
function getTaskWithBoardAccess(taskId, userId) {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!task) return { error: 'Task not found', status: 404 };

  const membership = db
    .prepare('SELECT role FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(task.board_id, userId);
  if (!membership) return { error: 'Access denied: not a board member', status: 403 };

  return { task, role: membership.role };
}

// Create a new task at the bottom of a column
router.post('/columns/:id/tasks', (req, res) => {
  try {
    const columnId = Number(req.params.id);
    if (!Number.isInteger(columnId) || columnId <= 0) {
      return res.status(400).json({ error: 'Invalid column ID' });
    }

    const column = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId);
    if (!column) {
      return res.status(404).json({ error: 'Column not found' });
    }

    const membership = db
      .prepare('SELECT role FROM board_members WHERE board_id = ? AND user_id = ?')
      .get(column.board_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied: not a board member' });
    }

    const { title, description = '', priority = 'Medium', due_date = null, assignee_id = null } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    const allowedPriorities = ['Low', 'Medium', 'High'];
    const cleanPriority = allowedPriorities.includes(priority) ? priority : 'Medium';

    if (assignee_id !== null && assignee_id !== '') {
      const assigneeMember = db
        .prepare('SELECT id FROM board_members WHERE board_id = ? AND user_id = ?')
        .get(column.board_id, Number(assignee_id));
      if (!assigneeMember) {
        return res.status(400).json({ error: 'Assignee must be a member of this board' });
      }
    }

    const lastPosRow = db
      .prepare('SELECT MAX(position) AS maxPos FROM tasks WHERE column_id = ?')
      .get(columnId);
    const nextPosition = lastPosRow && lastPosRow.maxPos !== null ? lastPosRow.maxPos + 1 : 0;

    const result = db
      .prepare(
        `
        INSERT INTO tasks (board_id, column_id, title, description, priority, due_date, assignee_id, created_by, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(
        column.board_id,
        columnId,
        String(title).trim(),
        String(description).trim(),
        cleanPriority,
        due_date || null,
        assignee_id ? Number(assignee_id) : null,
        req.user.id,
        nextPosition
      );

    const createdTask = db
      .prepare(
        `
        SELECT t.*, u.name AS assignee_name
        FROM tasks t
        LEFT JOIN users u ON u.id = t.assignee_id
        WHERE t.id = ?
        `
      )
      .get(result.lastInsertRowid);

    return res.status(201).json({ task: createdTask });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create task' });
  }
});

// Get single task details along with its comments
router.get('/tasks/:id', (req, res) => {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'Invalid task ID' });
    }

    const access = getTaskWithBoardAccess(taskId, req.user.id);
    if (access.error) {
      return res.status(access.status).json({ error: access.error });
    }

    const taskDetail = db
      .prepare(
        `
        SELECT t.*, u.name AS assignee_name, c.name AS creator_name
        FROM tasks t
        LEFT JOIN users u ON u.id = t.assignee_id
        LEFT JOIN users c ON c.id = t.created_by
        WHERE t.id = ?
        `
      )
      .get(taskId);

    const comments = db
      .prepare(
        `
        SELECT cm.id, cm.task_id, cm.user_id, cm.content, cm.created_at, u.name AS author_name
        FROM comments cm
        INNER JOIN users u ON u.id = cm.user_id
        WHERE cm.task_id = ?
        ORDER BY cm.created_at ASC, cm.id ASC
        `
      )
      .all(taskId);

    return res.json({ task: taskDetail, comments });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load task details' });
  }
});

// Update task fields (title, description, priority, due_date, assignee_id)
router.put('/tasks/:id', (req, res) => {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'Invalid task ID' });
    }

    const access = getTaskWithBoardAccess(taskId, req.user.id);
    if (access.error) {
      return res.status(access.status).json({ error: access.error });
    }

    const currentTask = access.task;
    const { title, description, priority, due_date, assignee_id } = req.body;

    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ error: 'Task title cannot be empty' });
    }

    const allowedPriorities = ['Low', 'Medium', 'High'];
    if (priority !== undefined && !allowedPriorities.includes(priority)) {
      return res.status(400).json({ error: 'Priority must be Low, Medium, or High' });
    }

    let nextAssignee = currentTask.assignee_id;
    if (assignee_id !== undefined) {
      if (assignee_id === null || assignee_id === '') {
        nextAssignee = null;
      } else {
        const assigneeMember = db
          .prepare('SELECT id FROM board_members WHERE board_id = ? AND user_id = ?')
          .get(currentTask.board_id, Number(assignee_id));
        if (!assigneeMember) {
          return res.status(400).json({ error: 'Assignee must be a member of this board' });
        }
        nextAssignee = Number(assignee_id);
      }
    }

    db.prepare(
      `
      UPDATE tasks
      SET title = ?,
          description = ?,
          priority = ?,
          due_date = ?,
          assignee_id = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `
    ).run(
      title !== undefined ? String(title).trim() : currentTask.title,
      description !== undefined ? String(description).trim() : currentTask.description,
      priority !== undefined ? priority : currentTask.priority,
      due_date !== undefined ? (due_date || null) : currentTask.due_date,
      nextAssignee,
      taskId
    );

    const updatedTask = db
      .prepare(
        `
        SELECT t.*, u.name AS assignee_name
        FROM tasks t
        LEFT JOIN users u ON u.id = t.assignee_id
        WHERE t.id = ?
        `
      )
      .get(taskId);

    return res.json({ task: updatedTask });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update task' });
  }
});

// Move task across columns or reorder within the same column inside a transaction
router.patch('/tasks/:id/move', (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const { columnId, position } = req.body;
    const targetColumnId = Number(columnId);
    const targetPosition = Number(position);

    if (!Number.isInteger(taskId) || !Number.isInteger(targetColumnId) || !Number.isInteger(targetPosition)) {
      return res.status(400).json({ error: 'Valid taskId, columnId, and integer position are required' });
    }

    const access = getTaskWithBoardAccess(taskId, req.user.id);
    if (access.error) {
      return res.status(access.status).json({ error: access.error });
    }

    const task = access.task;
    const targetColumn = db.prepare('SELECT * FROM columns WHERE id = ?').get(targetColumnId);
    if (!targetColumn || targetColumn.board_id !== task.board_id) {
      return res.status(400).json({ error: 'Target column does not belong to this board' });
    }

    const moveTaskTransaction = db.transaction(() => {
      const sourceColumnId = task.column_id;
      const sourceTasks = db
        .prepare('SELECT id FROM tasks WHERE column_id = ? AND id != ? ORDER BY position ASC, id ASC')
        .all(sourceColumnId, taskId);

      const updatePosStmt = db.prepare(
        'UPDATE tasks SET position = ?, column_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      );

      if (sourceColumnId === targetColumnId) {
        const clampedPos = Math.max(0, Math.min(targetPosition, sourceTasks.length));
        sourceTasks.splice(clampedPos, 0, { id: taskId });
        sourceTasks.forEach((item, index) => {
          updatePosStmt.run(index, sourceColumnId, item.id);
        });
      } else {
        sourceTasks.forEach((item, index) => {
          updatePosStmt.run(index, sourceColumnId, item.id);
        });

        const destTasks = db
          .prepare('SELECT id FROM tasks WHERE column_id = ? ORDER BY position ASC, id ASC')
          .all(targetColumnId);

        const clampedPos = Math.max(0, Math.min(targetPosition, destTasks.length));
        destTasks.splice(clampedPos, 0, { id: taskId });
        destTasks.forEach((item, index) => {
          updatePosStmt.run(index, targetColumnId, item.id);
        });
      }
    });

    moveTaskTransaction();

    const movedTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    return res.json({ task: movedTask });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to move task' });
  }
});

// Delete a task
router.delete('/tasks/:id', (req, res) => {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'Invalid task ID' });
    }

    const access = getTaskWithBoardAccess(taskId, req.user.id);
    if (access.error) {
      return res.status(access.status).json({ error: access.error });
    }

    db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
    return res.json({ message: 'Task deleted successfully' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Search and filter tasks on a board (?q=&priority=&assignee=)
router.get('/boards/:id/tasks', requireBoardMember, (req, res) => {
  try {
    const boardId = req.board.id;
    const { q, priority, assignee } = req.query;

    let sql = `
      SELECT t.*, u.name AS assignee_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      WHERE t.board_id = ?
    `;
    const params = [boardId];

    if (q && String(q).trim()) {
      sql += ' AND (t.title LIKE ? OR t.description LIKE ?)';
      const keyword = `%${String(q).trim()}%`;
      params.push(keyword, keyword);
    }

    if (priority && ['Low', 'Medium', 'High'].includes(priority)) {
      sql += ' AND t.priority = ?';
      params.push(priority);
    }

    if (assignee === 'me') {
      sql += ' AND t.assignee_id = ?';
      params.push(req.user.id);
    } else if (assignee && Number.isInteger(Number(assignee))) {
      sql += ' AND t.assignee_id = ?';
      params.push(Number(assignee));
    }

    sql += ' ORDER BY t.position ASC, t.id ASC';

    const tasks = db.prepare(sql).all(...params);
    return res.json({ tasks });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to search tasks' });
  }
});

// Add comment to a task
router.post('/tasks/:id/comments', (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const { content } = req.body;

    if (!content || !String(content).trim()) {
      return res.status(400).json({ error: 'Comment content is required' });
    }

    const access = getTaskWithBoardAccess(taskId, req.user.id);
    if (access.error) {
      return res.status(access.status).json({ error: access.error });
    }

    const result = db
      .prepare('INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)')
      .run(taskId, req.user.id, String(content).trim());

    const createdComment = db
      .prepare(
        `
        SELECT cm.id, cm.task_id, cm.user_id, cm.content, cm.created_at, u.name AS author_name
        FROM comments cm
        INNER JOIN users u ON u.id = cm.user_id
        WHERE cm.id = ?
        `
      )
      .get(result.lastInsertRowid);

    return res.status(201).json({ comment: createdComment });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to add comment' });
  }
});

// Delete own comment only
router.delete('/comments/:id', (req, res) => {
  try {
    const commentId = Number(req.params.id);
    if (!Number.isInteger(commentId) || commentId <= 0) {
      return res.status(400).json({ error: 'Invalid comment ID' });
    }

    const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    if (comment.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own comments' });
    }

    db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
    return res.json({ message: 'Comment deleted successfully' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete comment' });
  }
});

module.exports = router;