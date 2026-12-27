'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');

// Mỗi lần chạy test dùng 1 file SQLite tạm riêng biệt, tách khỏi data.db thật.
const tmpDbFile = path.join(os.tmpdir(), `chi-tieu-chung-members-test-${process.pid}-${Date.now()}.db`);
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

test('tên thành viên phải duy nhất: chặn trùng khi thêm và khi đổi tên (không phân biệt hoa/thường, bỏ khoảng trắng)', async () => {
  const { cookie } = await api('/api/login', { method: 'POST', body: { password: 'test-password' } });

  // Thêm lần đầu: được
  const first = await api('/api/members', { method: 'POST', cookie, body: { name: 'Lan' } });
  assert.equal(first.status, 200);
  const lanId = first.data.members.find((m) => m.name === 'Lan').id;

  // Trùng y hệt
  const exact = await api('/api/members', { method: 'POST', cookie, body: { name: 'Lan' } });
  assert.equal(exact.status, 400, 'trùng tên y hệt phải bị chặn');
  assert.match(exact.data.error, /Lan/);

  // Trùng kiểu khác hoa/thường + thừa khoảng trắng
  const messy = await api('/api/members', { method: 'POST', cookie, body: { name: '  lAn  ' } });
  assert.equal(messy.status, 400, 'trùng tên khác hoa/thường / thừa khoảng trắng cũng phải bị chặn');

  // Tên khác thì vẫn thêm được
  const second = await api('/api/members', { method: 'POST', cookie, body: { name: 'Minh' } });
  assert.equal(second.status, 200);
  const minhId = second.data.members.find((m) => m.name === 'Minh').id;

  // Đổi tên thành tên đã có -> chặn
  const renameClash = await api(`/api/members/${minhId}`, { method: 'PUT', cookie, body: { name: 'LAN' } });
  assert.equal(renameClash.status, 400, 'đổi tên thành tên người khác đã dùng phải bị chặn');

  // Giữ nguyên tên cũ của chính mình -> không tính là trùng
  const renameSelf = await api(`/api/members/${minhId}`, { method: 'PUT', cookie, body: { name: 'Minh' } });
  assert.equal(renameSelf.status, 200, 'giữ nguyên tên của chính mình phải được');

  // Đổi sang tên mới chưa ai dùng -> được
  const renameNew = await api(`/api/members/${minhId}`, { method: 'PUT', cookie, body: { name: 'Minh Tú' } });
  assert.equal(renameNew.status, 200);
  assert.ok(renameNew.data.members.some((m) => m.name === 'Minh Tú'));

  // Sau khi đổi, tên cũ đã trống -> thêm người mới trùng tên cũ được
  const reuseOld = await api('/api/members', { method: 'POST', cookie, body: { name: 'Minh' } });
  assert.equal(reuseOld.status, 200, 'tên cũ đã được giải phóng thì thêm lại được');

  // Không còn 2 thành viên nào trùng tên (so lowercase)
  const names = reuseOld.data.members.map((m) => m.name.trim().toLowerCase());
  assert.equal(new Set(names).size, names.length, 'không được tồn tại 2 thành viên trùng tên');

  // Tên rỗng vẫn bị chặn như cũ
  const empty = await api('/api/members', { method: 'POST', cookie, body: { name: '   ' } });
  assert.equal(empty.status, 400);

  assert.ok(lanId, 'thành viên đầu tiên phải có id');
});
