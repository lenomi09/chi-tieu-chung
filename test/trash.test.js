'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');

const tmpDbFile = path.join(os.tmpdir(), `chi-tieu-chung-trash-test-${process.pid}-${Date.now()}.db`);
process.env.TURSO_DATABASE_URL = `file:${tmpDbFile}`;
process.env.ADMIN_PASSWORD = 'test-password';
process.env.SESSION_SECRET = 'test-session-secret';

const app = require('../server');
const db = require('../server/lib/db');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.closeDb();
  for (const suffix of ['', '-shm', '-wal']) {
    try {
      fs.rmSync(`${tmpDbFile}${suffix}`, { force: true });
    } catch {
      // Best-effort cleanup.
    }
  }
});

function getCookie(res) {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

async function api(pathname, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data, cookie: getCookie(res) };
}

test('thùng rác khoản chi: xoá mềm -> biến khỏi state nhưng còn trong trash -> khôi phục giữ nguyên chia tiền -> xoá vĩnh viễn', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  const addMember = async (name) => {
    const r = await api('/api/members', { method: 'POST', cookie, body: { name } });
    return r.data.members.find((m) => m.name === name).id;
  };
  const an = await addMember('An_trash');
  const binh = await addMember('Binh_trash');

  const created = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: {
      date: '2026-10-01',
      description: 'Khoản chi thử thùng rác',
      amount: 90000,
      payerId: an,
      shareMemberIds: [an, binh],
    },
  });
  const id = created.data.expenses.find((e) => e.description === 'Khoản chi thử thùng rác').id;

  const balanceOf = (state, name) => state.summary.find((s) => s.name === name).balance;
  assert.equal(balanceOf(created.data, 'An_trash'), 45000, 'An trả 90k chia 2 -> được nhận lại 45k');

  // người ngoài không xem được thùng rác
  const forbiddenTrash = await api('/api/trash');
  assert.equal(forbiddenTrash.status, 401, 'không phải admin thì không xem được thùng rác');

  // xoá mềm
  const deleted = await api(`/api/expenses/${id}`, { method: 'DELETE', cookie });
  assert.equal(deleted.status, 200);
  assert.equal(
    deleted.data.expenses.some((e) => e.id === id),
    false,
    'khoản chi đã xoá biến mất khỏi state thường'
  );
  assert.equal(balanceOf(deleted.data, 'An_trash'), 0, 'xoá rồi thì không còn ảnh hưởng số dư');

  // nằm trong thùng rác, kèm deletedAt + chia tiền
  const trash = await api('/api/trash', { cookie });
  assert.equal(trash.status, 200);
  const trashed = trash.data.expenses.find((e) => e.id === id);
  assert.ok(trashed, 'khoản chi phải nằm trong thùng rác');
  assert.ok(trashed.deletedAt, 'phải có mốc xoá');
  assert.deepEqual([...trashed.shareMemberIds].sort(), [an, binh].sort(), 'giữ nguyên người được chia');

  // khoản đang trong thùng rác không sửa được (coi như không tồn tại)
  const editTrashed = await api(`/api/expenses/${id}`, {
    method: 'PUT',
    cookie,
    body: { date: '2026-10-02', description: 'Sửa khoản trong thùng rác', amount: 1, payerId: an, shareMemberIds: [an] },
  });
  assert.equal(editTrashed.status, 404, 'không cho sửa khoản đang trong thùng rác');

  // khôi phục -> quay lại state với chia tiền y nguyên
  const restored = await api(`/api/expenses/${id}/restore`, { method: 'POST', cookie });
  assert.equal(restored.status, 200);
  const back = restored.data.expenses.find((e) => e.id === id);
  assert.ok(back, 'khôi phục xong khoản chi phải quay lại state');
  assert.deepEqual([...back.shareMemberIds].sort(), [an, binh].sort(), 'chia tiền còn nguyên sau khôi phục');
  assert.equal(balanceOf(restored.data, 'An_trash'), 45000, 'số dư tính lại đúng như trước khi xoá');

  // khôi phục lần 2 -> 404 (không còn trong thùng rác)
  const restoreAgain = await api(`/api/expenses/${id}/restore`, { method: 'POST', cookie });
  assert.equal(restoreAgain.status, 404);

  // xoá lại rồi xoá vĩnh viễn
  await api(`/api/expenses/${id}`, { method: 'DELETE', cookie });
  const purged = await api(`/api/expenses/${id}/purge`, { method: 'DELETE', cookie });
  assert.equal(purged.status, 200);
  const trashAfterPurge = await api('/api/trash', { cookie });
  assert.equal(
    trashAfterPurge.data.expenses.some((e) => e.id === id),
    false,
    'xoá vĩnh viễn xong thì không còn trong thùng rác'
  );

  // purge lần 2 -> 404
  const purgeAgain = await api(`/api/expenses/${id}/purge`, { method: 'DELETE', cookie });
  assert.equal(purgeAgain.status, 404);
});

