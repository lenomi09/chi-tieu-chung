'use strict';

// Thùng rác: các khoản chi/thanh toán đã xoá mềm (deleted_at khác NULL).
// Xoá thường chỉ đánh dấu, dữ liệu còn nguyên; ở đây admin xem lại, khôi phục
// (đặt deleted_at = NULL) hoặc xoá vĩnh viễn (xoá thật khỏi DB).
// Router này mount thẳng ở /api (không phải /api/trash) vì các path khác tiền
// tố — giống cách routes/expenses.js gộp /api/expenses và /api/expense-requests.

const express = require('express');
const db = require('../lib/db');
const requireAdmin = require('../middleware/requireAdmin');
const asyncRoute = require('../middleware/asyncRoute');
const { buildState } = require('../services/stateService');

const router = express.Router();

router.get(
  '/trash',
  requireAdmin,
  asyncRoute(async (req, res) => {
    res.json(await db.getTrash());
  })
);

router.post(
  '/expenses/:id/restore',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const ok = await db.restoreExpense(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Không tìm thấy khoản chi trong thùng rác' });
    res.json(await buildState(req));
  })
);

router.post(
  '/settlements/:id/restore',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const ok = await db.restoreSettlement(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Không tìm thấy thanh toán trong thùng rác' });
    res.json(await buildState(req));
  })
);

router.delete(
  '/expenses/:id/purge',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const ok = await db.purgeExpense(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Không tìm thấy khoản chi trong thùng rác' });
    res.json(await buildState(req));
  })
);

router.delete(
  '/settlements/:id/purge',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const ok = await db.purgeSettlement(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Không tìm thấy thanh toán trong thùng rác' });
    res.json(await buildState(req));
  })
);

module.exports = router;
