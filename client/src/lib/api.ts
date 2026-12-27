import type { AppState, DebtExplain, ExpensePayload, SettlementExplain, SettlementPayload, TrashState } from './types'

export class ApiError extends Error {
  /** Mã HTTP — để chỗ gọi phân biệt được 401 (hết phiên) với lỗi khác. */
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

// Sự kiện báo "phiên admin đã hết" để AppStateContext tải lại state (lúc đó
// isAdmin chuyển về false, giao diện tự về chế độ khách). Phát qua window để
// lớp api không phải biết React.
export const AUTH_EXPIRED_EVENT = 'auth-expired'

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })

  // 401 ở /api/login là SAI MẬT KHẨU, không phải hết phiên — không báo sự kiện.
  if (res.status === 401 && path !== '/api/login') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
  }

  const text = await res.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }

  if (!res.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : 'Có lỗi xảy ra, vui lòng thử lại'
    throw new ApiError(message, res.status)
  }

  return body as T
}

export const api = {
  getState: () => request<AppState>('/api/state'),

  // Lưu ý: 2 endpoint này KHÔNG trả về AppState như mọi mutation khác — chỉ
  // {ok:true}. Gọi refetch() ở AppStateContext sau khi login/logout thành công.
  login: (password: string) =>
    request<{ ok: true }>('/api/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: true }>('/api/logout', { method: 'POST' }),

  addMember: (name: string) => request<AppState>('/api/members', { method: 'POST', body: JSON.stringify({ name }) }),
  renameMember: (id: string, name: string) =>
    request<AppState>(`/api/members/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteMember: (id: string) => request<AppState>(`/api/members/${id}`, { method: 'DELETE' }),

  addExpense: (payload: ExpensePayload) =>
    request<AppState>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  // Ảnh bill không kèm trong AppState nữa (nặng, xem server/lib/db.js) — tải
  // riêng khi người dùng thực sự bấm xem.
  getExpenseReceipt: (id: string) => request<{ receipt: string | null }>(`/api/expenses/${id}/receipt`),
  addExpenseRequest: (payload: ExpensePayload) =>
    request<AppState>('/api/expense-requests', { method: 'POST', body: JSON.stringify(payload) }),
  approveExpenseRequest: (id: string) => request<AppState>(`/api/expense-requests/${id}/approve`, { method: 'POST' }),
  rejectExpenseRequest: (id: string) => request<AppState>(`/api/expense-requests/${id}/reject`, { method: 'POST' }),
  updateExpense: (id: string, payload: ExpensePayload) =>
    request<AppState>(`/api/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteExpense: (id: string) => request<AppState>(`/api/expenses/${id}`, { method: 'DELETE' }),

  addSettlement: (payload: SettlementPayload) =>
    request<AppState>('/api/settlements', { method: 'POST', body: JSON.stringify(payload) }),
  addSettlementRequest: (payload: SettlementPayload) =>
    request<AppState>('/api/settlement-requests', { method: 'POST', body: JSON.stringify(payload) }),
  approveSettlementRequest: (id: string) =>
    request<AppState>(`/api/settlement-requests/${id}/approve`, { method: 'POST' }),
  rejectSettlementRequest: (id: string) =>
    request<AppState>(`/api/settlement-requests/${id}/reject`, { method: 'POST' }),
  updateSettlementDate: (id: string, date: string) =>
    request<AppState>(`/api/settlements/${id}/date`, { method: 'PUT', body: JSON.stringify({ date }) }),
  fixSettlementAmount: (id: string) => request<AppState>(`/api/settlements/${id}/fix-amount`, { method: 'PUT' }),
  deleteSettlement: (id: string) => request<AppState>(`/api/settlements/${id}`, { method: 'DELETE' }),

  // ---- Thùng rác (chỉ admin) ----
  getTrash: () => request<TrashState>('/api/trash'),
  restoreExpense: (id: string) => request<AppState>(`/api/expenses/${id}/restore`, { method: 'POST' }),
  restoreSettlement: (id: string) => request<AppState>(`/api/settlements/${id}/restore`, { method: 'POST' }),
  purgeExpense: (id: string) => request<AppState>(`/api/expenses/${id}/purge`, { method: 'DELETE' }),
  purgeSettlement: (id: string) => request<AppState>(`/api/settlements/${id}/purge`, { method: 'DELETE' }),
  explainSettlement: (id: string) => request<SettlementExplain>(`/api/settlements/${id}/explain`),
  explainDebt: (fromId: string, toId: string) => request<DebtExplain>(`/api/debts/${fromId}/${toId}/explain`),

  reset: () => request<AppState>('/api/reset', { method: 'POST' }),
}
