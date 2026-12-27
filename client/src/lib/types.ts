export type RequestStatus = 'approved' | 'pending' | 'rejected'

export interface Member {
  id: string
  name: string
}

export interface SplitItemRecord {
  name: string
  amount: number
  memberIds: string[]
}

/** Danh sách món gốc của "Chia theo món" — chỉ để hiện lại UI khi mở sửa, không dùng để tính tiền (shareAmounts mới là nguồn số liệu thật). */
export interface SplitItemsData {
  items: SplitItemRecord[]
  remainingMemberIds: string[]
}

export interface Expense {
  id: string
  date: string
  description: string
  /** Ghi chú tự do, không bắt buộc, tối đa 1000 ký tự (phần dài dồn vào đây). */
  note: string
  amount: number
  payerId: string
  status: RequestStatus
  /** Ảnh bill (nếu có) không kèm sẵn ở đây — tải riêng qua api.getExpenseReceipt(id) khi cần xem. */
  hasReceipt: boolean
  shareMemberIds: string[]
  shareAmounts: Record<string, number> | null
  splitItems: SplitItemsData | null
  /** Chỉ có ở dữ liệu thùng rác: thời điểm xoá mềm (null/không có = chưa xoá). */
  deletedAt?: string | null
}

export interface Settlement {
  id: string
  date: string
  fromId: string
  toId: string
  amount: number
  status: RequestStatus
  /** Mốc RIÊNG để tính thứ tự nợ, khác `date` khi thanh toán được duyệt trễ hơn ngày nó thực sự xảy ra — null = dùng đúng `date`. */
  effectiveAt: string | null
  /** Số nợ thực tế ngay trước khi thanh toán này tất toán — null nếu chưa duyệt (chưa áp dụng). */
  expectedAmount: number | null
  /** true nếu amount khớp expectedAmount (trong sai số làm tròn), false nếu lệch, null nếu chưa duyệt. */
  matches: boolean | null
  /** Chỉ có ở dữ liệu thùng rác: thời điểm xoá mềm (null/không có = chưa xoá). */
  deletedAt?: string | null
}

/** Nội dung thùng rác — chỉ admin tải được (GET /api/trash). */
export interface TrashState {
  expenses: Expense[]
  settlements: Settlement[]
}

export interface MemberSummary {
  id: string
  name: string
  totalPaid: number
  totalOwed: number
  balance: number
}

export interface Debt {
  fromId: string
  toId: string
  amount: number
}

export interface AppState {
  isAdmin: boolean
  members: Member[]
  expenses: Expense[]
  settlements: Settlement[]
  summary: MemberSummary[]
  debts: Debt[]
}

export interface ExpensePayload {
  date: string
  description: string
  note: string
  amount: number
  payerId: string
  shareMemberIds: string[]
  shareAmounts: Record<string, number> | null
  receipt: string | null
  splitItems: SplitItemsData | null
}

export interface SettlementPayload {
  date: string
  fromId: string
  toId: string
  amount: number
}

export interface SettlementExplainItem {
  expenseId: string
  description: string
  date: string
  /** id người nợ trong khoản chi này (1 trong 2 người của thanh toán) */
  ower: string
  amount: number
}

export interface SettlementExplain {
  fromId: string
  toId: string
  items: SettlementExplainItem[]
  /** Ngày của lần tất toán liền trước giữa 2 người này — null nếu đây là lần đầu (tính từ đầu). */
  sinceDate: string | null
  /** Nợ còn lại (fromId nợ toId / toId nợ fromId) ngay trước khi thanh toán này tất toán về 0 */
  debtBeforeAToB: number
  debtBeforeBToA: number
  paidAmount: number
  settlementDate: string
}

export interface DebtExplain {
  fromId: string
  toId: string
  items: SettlementExplainItem[]
  /** Ngày tất toán gần nhất giữa 2 người — null nếu chưa từng tất toán (tính từ đầu). */
  sinceDate: string | null
  /** Số nợ hiện tại (fromId nợ toId) — nên khớp đúng amount của Debt tương ứng. */
  amount: number
}
