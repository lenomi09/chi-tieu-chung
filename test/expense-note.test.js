'use strict';

// Ghi chú khoản chi (cột note) + giới hạn mô tả 60 ký tự có grandfather
// (giữ nguyên được mô tả cũ dài hơn nếu không sửa).

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');

const tmpDbFile = path.join(os.tmpdir(), `chi-tieu-chung-note-test-${process.pid}-${Date.now()}.db`);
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

test('ghi chú khoản chi: lưu khi tạo, đọc lại qua state, sửa được', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  const addMember = async (name) => {
    const r = await api('/api/members', { method: 'POST', cookie, body: { name } });
    return r.data.members.find((m) => m.name === name).id;
  };
  const an = await addMember('An_note');
  const binh = await addMember('Binh_note');

  const created = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: {
      date: '2026-10-01',
      description: 'Ăn trưa',
      note: 'An ứng trước, mọi người chuyển lại sau.',
      amount: 90000,
      payerId: an,
      shareMemberIds: [an, binh],
    },
  });
  assert.equal(created.status, 200);

  const id = created.data.expenses.find((e) => e.description === 'Ăn trưa').id;
  const saved = created.data.expenses.find((e) => e.id === id);
  assert.equal(saved.note, 'An ứng trước, mọi người chuyển lại sau.', 'note được lưu và trả về trong state');

  // Sửa ghi chú
  const updated = await api(`/api/expenses/${id}`, {
    method: 'PUT',
    cookie,
    body: {
      date: '2026-10-01',
      description: 'Ăn trưa',
      note: 'Đã gồm tiền tip.',
      amount: 90000,
      payerId: an,
      shareMemberIds: [an, binh],
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(
    updated.data.expenses.find((e) => e.id === id).note,
    'Đã gồm tiền tip.',
    'note sửa được'
  );

  // Ghi chú để trống vẫn hợp lệ (không bắt buộc)
  const noNote = await api(`/api/expenses/${id}`, {
    method: 'PUT',
    cookie,
    body: {
      date: '2026-10-01',
      description: 'Ăn trưa',
      amount: 90000,
      payerId: an,
      shareMemberIds: [an, binh],
    },
  });
  assert.equal(noNote.status, 200);
  assert.equal(noNote.data.expenses.find((e) => e.id === id).note, '', 'không gửi note -> chuỗi rỗng');
});

test('giới hạn độ dài: mô tả > 60 và ghi chú > 1000 bị từ chối khi tạo mới', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  const addMember = async (name) => {
    const r = await api('/api/members', { method: 'POST', cookie, body: { name } });
    return r.data.members.find((m) => m.name === name).id;
  };
  const an = await addMember('An_limit');

  const base = {
    date: '2026-10-02',
    amount: 1000,
    payerId: an,
    shareMemberIds: [an],
  };

  const longDesc = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: { ...base, description: 'a'.repeat(61) },
  });
  assert.equal(longDesc.status, 400, 'mô tả 61 ký tự bị từ chối');
  assert.match(longDesc.data.error, /Mô tả tối đa 60 ký tự/);

  const okDesc = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: { ...base, description: 'a'.repeat(60) },
  });
  assert.equal(okDesc.status, 200, 'mô tả đúng 60 ký tự được chấp nhận');

  const longNote = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: { ...base, description: 'Hợp lệ', note: 'b'.repeat(1001) },
  });
  assert.equal(longNote.status, 400, 'ghi chú 1001 ký tự bị từ chối');
  assert.match(longNote.data.error, /Ghi chú tối đa 1000 ký tự/);

  const okNote = await api('/api/expenses', {
    method: 'POST',
    cookie,
    body: { ...base, description: 'Hợp lệ', note: 'b'.repeat(1000) },
  });
  assert.equal(okNote.status, 200, 'ghi chú đúng 1000 ký tự được chấp nhận');
});

test('grandfather: mô tả cũ dài hơn 60 ký tự vẫn lưu được nếu không đổi, nhưng không đổi sang chuỗi dài khác', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  const addMember = async (name) => {
    const r = await api('/api/members', { method: 'POST', cookie, body: { name } });
    return r.data.members.find((m) => m.name === name).id;
  };
  const an = await addMember('An_legacy');

  // Chèn thẳng qua db (bỏ qua validate) để mô phỏng dữ liệu có từ trước khi hạ
  // giới hạn — đúng như 3 khoản chi legacy trong seed.
  const legacyDescription =
    'Tiền điện nước tháng 12 phòng trọ số nhà 15 ngõ 32 đường Nguyễn Trãi, phường Thanh Xuân Trung';
  assert.ok(legacyDescription.length > 60, 'mô tả legacy phải dài hơn 60 ký tự');

  const legacyId = await db.addExpense({
    date: '2026-10-03',
    description: legacyDescription,
    amount: 50000,
    payerId: an,
    shareMemberIds: [an],
  });

  // Sửa nhưng GIỮ NGUYÊN mô tả cũ -> phải thành công
  const keep = await api(`/api/expenses/${legacyId}`, {
    method: 'PUT',
    cookie,
    body: {
      date: '2026-10-04',
      description: legacyDescription,
      amount: 50000,
      payerId: an,
      shareMemberIds: [an],
    },
  });
  assert.equal(keep.status, 200, 'giữ nguyên mô tả cũ dài > 60 ký tự phải lưu được');

  // Đổi sang một mô tả dài KHÁC -> bị từ chối
  const change = await api(`/api/expenses/${legacyId}`, {
    method: 'PUT',
    cookie,
    body: {
      date: '2026-10-04',
      description: 'Một mô tả hoàn toàn khác nhưng cũng rất dài để vượt quá giới hạn sáu mươi ký tự',
      amount: 50000,
      payerId: an,
      shareMemberIds: [an],
    },
  });
  assert.equal(change.status, 400, 'đổi sang mô tả dài khác bị từ chối');
  assert.match(change.data.error, /Mô tả tối đa 60 ký tự/);

  // Sửa sang mô tả ngắn hợp lệ -> được
  const shorten = await api(`/api/expenses/${legacyId}`, {
    method: 'PUT',
    cookie,
    body: {
      date: '2026-10-04',
      description: 'Tiền điện nước tháng 12',
      amount: 50000,
      payerId: an,
      shareMemberIds: [an],
    },
  });
  assert.equal(shorten.status, 200, 'rút ngắn mô tả thì lưu được');
});
