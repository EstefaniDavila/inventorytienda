import type {
  AuthResponse,
  BarcodeLookupResult,
  Brand,
  BusinessSetting,
  Category,
  Company,
  HealthResponse,
  InventoryAdjustmentPayload,
  InventoryItem,
  InventoryMovement,
  Product,
  ProductBatch,
  Purchase,
  User,
  CashShift,
  Sale,
  CreateSalePayload,
  DniLookupResponse,
  Expense,
  PaginatedExpensesResponse,
  PaginationMeta,
  CreateExpensePayload,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data.error || (data.errors ? data.errors.join(', ') : null) || data.message || `Error HTTP ${response.status}`;
    throw new ApiError(response.status, errorMsg);
  }

  return data as T;
}

export const api = {
  // Auth & Health
  checkHealth: () => request<HealthResponse>('/health'),
  getBusinessSetting: () => request<{ business_setting: BusinessSetting }>('/business_setting'),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  getMe: () => request<{ user: User }>('/auth/me'),
  logout: () =>
    request<{ message: string }>('/auth/logout', {
      method: 'DELETE',
    }),

  // Categories
  getCategories: (params?: { search?: string; active?: boolean; page?: number; per_page?: number }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.active !== undefined) query.append('active', String(params.active));
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ categories: Category[]; pagination?: PaginationMeta }>(`/categories${qs}`);
  },
  createCategory: (category: { name: string; description?: string; active?: boolean }) =>
    request<{ category: Category; message: string }>('/categories', {
      method: 'POST',
      body: JSON.stringify({ category }),
    }),
  updateCategory: (id: number, category: { name?: string; description?: string; active?: boolean }) =>
    request<{ category: Category; message: string }>(`/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ category }),
    }),
  deleteCategory: (id: number) =>
    request<{ category: Category; message: string }>(`/categories/${id}`, {
      method: 'DELETE',
    }),

  // Brands
  getBrands: (params?: { search?: string; active?: boolean; page?: number; per_page?: number }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.active !== undefined) query.append('active', String(params.active));
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ brands: Brand[]; pagination?: PaginationMeta }>(`/brands${qs}`);
  },
  createBrand: (brand: { name: string; description?: string; active?: boolean }) =>
    request<{ brand: Brand; message: string }>('/brands', {
      method: 'POST',
      body: JSON.stringify({ brand }),
    }),
  updateBrand: (id: number, brand: { name?: string; description?: string; active?: boolean }) =>
    request<{ brand: Brand; message: string }>(`/brands/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ brand }),
    }),
  deleteBrand: (id: number) =>
    request<{ brand: Brand; message: string }>(`/brands/${id}`, {
      method: 'DELETE',
    }),

  // Products
  getProducts: (params?: {
    search?: string;
    category_id?: number | string;
    brand_id?: number | string;
    active?: boolean | string;
    page?: number;
    per_page?: number;
    sort_by?: string;
    sort_dir?: 'asc' | 'desc';
  }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.category_id) query.append('category_id', String(params.category_id));
    if (params?.brand_id) query.append('brand_id', String(params.brand_id));
    if (params?.active !== undefined && params?.active !== '') query.append('active', String(params.active));
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    if (params?.sort_by) query.append('sort_by', params.sort_by);
    if (params?.sort_dir) query.append('sort_dir', params.sort_dir);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ products: Product[]; pagination?: PaginationMeta }>(`/products${qs}`);
  },
  getProduct: (id: number) => request<{ product: Product }>(`/products/${id}`),
  createProduct: (product: any) =>
    request<{ product: Product; message: string }>('/products', {
      method: 'POST',
      body: JSON.stringify({ product }),
    }),
  updateProduct: (id: number, product: any) =>
    request<{ product: Product; message: string }>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ product }),
    }),
  deleteProduct: (id: number) =>
    request<{ product: Product; message: string }>(`/products/${id}`, {
      method: 'DELETE',
    }),
  lookupBarcode: (barcode: string) =>
    request<BarcodeLookupResult>(`/products/barcode/${encodeURIComponent(barcode)}`),

  // Fase 3: Proveedores (Companies)
  getCompanies: (params?: { search?: string; active?: boolean; page?: number; per_page?: number }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.active !== undefined) query.append('active', String(params.active));
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ companies: Company[]; pagination?: PaginationMeta }>(`/companies${qs}`);
  },
  getCompany: (id: number) => request<{ company: Company }>(`/companies/${id}`),
  createCompany: (company: Partial<Company>) =>
    request<{ company: Company; message: string }>('/companies', {
      method: 'POST',
      body: JSON.stringify({ company }),
    }),
  updateCompany: (id: number, company: Partial<Company>) =>
    request<{ company: Company; message: string }>(`/companies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ company }),
    }),
  deleteCompany: (id: number) =>
    request<{ message: string; company: Company }>(`/companies/${id}`, {
      method: 'DELETE',
    }),

  // Fase 3: Compras (Purchases)
  getPurchases: (params?: { search?: string; status?: string; date_from?: string; date_to?: string; page?: number; per_page?: number }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.date_from) query.append('date_from', params.date_from);
    if (params?.date_to) query.append('date_to', params.date_to);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ purchases: Purchase[]; pagination?: PaginationMeta }>(`/purchases${qs}`);
  },
  getPurchase: (id: number) => request<{ purchase: Purchase }>(`/purchases/${id}`),
  createPurchase: (purchase: any) =>
    request<{ purchase: Purchase; message: string }>('/purchases', {
      method: 'POST',
      body: JSON.stringify({ purchase }),
    }),
  updatePurchase: (id: number, purchase: any) =>
    request<{ purchase: Purchase; message: string }>(`/purchases/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ purchase }),
    }),
  deletePurchase: (id: number) =>
    request<{ message: string }>(`/purchases/${id}`, {
      method: 'DELETE',
    }),
  confirmPurchase: (id: number) =>
    request<{ message: string; purchase: Purchase }>(`/purchases/${id}/confirm`, {
      method: 'POST',
    }),
  cancelPurchase: (id: number, reason?: string) =>
    request<{ message: string; purchase: Purchase }>(`/purchases/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Fase 3: Inventario, Lotes, Kardex y Ajustes
  getInventory: (params?: {
    search?: string;
    category_id?: number | string;
    brand_id?: number | string;
    stock_status?: string;
    page?: number;
    per_page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.category_id) query.append('category_id', String(params.category_id));
    if (params?.brand_id) query.append('brand_id', String(params.brand_id));
    if (params?.stock_status) query.append('stock_status', params.stock_status);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ inventory: InventoryItem[]; pagination?: PaginationMeta }>(`/inventory${qs}`);
  },
  getLowStock: () => request<{ low_stock: InventoryItem[] }>('/inventory/low_stock'),
  getExpiredBatches: () => request<{ expired_batches: ProductBatch[] }>('/inventory/expired'),
  getExpiringBatches: (days?: number) => {
    const qs = days !== undefined ? `?days=${days}` : '';
    return request<{ expiring_batches: ProductBatch[]; days: number }>(`/inventory/expiring${qs}`);
  },
  getBatches: (params?: {
    product_id?: number;
    with_stock?: boolean;
    status_filter?: string;
    days?: number;
    search?: string;
    page?: number;
    per_page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.product_id) query.append('product_id', String(params.product_id));
    if (params?.with_stock) query.append('with_stock', 'true');
    if (params?.status_filter) query.append('status_filter', params.status_filter);
    if (params?.days !== undefined) query.append('days', String(params.days));
    if (params?.search) query.append('search', params.search);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ batches: ProductBatch[]; pagination?: PaginationMeta }>(`/inventory/batches${qs}`);
  },
  getMovements: (params?: {
    product_id?: number;
    product_batch_id?: number;
    movement_type?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
    page?: number;
    per_page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.product_id) query.append('product_id', String(params.product_id));
    if (params?.product_batch_id) query.append('product_batch_id', String(params.product_batch_id));
    if (params?.movement_type) query.append('movement_type', params.movement_type);
    if (params?.date_from) query.append('date_from', params.date_from);
    if (params?.date_to) query.append('date_to', params.date_to);
    if (params?.search) query.append('search', params.search);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ movements: InventoryMovement[]; pagination?: PaginationMeta }>(`/inventory/movements${qs}`);
  },
  createAdjustment: (adjustment: InventoryAdjustmentPayload) =>
    request<{ message: string; movement: any }>('/inventory/adjustments', {
      method: 'POST',
      body: JSON.stringify(adjustment),
    }),

  // Fase 4: Caja / POS
  getCurrentCashShift: () => request<{ open: boolean; shift: CashShift | null }>('/cash_shifts/current'),
  openCashShift: (data: { initial_amount: number; notes?: string }) =>
    request<{ open: boolean; shift: CashShift; message: string }>('/cash_shifts/open', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  closeCashShift: (data: { counted_cash_amount: number; notes?: string }) =>
    request<{ open: boolean; shift: CashShift; message: string }>('/cash_shifts/close', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getCashShifts: (page = 1) =>
    request<{ shifts: CashShift[]; pagination: any }>(`/cash_shifts?page=${page}`),

  getSales: (params?: { status?: string; from?: string; to?: string; q?: string; page?: number; per_page?: number }) => {
    const query = new URLSearchParams();
    if (params?.status) query.append('status', params.status);
    if (params?.from) query.append('from', params.from);
    if (params?.to) query.append('to', params.to);
    if (params?.q) query.append('q', params.q);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ sales: Sale[]; pagination: any }>(`/sales${qs}`);
  },
  getSale: (id: number) => request<{ sale: Sale }>(`/sales/${id}`),
  createSale: (sale: CreateSalePayload) =>
    request<{ sale: Sale; message: string }>('/sales', {
      method: 'POST',
      body: JSON.stringify({ sale }),
    }),
  cancelSale: (id: number, reason?: string) =>
    request<{ sale: Sale; message: string }>(`/sales/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // DNI Lookup (Reniec via Rails proxy)
  lookupDni: (dni: string) =>
    request<DniLookupResponse>(`/dni/${encodeURIComponent(dni)}`),

  // Gastos diarios y operativos
  getExpenses: (params?: {
    date_from?: string;
    date_to?: string;
    category?: string;
    search?: string;
    type_filter?: string;
    page?: number;
    per_page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.date_from) query.append('date_from', params.date_from);
    if (params?.date_to) query.append('date_to', params.date_to);
    if (params?.category) query.append('category', params.category);
    if (params?.search) query.append('search', params.search);
    if (params?.type_filter) query.append('type_filter', params.type_filter);
    if (params?.page) query.append('page', String(params.page));
    if (params?.per_page) query.append('per_page', String(params.per_page));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<PaginatedExpensesResponse>(`/expenses${qs}`);
  },
  createExpense: (expense: CreateExpensePayload) =>
    request<{ expense: Expense; message: string }>('/expenses', {
      method: 'POST',
      body: JSON.stringify({ expense }),
    }),
  deleteExpense: (id: number) =>
    request<{ message: string }>(`/expenses/${id}`, {
      method: 'DELETE',
    }),
};