test('thùng rác thanh toán: xoá mềm, khôi phục, xoá vĩnh viễn; và thanh toán bị xoá tự động ở fix-amount cũng vào thùng rác', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  const addMember = async (name) => {
    const r = await api('/api/members', { method: 'POST', cookie, body: { name } });
    return r.data.members.find((m) => m.name === name).id;
  };
  const chi = await addMember('Chi_trash');
  const dung = await addMember('Dung_trash');

  // Chi trả 100k chia 2 -> Dung nợ Chi 50k
  await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: { date: '2026-10-05', description: 'Chi trả chung', amount: 100000, payerId: chi, shareMemberIds: [chi, dung] },
  });

  const created = await api('/api/settlements', {
    method: 'POST',
    cookie,
    body: { date: '2026-10-06', fromId: dung, toId: chi, amount: 50000 },
  });
  const id = created.data.settlements.find((s) => s.fromId === dung && s.toId === chi && s.status === 'approved').id;

  const deleted = await api(`/api/settlements/${id}`, { method: 'DELETE', cookie });
  assert.equal(deleted.status, 200);
  assert.equal(
    deleted.data.settlements.some((s) => s.id === id),
    false,
    'thanh toán đã xoá biến mất khỏi state thường'
  );

  const trash = await api('/api/trash', { cookie });
  const trashed = trash.data.settlements.find((s) => s.id === id);
  assert.ok(trashed, 'thanh toán phải nằm trong thùng rác');
  assert.ok(trashed.deletedAt, 'phải có mốc xoá');

  const restored = await api(`/api/settlements/${id}/restore`, { method: 'POST', cookie });
  assert.equal(restored.status, 200);
  assert.ok(restored.data.settlements.some((s) => s.id === id), 'khôi phục xong phải quay lại state');

  // xoá lại rồi purge
  await api(`/api/settlements/${id}`, { method: 'DELETE', cookie });
  const purged = await api(`/api/settlements/${id}/purge`, { method: 'DELETE', cookie });
  assert.equal(purged.status, 200);
  const trashAfterPurge = await api('/api/trash', { cookie });
  assert.equal(trashAfterPurge.data.settlements.some((s) => s.id === id), false);

  // ---- thanh toán bị xoá TỰ ĐỘNG ở fix-amount cũng phải vào thùng rác ----
  // Xoá khoản chi gốc -> Dung không còn nợ Chi -> thanh toán cũ lệch, sửa lại
  // về đúng nợ thực tế (0) sẽ xoá thanh toán đó.
  const stateNow = (await api('/api/state')).data;
  const expenseId = stateNow.expenses.find((e) => e.description === 'Chi trả chung').id;

  const autoSettle = await api('/api/settlements', {
    method: 'POST',
    cookie,
    body: { date: '2026-10-07', fromId: dung, toId: chi, amount: 50000 },
  });
  const autoId = autoSettle.data.settlements.find((s) => s.fromId === dung && s.toId === chi).id;

  await api(`/api/expenses/${expenseId}`, { method: 'DELETE', cookie });

  const fixed = await api(`/api/settlements/${autoId}/fix-amount`, { method: 'PUT', cookie });
  assert.equal(fixed.status, 200);
  assert.equal(
    fixed.data.settlements.some((s) => s.id === autoId),
    false,
    'nợ thực tế = 0 -> thanh toán bị xoá khỏi state'
  );

  const trashAuto = await api('/api/trash', { cookie });
  assert.ok(
    trashAuto.data.settlements.some((s) => s.id === autoId),
    'thanh toán bị xoá tự động ở fix-amount cũng phải vào thùng rác (khôi phục được)'
  );
});
