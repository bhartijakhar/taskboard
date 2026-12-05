const express = require('express');
const db = require('../config/db');
const authenticateToken = require('../middleware/auth');
const { requireBoardMember, requireBoardOwner } = require('../middleware/boardAccess');

const router = express.Router();
router.use(authenticateToken);

// Add a column at the end of a board
router.post('/boards/:id/columns', requireBoardMember, (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Column name is required' });
    }

    const lastCol = db
      .prepare('SELECT MAX(position) AS maxPos FROM columns WHERE board_id = ?')
      .get(req.board.id);
    const nextPosition = lastCol && lastCol.maxPos !== null ? lastCol.maxPos + 1 : 0;

    const insertRes = db
      .prepare('INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)')
      .run(req.board.id, String(name).trim(), nextPosition);

    const createdColumn = db
      .prepare('SELECT * FROM columns WHERE id = ?')
      .get(insertRes.lastInsertRowid);

    return res.status(201).json({ column: createdColumn });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create column' });
  }
});

// Rename column and/or safely reorder columns within the same board
router.put('/columns/:id', (req, res) => {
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

    const { name, position } = req.body;
    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ error: 'Column name cannot be empty' });
    }

    const reorderAndRenameTx = db.transaction(() => {
      if (name !== undefined) {
        db.prepare('UPDATE columns SET name = ? WHERE id = ?').run(String(name).trim(), columnId);
      }

      if (position !== undefined) {
        const boardColumns = db
          .prepare('SELECT id FROM columns WHERE board_id = ? ORDER BY position ASC, id ASC')
          .all(column.board_id);

        const currentIndex = boardColumns.findIndex((c) => c.id === columnId);
        const clampedIndex = Math.max(
          0,
          Math.min(Number(position), boardColumns.length - 1)
        );

        if (currentIndex !== -1 && !Number.isNaN(clampedIndex)) {
          const [movedCol] = boardColumns.splice(currentIndex, 1);
          boardColumns.splice(clampedIndex, 0, movedCol);

          const updatePosStmt = db.prepare('UPDATE columns SET position = ? WHERE id = ?');
          boardColumns.forEach((colItem, idx) => {
            updatePosStmt.run(idx, colItem.id);
          });
        }
      }
    });

    reorderAndRenameTx();

    const updatedColumn = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId);
    const allColumns = db
      .prepare('SELECT * FROM columns WHERE board_id = ? ORDER BY position ASC, id ASC')
      .all(column.board_id);

    return res.json({ column: updatedColumn, columns: allColumns });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update column' });
  }
});

// Delete column (Owner only; blocked if column still contains tasks)
router.delete('/columns/:id', (req, res) => {
  try {
    const columnId = Number(req.params.id);
    if (!Number.isInteger(columnId) || columnId <= 0) {
      return res.status(400).json({ error: 'Invalid column ID' });
    }

    const column = db.prepare('SELECT * FROM columns WHERE id = ?').get(columnId);
    if (!column) {
      return res.status(404).json({ error: 'Column not found' });
    }

    req.params.id = String(column.board_id);
    requireBoardOwner(req, res, () => {
      const taskCountRow = db
        .prepare('SELECT COUNT(*) AS count FROM tasks WHERE column_id = ?')
        .get(columnId);

      if (taskCountRow.count > 0) {
        return res.status(400).json({
          error: 'Cannot delete column while it contains tasks. Move or delete tasks first.'
        });
      }

      db.prepare('DELETE FROM columns WHERE id = ?').run(columnId);
      return res.json({ message: 'Column deleted successfully' });
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete column' });
  }
});

module.exports = router;