const db = require('../config/db');

function requireBoardMember(req, res, next) {
  const boardId = Number(req.params.id || req.params.boardId);
  if (!Number.isInteger(boardId) || boardId <= 0) {
    return res.status(400).json({ error: 'Invalid board ID' });
  }

  const board = db.prepare('SELECT id, owner_id FROM boards WHERE id = ?').get(boardId);
  if (!board) {
    return res.status(404).json({ error: 'Board not found' });
  }

  const membership = db
    .prepare('SELECT role FROM board_members WHERE board_id = ? AND user_id = ?')
    .get(boardId, req.user.id);

  if (!membership) {
    return res.status(403).json({ error: 'Access denied: not a board member' });
  }

  req.board = board;
  req.boardRole = membership.role;
  next();
}

function requireBoardOwner(req, res, next) {
  requireBoardMember(req, res, () => {
    if (req.boardRole !== 'owner') {
      return res.status(403).json({ error: 'Owner permission required for this action' });
    }
    next();
  });
}

module.exports = {
  requireBoardMember,
  requireBoardOwner
};