import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import type { Expense, PurchaseExpense, ExpenseSummary } from '../types';
import {
  Wallet,
  Plus,
  Search,
  Trash2,
  Calendar,
  ShoppingBag,
  Receipt,
  AlertCircle,
  CheckCircle,
  RefreshCw,
} from 'lucide-react';

const EXPENSE_CATEGORIES = [
  'Servicios (luz, agua, internet)',
  'Alquiler',
  'Transporte / Delivery',
  'Útiles / Bolsas / Empaques',
  'Limpieza',
  'Personal / Apoyo',
  'Refrigerio',
  'Otros gastos',
];

const QUICK_EXPENSE_CHIPS = [
  { label: 'Bolsas / Empaques', category: 'Útiles / Bolsas / Empaques' },
  { label: 'Pago de luz / agua', category: 'Servicios (luz, agua, internet)' },
  { label: 'Pasaje / Delivery', category: 'Transporte / Delivery' },
  { label: 'Alquiler de tienda', category: 'Alquiler' },
  { label: 'Artículos de limpieza', category: 'Limpieza' },
  { label: 'Refrigerio', category: 'Refrigerio' },
];

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Efectivo',
  yape_plin: 'Yape / Plin',
  card: 'Tarjeta',
  transfer: 'Transferencia',
};

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthStartIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function formatDateFriendly(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const clean = dateStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export const ExpensesView: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [purchases, setPurchases] = useState<PurchaseExpense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>({
    today_operational: 0,
    today_purchases: 0,
    today_total: 0,
    month_operational: 0,
    month_purchases: 0,
    month_total: 0,
  });

  // Filtros
  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'all'>('month');
  const [dateFrom, setDateFrom] = useState(getMonthStartIso());
  const [dateTo, setDateTo] = useState(getTodayIso());
  const [typeFilter, setTypeFilter] = useState<'all' | 'operational' | 'purchases'>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal de nuevo gasto operativo
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'yape_plin' | 'card' | 'transfer'>('cash');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchExpenses = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getExpenses({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search.trim() || undefined,
      });
      setExpenses(res.expenses);
      setPurchases(res.purchases);
      setSummary(res.summary);
    } catch (err: any) {
      setError(err.message || 'Error al cargar gastos');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [dateFrom, dateTo, search]);

  const applyPreset = (preset: 'today' | 'month' | 'all') => {
    setPeriodPreset(preset);
    const today = getTodayIso();
    if (preset === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === 'month') {
      setDateFrom(getMonthStartIso());
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  };

  const combinedRows = useMemo(() => {
    const opRows =
      typeFilter === 'purchases'
        ? []
        : expenses.map((e) => ({
            uid: `exp-${e.id}`,
            id: e.id,
            kind: 'operational' as const,
            date: e.expense_date,
            createdAt: e.created_at,
            description: e.description,
            category: e.category,
            paymentOrDoc: PAYMENT_LABELS[e.payment_method] || e.payment_method,
            amount: e.amount,
            notes: e.notes,
            userName: e.user_name,
          }));

    const purRows =
      typeFilter === 'operational'
        ? []
        : purchases.map((p) => ({
            uid: `pur-${p.id}`,
            id: p.id,
            kind: 'purchase' as const,
            date: p.expense_date,
            createdAt: p.created_at,
            description: p.description,
            category: p.category,
            paymentOrDoc: p.document_label || 'Compra confirmada',
            amount: p.amount,
            notes: p.notes,
            userName: p.user_name,
          }));

    return [...opRows, ...purRows].sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [expenses, purchases, typeFilter]);

  const filteredTotal = useMemo(() => {
    return combinedRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [combinedRows]);

  const handleOpenModal = () => {
    setDescription('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setExpenseDate(getTodayIso());
    setPaymentMethod('cash');
    setNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setFormError('Escribe en qué se gastó el dinero (ej. Bolsas, Luz, Delivery).');
      return;
    }
    const parsedAmount = Number(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setFormError('Ingresa un monto mayor a S/ 0.00.');
      return;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      await api.createExpense({
        description: description.trim(),
        category,
        amount: parsedAmount,
        expense_date: expenseDate || getTodayIso(),
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
      });
      setIsModalOpen(false);
      setSuccessMsg(`✓ Gasto "${description.trim()}" por S/ ${parsedAmount.toFixed(2)} registrado.`);
      setTimeout(() => setSuccessMsg(null), 4000);
      fetchExpenses();
    } catch (err: any) {
      setFormError(err.message || 'No se pudo guardar el gasto');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteExpense = async (id: number, desc: string) => {
    if (!window.confirm(`¿Eliminar el gasto "${desc}"?`)) return;
    try {
      await api.deleteExpense(id);
      setSuccessMsg(`Gasto "${desc}" eliminado.`);
      setTimeout(() => setSuccessMsg(null), 3500);
      fetchExpenses();
    } catch (err: any) {
      setError(err.message || 'No se pudo eliminar el gasto');
    }
  };

  return (
    <div className="catalog-container">
      {/* Encabezado */}
      <div className="catalog-header-clean">
        <div>
          <h2 className="catalog-header-title">Gastos Diarios y Operativos</h2>
          <p className="catalog-header-desc">
            Controla todos tus egresos de dinero en un solo lugar: gastos del local (luz, bolsas, alquiler, pasajes) y compras a proveedores.
          </p>
        </div>

        <div className="catalog-header-actions">
          <button type="button" onClick={fetchExpenses} className="btn-lg-secondary" title="Actualizar">
            <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
          <button type="button" onClick={handleOpenModal} className="btn-lg-primary">
            <Plus size={20} />
            <span>+ Registrar gasto operativo</span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            padding: '0.85rem 1.25rem',
            borderRadius: '12px',
            fontWeight: 700,
            marginBottom: '1.25rem',
          }}
        >
          <CheckCircle size={20} color="#16a34a" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="alert-error" style={{ marginBottom: '1.25rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Tarjetas de resumen diario y mensual */}
      <div className="inv-kpi-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="inv-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#b45309', fontWeight: 700, fontSize: '0.92rem' }}>
            <Receipt size={18} />
            <span>Gastos operativos hoy</span>
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0f172a', marginTop: '0.35rem' }}>
            S/ {summary.today_operational.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '0.2rem' }}>
            En el mes: <strong>S/ {summary.month_operational.toFixed(2)}</strong>
          </div>
        </div>

        <div className="inv-kpi-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#1d4ed8', fontWeight: 700, fontSize: '0.92rem' }}>
            <ShoppingBag size={18} />
            <span>Compras a proveedores hoy</span>
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0f172a', marginTop: '0.35rem' }}>
            S/ {summary.today_purchases.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '0.2rem' }}>
            En el mes: <strong>S/ {summary.month_purchases.toFixed(2)}</strong>
          </div>
        </div>

        <div className="inv-kpi-card" style={{ borderColor: '#fecaca', background: '#fffbfb' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#b91c1c', fontWeight: 700, fontSize: '0.92rem' }}>
            <Wallet size={18} />
            <span>Total salidas de dinero hoy</span>
          </div>
          <div style={{ fontSize: '1.85rem', fontWeight: 900, color: '#b91c1c', marginTop: '0.35rem' }}>
            S/ {summary.today_total.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '0.2rem' }}>
            Total del mes: <strong>S/ {summary.month_total.toFixed(2)}</strong>
          </div>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="filter-bar-clean" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className={periodPreset === 'today' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
            >
              Solo hoy
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className={periodPreset === 'month' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
            >
              Este mes
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={periodPreset === 'all' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
            >
              Todos los registros
            </button>
          </div>

          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', background: '#f8fafc', border: '1px solid #cbd5e1', padding: '0.5rem 1rem', borderRadius: '10px' }}>
            Total del periodo mostrado: <span style={{ color: '#b91c1c' }}>S/ {filteredTotal.toFixed(2)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem' }}>
          <div className="search-input-clean">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar gasto, proveedor o nota..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="inv-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
          >
            <option value="all">Todos los gastos y compras</option>
            <option value="operational">Solo gastos operativos</option>
            <option value="purchases">Solo compras a proveedores</option>
          </select>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.92rem', fontWeight: 600, color: '#334155' }}>
            <Calendar size={16} />
            <span>Desde:</span>
            <input
              type="date"
              className="inv-input"
              style={{ width: 'auto', padding: '0.55rem 0.85rem' }}
              value={dateFrom}
              onChange={(e) => {
                setPeriodPreset('all');
                setDateFrom(e.target.value);
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.92rem', fontWeight: 600, color: '#334155' }}>
            <span>Hasta:</span>
            <input
              type="date"
              className="inv-input"
              style={{ width: 'auto', padding: '0.55rem 0.85rem' }}
              value={dateTo}
              onChange={(e) => {
                setPeriodPreset('all');
                setDateTo(e.target.value);
              }}
            />
          </div>
        </div>
      </div>

      {/* Tabla historial */}
      <div className="inv-table-wrap" style={{ background: '#ffffff' }}>
        <table className="inv-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Concepto / Detalle</th>
              <th>Categoría</th>
              <th>Pago / Documento</th>
              <th style={{ textAlign: 'right' }}>Monto</th>
              <th>Registrado por</th>
              <th style={{ textAlign: 'right' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                  Cargando historial de gastos...
                </td>
              </tr>
            ) : combinedRows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                  No hay gastos ni compras registradas en este rango de fechas.
                </td>
              </tr>
            ) : (
              combinedRows.map((row) => (
                <tr key={row.uid}>
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: '#334155' }}>
                    {formatDateFriendly(row.date)}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>
                      {row.description}
                    </div>
                    {row.notes && (
                      <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '2px' }}>
                        {row.notes}
                      </div>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge-status ${
                        row.kind === 'purchase' ? 'badge-yellow' : 'badge-orange'
                      }`}
                    >
                      {row.category}
                    </span>
                  </td>
                  <td style={{ color: '#475569', fontWeight: 600 }}>
                    {row.paymentOrDoc}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 800, fontSize: '1.08rem', color: '#b91c1c' }}>
                    S/ {Number(row.amount).toFixed(2)}
                  </td>
                  <td style={{ color: '#64748b', fontSize: '0.9rem' }}>
                    {row.userName || 'Administrador'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {row.kind === 'operational' ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(row.id, row.description)}
                        className="btn-tbl-deact"
                        title="Eliminar gasto"
                      >
                        <Trash2 size={14} />
                        <span>Eliminar</span>
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Automático (Compras)</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Registrar Gasto Operativo */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <div className="modal-title-row">
                <Wallet size={22} className="modal-icon" />
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                    Registrar gasto operativo
                  </h3>
                  <span className="modal-sub">
                    Anota cualquier salida de dinero del negocio (luz, bolsas, delivery, alquiler, etc.).
                  </span>
                </div>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="btn-close">×</button>
            </div>

            {formError && (
              <div className="alert-error" style={{ marginBottom: '1rem' }}>
                <AlertCircle size={18} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveExpense} className="modal-form">
              {/* Accesos rápidos con 1 clic */}
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569', marginBottom: '0.45rem' }}>
                  Gastos frecuentes (haz clic para llenar rápido):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {QUICK_EXPENSE_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setDescription(chip.label);
                        setCategory(chip.category);
                      }}
                      className="btn-inv-sm"
                      style={{ fontSize: '0.84rem' }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                  ¿En qué se gastó? (Descripción) *
                </label>
                <input
                  type="text"
                  required
                  className="inv-form-input"
                  placeholder="Ej: Pago de luz, Bolsas, Pasaje..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                    Monto (S/) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="inv-form-input"
                    style={{ fontSize: '1.15rem', fontWeight: 700 }}
                    placeholder="Ej: 25.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    className="inv-form-input"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                    Categoría del gasto *
                  </label>
                  <select
                    className="inv-form-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                    ¿Cómo se pagó? *
                  </label>
                  <select
                    className="inv-form-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                  >
                    <option value="cash">Efectivo (Caja)</option>
                    <option value="yape_plin">Yape / Plin</option>
                    <option value="card">Tarjeta</option>
                    <option value="transfer">Transferencia</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155' }}>
                  Notas o N° de recibo (opcional)
                </label>
                <input
                  type="text"
                  className="inv-form-input"
                  placeholder="Ej: Recibo Luz del Sur #1234..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-lg-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-lg-primary"
                >
                  <CheckCircle size={18} />
                  <span>{isSaving ? 'Guardando...' : 'Guardar gasto'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
