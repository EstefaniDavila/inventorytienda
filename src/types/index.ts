export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin';
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  message: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  postgres: string;
  timestamp: string;
}

export interface BusinessSetting {
  nombre_comercial: string;
  razon_social: string | null;
  ruc: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  logo: string | null;
  mensaje_ticket: string | null;
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  products_count?: number;
  created_at?: string;
}

export interface Brand {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  products_count?: number;
  created_at?: string;
}

export interface ProductBarcode {
  id?: number;
  barcode: string;
  barcode_type: string;
  is_primary: boolean;
  active: boolean;
  _destroy?: boolean;
}

export interface ProductPresentation {
  id?: number;
  name: string;
  quantity_in_base_units: number;
  price: number;
  cost: number;
  barcode?: string | null;
  can_be_sold: boolean;
  active: boolean;
  _destroy?: boolean;
}

export interface Product {
  id: number;
  internal_code: string;
  name: string;
  description: string | null;
  base_unit: string;
  public_price: number;
  cost: number;
  minimum_stock: number;
  tracks_expiration: boolean;
  allows_fractional_sale: boolean;
  active: boolean;
  image_url?: string | null;
  created_at?: string;
  updated_at?: string;
  category: { id: number; name: string } | null;
  brand: { id: number; name: string } | null;
  barcodes: ProductBarcode[];
  presentations: ProductPresentation[];
  current_stock?: number;
}

export interface BarcodeLookupResult {
  product: Product;
  matched_barcode: string;
  matched_presentation: ProductPresentation | null;
  barcode_source: 'product' | 'presentation';
}

// ==========================================
// Fase 3: Proveedores, Compras e Inventario
// ==========================================

