const express = require('express');
const db = require('../config/db');
const authenticateToken = require('../middleware/auth');
const { requireBoardMember, requireBoardOwner } = require('../middleware/boardAccess');

const router = express.Router();
router.use(authenticateToken);

// List all boards where the logged-in user is owner or member, with task count
router.get('/', (req, res) => {
  try {
    const boards = db
      .prepare(
        `
        SELECT
          b.id,
          b.name,
          b.description,
          b.owner_id,
          b.created_at,
          bm.role,
          (SELECT COUNT(*) FROM tasks t WHERE t.board_id = b.id) AS task_count
        FROM boards b
        INNER JOIN board_members bm ON bm.board_id = b.id
        WHERE bm.user_id = ?
        ORDER BY b.created_at DESC
        `
      )
      .all(req.user.id);

    return res.json({ boards });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load boards' });
  }
});

// Create a board and auto-create 3 default columns inside a transaction
router.post('/', (req, res) => {
  try {
    const { name, description = '' } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Board name is required' });
    }

    const createBoardTx = db.transaction((boardName, boardDesc, ownerId) => {
      const boardInsert = db
        .prepare('INSERT INTO boards (name, description, owner_id) VALUES (?, ?, ?)')
        .run(String(boardName).trim(), String(boardDesc).trim(), ownerId);

      const newBoardId = boardInsert.lastInsertRowid;

      db.prepare('INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)').run(
        newBoardId,
        ownerId,
        'owner'
      );

      const defaultColumns = ['To Do', 'In Progress', 'Done'];
      const insertColStmt = db.prepare(
        'INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)'
      );

      defaultColumns.forEach((colTitle, index) => {
        insertColStmt.run(newBoardId, colTitle, index);
      });

      return newBoardId;
    });

    const boardId = createBoardTx(name, description, req.user.id);
    const createdBoard = db.prepare('SELECT * FROM boards WHERE id = ?').get(boardId);

    return res.status(201).json({ board: createdBoard });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create board' });
  }
});

// Get full board details with ordered columns, tasks, and members
router.get('/:id', requireBoardMember, (req, res) => {
  try {
    const boardId = req.board.id;

    const board = db.prepare('SELECT * FROM boards WHERE id = ?').get(boardId);
    const columns = db
      .prepare('SELECT * FROM columns WHERE board_id = ? ORDER BY position ASC, id ASC')
      .all(boardId);
    const tasks = db
      .prepare(
        `
        SELECT
          t.*,
          u.name AS assignee_name
        FROM tasks t
        LEFT JOIN users u ON u.id = t.assignee_id
        WHERE t.board_id = ?
        ORDER BY t.position ASC, t.id ASC
        `
      )
      .all(boardId);
    const members = db
      .prepare(
        `
        SELECT
          u.id,
          u.name,
          u.email,
          bm.role
        FROM board_members bm
        INNER JOIN users u ON u.id = bm.user_id
        WHERE bm.board_id = ?
        ORDER BY bm.role DESC, u.name ASC
        `
      )
      .all(boardId);

    return res.json({
      board,
      currentUserRole: req.boardRole,
      columns,
      tasks,
      members
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch board details' });
  }
});

// Rename or update board (Owner only)
router.put('/:id', requireBoardOwner, (req, res) => {
  try {
    const { name, description } = req.body;
    const currentBoard = db.prepare('SELECT * FROM boards WHERE id = ?').get(req.board.id);

    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ error: 'Board name cannot be empty' });
    }

    const updatedName = name !== undefined ? String(name).trim() : currentBoard.name;
    const updatedDesc =
      description !== undefined ? String(description).trim() : currentBoard.description;

    db.prepare('UPDATE boards SET name = ?, description = ? WHERE id = ?').run(
      updatedName,
      updatedDesc,
      req.board.id
    );

    const updatedBoard = db.prepare('SELECT * FROM boards WHERE id = ?').get(req.board.id);
    return res.json({ board: updatedBoard });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update board' });
  }
});

// Delete board and cascade related columns/tasks/members (Owner only)
router.delete('/:id', requireBoardOwner, (req, res) => {
  try {
    db.prepare('DELETE FROM boards WHERE id = ?').run(req.board.id);
    return res.json({ message: 'Board deleted successfully' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete board' });
  }
});

// Invite existing user to board by email (Owner only)
router.post('/:id/members', requireBoardOwner, (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !String(email).trim()) {
      return res.status(400).json({ error: 'Member email is required' });
    }

    const targetUser = db
      .prepare('SELECT id, name, email FROM users WHERE email = ?')
      .get(String(email).trim().toLowerCase());

    if (!targetUser) {
      return res.status(404).json({ error: 'No registered user found with this email' });
    }

    const existingMember = db
      .prepare('SELECT id FROM board_members WHERE board_id = ? AND user_id = ?')
      .get(req.board.id, targetUser.id);

    if (existingMember) {
      return res.status(409).json({ error: 'User is already a member of this board' });
    }

    db.prepare('INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)').run(
      req.board.id,
      targetUser.id,
      'member'
    );

    return res.status(201).json({
      member: { ...targetUser, role: 'member' }
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to add member' });
  }
});

// Remove member from board (Owner only)
router.delete('/:id/members/:userId', requireBoardOwner, (req, res) => {
  try {
    const targetUserId = Number(req.params.userId);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (targetUserId === req.board.owner_id) {
      return res.status(400).json({ error: 'Board owner cannot be removed' });
    }

    const result = db
      .prepare('DELETE FROM board_members WHERE board_id = ? AND user_id = ?')
      .run(req.board.id, targetUserId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Member not found on this board' });
    }

    return res.json({ message: 'Member removed from board' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to remove member' });
  }
});

module.exports = router;