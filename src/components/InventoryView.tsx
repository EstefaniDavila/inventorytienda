import React, { useState, useEffect, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { formatStockWithPacks } from '../utils/stockFormat';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import type { ProductBatch, InventoryItem, InventoryMovement } from '../types';
import {
  Boxes,
  History,
  AlertTriangle,
  Search,
  RefreshCw,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  SlidersHorizontal,
  ShieldAlert,
  CheckCircle,
  XCircle,
  Calendar,
  User as UserIcon,
} from 'lucide-react';

export const InventoryView: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'stock' | 'kardex' | 'batches' | 'adjustments'>('stock');

  // =====================
  // TAB 1: STOCK STATE
  // =====================
  const [stockSearch, setStockSearch] = useState('');
  const debouncedStockSearch = useDebounce(stockSearch, 300);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [stockPage, setStockPage] = useState(1);

  // =====================
  // TAB 2: KARDEX STATE
  // =====================
  const [kardexSearch, setKardexSearch] = useState('');
  const debouncedKardexSearch = useDebounce(kardexSearch, 300);
  const [kardexProduct, setKardexProduct] = useState('');
  const [kardexType, setKardexType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [kardexPage, setKardexPage] = useState(1);

  // =====================
  // TAB 3: LOTES STATE
  // =====================
  const [batchSearch, setBatchSearch] = useState('');
  const debouncedBatchSearch = useDebounce(batchSearch, 300);
  const [batchProductFilter, setBatchProductFilter] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState('all');
  const [expiringDays, setExpiringDays] = useState(30);
  const [batchesPage, setBatchesPage] = useState(1);

  // =====================
  // TAB 4: AJUSTES STATE
  // =====================
  const [adjProductId, setAdjProductId] = useState('');
  const [adjBatchId, setAdjBatchId] = useState('');
  const [adjType, setAdjType] = useState<'adjustment_in' | 'adjustment_out'>('adjustment_in');
  const [adjPackQty, setAdjPackQty] = useState('');
  const [adjQuantity, setAdjQuantity] = useState('');
  const [adjUnitCost, setAdjUnitCost] = useState('');
  const [adjBatchNumber, setAdjBatchNumber] = useState('');
  const [adjExpirationDate, setAdjExpirationDate] = useState('');
  const [adjNotes, setAdjNotes] = useState('');
  const [isAdjSaving, setIsAdjSaving] = useState(false);
  const [adjMessage, setAdjMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [productBatchesForAdj, setProductBatchesForAdj] = useState<ProductBatch[]>([]);

  // Cached dependencies (selects)
  const { data: catsRes } = useQuery({
    queryKey: ['categories-select'],
    queryFn: () => api.getCategories({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const categories = catsRes?.categories ?? [];

  const { data: brsRes } = useQuery({
    queryKey: ['brands-select'],
    queryFn: () => api.getBrands({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const brands = brsRes?.brands ?? [];

  const { data: prodsRes } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => api.getProducts({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const products = prodsRes?.products ?? [];

  // KPI queries
  const { data: lowStockRes } = useQuery({
    queryKey: ['low-stock'],
    queryFn: () => api.getLowStock(),
  });
  const { data: expiredKpiRes } = useQuery({
    queryKey: ['expired-batches-kpi'],
    queryFn: () => api.getExpiredBatches(),
  });
  const { data: expiringKpiRes } = useQuery({
    queryKey: ['expiring-batches-kpi'],
    queryFn: () => api.getExpiringBatches(30),
  });

  const lowStockCount = lowStockRes?.low_stock.length ?? 0;
  const expiredCount = expiredKpiRes?.expired_batches.length ?? 0;
  const expiringCount = expiringKpiRes?.expiring_batches.length ?? 0;

  // TAB 1: Stock Query (10 por página + caché)
  const {
    data: stockRes,
    isLoading: isStockLoading,
    isFetching: isStockFetching,
    error: stockErr,
    refetch: refetchStock,
  } = useQuery({
    queryKey: [
      'inventory',
      {
        page: stockPage,
        search: debouncedStockSearch,
        category_id: categoryFilter,
        brand_id: brandFilter,
        stock_status: statusFilter,
      },
    ],
    queryFn: () =>
      api.getInventory({
        search: debouncedStockSearch,
        category_id: categoryFilter,
        brand_id: brandFilter,
        stock_status: statusFilter,
        page: stockPage,
        per_page: 10,
      }),
    placeholderData: keepPreviousData,
  });
  const { items: inventory, pagination: stockPagination } = resolvePaginatedData(
    stockRes?.inventory ?? [],
    stockRes?.pagination,
    stockPage,
    10
  );

  // TAB 2: Kardex Query (10 por página + caché)
  const {
    data: kardexRes,
    isLoading: isKardexLoading,
    isFetching: isKardexFetching,
    error: kardexErr,
    refetch: refetchKardex,
  } = useQuery({
    queryKey: [
      'movements',
      {
        page: kardexPage,
        search: debouncedKardexSearch,
        product_id: kardexProduct,
        movement_type: kardexType,
        date_from: dateFrom,
        date_to: dateTo,
      },
    ],
    queryFn: () =>
      api.getMovements({
        search: debouncedKardexSearch || undefined,
        product_id: kardexProduct ? Number(kardexProduct) : undefined,
        movement_type: kardexType || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page: kardexPage,
        per_page: 10,
      }),
    enabled: activeTab === 'kardex',
    placeholderData: keepPreviousData,
  });
  const { items: movements, pagination: kardexPagination } = resolvePaginatedData(
    kardexRes?.movements ?? [],
    kardexRes?.pagination,
    kardexPage,
    10
  );

  // TAB 3: Batches Query (10 por página + caché)
  const {
    data: batchesRes,
    isLoading: isBatchesLoading,
    isFetching: isBatchesFetching,
    error: batchesErr,
    refetch: refetchBatches,
  } = useQuery({
    queryKey: [
      'batches',
      {
        page: batchesPage,
        search: debouncedBatchSearch,
        product_id: batchProductFilter,
        status_filter: batchStatusFilter,
        days: expiringDays,
      },
    ],
    queryFn: () =>
      api.getBatches({
        search: debouncedBatchSearch || undefined,
        product_id: batchProductFilter ? Number(batchProductFilter) : undefined,
        with_stock: batchStatusFilter === 'with_stock',
        status_filter:
          batchStatusFilter === 'expired' || batchStatusFilter === 'expiring'
            ? batchStatusFilter
            : undefined,
        days: batchStatusFilter === 'expiring' ? expiringDays : undefined,
        page: batchesPage,
        per_page: 10,
      }),
    enabled: activeTab === 'batches',
    placeholderData: keepPreviousData,
  });
  const { items: batches, pagination: batchesPagination } = resolvePaginatedData(
    batchesRes?.batches ?? [],
    batchesRes?.pagination,
    batchesPage,
    10
  );

  const activeError =
    activeTab === 'stock'
      ? stockErr
      : activeTab === 'kardex'
        ? kardexErr
        : activeTab === 'batches'
          ? batchesErr
          : null;
  const error = activeError ? (activeError as Error).message : null;

  const getMainPack = (presentations?: { name: string; quantity_in_base_units: number; active?: boolean; can_be_sold?: boolean }[]) => {
    return (presentations || [])
      .filter((pr) => pr.active !== false && pr.can_be_sold !== false && Number(pr.quantity_in_base_units) > 1)
      .sort((a, b) => Number(b.quantity_in_base_units) - Number(a.quantity_in_base_units))[0] || null;
  };

  const selectedAdjProduct = products.find((p) => String(p.id) === adjProductId) || null;
  const selectedAdjPack = getMainPack(selectedAdjProduct?.presentations);

  // Handle Adjustment Product change
  useEffect(() => {
    if (adjProductId) {
      api.getBatches({ product_id: Number(adjProductId), with_stock: true }).then((res) => {
        setProductBatchesForAdj(res.batches);
      });
    } else {
      setProductBatchesForAdj([]);
    }
    setAdjBatchId('');
    setAdjPackQty('');
    setAdjQuantity('');
  }, [adjProductId]);

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjProductId) {
      setAdjMessage({ type: 'error', text: 'Debe seleccionar un producto.' });
      return;
    }

    const packMultiplier = selectedAdjPack ? Number(selectedAdjPack.quantity_in_base_units) : 1;
    const packsEntered = selectedAdjPack ? Number(adjPackQty || 0) : 0;
    const looseEntered = Number(adjQuantity || 0);

    if (packsEntered < 0 || looseEntered < 0) {
      setAdjMessage({ type: 'error', text: 'Las cantidades no pueden ser negativas.' });
      return;
    }

    const baseQty = Math.round((packsEntered * packMultiplier + looseEntered) * 100) / 100;
    if (!baseQty || baseQty <= 0) {
      setAdjMessage({ type: 'error', text: 'Ingresa al menos una cantidad mayor a 0.' });
      return;
    }
    if (!adjNotes.trim()) {
      setAdjMessage({ type: 'error', text: 'El motivo del ajuste es obligatorio.' });
      return;
    }

    const baseUnitCost = adjUnitCost
      ? Math.round((Number(adjUnitCost) / packMultiplier) * 10000) / 10000
      : undefined;

    setIsAdjSaving(true);
    setAdjMessage(null);

    try {
      await api.createAdjustment({
        product_id: Number(adjProductId),
        product_batch_id: adjBatchId ? Number(adjBatchId) : undefined,
        movement_type: adjType,
        quantity: baseQty,
        unit_cost: baseUnitCost,
        batch_number: adjType === 'adjustment_in' && !adjBatchId && adjBatchNumber.trim() ? adjBatchNumber.trim() : undefined,
        expiration_date: adjType === 'adjustment_in' && !adjBatchId && adjExpirationDate ? adjExpirationDate : undefined,
        notes: adjNotes.trim(),
      });

      setAdjMessage({ type: 'success', text: '✓ Ajuste de inventario registrado exitosamente en el sistema.' });
      setAdjPackQty('');
      setAdjQuantity('');
      setAdjUnitCost('');
      setAdjBatchNumber('');
      setAdjExpirationDate('');
      setAdjNotes('');
      setAdjBatchId('');
      // Reload stats, caches & products
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['movements'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['products-select'] });
      queryClient.invalidateQueries({ queryKey: ['low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['expired-batches-kpi'] });
      queryClient.invalidateQueries({ queryKey: ['expiring-batches-kpi'] });
      if (adjProductId) {
        api.getBatches({ product_id: Number(adjProductId), with_stock: true, per_page: 200 }).then((res) => {
          setProductBatchesForAdj(res.batches);
        });
      }
    } catch (err: any) {
      setAdjMessage({ type: 'error', text: err.message || 'Error al registrar ajuste de inventario' });
    } finally {
      setIsAdjSaving(false);
    }
  };

  // Helper date format: DD/MM/YYYY
  const formatDateFriendly = (dateStr?: string | null): string => {
    if (!dateStr) return '-';
    const clean = dateStr.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  // Helper datetime format: DD/MM/YYYY HH:mm
  const formatDateTimeFriendly = (dateStr?: string | null): string => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const mins = String(d.getMinutes()).padStart(2, '0');
      return `${day}/${month}/${year} ${hours}:${mins}`;
    } catch {
      return dateStr;
    }
  };

  // Friendly Movement Type Translation
  const getFriendlyMovementType = (type: string) => {
    switch (type) {
      case 'purchase_entry':
        return {
          label: 'Entrada por compra',
          badgeClass: 'badge-green',
          icon: <ArrowDownLeft size={14} />,
          isEntry: true,
        };
      case 'purchase_cancellation':
        return {
          label: 'Anulación de compra',
          badgeClass: 'badge-red',
          icon: <ArrowUpRight size={14} />,
          isEntry: false,
        };
      case 'adjustment_in':
        return {
          label: 'Ajuste de entrada',
          badgeClass: 'badge-green',
          icon: <ArrowDownLeft size={14} />,
          isEntry: true,
        };
      case 'adjustment_out':
        return {
          label: 'Ajuste de salida',
          badgeClass: 'badge-orange',
          icon: <ArrowUpRight size={14} />,
          isEntry: false,
        };
      case 'sale':
        return {
          label: 'Venta en Caja',
          badgeClass: 'badge-orange',
          icon: <ArrowUpRight size={14} />,
          isEntry: false,
        };
      case 'sale_cancellation':
        return {
          label: 'Anulación de venta',
          badgeClass: 'badge-green',
          icon: <ArrowDownLeft size={14} />,
          isEntry: true,
        };
      default:
        return {
          label: type,
          badgeClass: 'badge-gray',
          icon: null,
          isEntry: true,
        };
    }
  };

  const stockColumns = useMemo<ColumnDef<InventoryItem, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Producto',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div>
              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.02rem' }}>
                {item.name}
              </div>
              <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '2px' }}>
                {item.category_name || 'Sin Categoría'} &bull; {item.brand_name || 'Genérico'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'internal_code',
        header: 'Código',
        cell: ({ row }) => (
          <span
            style={{
              fontFamily: 'monospace',
              fontSize: '0.9rem',
              fontWeight: 600,
              background: '#f1f5f9',
              padding: '0.25rem 0.55rem',
              borderRadius: '6px',
              color: '#334155',
            }}
          >
            {row.original.internal_code}
          </span>
        ),
      },
      {
        accessorKey: 'current_stock',
        header: () => <div style={{ textAlign: 'right' }}>Stock</div>,
        cell: ({ row }) => {
          const item = row.original;
          const itemPresentations =
            item.presentations && item.presentations.length > 0
              ? item.presentations
              : products.find((p) => p.id === item.id)?.presentations;
          const stockDisplay = formatStockWithPacks(item.current_stock, item.base_unit, itemPresentations);
          return (
            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color:
                    item.current_stock <= 0
                      ? '#dc2626'
                      : item.stock_status === 'bajo'
                      ? '#d97706'
                      : '#0f172a',
                }}
              >
                {stockDisplay.detail
                  ? stockDisplay.primary
                  : item.current_stock % 1 === 0
                    ? item.current_stock
                    : item.current_stock.toFixed(2)}
              </span>
              {stockDisplay.detail && (
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                  {stockDisplay.detail}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'base_unit',
        header: 'Unidad',
        cell: ({ row }) => {
          const item = row.original;
          const itemPresentations =
            item.presentations && item.presentations.length > 0
              ? item.presentations
              : products.find((p) => p.id === item.id)?.presentations;
          const mainPack = getMainPack(itemPresentations);
          if (mainPack) {
            const packLabel = mainPack.name.split(/\s+x\s+/i)[0].trim() || mainPack.name;
            return (
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a', textTransform: 'capitalize' }}>
                  {packLabel}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  x {mainPack.quantity_in_base_units} {item.base_unit}s
                </div>
              </div>
            );
          }
          return (
            <span style={{ textTransform: 'capitalize', color: '#475569', fontWeight: 600 }}>
              {item.base_unit}
            </span>
          );
        },
      },
      {
        accessorKey: 'minimum_stock',
        header: () => <div style={{ textAlign: 'right' }}>Stock Mínimo</div>,
        cell: ({ row }) => {
          const item = row.original;
          const itemPresentations =
            item.presentations && item.presentations.length > 0
              ? item.presentations
              : products.find((p) => p.id === item.id)?.presentations;
          const mainPack = getMainPack(itemPresentations);
          if (mainPack && item.minimum_stock >= mainPack.quantity_in_base_units) {
            const minFmt = formatStockWithPacks(item.minimum_stock, item.base_unit, itemPresentations);
            return (
              <div style={{ textAlign: 'right', color: '#475569', fontWeight: 600 }}>
                <div>{minFmt.primary}</div>
                {minFmt.detail && <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{minFmt.detail}</div>}
              </div>
            );
          }
          return (
            <div style={{ textAlign: 'right', color: '#475569', fontWeight: 600 }}>
              {item.minimum_stock}
            </div>
          );
        },
      },
      {
        accessorKey: 'stock_status',
        header: 'Estado',
        cell: ({ row }) => {
          const st = row.original.stock_status;
          return (
            <>
              {st === 'normal' && (
                <span className="badge-status badge-green">
                  <CheckCircle size={14} /> Disponible
                </span>
              )}
              {st === 'bajo' && (
                <span className="badge-status badge-yellow">
                  <AlertTriangle size={14} /> Stock bajo
                </span>
              )}
              {st === 'agotado' && (
                <span className="badge-status badge-red">
                  <XCircle size={14} /> Agotado
                </span>
              )}
            </>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div style={{ textAlign: 'right' }}>Acciones</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div style={{ textAlign: 'right' }}>
              <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                <button
                  onClick={() => {
                    setKardexProduct(String(item.id));
                    setKardexPage(1);
                    setActiveTab('kardex');
                  }}
                  className="btn-inv-sm"
                  title="Ver movimientos de este producto"
                >
                  <History size={14} />
                  <span>Movimientos</span>
                </button>
                <button
                  onClick={() => {
                    setAdjProductId(String(item.id));
                    setActiveTab('adjustments');
                  }}
                  className="btn-inv-sm"
                  title="Ajustar stock de este producto"
                >
                  <SlidersHorizontal size={14} />
                  <span>Ajustar</span>
                </button>
              </div>
            </div>
          );
        },
      },
    ],
    [products]
  );

  const kardexColumns = useMemo<ColumnDef<InventoryMovement, any>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Fecha y Hora',
        cell: ({ row }) => (
          <span style={{ fontSize: '0.9rem', color: '#475569', whiteSpace: 'nowrap' }}>
            {formatDateTimeFriendly(row.original.created_at)}
          </span>
        ),
      },
      {
        accessorKey: 'product_name',
        header: 'Producto',
        cell: ({ row }) => (
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a' }}>{row.original.product_name}</div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', fontFamily: 'monospace' }}>
              {row.original.product_code}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'movement_type',
        header: 'Tipo de movimiento',
        cell: ({ row }) => {
          const mov = getFriendlyMovementType(row.original.movement_type);
          return (
            <span className={`badge-status ${mov.badgeClass}`}>
              {mov.icon} {mov.label}
            </span>
          );
        },
      },
      {
        accessorKey: 'quantity',
        header: () => <div style={{ textAlign: 'right' }}>Cantidad</div>,
        cell: ({ row }) => {
          const m = row.original;
          const mov = getFriendlyMovementType(m.movement_type);
          const prod = products.find((p) => p.id === m.product_id);
          const qtyFmt = formatStockWithPacks(m.quantity, m.base_unit, prod?.presentations);
          return (
            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: '1.05rem',
                  color: mov.isEntry ? '#16a34a' : '#ea580c',
                }}
              >
                {mov.isEntry ? '+' : '-'}{qtyFmt.primary}
              </span>
              {qtyFmt.detail && (
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{qtyFmt.detail}</div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'balance',
        header: () => <div style={{ textAlign: 'right' }}>Saldo</div>,
        cell: ({ row }) => {
          const m = row.original;
          const prod = products.find((p) => p.id === m.product_id);
          const balFmt = formatStockWithPacks(m.balance, m.base_unit, prod?.presentations);
          return (
            <div style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
              {balFmt.detail ? (
                <div>
                  <div>{balFmt.primary}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 500 }}>
                    {balFmt.detail}
                  </div>
                </div>
              ) : (
                m.balance % 1 === 0 ? m.balance : m.balance.toFixed(2)
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'batch_number',
        header: 'Lote',
        cell: ({ row }) =>
          row.original.batch_number ? (
            <span
              style={{
                fontFamily: 'monospace',
                background: '#f1f5f9',
                padding: '0.2rem 0.5rem',
                borderRadius: '6px',
                fontSize: '0.88rem',
                color: '#334155',
              }}
            >
              {row.original.batch_number}
            </span>
          ) : (
            <span style={{ color: '#94a3b8' }}>-</span>
          ),
      },
      {
        accessorKey: 'user_name',
        header: 'Usuario',
        cell: ({ row }) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#475569', fontSize: '0.92rem' }}>
            <UserIcon size={14} className="text-slate-400" />
            <span>{row.original.user_name || 'Administrador'}</span>
          </div>
        ),
      },
      {
        accessorKey: 'notes',
        header: 'Motivo / Referencia',
        cell: ({ row }) => (
          <span style={{ color: '#64748b', fontSize: '0.88rem' }}>
            {row.original.notes || row.original.reference_type || '-'}
          </span>
        ),
      },
    ],
    [products]
  );

  const batchColumns = useMemo<ColumnDef<ProductBatch, any>[]>(
    () => [
      {
        accessorKey: 'product_name',
        header: 'Producto',
        cell: ({ row }) => (
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a' }}>{row.original.product_name}</div>
            <div style={{ fontSize: '0.84rem', color: '#64748b', fontFamily: 'monospace' }}>
              {row.original.product_code}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'batch_number',
        header: 'Lote',
        cell: ({ row }) => (
          <span
            style={{
              fontFamily: 'monospace',
              fontWeight: 700,
              background: '#eff6ff',
              color: '#1d4ed8',
              padding: '0.25rem 0.6rem',
              borderRadius: '6px',
              fontSize: '0.92rem',
            }}
          >
            {row.original.batch_number}
          </span>
        ),
      },
      {
        accessorKey: 'expiration_date',
        header: 'Fecha de vencimiento',
        cell: ({ row }) => (
          <span style={{ fontWeight: 600, color: '#1e293b' }}>
            {formatDateFriendly(row.original.expiration_date)}
          </span>
        ),
      },
      {
        id: 'days_remaining',
        header: () => <div style={{ textAlign: 'right' }}>Días restantes</div>,
        cell: ({ row }) => {
          const b = row.original;
          const days = b.days_remaining !== undefined ? b.days_remaining : b.days_until_expiration;
          const isExp = days !== undefined && days !== null && days < 0;
          const isSoon = days !== undefined && days !== null && days >= 0 && days <= 30;
          return (
            <div style={{ textAlign: 'right' }}>
              {days !== undefined && days !== null ? (
                isExp ? (
                  <span style={{ color: '#dc2626', fontWeight: 700 }}>
                    Vencido hace {Math.abs(days)} días
                  </span>
                ) : isSoon ? (
                  <span style={{ color: '#ea580c', fontWeight: 700 }}>
                    {days} días restantes
                  </span>
                ) : (
                  <span style={{ color: '#15803d', fontWeight: 600 }}>{days} días</span>
                )
              ) : (
                <span style={{ color: '#94a3b8' }}>-</span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'quantity',
        header: () => <div style={{ textAlign: 'right' }}>Stock</div>,
        cell: ({ row }) => {
          const b = row.original;
          const prod = products.find((p) => p.id === b.product_id);
          const batchFmt = formatStockWithPacks(
            b.quantity,
            b.base_unit || prod?.base_unit || 'unidad',
            prod?.presentations
          );
          return (
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                {batchFmt.primary}
              </span>
              {batchFmt.detail && (
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>
                  {batchFmt.detail}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Estado',
        cell: ({ row }) => {
          const b = row.original;
          const days = b.days_remaining !== undefined ? b.days_remaining : b.days_until_expiration;
          const isExp = days !== undefined && days !== null && days < 0;
          const isSoon = days !== undefined && days !== null && days >= 0 && days <= 30;
          return (
            <>
              {b.quantity <= 0 ? (
                <span className="badge-status badge-gray">Sin stock</span>
              ) : isExp ? (
                <span className="badge-status badge-red">
                  <ShieldAlert size={14} /> Vencido
                </span>
              ) : isSoon ? (
                <span className="badge-status badge-orange">
                  <Clock size={14} /> Próximo a vencer
                </span>
              ) : (
                <span className="badge-status badge-green">
                  <CheckCircle size={14} /> Vigente
                </span>
              )}
            </>
          );
        },
      },
    ],
    [products]
  );

  return (
    <div className="inv-view-container">
      {/* 1. ENCABEZADO */}
      <div className="inv-header">
        <h1 className="inv-title">CONTROL DE INVENTARIO</h1>
        <p className="inv-subtitle">
          Consulta el stock, lotes, vencimientos y movimientos de tus productos.
        </p>
      </div>

      {/* 2. INDICADORES SUPERIORES (4 Tarjetas Horizontales Grandes) */}
      <div className="inv-kpi-grid">
        {/* Tarjeta 1: Productos */}
        <div
          className={`inv-kpi-card inv-kpi-blue ${activeTab === 'stock' && !statusFilter ? 'active-card' : ''}`}
          onClick={() => {
            setActiveTab('stock');
            setStatusFilter('');
            setStockPage(1);
          }}
          title="Ver todos los productos en stock"
        >
          <div className="inv-kpi-content">
            <span className="inv-kpi-header">
              <span>Total de Productos</span>
              {activeTab === 'stock' && !statusFilter && (
                <span className="inv-kpi-active-pill">Viendo</span>
              )}
            </span>
            <span className="inv-kpi-number" style={{ color: '#1d4ed8' }}>
              {products.length || stockPagination?.total_count || 0}
            </span>
            <span className="inv-kpi-subtext">Ver todos los productos</span>
          </div>
          <div className="inv-kpi-icon-box inv-icon-blue">
            <Boxes size={28} />
          </div>
        </div>

        {/* Tarjeta 2: Stock bajo */}
        <div
          className={`inv-kpi-card inv-kpi-amber ${activeTab === 'stock' && statusFilter === 'bajo' ? 'active-card' : ''}`}
          onClick={() => {
            setActiveTab('stock');
            setStatusFilter('bajo');
            setStockPage(1);
          }}
          title="Filtrar productos con stock bajo"
        >
          <div className="inv-kpi-content">
            <span className="inv-kpi-header">
              <span>Stock Bajo</span>
              {activeTab === 'stock' && statusFilter === 'bajo' && (
                <span className="inv-kpi-active-pill">Viendo</span>
              )}
            </span>
            <span
              className="inv-kpi-number"
              style={{ color: lowStockCount > 0 ? '#b45309' : '#0f172a' }}
            >
              {lowStockCount}
            </span>
            <span className="inv-kpi-subtext">Revisar para reponer</span>
          </div>
          <div className="inv-kpi-icon-box inv-icon-amber">
            <AlertTriangle size={28} />
          </div>
        </div>

        {/* Tarjeta 3: Vencidos */}
        <div
          className={`inv-kpi-card inv-kpi-red ${activeTab === 'batches' && batchStatusFilter === 'expired' ? 'active-card' : ''}`}
          onClick={() => {
            setActiveTab('batches');
            setBatchStatusFilter('expired');
            setBatchesPage(1);
          }}
          title="Ver lotes vencidos"
        >
          <div className="inv-kpi-content">
            <span className="inv-kpi-header">
              <span>Lotes Vencidos</span>
              {activeTab === 'batches' && batchStatusFilter === 'expired' && (
                <span className="inv-kpi-active-pill">Viendo</span>
              )}
            </span>
            <span
              className="inv-kpi-number"
              style={{ color: expiredCount > 0 ? '#b91c1c' : '#0f172a' }}
            >
              {expiredCount}
            </span>
            <span className="inv-kpi-subtext">Retirar o revisar</span>
          </div>
          <div className="inv-kpi-icon-box inv-icon-red">
            <ShieldAlert size={28} />
          </div>
        </div>

        {/* Tarjeta 4: Por vencer */}
        <div
          className={`inv-kpi-card inv-kpi-purple ${activeTab === 'batches' && batchStatusFilter === 'expiring' ? 'active-card' : ''}`}
          onClick={() => {
            setActiveTab('batches');
            setBatchStatusFilter('expiring');
            setBatchesPage(1);
          }}
          title="Ver lotes próximos a vencer"
        >
          <div className="inv-kpi-content">
            <span className="inv-kpi-header">
              <span>Por Vencer</span>
              {activeTab === 'batches' && batchStatusFilter === 'expiring' && (
                <span className="inv-kpi-active-pill">Viendo</span>
              )}
            </span>
            <span
              className="inv-kpi-number"
              style={{ color: expiringCount > 0 ? '#6d28d9' : '#0f172a' }}
            >
              {expiringCount}
            </span>
            <span className="inv-kpi-subtext">Vencen en 30 días</span>
          </div>
          <div className="inv-kpi-icon-box inv-icon-purple">
            <Clock size={28} />
          </div>
        </div>
      </div>

      {/* 3. NAVEGACIÓN DEL INVENTARIO (Pestañas Modernas y Grandes) */}
      <div className="inv-tabs-nav">
        <button
          onClick={() => setActiveTab('stock')}
          className={`inv-tab-btn ${activeTab === 'stock' ? 'active' : ''}`}
        >
          <Boxes size={20} />
          <span>Stock actual</span>
        </button>

        <button
          onClick={() => setActiveTab('kardex')}
          className={`inv-tab-btn ${activeTab === 'kardex' ? 'active' : ''}`}
        >
          <History size={20} />
          <span>Entradas y salidas</span>
        </button>

        <button
          onClick={() => setActiveTab('batches')}
          className={`inv-tab-btn ${activeTab === 'batches' ? 'active' : ''}`}
        >
          <Calendar size={20} />
          <span>Lotes y vencimientos</span>
        </button>

        <button
          onClick={() => setActiveTab('adjustments')}
          className={`inv-tab-btn ${activeTab === 'adjustments' ? 'active' : ''}`}
        >
          <SlidersHorizontal size={20} />
          <span>Ajustar stock</span>
        </button>
      </div>

      {/* Alerta de error global */}
      {error && (
        <div className="p-4 mb-4 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-center gap-3">
          <AlertTriangle size={20} />
          <span className="font-medium">{error}</span>
        </div>
      )}

      {/* ========================================================
          PESTAÑA 1: STOCK ACTUAL
          ======================================================== */}
      {activeTab === 'stock' && (
        <div className="inv-card">
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 className="inv-section-title">STOCK DISPONIBLE DE PRODUCTOS</h2>
            <p className="inv-section-desc">
              Aquí ves cuántas unidades quedan de cada producto y cuáles están por agotarse.
            </p>
          </div>

          <div className="inv-filter-bar">
            {/* Buscador grande */}
            <div className="inv-search-wrap">
              <Search size={20} />
              <input
                type="text"
                className="inv-input"
                placeholder="Buscar por nombre, código, barras, categoría o marca..."
                value={stockSearch}
                onChange={(e) => {
                  setStockSearch(e.target.value);
                  setStockPage(1);
                }}
              />
            </div>

            {/* Filtros desplegables */}
            <div className="inv-filter-group">
              <select
                className="inv-select"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setStockPage(1);
                }}
              >
                <option value="">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                className="inv-select"
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value);
                  setStockPage(1);
                }}
              >
                <option value="">Todas las marcas</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <select
                className="inv-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setStockPage(1);
                }}
              >
                <option value="">Todos los estados</option>
                <option value="normal">🟢 Disponible</option>
                <option value="bajo">🟡 Stock bajo</option>
                <option value="agotado">🔴 Agotado</option>
              </select>

              <button
                onClick={() => refetchStock()}
                className="btn-inv-outline btn-inv-lg"
                title="Actualizar stock"
              >
                <RefreshCw size={18} className={isStockFetching ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {/* Tabla de Stock con TanStack Table + Paginación 10 en 10 */}
          <DataTable
            data={inventory}
            columns={stockColumns}
            isLoading={isStockLoading}
            emptyMessage="No se encontraron productos con los filtros seleccionados."
          />
          <PaginationControls
            pagination={stockPagination}
            currentCount={inventory.length}
            itemLabel="productos"
            isFetching={isStockFetching}
            onPageChange={setStockPage}
          />
        </div>
      )}

      {/* ========================================================
          PESTAÑA 2: MOVIMIENTOS (KARDEX)
          ======================================================== */}
      {activeTab === 'kardex' && (
        <div className="inv-card">
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 className="inv-section-title">ENTRADAS Y SALIDAS DE PRODUCTOS</h2>
            <p className="inv-section-desc">
              Historial de mercadería por ventas en Caja, compras confirmadas y ajustes manuales. (Los gastos de dinero se ven en la pestaña Gastos).
            </p>
          </div>

          <div className="inv-filter-bar">
            <div className="inv-search-wrap">
              <Search size={20} />
              <input
                type="text"
                className="inv-input"
                placeholder="Buscar por producto, lote, usuario o motivo..."
                value={kardexSearch}
                onChange={(e) => {
                  setKardexSearch(e.target.value);
                  setKardexPage(1);
                }}
              />
            </div>

            <div className="inv-filter-group" style={{ flex: 1 }}>
              <select
                className="inv-select"
                style={{ flex: 1, minWidth: '200px' }}
                value={kardexProduct}
                onChange={(e) => {
                  setKardexProduct(e.target.value);
                  setKardexPage(1);
                }}
              >
                <option value="">Todos los productos</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.internal_code})
                  </option>
                ))}
              </select>

              <select
                className="inv-select"
                value={kardexType}
                onChange={(e) => {
                  setKardexType(e.target.value);
                  setKardexPage(1);
                }}
              >
                <option value="">Todos los tipos de movimiento</option>
                <option value="purchase_entry">Entrada por compra</option>
                <option value="purchase_cancellation">Anulación de compra</option>
                <option value="adjustment_in">Ajuste de entrada</option>
                <option value="adjustment_out">Ajuste de salida</option>
              </select>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.95rem', fontWeight: 600, color: '#334155' }}>
                <span>Desde:</span>
                <input
                  type="date"
                  className="inv-input"
                  style={{ width: 'auto', padding: '0.6rem 0.9rem' }}
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setKardexPage(1);
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.95rem', fontWeight: 600, color: '#334155' }}>
                <span>Hasta:</span>
                <input
                  type="date"
                  className="inv-input"
                  style={{ width: 'auto', padding: '0.6rem 0.9rem' }}
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setKardexPage(1);
                  }}
                />
              </div>

              <button onClick={() => refetchKardex()} className="btn-inv-outline btn-inv-lg" title="Actualizar">
                <RefreshCw size={18} className={isKardexFetching ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          <DataTable
            data={movements}
            columns={kardexColumns}
            isLoading={isKardexLoading}
            emptyMessage="No se encontraron movimientos con los filtros seleccionados."
          />
          <PaginationControls
            pagination={kardexPagination}
            currentCount={movements.length}
            itemLabel="movimientos"
            isFetching={isKardexFetching}
            onPageChange={setKardexPage}
          />
        </div>
      )}

      {/* ========================================================
          PESTAÑA 3: LOTES Y VENCIMIENTOS
          ======================================================== */}
      {activeTab === 'batches' && (
        <div className="inv-card">
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 className="inv-section-title">CONTROL DE LOTES Y VENCIMIENTOS</h2>
            <p className="inv-section-desc">
              Supervisión de fechas de vencimiento y existencias separadas por lote.
            </p>
          </div>

          <div className="inv-filter-bar">
            <div className="inv-search-wrap">
              <Search size={20} />
              <input
                type="text"
                className="inv-input"
                placeholder="Buscar por producto, código o número de lote..."
                value={batchSearch}
                onChange={(e) => {
                  setBatchSearch(e.target.value);
                  setBatchesPage(1);
                }}
              />
            </div>

            <div className="inv-filter-group" style={{ flex: 1 }}>
              <select
                className="inv-select"
                style={{ flex: 1, minWidth: '200px' }}
                value={batchProductFilter}
                onChange={(e) => {
                  setBatchProductFilter(e.target.value);
                  setBatchesPage(1);
                }}
              >
                <option value="">Todos los productos</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.internal_code})
                  </option>
                ))}
              </select>

              <select
                className="inv-select"
                value={batchStatusFilter}
                onChange={(e) => {
                  setBatchStatusFilter(e.target.value);
                  setBatchesPage(1);
                }}
              >
                <option value="all">Todos los lotes</option>
                <option value="expiring">Próximos a vencer</option>
                <option value="expired">Lotes vencidos</option>
                <option value="with_stock">Solo con existencias (&gt; 0)</option>
              </select>

              {batchStatusFilter === 'expiring' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.92rem', color: '#475569', fontWeight: 500 }}>
                    Mostrar productos que vencen en:
                  </span>
                  <select
                    className="inv-select"
                    value={expiringDays}
                    onChange={(e) => {
                      setExpiringDays(Number(e.target.value));
                      setBatchesPage(1);
                    }}
                  >
                    <option value={15}>15 días</option>
                    <option value={30}>30 días</option>
                    <option value={60}>60 días</option>
                    <option value={90}>90 días</option>
                    <option value={180}>6 meses</option>
                  </select>
                </div>
              )}

              <button onClick={() => refetchBatches()} className="btn-inv-outline btn-inv-lg" title="Actualizar lotes">
                <RefreshCw size={18} className={isBatchesFetching ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          <DataTable
            data={batches}
            columns={batchColumns}
            isLoading={isBatchesLoading}
            emptyMessage="No se encontraron lotes para el filtro seleccionado."
          />
          <PaginationControls
            pagination={batchesPagination}
            currentCount={batches.length}
            itemLabel="lotes"
            isFetching={isBatchesFetching}
            onPageChange={setBatchesPage}
          />
        </div>
      )}

      {/* ========================================================
          PESTAÑA 4: AJUSTES DE INVENTARIO
          ======================================================== */}
      {activeTab === 'adjustments' && (
        <div className="inv-card" style={{ maxWidth: '780px', margin: '0 auto' }}>
          <div style={{ marginBottom: '1.25rem', textAlign: 'center' }}>
            <h2 className="inv-title" style={{ fontSize: '1.6rem', marginBottom: '0.5rem' }}>
              Ajustar inventario
            </h2>
            <p className="inv-subtitle" style={{ fontSize: '0.95rem', maxWidth: '640px', margin: '0 auto' }}>
              Las <strong>Compras confirmadas</strong> y las <strong>Ventas en Caja</strong> actualizan el stock automáticamente. Usa esta pantalla solo para correcciones físicas (merma, rotura o conteo inicial).
            </p>
          </div>

          {adjMessage && (
            <div
              style={{
                padding: '1rem 1.25rem',
                borderRadius: '12px',
                marginBottom: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                fontWeight: 600,
                fontSize: '0.95rem',
                background: adjMessage.type === 'success' ? '#dcfce7' : '#fee2e2',
                color: adjMessage.type === 'success' ? '#15803d' : '#b91c1c',
                border: `1px solid ${adjMessage.type === 'success' ? '#86efac' : '#fca5a5'}`,
              }}
            >
              {adjMessage.type === 'success' ? <CheckCircle size={22} /> : <AlertTriangle size={22} />}
              <span>{adjMessage.text}</span>
            </div>
          )}

          <form onSubmit={handleSaveAdjustment} className="inv-adj-form">
            {/* Selector de Entrada / Salida con botones grandes */}
            <div className="inv-adj-type-toggle">
              <button
                type="button"
                onClick={() => setAdjType('adjustment_in')}
                className={`inv-adj-toggle-btn ${
                  adjType === 'adjustment_in' ? 'entry-active' : 'entry-inactive'
                }`}
              >
                <ArrowDownLeft size={22} />
                <span>+ Entrada de stock</span>
              </button>

              <button
                type="button"
                onClick={() => setAdjType('adjustment_out')}
                className={`inv-adj-toggle-btn ${
                  adjType === 'adjustment_out' ? 'exit-active' : 'exit-inactive'
                }`}
              >
                <ArrowUpRight size={22} />
                <span>- Salida de stock</span>
              </button>
            </div>

            {/* Producto */}
            <div className="inv-form-group">
              <label className="inv-form-label">
                Producto <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <select
                className="inv-form-select"
                value={adjProductId}
                onChange={(e) => setAdjProductId(e.target.value)}
                required
              >
                <option value="">Seleccione el producto a ajustar...</option>
                {products.map((p) => {
                  const mainPack = getMainPack(p.presentations);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.internal_code}) &bull; {mainPack ? `${mainPack.name} (${p.base_unit}s)` : `Unidad: ${p.base_unit}`}
                    </option>
                  );
                })}
              </select>

              {selectedAdjProduct && (
                <div style={{ marginTop: '0.5rem', fontSize: '0.88rem', color: '#1d4ed8', fontWeight: 700 }}>
                  Stock actual:{' '}
                  {formatStockWithPacks(
                    selectedAdjProduct.current_stock ?? 0,
                    selectedAdjProduct.base_unit,
                    selectedAdjProduct.presentations
                  ).primary}{' '}
                  {formatStockWithPacks(
                    selectedAdjProduct.current_stock ?? 0,
                    selectedAdjProduct.base_unit,
                    selectedAdjProduct.presentations
                  ).detail || ''}
                </div>
              )}
            </div>

            {/* Lote (si tiene lotes) */}
            {productBatchesForAdj.length > 0 && (
              <div className="inv-form-group">
                <label className="inv-form-label">Lote correspondiente (Opcional)</label>
                <select
                  className="inv-form-select"
                  value={adjBatchId}
                  onChange={(e) => setAdjBatchId(e.target.value)}
                >
                  <option value="">Sin lote específico / Inventario general</option>
                  {productBatchesForAdj.map((b) => {
                    const batchStock = formatStockWithPacks(b.quantity, b.base_unit || selectedAdjProduct?.base_unit || 'unidad', selectedAdjProduct?.presentations);
                    return (
                      <option key={b.id} value={b.id}>
                        Lote: {b.batch_number} (Stock: {batchStock.primary} {batchStock.detail || ''} &bull; Vence: {formatDateFriendly(b.expiration_date)})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {/* Cantidad combinada: Envases sellados + Unidades sueltas en un solo movimiento */}
            {selectedAdjPack ? (
              <div
                className="inv-form-group"
                style={{
                  background: '#f8fafc',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '1rem 1.15rem',
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.9rem' }}>
                  <div>
                    <label className="inv-form-label" style={{ marginBottom: '0.35rem' }}>
                      {selectedAdjPack.name.split(/\s+x\s+/i)[0].trim()}s sellados a {adjType === 'adjustment_in' ? 'ingresar' : 'retirar'}
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      className="inv-form-input"
                      style={{ fontSize: '1.15rem', fontWeight: 700 }}
                      placeholder="0"
                      value={adjPackQty}
                      onChange={(e) => setAdjPackQty(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="inv-form-label" style={{ marginBottom: '0.35rem' }}>
                      {selectedAdjProduct?.base_unit}s sueltas a {adjType === 'adjustment_in' ? 'ingresar' : 'retirar'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      className="inv-form-input"
                      style={{ fontSize: '1.15rem', fontWeight: 700 }}
                      placeholder="0"
                      value={adjQuantity}
                      onChange={(e) => setAdjQuantity(e.target.value)}
                    />
                  </div>
                </div>

                {(Number(adjPackQty || 0) > 0 || Number(adjQuantity || 0) > 0) && (
                  <div style={{ fontSize: '0.92rem', color: '#1d4ed8', fontWeight: 700, marginTop: '0.65rem' }}>
                    = Total del ajuste:{' '}
                    {Math.round(
                      (Number(adjPackQty || 0) * Number(selectedAdjPack.quantity_in_base_units) + Number(adjQuantity || 0)) * 100
                    ) / 100}{' '}
                    {selectedAdjProduct?.base_unit}s ({Number(adjPackQty || 0)} × {selectedAdjPack.quantity_in_base_units} + {Number(adjQuantity || 0)} sueltas)
                  </div>
                )}
              </div>
            ) : (
              <div className="inv-form-group">
                <label className="inv-form-label">
                  Cantidad de {selectedAdjProduct?.base_unit ? `${selectedAdjProduct.base_unit}s` : 'unidades'} a {adjType === 'adjustment_in' ? 'ingresar' : 'retirar'}{' '}
                  <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  className="inv-form-input"
                  style={{ fontSize: '1.2rem', fontWeight: 700 }}
                  placeholder="Ej. 10"
                  value={adjQuantity}
                  onChange={(e) => setAdjQuantity(e.target.value)}
                  required
                />
              </div>
            )}

            {/* Costo Unitario (Opcional) */}
            <div className="inv-form-group">
              <label className="inv-form-label">
                {selectedAdjPack
                  ? `Costo por ${selectedAdjPack.name.split(/\s+x\s+/i)[0].trim()} (S/) (Opcional)`
                  : 'Costo unitario referencial (S/) (Opcional)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="inv-form-input"
                placeholder="Por defecto toma el costo registrado del producto"
                value={adjUnitCost}
                onChange={(e) => setAdjUnitCost(e.target.value)}
              />
            </div>

            {/* Lote y Fecha de vencimiento opcionales en Entrada nueva */}
            {adjType === 'adjustment_in' && !adjBatchId && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div className="inv-form-group" style={{ marginBottom: 0 }}>
                  <label className="inv-form-label">Fecha de vencimiento (Opcional)</label>
                  <input
                    type="date"
                    className="inv-form-input"
                    value={adjExpirationDate}
                    onChange={(e) => setAdjExpirationDate(e.target.value)}
                  />
                </div>

                <div className="inv-form-group" style={{ marginBottom: 0 }}>
                  <label className="inv-form-label">Código de lote (Opcional)</label>
                  <input
                    type="text"
                    className="inv-form-input"
                    placeholder="Auto si lo dejas vacío"
                    value={adjBatchNumber}
                    onChange={(e) => setAdjBatchNumber(e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* Motivo */}
            <div className="inv-form-group">
              <label className="inv-form-label">
                Motivo del ajuste <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <textarea
                className="inv-form-textarea"
                rows={3}
                placeholder="Ej. Conteo físico de inventario, merma por rotura de frasco, producto vencido retirado..."
                value={adjNotes}
                onChange={(e) => setAdjNotes(e.target.value)}
                required
              />
            </div>

            {/* Botón Guardar */}
            <div style={{ marginTop: '2rem' }}>
              <button
                type="submit"
                className="btn-inv-lg btn-inv-blue"
                style={{ width: '100%', padding: '1.1rem', fontSize: '1.1rem' }}
                disabled={isAdjSaving}
                id="btn-save-adjustment"
              >
                {isAdjSaving ? 'Registrando ajuste...' : 'Guardar ajuste de inventario'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