export interface Company {
  id: number;
  ruc: string;
  business_name: string;
  trade_name?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  is_supplier: boolean;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PurchaseItem {
  id?: number;
  product_id: number;
  product_name?: string;
  product_code?: string;
  base_unit?: string;
  product_presentation_id: number;
  presentation_name?: string;
  quantity_in_base_units?: number;
  quantity: number;
  base_quantity?: number;
  unit_cost: number;
  cost_per_base_unit?: number;
  subtotal?: number;
  batch_number?: string;
  expiration_date?: string;
  _destroy?: boolean;
}

export interface Purchase {
  id: number;
  company_id: number;
  company: {
    id: number;
    ruc: string;
    business_name: string;
    trade_name?: string | null;
  };
  user_id: number;
  user_name?: string;
  document_type: 'factura' | 'boleta' | 'ticket' | 'otro';
  series: string;
  number: string;
  purchase_date: string;
  subtotal: number;
  discount: number;
  total: number;
  notes?: string | null;
  status: 'draft' | 'confirmed' | 'cancelled';
  created_at?: string;
  updated_at?: string;
  purchase_items: PurchaseItem[];
}

export interface ProductBatch {
  id: number;
  product_id: number;
  product_name?: string;
  product_code?: string;
  base_unit?: string;
  batch_number: string;
  expiration_date?: string | null;
  quantity: number;
  cost_per_base_unit: number;
  days_until_expiration?: number | null;
  days_remaining?: number;
  days_expired?: number;
  status: string;
  active: boolean;
}

export interface InventoryItem {
  id: number;
  internal_code: string;
  name: string;
  category_name?: string | null;
  brand_name?: string | null;
  base_unit: string;
  current_stock: number;
  minimum_stock: number;
  stock_status: 'normal' | 'bajo' | 'agotado';
  tracks_expiration: boolean;
  presentations?: Array<{
    id: number;
    name: string;
    quantity_in_base_units: number;
    can_be_sold: boolean;
    active: boolean;
  }>;
}

export interface InventoryMovement {
  id: number;
  created_at: string;
  product_id: number;
  product_name: string;
  product_code: string;
  base_unit: string;
  product_batch_id?: number | null;
  batch_number?: string | null;
  movement_type: 'purchase_entry' | 'purchase_cancellation' | 'adjustment_in' | 'adjustment_out' | 'sale' | 'sale_cancellation';
  quantity: number;
  entry_quantity?: number | null;
  exit_quantity?: number | null;
  balance: number;
  unit_cost: number;
  reference_type?: string | null;
  reference_id?: number | null;
  notes?: string | null;
  user_id: number;
  user_name?: string | null;
}

export interface InventoryAdjustmentPayload {
  product_id: number;
  product_batch_id?: number | null;
  movement_type: 'adjustment_in' | 'adjustment_out';
  quantity: number;
  unit_cost?: number;
  batch_number?: string;
  expiration_date?: string;
  notes: string;
}

// Fase 4: Punto de Venta (POS) & Control de Caja
export interface CashShift {
  id: number;
  status: 'open' | 'closed';
  opened_at: string;
  closed_at?: string | null;
  initial_amount: number;
  cash_sales_total: number;
  yape_plin_sales_total: number;
  card_sales_total: number;
  total_sales: number;
  expected_cash_amount: number;
  counted_cash_amount: number;
  difference: number;
  notes?: string | null;
  user: {
    id: number;
    name: string;
  };
}

export interface SalePayment {
  id?: number;
  payment_method: 'cash' | 'yape_plin' | 'card';
  amount: number;
  amount_tendered?: number | null;
  change_amount?: number | null;
  reference?: string | null;
}

export interface SaleItem {
  id?: number;
  product_id: number;
  product_name: string;
  product_image_url?: string | null;
  presentation_name?: string;
  quantity: number;
  base_quantity: number;
  unit_price: number;
  subtotal: number;
  discount: number;
  total: number;
  batch_number?: string | null;
}

export interface Sale {
  id: number;
  sale_number: string;
  document_type: 'boleta' | 'factura' | 'ticket' | 'nota_venta';
  series: string;
  number: string;
  customer_name: string;
  customer_document?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  status: 'completed' | 'cancelled';
  notes?: string | null;
  created_at: string;
  user: {
    id: number;
    name: string;
  };
  payments: SalePayment[];
  items: SaleItem[];
}

export interface CreateSalePayload {
  customer_name: string;
  customer_document?: string;
  document_type: 'boleta' | 'factura' | 'ticket';
  discount?: number;
  notes?: string;
  items: {
    product_id: number;
    product_presentation_id?: number | null;
    quantity: number;
    unit_price?: number;
    discount?: number;
  }[];
  payments: {
    payment_method: 'cash' | 'yape_plin' | 'card';
    amount: number;
    amount_tendered?: number;
    change_amount?: number;
    reference?: string;
  }[];
}

export interface DniLookupData {
  dni: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  nombre_completo: string;
}

export interface DniLookupResponse {
  success: boolean;
  data?: DniLookupData;
  message?: string;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total_count: number;
  total_pages: number;
}

export interface Expense {
  id: number;
  description: string;
  category: string;
  amount: number;
  expense_date: string;
  payment_method: 'cash' | 'yape_plin' | 'card' | 'transfer';
  notes?: string | null;
  user_name?: string | null;
  created_at: string;
}

export interface PurchaseExpense {
  id: number;
  description: string;
  category: string;
  amount: number;
  expense_date: string;
  document_label?: string | null;
  notes?: string | null;
  user_name?: string | null;
  created_at: string;
}

export interface UnifiedExpenseItem {
  id: number;
  kind: 'operational' | 'purchase';
  description: string;
  category: string;
  amount: number;
  expense_date: string;
  payment_method?: 'cash' | 'yape_plin' | 'card' | 'transfer';
  document_label?: string | null;
  notes?: string | null;
  user_name?: string | null;
  created_at: string;
}

export interface ExpenseSummary {
  today_operational: number;
  today_purchases: number;
  today_total: number;
  month_operational: number;
  month_purchases: number;
  month_total: number;
  filtered_operational?: number;
  filtered_purchases?: number;
  filtered_total?: number;
}

export interface DailyExpenseBreakdown {
  date: string;
  operational: number;
  purchases: number;
  total: number;
}

export interface PaginatedExpensesResponse {
  items?: UnifiedExpenseItem[];
  expenses?: Expense[];
  purchases?: PurchaseExpense[];
  pagination?: PaginationMeta;
  category_totals?: Record<string, number>;
  daily_totals?: DailyExpenseBreakdown[];
  summary: ExpenseSummary;
}

export interface CreateExpensePayload {
  description: string;
  category: string;
  amount: number;
  expense_date: string;
  payment_method: 'cash' | 'yape_plin' | 'card' | 'transfer';
  notes?: string;
}

