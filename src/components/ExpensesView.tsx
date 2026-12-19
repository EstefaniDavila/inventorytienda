import React, { useState, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { downloadExpensesPdf } from '../utils/pdfReport';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import type { ExpenseSummary } from '../types';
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
  FileDown,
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

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTodayIso(): string {
  return toLocalIso(new Date());
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalIso(d);
}

function getCurrentMonthValue(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthBounds(ym: string): { from: string; to: string } {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${yStr}-${mStr}-01`,
    to: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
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
  const queryClient = useQueryClient();

  // Filtros
  const [periodPreset, setPeriodPreset] = useState<'today' | 'yesterday' | 'day' | 'month' | 'all'>('month');
  const [selectedDay, setSelectedDay] = useState(getTodayIso());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthValue());
  const initialBounds = getMonthBounds(getCurrentMonthValue());
  const [dateFrom, setDateFrom] = useState(initialBounds.from);
  const [dateTo, setDateTo] = useState(initialBounds.to);
  const [typeFilter, setTypeFilter] = useState<'all' | 'operational' | 'purchases'>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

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

  const {
    data: expensesRes,
    isLoading,
    isFetching,
    error: queryError,
    refetch: refetchExpenses,
  } = useQuery({
    queryKey: [
      'expenses',
      {
        page,
        date_from: dateFrom,
        date_to: dateTo,
        type_filter: typeFilter,
        search: debouncedSearch,
      },
    ],
    queryFn: () =>
      api.getExpenses({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: debouncedSearch.trim() || undefined,
        type_filter: typeFilter,
        page,
        per_page: 10,
      }),
    placeholderData: keepPreviousData,
  });

  const summary: ExpenseSummary = expensesRes?.summary ?? {
    today_operational: 0,
    today_purchases: 0,
    today_total: 0,
    month_operational: 0,
    month_purchases: 0,
    month_total: 0,
  };
  const allExpenseRows = useMemo(() => {
    if (expensesRes?.items) {
      return expensesRes.items.map((item) => ({
        uid: `${item.kind === 'purchase' ? 'pur' : 'exp'}-${item.id}`,
        id: item.id,
        kind: item.kind,
        date: item.expense_date,
        createdAt: item.created_at,
        description: item.description,
        category: item.category,
        paymentOrDoc:
          item.kind === 'purchase'
            ? item.document_label || 'Compra confirmada'
            : PAYMENT_LABELS[item.payment_method || 'cash'] || item.payment_method || 'Efectivo',
        amount: item.amount,
        notes: item.notes,
        userName: item.user_name,
      }));
    }

    const opRows =
      typeFilter === 'purchases'
        ? []
        : (expensesRes?.expenses ?? []).map((e) => ({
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
        : (expensesRes?.purchases ?? []).map((p) => ({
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
      const dc = (b.date || '').localeCompare(a.date || '');
      return dc !== 0 ? dc : (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [expensesRes?.items, expensesRes?.expenses, expensesRes?.purchases, typeFilter]);

  const { items: combinedRows, pagination } = resolvePaginatedData(
    allExpenseRows,
    expensesRes?.pagination,
    page,
    10
  );
  const error = actionError || (queryError ? (queryError as Error).message : null);

  const invalidateExpenses = () => {
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
  };

  const applyPreset = (preset: 'today' | 'yesterday' | 'month' | 'all') => {
    setPeriodPreset(preset);
    setPage(1);
    if (preset === 'today') {
      const t = getTodayIso();
      setSelectedDay(t);
      setDateFrom(t);
      setDateTo(t);
    } else if (preset === 'yesterday') {
      const y = getYesterdayIso();
      setSelectedDay(y);
      setDateFrom(y);
      setDateTo(y);
    } else if (preset === 'month') {
      const bounds = getMonthBounds(selectedMonth || getCurrentMonthValue());
      setDateFrom(bounds.from);
      setDateTo(bounds.to);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  };

  const handleSelectSpecificDay = (day: string) => {
    setSelectedDay(day);
    setPage(1);
    if (day) {
      setPeriodPreset('day');
      setDateFrom(day);
      setDateTo(day);
    }
  };

  const handleSelectMonth = (ym: string) => {
    setSelectedMonth(ym);
    setPage(1);
    if (ym) {
      setPeriodPreset('month');
      const bounds = getMonthBounds(ym);
      setDateFrom(bounds.from);
      setDateTo(bounds.to);
    }
  };

  const filteredOperationalTotal = summary.filtered_operational ?? 0;
  const filteredPurchasesTotal = summary.filtered_purchases ?? 0;
  const filteredTotal = summary.filtered_total ?? filteredOperationalTotal + filteredPurchasesTotal;

  // Resumen agrupado por categoría y por día para el periodo filtrado (calculado directo en servidor)
  const categoryBreakdown = useMemo(() => {
    const totals = expensesRes?.category_totals ?? {};
    return Object.entries(totals)
      .map(([cat, total]) => ({ category: cat, total: Number(total) || 0 }))
      .sort((a, b) => b.total - a.total);
  }, [expensesRes?.category_totals]);

  const dailyBreakdown = expensesRes?.daily_totals ?? [];

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setActionError(null);
    try {
      const fullRes = await api.getExpenses({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: debouncedSearch.trim() || undefined,
        type_filter: typeFilter,
      });

      const opPdfRows =
        typeFilter === 'purchases'
          ? []
          : (fullRes.expenses ?? []).map((e) => ({
              date: e.expense_date,
              createdAt: e.created_at,
              description: e.description,
              category: e.category,
              paymentOrDoc: PAYMENT_LABELS[e.payment_method] || e.payment_method,
              amount: Number(e.amount) || 0,
            }));

      const purPdfRows =
        typeFilter === 'operational'
          ? []
          : (fullRes.purchases ?? []).map((p) => ({
              date: p.expense_date,
              createdAt: p.created_at,
              description: p.description,
              category: p.category,
              paymentOrDoc: p.document_label || 'Compra confirmada',
              amount: Number(p.amount) || 0,
            }));

      const allPdfRows = [...opPdfRows, ...purPdfRows].sort((a, b) => {
        const dc = (b.date || '').localeCompare(a.date || '');
        return dc !== 0 ? dc : (b.createdAt || '').localeCompare(a.createdAt || '');
      });

      let periodLabel = 'Todos los registros';
      let fileSuffix = 'todos';
      if (dateFrom && dateTo && dateFrom === dateTo) {
        periodLabel = `Dia ${formatDateFriendly(dateFrom)}`;
        fileSuffix = dateFrom;
      } else if (periodPreset === 'month' && selectedMonth) {
        periodLabel = `Mes ${selectedMonth}`;
        fileSuffix = `mes-${selectedMonth}`;
      } else if (dateFrom || dateTo) {
        periodLabel = `Del ${formatDateFriendly(dateFrom)} al ${formatDateFriendly(dateTo)}`;
        fileSuffix = `${dateFrom || 'inicio'}_${dateTo || 'hoy'}`;
      }

      const fullOpTotal = fullRes.summary.filtered_operational ?? opPdfRows.reduce((s, r) => s + r.amount, 0);
      const fullPurTotal = fullRes.summary.filtered_purchases ?? purPdfRows.reduce((s, r) => s + r.amount, 0);
      const fullGrandTotal = fullRes.summary.filtered_total ?? fullOpTotal + fullPurTotal;
      const fullCats = Object.entries(fullRes.category_totals ?? {})
        .map(([cat, total]) => ({ category: cat, total: Number(total) || 0 }))
        .sort((a, b) => b.total - a.total);

      downloadExpensesPdf({
        periodLabel,
        fileName: `gastos-dayan-${fileSuffix}.pdf`,
        operationalTotal: fullOpTotal,
        purchasesTotal: fullPurTotal,
        grandTotal: fullGrandTotal,
        categoryTotals: fullCats,
        rows: allPdfRows.map((r) => ({
          dateLabel: formatDateFriendly(r.date),
          description: r.description,
          category: r.category,
          paymentOrDoc: r.paymentOrDoc,
          amount: r.amount,
        })),
      });
    } catch (err: any) {
      setActionError(err.message || 'No se pudo generar el PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleOpenModal = () => {
    setDescription('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setExpenseDate(periodPreset === 'day' || periodPreset === 'today' || periodPreset === 'yesterday' ? dateFrom || getTodayIso() : getTodayIso());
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
      invalidateExpenses();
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
      invalidateExpenses();
    } catch (err: any) {
      setActionError(err.message || 'No se pudo eliminar el gasto');
    }
  };

  return (
    <div className="catalog-container">
      {/* Encabezado */}
      <div className="catalog-header-clean">
        <div>
          <h2 className="catalog-header-title">Gastos Diarios y Mensuales</h2>
          <p className="catalog-header-desc">
            Controla todos tus egresos en un solo lugar: gastos operativos (luz, bolsas, alquiler, pasajes) y compras a proveedores.
          </p>
        </div>

        <div className="catalog-header-actions">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="btn-lg-secondary"
            title="Descargar reporte en PDF del periodo seleccionado"
          >
            <FileDown size={18} />
            <span>{isExportingPdf ? 'Generando PDF...' : 'Descargar PDF'}</span>
          </button>
          <button type="button" onClick={() => refetchExpenses()} className="btn-lg-secondary" title="Actualizar">
            <RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} />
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
            Este mes: <strong>S/ {summary.month_operational.toFixed(2)}</strong>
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
            Este mes: <strong>S/ {summary.month_purchases.toFixed(2)}</strong>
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

      {/* Barra de filtros por día específico, mes y rango */}
      <div className="filter-bar-clean" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.95rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className={periodPreset === 'today' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 0.95rem', fontSize: '0.9rem' }}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => applyPreset('yesterday')}
              className={periodPreset === 'yesterday' ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 0.95rem', fontSize: '0.9rem' }}
            >
              Ayer
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#f8fafc', border: '1px solid #cbd5e1', padding: '0.25rem 0.65rem', borderRadius: '10px' }}>
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#334155' }}>Ver día:</span>
              <input
                type="date"
                className="inv-input"
                style={{ width: 'auto', minHeight: '36px', padding: '0.3rem 0.6rem', fontSize: '0.88rem' }}
                value={selectedDay}
                onChange={(e) => handleSelectSpecificDay(e.target.value)}
              />
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: periodPreset === 'month' ? '#eff6ff' : '#f8fafc', border: periodPreset === 'month' ? '1.5px solid #2563eb' : '1px solid #cbd5e1', padding: '0.25rem 0.65rem', borderRadius: '10px' }}>
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#1e3a8a' }}>Resumen por mes:</span>
              <input
                type="month"
                className="inv-input"
                style={{ width: 'auto', minHeight: '36px', padding: '0.3rem 0.6rem', fontSize: '0.88rem' }}
                value={selectedMonth}
                onChange={(e) => handleSelectMonth(e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={periodPreset === 'all' && !dateFrom && !dateTo ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '0.5rem 0.95rem', fontSize: '0.9rem' }}
            >
              Todos
            </button>
          </div>

          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', background: '#fef2f2', border: '1px solid #fecaca', padding: '0.5rem 1rem', borderRadius: '10px' }}>
            Total mostrado: <span style={{ color: '#b91c1c' }}>S/ {filteredTotal.toFixed(2)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem' }}>
          <div className="search-input-clean">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar gasto, proveedor o nota..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            className="inv-select"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as any);
              setPage(1);
            }}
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
                setPage(1);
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
                setPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {/* Resumen por categoría y resumen diario del periodo */}
      {(categoryBreakdown.length > 0 || dailyBreakdown.length > 0) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
          <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '1rem 1.25rem' }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.65rem' }}>
              Resumen por categoría (periodo mostrado)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {categoryBreakdown.map((c) => (
                <div key={c.category} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', borderBottom: '1px dashed #e2e8f0', paddingBottom: '0.3rem' }}>
                  <span style={{ color: '#334155', fontWeight: 600 }}>{c.category}</span>
                  <span style={{ color: '#b91c1c', fontWeight: 800 }}>S/ {c.total.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '1rem 1.25rem' }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.65rem' }}>
              Resumen por día ({dailyBreakdown.length} {dailyBreakdown.length === 1 ? 'día' : 'días'})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '170px', overflowY: 'auto' }}>
              {dailyBreakdown.map((d) => (
                <div
                  key={d.date}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem', borderBottom: '1px dashed #e2e8f0', paddingBottom: '0.3rem', cursor: 'pointer' }}
                  onClick={() => handleSelectSpecificDay(d.date)}
                  title="Haz clic para filtrar solo este día"
                >
                  <span style={{ color: '#1d4ed8', fontWeight: 700, textDecoration: 'underline' }}>{formatDateFriendly(d.date)}</span>
                  <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                    Op: S/ {d.operational.toFixed(2)} • Comp: S/ {d.purchases.toFixed(2)}
                  </span>
                  <span style={{ color: '#b91c1c', fontWeight: 800 }}>S/ {d.total.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tabla historial con TanStack Table + Paginación 10 en 10 */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <DataTable
          data={combinedRows}
          columns={useMemo<ColumnDef<(typeof combinedRows)[number], any>[]>(
            () => [
              {
                accessorKey: 'date',
                header: 'Fecha',
                cell: ({ row }) => (
                  <span style={{ whiteSpace: 'nowrap', fontWeight: 600, color: '#334155' }}>
                    {formatDateFriendly(row.original.date)}
                  </span>
                ),
              },
              {
                accessorKey: 'description',
                header: 'Concepto / Detalle',
                cell: ({ row }) => (
                  <div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>
                      {row.original.description}
                    </div>
                    {row.original.notes && (
                      <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '2px' }}>
                        {row.original.notes}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                accessorKey: 'category',
                header: 'Categoría',
                cell: ({ row }) => (
                  <span
                    className={`badge-status ${
                      row.original.kind === 'purchase' ? 'badge-yellow' : 'badge-orange'
                    }`}
                  >
                    {row.original.category}
                  </span>
                ),
              },
              {
                accessorKey: 'paymentOrDoc',
                header: 'Pago / Documento',
                cell: ({ row }) => (
                  <span style={{ color: '#475569', fontWeight: 600 }}>
                    {row.original.paymentOrDoc}
                  </span>
                ),
              },
              {
                accessorKey: 'amount',
                header: () => <div style={{ textAlign: 'right' }}>Monto</div>,
                cell: ({ row }) => (
                  <div style={{ textAlign: 'right', fontWeight: 800, fontSize: '1.08rem', color: '#b91c1c' }}>
                    S/ {Number(row.original.amount).toFixed(2)}
                  </div>
                ),
              },
              {
                accessorKey: 'userName',
                header: 'Registrado por',
                cell: ({ row }) => (
                  <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
                    {row.original.userName || 'Administrador'}
                  </span>
                ),
              },
              {
                id: 'actions',
                header: () => <div style={{ textAlign: 'right' }}>Acción</div>,
                cell: ({ row }) => {
                  const r = row.original;
                  return (
                    <div style={{ textAlign: 'right' }}>
                      {r.kind === 'operational' ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(r.id, r.description)}
                          className="btn-tbl-deact"
                          title="Eliminar gasto"
                        >
                          <Trash2 size={14} />
                          <span>Eliminar</span>
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Automático (Compras)</span>
                      )}
                    </div>
                  );
                },
              },
            ],
            []
          )}
          wrapClassName="inv-table-wrap"
          tableClassName="inv-table"
          isLoading={isLoading}
          emptyMessage="No hay gastos ni compras registradas en este rango de fechas."
        />
        <PaginationControls
          pagination={pagination}
          currentCount={combinedRows.length}
          itemLabel="movimientos de gasto"
          isFetching={isFetching}
          onPageChange={setPage}
        />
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
