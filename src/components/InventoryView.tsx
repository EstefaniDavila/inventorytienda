import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { formatStockWithPacks } from '../utils/stockFormat';
import type { Category, Brand, Product, ProductBatch, InventoryItem, InventoryMovement } from '../types';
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
  const [activeTab, setActiveTab] = useState<'stock' | 'kardex' | 'batches' | 'adjustments'>('stock');

  // Dependencies
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // =====================
  // TAB 1: STOCK STATE
  // =====================
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [stockSearch, setStockSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isStockLoading, setIsStockLoading] = useState(false);

  // Quick stats
  const [lowStockCount, setLowStockCount] = useState(0);
  const [expiredCount, setExpiredCount] = useState(0);
  const [expiringCount, setExpiringCount] = useState(0);

  // =====================
  // TAB 2: KARDEX STATE
  // =====================
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [kardexProduct, setKardexProduct] = useState('');
  const [kardexType, setKardexType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isKardexLoading, setIsKardexLoading] = useState(false);

  // =====================
  // TAB 3: LOTES STATE
  // =====================
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [batchProductFilter, setBatchProductFilter] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState('all');
  const [expiringDays, setExpiringDays] = useState(30);
  const [isBatchesLoading, setIsBatchesLoading] = useState(false);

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

  // Global error
  const [error, setError] = useState<string | null>(null);

  // Load Dependencies
  useEffect(() => {
    const loadDependencies = async () => {
      try {
        const [cats, brs, prods] = await Promise.all([
          api.getCategories({ active: true }),
          api.getBrands({ active: true }),
          api.getProducts({ active: true }),
        ]);
        setCategories(cats.categories);
        setBrands(brs.brands);
        setProducts(prods.products);
      } catch (err: any) {
        console.error('Error cargando catálogos:', err);
      }
    };
    loadDependencies();
  }, []);

  // Fetch Stock Tab
  const fetchStock = async () => {
    setIsStockLoading(true);
    setError(null);
    try {
      const [res, prodRes] = await Promise.all([
        api.getInventory({
          search: stockSearch,
          category_id: categoryFilter,
          brand_id: brandFilter,
          stock_status: statusFilter,
        }),
        api.getProducts({ active: true }),
      ]);
      setInventory(res.inventory);
      setProducts(prodRes.products);

      // Load KPI badges
      const [lowRes, expRes, expiringRes] = await Promise.all([
        api.getLowStock(),
        api.getExpiredBatches(),
        api.getExpiringBatches(30),
      ]);
      setLowStockCount(lowRes.low_stock.length);
      setExpiredCount(expRes.expired_batches.length);
      setExpiringCount(expiringRes.expiring_batches.length);
    } catch (err: any) {
      setError(err.message || 'Error al cargar stock de inventario');
    } finally {
      setIsStockLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'stock') {
      fetchStock();
    }
  }, [activeTab, stockSearch, categoryFilter, brandFilter, statusFilter]);

  // Fetch Kardex Tab
  const fetchKardex = async () => {
    setIsKardexLoading(true);
    setError(null);
    try {
      const res = await api.getMovements({
        product_id: kardexProduct ? Number(kardexProduct) : undefined,
        movement_type: kardexType || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setMovements(res.movements);
    } catch (err: any) {
      setError(err.message || 'Error al consultar movimientos');
    } finally {
      setIsKardexLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'kardex') {
      fetchKardex();
    }
  }, [activeTab, kardexProduct, kardexType, dateFrom, dateTo]);

  // Fetch Batches Tab
  const fetchBatches = async () => {
    setIsBatchesLoading(true);
    setError(null);
    try {
      let bList: ProductBatch[] = [];
      if (batchStatusFilter === 'expired') {
        const res = await api.getExpiredBatches();
        bList = res.expired_batches;
      } else if (batchStatusFilter === 'expiring') {
        const res = await api.getExpiringBatches(expiringDays);
        bList = res.expiring_batches;
      } else {
        const res = await api.getBatches({
          product_id: batchProductFilter ? Number(batchProductFilter) : undefined,
          with_stock: batchStatusFilter === 'with_stock',
        });
        bList = res.batches;
      }

      if (batchProductFilter) {
        bList = bList.filter((b) => b.product_id === Number(batchProductFilter));
      }
      setBatches(bList);
    } catch (err: any) {
      setError(err.message || 'Error al cargar lotes');
    } finally {
      setIsBatchesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'batches') {
      fetchBatches();
    }
  }, [activeTab, batchProductFilter, batchStatusFilter, expiringDays]);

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
      // Reload stats & products
      fetchStock();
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
              {inventory.length}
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
                placeholder="Buscar producto por nombre o código..."
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
              />
            </div>

            {/* Filtros desplegables */}
            <div className="inv-filter-group">
              <select
                className="inv-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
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
                onChange={(e) => setBrandFilter(e.target.value)}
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
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">Todos los estados</option>
                <option value="normal">🟢 Disponible</option>
                <option value="bajo">🟡 Stock bajo</option>
                <option value="agotado">🔴 Agotado</option>
              </select>

              <button
                onClick={fetchStock}
                className="btn-inv-outline btn-inv-lg"
                title="Actualizar stock"
              >
                <RefreshCw size={18} className={isStockLoading ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {/* Tabla de Stock */}
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Código</th>
                  <th style={{ textAlign: 'right' }}>Stock</th>
                  <th>Unidad</th>
                  <th style={{ textAlign: 'right' }}>Stock Mínimo</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {isStockLoading ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      Cargando stock de productos...
                    </td>
                  </tr>
                ) : inventory.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      No se encontraron productos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  inventory.map((item) => (
                    <tr key={item.id}>
                      {/* Producto */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '1.02rem' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '2px' }}>
                          {item.category_name || 'Sin Categoría'} &bull; {item.brand_name || 'Genérico'}
                        </div>
                      </td>

                      {/* Código */}
                      <td>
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
                          {item.internal_code}
                        </span>
                      </td>

                      {/* Stock Actual */}
                      <td style={{ textAlign: 'right' }}>
                        {(() => {
                          const itemPresentations =
                            item.presentations && item.presentations.length > 0
                              ? item.presentations
                              : products.find((p) => p.id === item.id)?.presentations;
                          const stockDisplay = formatStockWithPacks(item.current_stock, item.base_unit, itemPresentations);
                          return (
                            <div>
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
                                {stockDisplay.detail ? stockDisplay.primary : (item.current_stock % 1 === 0 ? item.current_stock : item.current_stock.toFixed(2))}
                              </span>
                              {stockDisplay.detail && (
                                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                                  {stockDisplay.detail}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Unidad */}
                      <td>
                        {(() => {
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
                        })()}
                      </td>

                      {/* Stock Mínimo */}
                      <td style={{ textAlign: 'right', color: '#475569', fontWeight: 600 }}>
                        {(() => {
                          const itemPresentations =
                            item.presentations && item.presentations.length > 0
                              ? item.presentations
                              : products.find((p) => p.id === item.id)?.presentations;
                          const mainPack = getMainPack(itemPresentations);
                          if (mainPack && item.minimum_stock >= mainPack.quantity_in_base_units) {
                            const minFmt = formatStockWithPacks(item.minimum_stock, item.base_unit, itemPresentations);
                            return (
                              <div>
                                <div>{minFmt.primary}</div>
                                {minFmt.detail && <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{minFmt.detail}</div>}
                              </div>
                            );
                          }
                          return item.minimum_stock;
                        })()}
                      </td>

                      {/* Estado */}
                      <td>
                        {item.stock_status === 'normal' && (
                          <span className="badge-status badge-green">
                            <CheckCircle size={14} /> Disponible
                          </span>
                        )}
                        {item.stock_status === 'bajo' && (
                          <span className="badge-status badge-yellow">
                            <AlertTriangle size={14} /> Stock bajo
                          </span>
                        )}
                        {item.stock_status === 'agotado' && (
                          <span className="badge-status badge-red">
                            <XCircle size={14} /> Agotado
                          </span>
                        )}
                      </td>

                      {/* Acciones */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => {
                              setKardexProduct(String(item.id));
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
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
            <div className="inv-filter-group" style={{ flex: 1 }}>
              <select
                className="inv-select"
                style={{ flex: 1, minWidth: '220px' }}
                value={kardexProduct}
                onChange={(e) => setKardexProduct(e.target.value)}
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
                onChange={(e) => setKardexType(e.target.value)}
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
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.95rem', fontWeight: 600, color: '#334155' }}>
                <span>Hasta:</span>
                <input
                  type="date"
                  className="inv-input"
                  style={{ width: 'auto', padding: '0.6rem 0.9rem' }}
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>

              <button onClick={fetchKardex} className="btn-inv-outline btn-inv-lg" title="Actualizar">
                <RefreshCw size={18} className={isKardexLoading ? 'animate-spin' : ''} />
                <span>Buscar</span>
              </button>
            </div>
          </div>

          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Fecha y Hora</th>
                  <th>Producto</th>
                  <th>Tipo de movimiento</th>
                  <th style={{ textAlign: 'right' }}>Cantidad</th>
                  <th style={{ textAlign: 'right' }}>Saldo</th>
                  <th>Lote</th>
                  <th>Usuario</th>
                  <th>Motivo / Referencia</th>
                </tr>
              </thead>
              <tbody>
                {isKardexLoading ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      Cargando movimientos de inventario...
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      No se encontraron movimientos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => {
                    const mov = getFriendlyMovementType(m.movement_type);
                    return (
                      <tr key={m.id}>
                        {/* Fecha */}
                        <td style={{ fontSize: '0.9rem', color: '#475569', whiteSpace: 'nowrap' }}>
                          {formatDateTimeFriendly(m.created_at)}
                        </td>

                        {/* Producto */}
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{m.product_name}</div>
                          <div style={{ fontSize: '0.82rem', color: '#64748b', fontFamily: 'monospace' }}>
                            {m.product_code}
                          </div>
                        </td>

                        {/* Tipo de movimiento */}
                        <td>
                          <span className={`badge-status ${mov.badgeClass}`}>
                            {mov.icon} {mov.label}
                          </span>
                        </td>

                        {/* Cantidad */}
                        <td style={{ textAlign: 'right' }}>
                          {(() => {
                            const prod = products.find((p) => p.id === m.product_id);
                            const qtyFmt = formatStockWithPacks(m.quantity, m.base_unit, prod?.presentations);
                            return (
                              <div>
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
                                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {qtyFmt.detail}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* Saldo */}
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                          {(() => {
                            const prod = products.find((p) => p.id === m.product_id);
                            const balFmt = formatStockWithPacks(m.balance, m.base_unit, prod?.presentations);
                            return balFmt.detail ? (
                              <div>
                                <div>{balFmt.primary}</div>
                                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 500 }}>{balFmt.detail}</div>
                              </div>
                            ) : (
                              m.balance % 1 === 0 ? m.balance : m.balance.toFixed(2)
                            );
                          })()}
                        </td>

                        {/* Lote */}
                        <td>
                          {m.batch_number ? (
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
                              {m.batch_number}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>-</span>
                          )}
                        </td>

                        {/* Usuario */}
                        <td style={{ color: '#475569', fontSize: '0.92rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <UserIcon size={14} className="text-slate-400" />
                            <span>{m.user_name || 'Administrador'}</span>
                          </div>
                        </td>

                        {/* Observación / Detalle */}
                        <td style={{ color: '#64748b', fontSize: '0.88rem', maxWidth: '280px' }}>
                          {m.notes || m.reference_type || '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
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
            <div className="inv-filter-group" style={{ flex: 1 }}>
              <select
                className="inv-select"
                style={{ flex: 1, minWidth: '220px' }}
                value={batchProductFilter}
                onChange={(e) => setBatchProductFilter(e.target.value)}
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
                onChange={(e) => setBatchStatusFilter(e.target.value)}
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
                    onChange={(e) => setExpiringDays(Number(e.target.value))}
                  >
                    <option value={15}>15 días</option>
                    <option value={30}>30 días</option>
                    <option value={60}>60 días</option>
                    <option value={90}>90 días</option>
                    <option value={180}>6 meses</option>
                  </select>
                </div>
              )}

              <button onClick={fetchBatches} className="btn-inv-outline btn-inv-lg" title="Actualizar lotes">
                <RefreshCw size={18} className={isBatchesLoading ? 'animate-spin' : ''} />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Lote</th>
                  <th>Fecha de vencimiento</th>
                  <th style={{ textAlign: 'right' }}>Días restantes</th>
                  <th style={{ textAlign: 'right' }}>Stock</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {isBatchesLoading ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      Consultando lotes y fechas de vencimiento...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      No se encontraron lotes para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => {
                    const days = b.days_remaining !== undefined ? b.days_remaining : b.days_until_expiration;
                    const isExp = days !== undefined && days !== null && days < 0;
                    const isSoon = days !== undefined && days !== null && days >= 0 && days <= 30;

                    return (
                      <tr key={b.id}>
                        {/* Producto */}
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{b.product_name}</div>
                          <div style={{ fontSize: '0.84rem', color: '#64748b', fontFamily: 'monospace' }}>
                            {b.product_code}
                          </div>
                        </td>

                        {/* Lote */}
                        <td>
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
                            {b.batch_number}
                          </span>
                        </td>

                        {/* Fecha de vencimiento (amigable DD/MM/YYYY) */}
                        <td style={{ fontWeight: 600, color: '#1e293b' }}>
                          {formatDateFriendly(b.expiration_date)}
                        </td>

                        {/* Días restantes */}
                        <td style={{ textAlign: 'right' }}>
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
                              <span style={{ color: '#15803d', fontWeight: 600 }}>
                                {days} días
                              </span>
                            )
                          ) : (
                            <span style={{ color: '#94a3b8' }}>-</span>
                          )}
                        </td>

                        {/* Stock */}
                        <td style={{ textAlign: 'right' }}>
                          {(() => {
                            const prod = products.find((p) => p.id === b.product_id);
                            const batchFmt = formatStockWithPacks(b.quantity, b.base_unit || prod?.base_unit || 'unidad', prod?.presentations);
                            return (
                              <div>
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
                          })()}
                        </td>

                        {/* Estado */}
                        <td>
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
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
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
