'use strict';

const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@libsql/client');

// Local dev: file SQLite ngay trên máy, không cần mạng.
// Production: trỏ TURSO_DATABASE_URL/TURSO_AUTH_TOKEN sang DB Turso free.
const DB_URL = process.env.TURSO_DATABASE_URL || `file:${path.join(__dirname, '..', '..', 'data.db')}`;
const DB_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN;

const client = createClient({
  url: DB_URL,
  authToken: DB_AUTH_TOKEN,
});

let initPromise = null;

async function columnExists(table, column) {
  const rs = await client.execute(`PRAGMA table_info(${table})`);
  return rs.rows.some((r) => r.name === column);
}

async function doInit() {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        amount REAL NOT NULL,
        payer_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'approved',
        receipt TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS expense_shares (
        expense_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        PRIMARY KEY (expense_id, member_id)
      )`,
      `CREATE TABLE IF NOT EXISTS settlements (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        from_id TEXT NOT NULL,
        to_id TEXT NOT NULL,
        amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'approved'
      )`,
    ],
    'write'
  );

  // DB được tạo trước khi có các cột này (bản cũ) sẽ không có — thêm vào nếu thiếu.
  if (!(await columnExists('expenses', 'status'))) {
    await client.execute("ALTER TABLE expenses ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
  }
  if (!(await columnExists('expenses', 'receipt'))) {
    await client.execute('ALTER TABLE expenses ADD COLUMN receipt TEXT');
  }
  // NULL = chia đều (mặc định, dữ liệu cũ); có giá trị = chia riêng số tiền này
  // cho đúng người đó trong khoản chi.
  if (!(await columnExists('expense_shares', 'amount'))) {
    await client.execute('ALTER TABLE expense_shares ADD COLUMN amount REAL');
  }
  // NULL = không phải "chia theo món" (chia đều, chia riêng tay, hoặc dữ liệu
  // cũ trước khi có tính năng này); có giá trị = JSON {items, remainingMemberIds}
  // lưu lại danh sách món gốc để mở sửa lên còn hiện lại đúng, không chỉ còn
  // mỗi số tiền cuối cùng của từng người.
  if (!(await columnExists('expenses', 'split_items'))) {
    await client.execute('ALTER TABLE expenses ADD COLUMN split_items TEXT');
  }
  // NULL = dùng đúng `date` để sắp xếp thứ tự tính nợ (mặc định, đa số trường
  // hợp). Có giá trị = mốc RIÊNG để sắp xếp — dùng khi 1 khoản chi/thanh toán
  // được ghi vào app trễ hơn (hoặc sớm hơn) ngày nó thực sự xảy ra so với các
  // khoản khác cùng ngày, để thứ tự tính nợ khớp đúng thực tế thay vì chỉ dựa
  // vào "Ngày" (chỉ có độ chính xác theo ngày, không phân biệt được thứ tự
  // trong cùng 1 ngày). Không hiển thị ra UI, chỉ ảnh hưởng thứ tự tính.
  if (!(await columnExists('settlements', 'effective_at'))) {
    await client.execute('ALTER TABLE settlements ADD COLUMN effective_at TEXT');
  }
  if (!(await columnExists('expenses', 'effective_at'))) {
    await client.execute('ALTER TABLE expenses ADD COLUMN effective_at TEXT');
  }
  // Mốc giờ:phút:giây THỰC LÚC ĐƯỢC DUYỆT (status chuyển sang 'approved') —
  // dùng làm tiêu chí phân định thứ tự khi 2 khoản (chi/thanh toán) trùng
  // đúng 1 ngày, thay vì phải đoán "khoản chi luôn tính trước thanh toán
  // trong ngày" như trước (xem tiebreak ở calc.js). Dữ liệu cũ trước khi có
  // cột này sẽ NULL — calc.js tự lùi về quy tắc cũ khi thiếu mốc này.
  if (!(await columnExists('expenses', 'approved_at'))) {
    await client.execute('ALTER TABLE expenses ADD COLUMN approved_at TEXT');
  }
  if (!(await columnExists('settlements', 'approved_at'))) {
    await client.execute('ALTER TABLE settlements ADD COLUMN approved_at TEXT');
  }
  // NULL = chưa xoá (mặc định, kể cả toàn bộ dữ liệu cũ); có giá trị = thời
  // điểm xoá — khoản đó nằm trong thùng rác, biến khỏi mọi phép tính nợ/số dư
  // và khỏi danh sách thường, nhưng vẫn còn trong DB để khôi phục. Chỉ xoá
  // thật khi admin bấm "Xoá vĩnh viễn" trong thùng rác.
  if (!(await columnExists('expenses', 'deleted_at'))) {
    await client.execute('ALTER TABLE expenses ADD COLUMN deleted_at TEXT');
  }
  if (!(await columnExists('settlements', 'deleted_at'))) {
    await client.execute('ALTER TABLE settlements ADD COLUMN deleted_at TEXT');
  }
  // Ghi chú tự do cho khoản chi (tối đa 1000 ký tự, không bắt buộc) — tách khỏi
  // description để mô tả luôn ngắn gọn trong bảng, phần dài dồn vào đây. DEFAULT ''
  // để dữ liệu cũ (và mọi INSERT không liệt kê cột này) tự có giá trị rỗng.
  if (!(await columnExists('expenses', 'note'))) {
    await client.execute("ALTER TABLE expenses ADD COLUMN note TEXT NOT NULL DEFAULT ''");
  }
  // Backfill cho dữ liệu ĐÃ duyệt từ trước khi có cột approved_at: gán mốc
  // đầu ngày (00:00:00) của chính `date` bản ghi đó — không phải giờ thật,
  // nhưng luôn ĐÚNG một sự thật là các khoản này đã được duyệt trước "bây
  // giờ". Nhờ vậy 1 khoản MỚI duyệt hôm nay, trùng ngày với 1 khoản CŨ đã có
  // từ trước, sẽ luôn xếp SAU khoản cũ đó (đúng thực tế), thay vì bị quy tắc
  // ảo "thanh toán luôn chốt sổ cuối ngày" (áp dụng khi thiếu approved_at)
  // nuốt mất. Vô hại nếu chạy lại nhiều lần — chỉ đụng dòng đang NULL.
  await client.batch(
    [
      "UPDATE expenses SET approved_at = date || 'T00:00:00.000Z' WHERE status = 'approved' AND approved_at IS NULL",
      "UPDATE settlements SET approved_at = date || 'T00:00:00.000Z' WHERE status = 'approved' AND approved_at IS NULL",
    ],
    'write'
  );

  // Tên thành viên phải duy nhất (không phân biệt hoa/thường, bỏ khoảng trắng
  // đầu cuối): 2 người trùng tên thì danh sách chia tiền không còn phân biệt
  // được ai với ai. Chặn ở cả tầng code (memberNameTaken, trả lỗi thân thiện)
  // lẫn index dưới đây (chặn cuối, phòng khi có request chen ngang).
  // Bọc try/catch vì DB cũ đã lỡ có tên trùng thì CREATE UNIQUE INDEX sẽ lỗi —
  // không được để lỗi đó làm hỏng cả quá trình khởi tạo DB.
  try {
    await client.execute(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_members_name_unique ON members (lower(trim(name)))'
    );
  } catch (err) {
    console.warn('Không tạo được unique index cho tên thành viên (DB đã có tên trùng?):', err.message);
  }
}

function init() {
  if (!initPromise) {
    initPromise = doInit();
  }
  return initPromise;
}

function newId() {
  return crypto.randomUUID();
}

async function getMembers() {
  await init();
  const rs = await client.execute('SELECT id, name FROM members ORDER BY rowid');
  return rs.rows.map((r) => ({ id: r.id, name: r.name }));
}

async function addMember(name) {
  await init();
  const id = newId();
  await client.execute({ sql: 'INSERT INTO members (id, name) VALUES (?, ?)', args: [id, name] });
  return id;
}

// Tên đã có người dùng chưa (không phân biệt hoa/thường, bỏ khoảng trắng đầu
// cuối). `excludeId` để khi ĐỔI TÊN không tự báo trùng với chính mình.
async function memberNameTaken(name, excludeId = null) {
  await init();
  const rs = await client.execute({
    sql: 'SELECT id FROM members WHERE lower(trim(name)) = lower(trim(?)) AND id <> ? LIMIT 1',
    args: [name, excludeId ?? ''],
  });
  return rs.rows.length > 0;
}

async function renameMember(id, name) {
  await init();
  const rs = await client.execute({ sql: 'UPDATE members SET name = ? WHERE id = ?', args: [name, id] });
  return rs.rowsAffected > 0;
}

async function memberIsReferenced(id) {
  await init();
  const [inExpensePayer, inExpenseShare, inSettlement] = await Promise.all([
    client.execute({ sql: 'SELECT 1 FROM expenses WHERE payer_id = ? LIMIT 1', args: [id] }),
    client.execute({ sql: 'SELECT 1 FROM expense_shares WHERE member_id = ? LIMIT 1', args: [id] }),
    client.execute({
      sql: 'SELECT 1 FROM settlements WHERE from_id = ? OR to_id = ? LIMIT 1',
      args: [id, id],
    }),
  ]);
  return inExpensePayer.rows.length > 0 || inExpenseShare.rows.length > 0 || inSettlement.rows.length > 0;
}

async function deleteMember(id) {
  await init();
  const rs = await client.execute({ sql: 'DELETE FROM members WHERE id = ?', args: [id] });
  return rs.rowsAffected > 0;
}

async function getExpenses() {
  await init();
  // KHÔNG select cột receipt ở đây — ảnh bill base64 nặng (hàng trăm KB tới
  // vài MB/ảnh), mà getExpenses() được gọi lại sau MỌI thao tác (buildState)
  // nên trước đây cả API /api/state kéo theo toàn bộ ảnh bill của mọi khoản
  // chi mỗi lần, dù không ai đang xem — đo thực tế thấy riêng phần này tốn
  // hơn 1 giây/request. Chỉ trả has_receipt (cờ boolean); ảnh thật tải riêng
  // qua getExpenseReceipt() khi người dùng thực sự bấm xem.
  const [expRs, shareRs] = await Promise.all([
    client.execute(
      "SELECT id, date, description, note, amount, payer_id, status, (receipt IS NOT NULL) AS has_receipt, split_items, effective_at, approved_at FROM expenses WHERE deleted_at IS NULL ORDER BY date DESC, rowid DESC"
    ),
    client.execute('SELECT expense_id, member_id, amount FROM expense_shares'),
  ]);
  const sharesByExpense = new Map();
  const shareAmountsByExpense = new Map();
  for (const row of shareRs.rows) {
    const list = sharesByExpense.get(row.expense_id) || [];
    list.push(row.member_id);
    sharesByExpense.set(row.expense_id, list);

    if (row.amount !== null && row.amount !== undefined) {
      const map = shareAmountsByExpense.get(row.expense_id) || {};
      map[row.member_id] = row.amount;
      shareAmountsByExpense.set(row.expense_id, map);
    }
  }
  return expRs.rows.map((r) => ({
    id: r.id,
    date: r.date,
    description: r.description,
    note: r.note || '',
    amount: r.amount,
    payerId: r.payer_id,
    status: r.status,
    hasReceipt: !!r.has_receipt,
    shareMemberIds: sharesByExpense.get(r.id) || [],
    shareAmounts: shareAmountsByExpense.get(r.id) || null,
    splitItems: parseSplitItems(r.split_items),
    effectiveAt: r.effective_at,
    approvedAt: r.approved_at,
  }));
}

// Dữ liệu tự nhập từ client — chỉ dùng để hiện lại UI "Chia theo món" khi mở
// sửa, không dùng để tính tiền (shareAmounts vẫn là nguồn số liệu thật) nên
// lỗi định dạng chỉ cần bỏ qua (coi như không có), không cần chặn cả request.
function parseSplitItems(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (!Array.isArray(parsed.items) || !Array.isArray(parsed.remainingMemberIds)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Ảnh bill thật — tải riêng, chỉ khi người dùng bấm xem (xem getExpenses()).
async function getExpenseReceipt(id) {
  await init();
  const rs = await client.execute({ sql: 'SELECT receipt FROM expenses WHERE id = ?', args: [id] });
  if (rs.rows.length === 0) return undefined;
  return rs.rows[0].receipt || null;
}

async function addExpense({
  date,
  description,
  note = '',
  amount,
  payerId,
  shareMemberIds,
  shareAmounts = null,
  status = 'approved',
  receipt = null,
  splitItems = null,
}) {
  await init();
  const id = newId();
  const approvedAt = status === 'approved' ? new Date().toISOString() : null;
  const statements = [
    {
      sql: 'INSERT INTO expenses (id, date, description, note, amount, payer_id, status, receipt, split_items, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      args: [
        id,
        date,
        description,
        note,
        amount,
        payerId,
        status,
        receipt,
        splitItems ? JSON.stringify(splitItems) : null,
        approvedAt,
      ],
    },
    ...shareMemberIds.map((mid) => ({
      sql: 'INSERT INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)',
      args: [id, mid, shareAmounts ? shareAmounts[mid] : null],
    })),
  ];
  await client.batch(statements, 'write');
  return id;
}

async function setExpenseStatus(id, status) {
  await init();
  // Ghi lại đúng thời điểm THỰC được duyệt (chỉ khi chuyển sang 'approved')
  // — dùng để phân định thứ tự khi trùng ngày với khoản khác (xem calc.js).
  const sql =
    status === 'approved'
      ? 'UPDATE expenses SET status = ?, approved_at = ? WHERE id = ?'
      : 'UPDATE expenses SET status = ? WHERE id = ?';
  const args = status === 'approved' ? [status, new Date().toISOString(), id] : [status, id];
  const rs = await client.execute({ sql, args });
  return rs.rowsAffected > 0;
}

async function updateExpense(
  id,
  { date, description, note = '', amount, payerId, shareMemberIds, shareAmounts = null, receipt = null, splitItems = null }
) {
  await init();
  const statements = [
    {
      sql: 'UPDATE expenses SET date = ?, description = ?, note = ?, amount = ?, payer_id = ?, receipt = ?, split_items = ? WHERE id = ?',
      args: [
        date,
        description,
        note,
        amount,
        payerId,
        receipt,
        splitItems ? JSON.stringify(splitItems) : null,
        id,
      ],
    },
    { sql: 'DELETE FROM expense_shares WHERE expense_id = ?', args: [id] },
    ...shareMemberIds.map((mid) => ({
      sql: 'INSERT INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)',
      args: [id, mid, shareAmounts ? shareAmounts[mid] : null],
    })),
  ];
  await client.batch(statements, 'write');
}

// Sửa mốc sắp xếp riêng (effectiveAt, có thể null) cho 1 khoản chi — không
// đụng tới `date` hiển thị. Dùng khi khoản chi này cần tính SAU/TRƯỚC 1 khoản
// khác cùng ngày để đúng thứ tự thực tế (xem effective_at ở doInit()).
async function correctExpenseTiming(id, { effectiveAt }) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE expenses SET effective_at = ? WHERE id = ?',
    args: [effectiveAt, id],
  });
  return rs.rowsAffected > 0;
}

// Trả mô tả hiện tại của khoản chi CHƯA xoá, hoặc null nếu không tồn tại.
// 1 query làm cả 2 việc: kiểm tra tồn tại (404 ở PUT) và lấy mô tả gốc để cho
// phép giữ nguyên mô tả cũ dài hơn giới hạn 60 ký tự (xem validateExpenseInput).
// Chỉ tính khoản CHƯA xoá — khoản đang trong thùng rác phải bị coi như không
// tồn tại để PUT /api/expenses/:id từ chối sửa một "khoản vô hình".
async function getExpenseDescription(id) {
  await init();
  const rs = await client.execute({
    sql: 'SELECT description FROM expenses WHERE id = ? AND deleted_at IS NULL',
    args: [id],
  });
  return rs.rows.length ? rs.rows[0].description : null;
}

// Xoá MỀM: chỉ đánh dấu deleted_at, dữ liệu (chia tiền, ảnh bill, món, mốc
// thời gian) còn nguyên để khôi phục. Xoá thật chỉ qua purgeExpense().
async function deleteExpense(id) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE expenses SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL',
    args: [new Date().toISOString(), id],
  });
  return rs.rowsAffected > 0;
}

async function restoreExpense(id) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE expenses SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL',
    args: [id],
  });
  return rs.rowsAffected > 0;
}

async function purgeExpense(id) {
  await init();
  const results = await client.batch(
    [
      { sql: 'DELETE FROM expense_shares WHERE expense_id = ?', args: [id] },
      { sql: 'DELETE FROM expenses WHERE id = ? AND deleted_at IS NOT NULL', args: [id] },
    ],
    'write'
  );
  return results[1].rowsAffected > 0;
}

async function getSettlements() {
  await init();
  const rs = await client.execute(
    'SELECT id, date, from_id, to_id, amount, status, effective_at, approved_at FROM settlements WHERE deleted_at IS NULL ORDER BY date DESC, rowid DESC'
  );
  return rs.rows.map((r) => ({
    id: r.id,
    date: r.date,
    fromId: r.from_id,
    toId: r.to_id,
    amount: r.amount,
    status: r.status,
    effectiveAt: r.effective_at,
    approvedAt: r.approved_at,
  }));
}

async function addSettlement({ date, fromId, toId, amount, status = 'approved' }) {
  await init();
  const id = newId();
  const approvedAt = status === 'approved' ? new Date().toISOString() : null;
  await client.execute({
    sql: 'INSERT INTO settlements (id, date, from_id, to_id, amount, status, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [id, date, fromId, toId, amount, status, approvedAt],
  });
  return id;
}

async function setSettlementStatus(id, status) {
  await init();
  // Ghi lại đúng thời điểm THỰC được duyệt (chỉ khi chuyển sang 'approved')
  // — dùng để phân định thứ tự khi trùng ngày với khoản khác (xem calc.js).
  const sql =
    status === 'approved'
      ? 'UPDATE settlements SET status = ?, approved_at = ? WHERE id = ?'
      : 'UPDATE settlements SET status = ? WHERE id = ?';
  const args = status === 'approved' ? [status, new Date().toISOString(), id] : [status, id];
  const rs = await client.execute({ sql, args });
  return rs.rowsAffected > 0;
}

// Sửa ngày + mốc sắp xếp riêng (effectiveAt, có thể null) cho 1 thanh toán —
// dùng khi thanh toán được duyệt trong app trễ hơn ngày nó thực sự xảy ra.
async function correctSettlementTiming(id, { date, effectiveAt }) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE settlements SET date = ?, effective_at = ? WHERE id = ?',
    args: [date, effectiveAt, id],
  });
  return rs.rowsAffected > 0;
}

// Sửa lại số tiền cho ĐÚNG nợ thực tế — chỉ gọi với amount do SERVER tự tính
// (calc.explainSettlement), không bao giờ nhận số client tự gõ, để giữ đúng
// nguyên tắc "không cho nhập tay số tiền thanh toán" (xem DebtRow.tsx).
async function correctSettlementAmount(id, amount) {
  await init();
  const rs = await client.execute({ sql: 'UPDATE settlements SET amount = ? WHERE id = ?', args: [amount, id] });
  return rs.rowsAffected > 0;
}

// Xoá MỀM thanh toán — xem deleteExpense(). Áp dụng cho cả trường hợp xoá TỰ
// ĐỘNG ở fix-amount (nợ thực tế ≤ 0): thanh toán cũ vẫn vào thùng rác, khôi
// phục được nếu cần.
async function deleteSettlement(id) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE settlements SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL',
    args: [new Date().toISOString(), id],
  });
  return rs.rowsAffected > 0;
}

async function restoreSettlement(id) {
  await init();
  const rs = await client.execute({
    sql: 'UPDATE settlements SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL',
    args: [id],
  });
  return rs.rowsAffected > 0;
}

async function purgeSettlement(id) {
  await init();
  const rs = await client.execute({
    sql: 'DELETE FROM settlements WHERE id = ? AND deleted_at IS NOT NULL',
    args: [id],
  });
  return rs.rowsAffected > 0;
}

async function resetData() {
  await init();
  await client.batch(
    ['DELETE FROM expense_shares', 'DELETE FROM expenses', 'DELETE FROM settlements'],
    'write'
  );
}

function closeDb() {
  client.close();
}

async function getState() {
  const [members, expenses, settlements] = await Promise.all([
    getMembers(),
    getExpenses(),
    getSettlements(),
  ]);
  return { members, expenses, settlements };
}

// Nội dung thùng rác: các khoản chi/thanh toán ĐÃ xoá mềm (deleted_at khác
// NULL), mới xoá nhất lên đầu. Khoản chi giữ nguyên thông tin chia tiền để
// hiện đủ ngữ cảnh trong dialog thùng rác (khôi phục là quay lại y nguyên).
async function getTrash() {
  await init();
  const [expRs, shareRs, setRs] = await Promise.all([
    client.execute(
      "SELECT id, date, description, note, amount, payer_id, status, (receipt IS NOT NULL) AS has_receipt, split_items, effective_at, approved_at, deleted_at FROM expenses WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC"
    ),
    client.execute('SELECT expense_id, member_id, amount FROM expense_shares'),
    client.execute(
      'SELECT id, date, from_id, to_id, amount, status, effective_at, approved_at, deleted_at FROM settlements WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'
    ),
  ]);

  const sharesByExpense = new Map();
  const shareAmountsByExpense = new Map();
  for (const row of shareRs.rows) {
    const list = sharesByExpense.get(row.expense_id) || [];
    list.push(row.member_id);
    sharesByExpense.set(row.expense_id, list);

    if (row.amount !== null && row.amount !== undefined) {
      const map = shareAmountsByExpense.get(row.expense_id) || {};
      map[row.member_id] = row.amount;
      shareAmountsByExpense.set(row.expense_id, map);
    }
  }

  return {
    expenses: expRs.rows.map((r) => ({
      id: r.id,
      date: r.date,
      description: r.description,
      note: r.note || '',
      amount: r.amount,
      payerId: r.payer_id,
      status: r.status,
      hasReceipt: !!r.has_receipt,
      shareMemberIds: sharesByExpense.get(r.id) || [],
      shareAmounts: shareAmountsByExpense.get(r.id) || null,
      splitItems: parseSplitItems(r.split_items),
      effectiveAt: r.effective_at,
      approvedAt: r.approved_at,
      deletedAt: r.deleted_at,
    })),
    settlements: setRs.rows.map((r) => ({
      id: r.id,
      date: r.date,
      fromId: r.from_id,
      toId: r.to_id,
      amount: r.amount,
      status: r.status,
      effectiveAt: r.effective_at,
      approvedAt: r.approved_at,
      deletedAt: r.deleted_at,
    })),
  };
}

module.exports = {
  newId,
  getMembers,
  addMember,
  memberNameTaken,
  renameMember,
  memberIsReferenced,
  deleteMember,
  getExpenses,
  addExpense,
  updateExpense,
  correctExpenseTiming,
  getExpenseDescription,
  getExpenseReceipt,
  setExpenseStatus,
  deleteExpense,
  restoreExpense,
  purgeExpense,
  getSettlements,
  addSettlement,
  setSettlementStatus,
  correctSettlementTiming,
  correctSettlementAmount,
  deleteSettlement,
  restoreSettlement,
  purgeSettlement,
  resetData,
  getState,
  getTrash,
  closeDb,
  DB_URL,
};
