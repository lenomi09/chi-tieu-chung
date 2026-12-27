'use strict';

// node scripts/seed-mock-data.js [--reset]
//
// Nạp 1 bộ dữ liệu mẫu lớn để test UI: 6 thành viên, ~70 khoản chi (đủ kiểu
// chia đều / chia riêng / chia theo món, đủ trạng thái chờ duyệt & từ chối,
// vài ảnh bill, vài mô tả rất dài để test cắt chữ), ~13 thanh toán (có cả
// khoản khớp và lệch số nợ) và vài mục trong thùng rác.
//
// --reset: xoá sạch dữ liệu cũ TRƯỚC khi nạp (tự sao lưu data.db ra
// data.db.backup-before-seed trước khi xoá). Không có cờ này thì script từ
// chối chạy nếu đã có thành viên trùng tên trong bộ mẫu, để tránh nhân đôi
// dữ liệu khi chạy lại nhiều lần.
//
// Ghi thẳng vào DB (không qua HTTP) để đặt được cả các cột nội bộ mà API
// không nhận từ client: approved_at, effective_at, deleted_at. Dùng đúng
// server/lib/calc.js để chọn số tiền thanh toán, nhờ vậy các khoản "khớp số
// nợ" khớp đúng như server sẽ tính lại lúc hiển thị.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { createClient } = require('@libsql/client');
const db = require('../server/lib/db');
const { computeDebts, checkSettlements } = require('../server/lib/calc');

const RESET = process.argv.includes('--reset');
const DB_FILE = path.join(__dirname, '..', 'data.db');
const BACKUP_FILE = path.join(__dirname, '..', 'data.db.backup-before-seed');

// ---------------------------------------------------------------------------
// Tiện ích
// ---------------------------------------------------------------------------

// PRNG tất định (mulberry32) — chạy lại luôn ra đúng bộ dữ liệu cũ, dễ so
// sánh khi debug UI thay vì mỗi lần một kiểu.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261227);
const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const shuffle = (arr) => {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Giờ:phút:giây ngẫu nhiên trong ngày — chỉ dùng cho approved_at (phân định
// thứ tự khi trùng ngày, xem server/lib/calc.js).
function timeOfDay() {
  const hh = String(randInt(7, 22)).padStart(2, '0');
  const mm = String(randInt(0, 59)).padStart(2, '0');
  const ss = String(randInt(0, 59)).padStart(2, '0');
  return `${hh}:${mm}:${ss}.000Z`;
}

// Chia `total` thành số nguyên cho từng id, tổng đúng bằng total.
function evenShares(total, ids) {
  const base = Math.floor(total / ids.length);
  const out = {};
  ids.forEach((id, i) => {
    out[id] = i === ids.length - 1 ? total - base * (ids.length - 1) : base;
  });
  return out;
}

// Chia riêng theo trọng số ngẫu nhiên (mỗi người một số khác nhau).
function weightedShares(total, ids) {
  const weights = ids.map(() => randInt(10, 30));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const out = {};
  let assigned = 0;
  ids.forEach((id, i) => {
    const v = i === ids.length - 1 ? total - assigned : Math.floor((total * weights[i]) / wsum);
    out[id] = v;
    assigned += v;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Ảnh bill giả: PNG màu trơn sinh bằng zlib (không cần thư viện ngoài) để
// phần xem ảnh bill có ảnh thật sự hiện ra thay vì 1 điểm ảnh.
// ---------------------------------------------------------------------------

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function pngDataUri(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0; // filter type 0 (None)
    for (let x = 0; x < width; x++) {
      raw[o++] = rgb[0];
      raw[o++] = rgb[1];
      raw[o++] = rgb[2];
    }
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

// ---------------------------------------------------------------------------
// Dữ liệu mẫu
// ---------------------------------------------------------------------------

const MEMBERS = [
  { id: '11111111-1111-4111-8111-111111111101', name: 'Nguyễn Văn An' },
  { id: '11111111-1111-4111-8111-111111111102', name: 'Trần Thị Bình' },
  { id: '11111111-1111-4111-8111-111111111103', name: 'Lê Hoàng Chi' },
  { id: '11111111-1111-4111-8111-111111111104', name: 'Phạm Minh Dũng' },
  { id: '11111111-1111-4111-8111-111111111105', name: 'Hoàng Thu Hà' },
  { id: '11111111-1111-4111-8111-111111111106', name: 'Vũ Đức Khánh' },
];
const ALL_IDS = MEMBERS.map((m) => m.id);

// Mỗi mẫu: mô tả + khoảng tiền + cách chia.
//   all    = chia đều cho cả 6 người
//   subset = chia đều cho 2-4 người ngẫu nhiên
//   custom = chia riêng, mỗi người một số khác nhau
//   items  = chia theo món (lưu cả danh sách món để mở sửa còn hiện lại)
const TEMPLATES = [
  { desc: 'Cà phê sáng', min: 25000, max: 55000, kind: 'subset', group: [2, 3] },
  { desc: 'Ăn trưa văn phòng', min: 120000, max: 260000, kind: 'subset', group: [3, 4] },
  { desc: 'Đi chợ cuối tuần', min: 350000, max: 900000, kind: 'all' },
  { desc: 'Tiền điện tháng', min: 480000, max: 950000, kind: 'all' },
  { desc: 'Tiền nước tháng', min: 120000, max: 260000, kind: 'all' },
  { desc: 'Cước internet', min: 220000, max: 330000, kind: 'all' },
  { desc: 'Tiền nhà', min: 6500000, max: 8000000, kind: 'custom' },
  { desc: 'Đổ xăng', min: 80000, max: 200000, kind: 'subset', group: [2, 3] },
  { desc: 'Grab đi làm', min: 45000, max: 120000, kind: 'subset', group: [1, 2] },
  { desc: 'Siêu thị Vinmart', min: 250000, max: 780000, kind: 'all' },
  { desc: 'Trà sữa chiều', min: 90000, max: 180000, kind: 'subset', group: [2, 4] },
  { desc: 'Nồi lẩu liên hoan', min: 480000, max: 980000, kind: 'items' },
  { desc: 'Đồ dùng chung (nước rửa bát, giấy ăn, túi rác)', min: 60000, max: 180000, kind: 'all' },
  { desc: 'Sửa điều hoà', min: 350000, max: 900000, kind: 'all' },
  { desc: 'Vé xem phim', min: 180000, max: 320000, kind: 'subset', group: [3, 4] },
  { desc: 'Bia hơi Tạ Hiện', min: 380000, max: 760000, kind: 'items' },
  { desc: 'Đặt đồ ăn trưa (ShopeeFood)', min: 110000, max: 240000, kind: 'subset', group: [2, 3] },
  { desc: 'Mua quạt mới', min: 320000, max: 690000, kind: 'all' },
  { desc: 'Tiền gửi xe tháng', min: 90000, max: 150000, kind: 'subset', group: [2, 3] },
  { desc: 'Đi cắt tóc', min: 60000, max: 120000, kind: 'subset', group: [1, 1] },
  { desc: 'Thuốc cảm', min: 45000, max: 160000, kind: 'subset', group: [1, 2] },
  { desc: 'Quà sinh nhật chung', min: 200000, max: 500000, kind: 'all' },
  { desc: 'Du lịch Đà Nẵng — vé máy bay', min: 1800000, max: 3200000, kind: 'all' },
  { desc: 'Du lịch Đà Nẵng — khách sạn', min: 1200000, max: 2400000, kind: 'all' },
  { desc: 'Hải sản tối ở Đà Nẵng', min: 600000, max: 1100000, kind: 'items' },
  { desc: 'Xăng xe đi Đà Nẵng', min: 400000, max: 700000, kind: 'subset', group: [3, 3] },
  { desc: 'Rau củ quả', min: 45000, max: 120000, kind: 'all' },
  { desc: 'Gạo, mì, trứng', min: 150000, max: 320000, kind: 'all' },
  { desc: 'Sửa xe máy', min: 120000, max: 450000, kind: 'subset', group: [1, 2] },
  { desc: 'Đồ ăn vặt tối', min: 70000, max: 160000, kind: 'subset', group: [2, 4] },
];

// Tên món dùng cho "Chia theo món".
const ITEM_NAMES = [
  'Lẩu thái',
  'Ba chỉ nướng',
  'Bia',
  'Tráng miệng',
  'Nem chua',
  'Khoai tây chiên',
  'Gà nướng',
  'Nộm hoa chuối',
  'Tôm hấp',
  'Mực chiên giòn',
  'Rau sống',
  'Cơm rang',
];

// Ghi chú mẫu: 1 cái rất dài (~1000 ký tự) để thử vùng cuộn trong modal chi
// tiết, vài cái ngắn cho thực tế. Gắn theo chỉ số khoản chi sinh từ mẫu.
const LONG_NOTE =
  'Buổi liên hoan cuối năm của cả nhóm, tổ chức tại quán quen ở phố Tạ Hiện. ' +
  'Thành phần tham gia gồm toàn bộ thành viên trong nhóm, không ai vắng. ' +
  'Chi phí gồm: lẩu thái 2 nồi, đồ nướng theo set, bia hơi tính theo ca, ' +
  'nước ngọt cho người không uống bia, và tráng miệng. ' +
  'Cách chia: chia đều cho tất cả thành viên vì ai cũng tham gia và dùng chung. ' +
  'Lưu ý: bạn Khánh đến muộn 30 phút nhưng vẫn tính đủ phần vì đã đặt suất từ trước. ' +
  'Tiền tip cho nhân viên phục vụ đã được cộng vào hoá đơn chung. ' +
  'Hoá đơn gốc do bạn Dũng giữ, ảnh bill đã chụp và lưu kèm khoản chi này. ' +
  'Nếu sau này cần đối chiếu với quán thì liên hệ số điện thoại trên hoá đơn. ' +
  'Khoản này đã được cả nhóm xác nhận lại trong nhóm chat trước khi ghi vào sổ chung, ' +
  'nên không cần duyệt lại lần nữa. Mọi thắc mắc về cách chia xin nhắn trực tiếp cho admin.';

const SHORT_NOTES = [
  'Chia đều cho cả nhóm.',
  'Bạn An ứng trước, mọi người chuyển lại sau.',
  'Đã gồm tiền tip.',
  'Mua ở siêu thị gần nhà, có hoá đơn.',
];

function buildItemsSplit(amount, participants) {
  const items = [];
  let sum = 0;
  const nItems = randInt(2, 4);
  for (let k = 0; k < nItems; k++) {
    const memberIds = shuffle(participants).slice(0, randInt(1, participants.length));
    const itemAmount = Math.round((amount * randInt(8, 20)) / 100 / 1000) * 1000;
    if (itemAmount <= 0 || sum + itemAmount > amount * 0.85) continue;
    items.push({ name: pick(ITEM_NAMES), amount: itemAmount, memberIds });
    sum += itemAmount;
  }
  if (items.length === 0) return null;

  // shareAmounts cuối cùng = phần của từng món + phần còn lại chia đều.
  const shareAmounts = {};
  participants.forEach((id) => {
    shareAmounts[id] = 0;
  });
  for (const it of items) {
    for (const [id, v] of Object.entries(evenShares(it.amount, it.memberIds))) shareAmounts[id] += v;
  }
  const rest = amount - sum;
  if (rest > 0) {
    for (const [id, v] of Object.entries(evenShares(rest, participants))) shareAmounts[id] += v;
  }
  return { items, remainingMemberIds: participants, shareAmounts };
}

function buildExpense(template, date) {
  const amount = Math.round(randInt(template.min, template.max) / 1000) * 1000;
  const payerId = pick(ALL_IDS);
  let shareMemberIds;
  let shareAmounts = null;
  let splitItems = null;

  if (template.kind === 'all') {
    shareMemberIds = [...ALL_IDS];
  } else if (template.kind === 'subset') {
    const size = randInt(template.group[0], template.group[1]);
    shareMemberIds = shuffle(ALL_IDS).slice(0, Math.max(1, size));
  } else if (template.kind === 'custom') {
    shareMemberIds = shuffle(ALL_IDS).slice(0, randInt(3, ALL_IDS.length));
    shareAmounts = weightedShares(amount, shareMemberIds);
  } else {
    shareMemberIds = shuffle(ALL_IDS).slice(0, randInt(3, ALL_IDS.length));
    const built = buildItemsSplit(amount, shareMemberIds);
    if (built) {
      shareAmounts = built.shareAmounts;
      splitItems = { items: built.items, remainingMemberIds: built.remainingMemberIds };
    } else {
      shareAmounts = weightedShares(amount, shareMemberIds);
    }
  }

  return {
    id: db.newId(),
    date,
    description: template.desc,
    note: pick(SHORT_NOTES),
    amount,
    payerId,
    status: 'approved',
    shareMemberIds,
    shareAmounts,
    receipt: null,
    splitItems,
    effectiveAt: null,
  };
}

// ---------------------------------------------------------------------------
// Chạy
// ---------------------------------------------------------------------------

async function main() {
  // Khởi tạo schema đầy đủ (kể cả các cột thêm dần theo thời gian) trước khi
  // ghi thẳng — tránh trường hợp chạy script trên DB chưa từng mở server.
  const existing = await db.getState();

  if (existing.members.length > 0 && !RESET) {
    const names = new Set(existing.members.map((m) => m.name));
    const clash = MEMBERS.filter((m) => names.has(m.name));
    console.log(
      clash.length > 0
        ? `DB đã có thành viên trùng tên bộ mẫu (${clash.map((m) => m.name).join(', ')}) — dừng để tránh nhân đôi dữ liệu.`
        : 'DB đã có dữ liệu — dừng để tránh trộn lẫn dữ liệu mẫu với dữ liệu thật.'
    );
    console.log('Chạy lại với --reset nếu chắc chắn muốn xoá sạch rồi nạp lại (có tự sao lưu).');
    return;
  }

  if (RESET && fs.existsSync(DB_FILE)) {
    fs.copyFileSync(DB_FILE, BACKUP_FILE);
    console.log(`Đã sao lưu DB cũ ra ${path.basename(BACKUP_FILE)}`);
  }

  const client = createClient({
    url: process.env.TURSO_DATABASE_URL || `file:${DB_FILE}`,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  try {
    if (RESET) {
      await client.batch(
        ['DELETE FROM expense_shares', 'DELETE FROM expenses', 'DELETE FROM settlements', 'DELETE FROM members'],
        'write'
      );
    }

    // ---- Thành viên ----
    await client.batch(
      MEMBERS.map((m) => ({ sql: 'INSERT INTO members (id, name) VALUES (?, ?)', args: [m.id, m.name] })),
      'write'
    );

    // ---- Khoản chi ----
    const expenses = [];
    let date = '2026-09-05';

    // ~66 khoản chi sinh theo mẫu, ngày tăng dần trong 2026-09-05..2026-12-26.
    // Mô tả luôn lấy từ TEMPLATES (ngắn, ≤ 60 ký tự) — không còn mô tả dài trong
    // dữ liệu mẫu, vì giới hạn mô tả đã hạ xuống 60 ký tự.
    for (let i = 0; i < 66; i++) {
      date = addDays(date, randInt(0, 2));
      if (date > '2026-12-26') break;
      const e = buildExpense(pick(TEMPLATES), date);
      expenses.push(e);
    }

    // Trạng thái đa dạng: vài khoản chờ duyệt, vài khoản bị từ chối.
    const pendingIdx = [4, 13, 22, 31, 40, 49, 58, 64];
    const rejectedIdx = [9, 27, 45];
    pendingIdx.forEach((i) => {
      if (expenses[i]) expenses[i].status = 'pending';
    });
    rejectedIdx.forEach((i) => {
      if (expenses[i]) expenses[i].status = 'rejected';
    });

    // 1 khoản chi mang ghi chú RẤT DÀI để thử vùng cuộn trong modal chi tiết.
    // Ghi chú không phải mô tả nên không bị giới hạn 60 ký tự.
    if (expenses[2]) expenses[2].note = LONG_NOTE;

    // Ảnh bill cho mỗi khoản chi thứ 9 — 3 màu khác nhau cho dễ phân biệt.
    const receiptColors = [
      [226, 232, 240],
      [254, 243, 199],
      [219, 234, 254],
    ];
    expenses.forEach((e, i) => {
      if (i % 9 === 3) e.receipt = pngDataUri(240, 160, receiptColors[i % receiptColors.length]);
    });

    // 1 khoản chi ghi vào app TRỄ: ngày hiển thị 2026-12-20 nhưng thực tế phát
    // sinh 2026-12-10 (effective_at ghi đè thứ tự tính nợ, xem calc.js).
    const lateExpense = expenses[expenses.length - 1];
    lateExpense.date = '2026-12-20';
    lateExpense.effectiveAt = '2026-12-10T08:30:00.000Z';

    // Sắp xếp theo ngày tăng dần để phần mô phỏng thanh toán bên dưới chạy
    // đúng thứ tự thời gian.
    expenses.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    // Chọn sẵn mục đưa vào thùng rác TRƯỚC khi mô phỏng thanh toán: khoản đã
    // xoá mềm biến khỏi phép tính nợ, nên phải loại nó ra ngay từ lúc tính số
    // tiền thanh toán — nếu không, thanh toán "khớp" lúc nạp sẽ thành "lệch"
    // khi server tính lại.
    const trashedExpenses = [expenses[6], expenses[24], expenses[51]].filter(Boolean);
    const liveExpenses = expenses.filter((e) => !trashedExpenses.includes(e));

    const statements = [];
    for (const e of expenses) {
      statements.push({
        sql: `INSERT INTO expenses
              (id, date, description, note, amount, payer_id, status, receipt, split_items, effective_at, approved_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          e.id,
          e.date,
          e.description,
          e.note ?? '',
          e.amount,
          e.payerId,
          e.status,
          e.receipt,
          e.splitItems ? JSON.stringify(e.splitItems) : null,
          e.effectiveAt,
          e.status === 'approved' ? `${e.date}T${timeOfDay()}` : null,
        ],
      });
      for (const mid of e.shareMemberIds) {
        statements.push({
          sql: 'INSERT INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)',
          args: [e.id, mid, e.shareAmounts ? e.shareAmounts[mid] : null],
        });
      }
    }
    await client.batch(statements, 'write');

    // ---- Thanh toán ----
    // Với mỗi mốc: lấy đúng số nợ mà server sẽ tính tại thời điểm đó (dùng
    // chính calc.computeDebts) rồi tạo thanh toán đúng bằng số đó -> "khớp số
    // nợ". Xen kẽ vài khoản cố tình lệch để thấy badge cảnh báo.
    const settlementPlan = [
      { date: '2026-10-06', mode: 'exact' },
      { date: '2026-10-21', mode: 'exact' },
      { date: '2026-11-03', mode: 'exact' },
      { date: '2026-11-15', mode: 'low' },
      { date: '2026-11-28', mode: 'exact' },
      { date: '2026-12-08', mode: 'exact' },
      { date: '2026-12-18', mode: 'high' },
      { date: '2026-12-24', mode: 'exact' },
    ];

    const approvedExpenses = liveExpenses.filter((e) => e.status === 'approved');
    const settlements = [];
    for (const plan of settlementPlan) {
      const upToDate = approvedExpenses.filter((e) => (e.effectiveAt || e.date) <= plan.date);
      const debts = computeDebts(MEMBERS, upToDate, settlements).sort((a, b) => b.amount - a.amount);
      if (debts.length === 0) continue;
      const debt = debts[0];

      let amount = debt.amount;
      if (plan.mode === 'low') amount = Math.round((debt.amount * 0.8) / 1000) * 1000;
      if (plan.mode === 'high') amount = Math.round((debt.amount * 1.15) / 1000) * 1000;
      // Chế độ 'exact' giữ đúng số nợ — KHÔNG cộng thêm gì, nếu không thanh
      // toán "khớp" sẽ thành "lệch" ngay khi server tính lại.
      if (amount <= 0) amount = debt.amount;

      settlements.push({
        id: db.newId(),
        date: plan.date,
        fromId: debt.fromId,
        toId: debt.toId,
        amount,
        status: 'approved',
        effectiveAt: null,
      });
    }

    // Thanh toán chờ duyệt + bị từ chối (không ảnh hưởng phép tính nợ).
    settlements.push({
      id: db.newId(),
      date: '2026-12-25',
      fromId: ALL_IDS[1],
      toId: ALL_IDS[0],
      amount: 250000,
      status: 'pending',
      effectiveAt: null,
    });
    settlements.push({
      id: db.newId(),
      date: '2026-12-26',
      fromId: ALL_IDS[3],
      toId: ALL_IDS[2],
      amount: 180000,
      status: 'pending',
      effectiveAt: null,
    });
    settlements.push({
      id: db.newId(),
      date: '2026-12-22',
      fromId: ALL_IDS[4],
      toId: ALL_IDS[5],
      amount: 90000,
      status: 'rejected',
      effectiveAt: null,
    });

    // 1 thanh toán chờ duyệt được ghi nhận trễ: ngày hiển thị 2026-12-25 nhưng
    // thực tế chuyển tiền từ 2026-12-15 (effective_at ghi đè thứ tự tính nợ).
    // Chọn khoản CHỜ DUYỆT để không làm lệch số tiền đã mô phỏng ở trên — loại
    // này chưa tham gia phép tính nợ.
    const latePending = settlements.find((s) => s.status === 'pending');
    if (latePending) latePending.effectiveAt = '2026-12-15T19:00:00.000Z';

    await client.batch(
      settlements.map((s) => ({
        sql: `INSERT INTO settlements (id, date, from_id, to_id, amount, status, effective_at, approved_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          s.id,
          s.date,
          s.fromId,
          s.toId,
          s.amount,
          s.status,
          s.effectiveAt,
          // Thanh toán duyệt vào CUỐI ngày (23:xx) chứ không phải giờ ngẫu
          // nhiên như khoản chi: khi trùng ngày, thứ tự tính nợ so theo giờ
          // duyệt (xem eventTieBreak ở calc.js), mà phần mô phỏng số tiền ở
          // trên giả định "mọi khoản chi trong ngày xảy ra trước thanh toán".
          // Ghim giờ duyệt cuối ngày để thứ tự thật khớp đúng giả định đó.
          s.status === 'approved' ? `${s.date}T23:${String(randInt(0, 59)).padStart(2, '0')}:${String(randInt(0, 59)).padStart(2, '0')}.000Z` : null,
        ],
      })),
      'write'
    );

    // ---- Thùng rác: vài khoản đã xoá mềm ----
    // Chỉ chọn thanh toán CHỜ DUYỆT / TỪ CHỐI để bỏ vào thùng rác — loại này
    // không tham gia phép tính nợ nên không làm lệch số tiền đã mô phỏng ở
    // trên (khác với xoá 1 thanh toán đã duyệt).
    const trashedSettlements = [
      settlements.find((s) => s.status === 'rejected'),
      settlements.find((s) => s.status === 'pending'),
    ].filter(Boolean);
    const trashStatements = [];
    trashedExpenses.forEach((e, i) => {
      trashStatements.push({
        sql: 'UPDATE expenses SET deleted_at = ? WHERE id = ?',
        args: [`2026-12-2${4 + i}T10:0${i}:00.000Z`, e.id],
      });
    });
    trashedSettlements.forEach((s, i) => {
      trashStatements.push({
        sql: 'UPDATE settlements SET deleted_at = ? WHERE id = ?',
        args: [`2026-12-2${6 + i}T09:1${i}:00.000Z`, s.id],
      });
    });
    await client.batch(trashStatements, 'write');

    // ---- Báo cáo ----
    const finalExpenses = expenses.filter((e) => !trashedExpenses.includes(e));
    const finalSettlements = settlements.filter((s) => !trashedSettlements.includes(s));
    const approved = finalSettlements.filter((s) => s.status === 'approved');
    const checks = checkSettlements(MEMBERS, finalExpenses.filter((e) => e.status === 'approved'), approved);
    const matched = checks.filter((c) => c.matches).length;

    console.log('Đã nạp dữ liệu mẫu:');
    console.log(`  Thành viên:        ${MEMBERS.length}`);
    console.log(`  Khoản chi:         ${finalExpenses.length} (chờ duyệt ${finalExpenses.filter((e) => e.status === 'pending').length}, từ chối ${finalExpenses.filter((e) => e.status === 'rejected').length}, có ảnh bill ${finalExpenses.filter((e) => e.receipt).length})`);
    console.log(`  Thanh toán:        ${finalSettlements.length} (khớp ${matched}, lệch ${checks.length - matched}, chờ duyệt ${finalSettlements.filter((s) => s.status === 'pending').length}, từ chối ${finalSettlements.filter((s) => s.status === 'rejected').length})`);
    console.log(`  Trong thùng rác:   ${trashedExpenses.length} khoản chi, ${trashedSettlements.length} thanh toán`);
    console.log(`  Chia theo món:     ${finalExpenses.filter((e) => e.splitItems).length} khoản`);
    console.log(`  Chia riêng:        ${finalExpenses.filter((e) => e.shareAmounts && !e.splitItems).length} khoản`);
  } finally {
    client.close();
    db.closeDb();
  }
}

main().catch((err) => {
  console.error('Nạp dữ liệu mẫu thất bại:', err);
  process.exit(1);
});
