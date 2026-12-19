import React, { useState, useRef, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import type { Product, ProductPresentation, Purchase } from '../types';
import {
  Plus,
  Search,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  Eye,
  Trash2,
  Package,
  Clock,
  Check,
  Ban,
  ScanLine,
  Receipt,
  Building2,
} from 'lucide-react';

interface PurchaseFormLine {
  product_id: number;
  product_presentation_id: number;
  quantity: number;
  unit_cost: number;
  batch_number: string;
  expiration_date: string;
  // Computed / Display helpers
  selectedProduct?: Product;
  selectedPresentation?: ProductPresentation;
}

export const PurchasesView: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Detail Modal
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Cancel Modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelPurchaseTarget, setCancelPurchaseTarget] = useState<Purchase | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // New Purchase Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [headerData, setHeaderData] = useState({
    company_id: '',
    document_type: 'factura' as const,
    series: '',
    number: '',
    purchase_date: new Date().toISOString().split('T')[0],
    discount: 0,
    notes: '',
  });

  const [lines, setLines] = useState<PurchaseFormLine[]>([]);

  // Barcode scanner state inside New Purchase
  const [scanBarcode, setScanBarcode] = useState('');
  const [isScanningBarcode, setIsScanningBarcode] = useState(false);
  const [scanMessage, setScanMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);

  const { data: compRes } = useQuery({
    queryKey: ['companies-select'],
    queryFn: () => api.getCompanies({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const companies = compRes?.companies ?? [];

  const { data: prodRes } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => api.getProducts({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const products = prodRes?.products ?? [];

  const {
    data: purchasesRes,
    isLoading,
    isFetching,
    error: queryError,
    refetch: refetchPurchases,
  } = useQuery({
    queryKey: ['purchases', { page, search: debouncedSearch, status: statusFilter }],
    queryFn: () =>
      api.getPurchases({
        search: debouncedSearch,
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        per_page: 10,
      }),
    placeholderData: keepPreviousData,
  });

  const { items: purchases, pagination } = resolvePaginatedData(
    purchasesRes?.purchases ?? [],
    purchasesRes?.pagination,
    page,
    10
  );
  const error = queryError ? (queryError as Error).message : null;

  const invalidatePurchases = () => {
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['products-select'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['batches'] });
    queryClient.invalidateQueries({ queryKey: ['movements'] });
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['low-stock'] });
    queryClient.invalidateQueries({ queryKey: ['expired-batches-kpi'] });
    queryClient.invalidateQueries({ queryKey: ['expiring-batches-kpi'] });
  };

  const handleOpenCreate = () => {
    setHeaderData({
      company_id: companies.length > 0 ? String(companies[0].id) : '',
      document_type: 'factura',
      series: '',
      number: '',
      purchase_date: new Date().toISOString().split('T')[0],
      discount: 0,
      notes: '',
    });

    if (products.length > 0) {
      const p = products[0];
      const pres = p.presentations && p.presentations.length > 0 ? p.presentations[0] : undefined;
      setLines([
        {
          product_id: p.id,
          product_presentation_id: pres?.id || 0,
          quantity: 1,
          unit_cost: pres?.cost || p.cost || 0,
          batch_number: '',
          expiration_date: '',
          selectedProduct: p,
          selectedPresentation: pres,
        },
      ]);
    } else {
      setLines([]);
    }

    setCreateError(null);
    setScanBarcode('');
    setScanMessage(null);
    setIsCreateOpen(true);

    setTimeout(() => {
      scanInputRef.current?.focus();
    }, 150);
  };

  // Barcode scanning in purchase lines
  const handleProcessBarcodeScan = async (codeToScan?: string) => {
    const raw = codeToScan !== undefined ? codeToScan : scanBarcode;
    const code = raw.trim();
    if (!code) return;

    setIsScanningBarcode(true);
    setScanMessage(null);

    try {
      const res = await api.lookupBarcode(code);
      const foundProduct = res.product;

      // Determine matching presentation
      let targetPresentation: ProductPresentation | undefined;
      if (res.matched_presentation) {
        targetPresentation = foundProduct.presentations?.find(
          (pr) => pr.id === res.matched_presentation?.id
        );
      }
      if (!targetPresentation && foundProduct.presentations && foundProduct.presentations.length > 0) {
        targetPresentation = foundProduct.presentations[0];
      }

      const presId = targetPresentation?.id || 0;

      // Check if product with this presentation is ALREADY in lines
      const existingIndex = lines.findIndex(
        (l) => l.product_id === foundProduct.id && l.product_presentation_id === presId
      );

      if (existingIndex !== -1) {
        // Increment quantity by 1
        const updatedLines = [...lines];
        const currentQty = Number(updatedLines[existingIndex].quantity) || 0;
        const newQty = currentQty + 1;
        updatedLines[existingIndex] = {
          ...updatedLines[existingIndex],
          quantity: newQty,
        };
        setLines(updatedLines);
        setScanMessage({
          type: 'success',
          text: `"${foundProduct.name}" (${targetPresentation?.name || 'Unidad'}): cantidad incrementada a ${newQty}.`,
        });
      } else {
        // Add new line with quantity 1
        const newLine: PurchaseFormLine = {
          product_id: foundProduct.id,
          product_presentation_id: presId,
          quantity: 1,
          unit_cost: targetPresentation?.cost || foundProduct.cost || 0,
          batch_number: '',
          expiration_date: '',
          selectedProduct: foundProduct,
          selectedPresentation: targetPresentation,
        };

        // If the first line is empty / default template without changes, replace it
        if (
          lines.length === 1 &&
          lines[0].quantity === 1 &&
          !lines[0].batch_number &&
          !lines[0].expiration_date &&
          lines[0].product_id === products[0]?.id
        ) {
          setLines([newLine]);
        } else {
          setLines([...lines, newLine]);
        }

        setScanMessage({
          type: 'success',
          text: `"${foundProduct.name}" (${targetPresentation?.name || 'Unidad'}) agregado a la compra (cantidad: 1).`,
        });
      }

      setScanBarcode('');
      scanInputRef.current?.focus();
    } catch (err: any) {
      setScanMessage({
        type: 'error',
        text: err.message || `No se encontró ningún producto o presentación con el código "${code}".`,
      });
    } finally {
      setIsScanningBarcode(false);
    }
  };

  const handleScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleProcessBarcodeScan();
    }
  };

  const handleAddLine = () => {
    if (products.length === 0) return;
    const p = products[0];
    const pres = p.presentations && p.presentations.length > 0 ? p.presentations[0] : undefined;
    setLines([
      ...lines,
      {
        product_id: p.id,
        product_presentation_id: pres?.id || 0,
        quantity: 1,
        unit_cost: pres?.cost || p.cost || 0,
        batch_number: '',
        expiration_date: '',
        selectedProduct: p,
        selectedPresentation: pres,
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    setLines(lines.filter((_, i) => i !== index));
  };

  const handleLineChange = (index: number, field: keyof PurchaseFormLine, value: any) => {
    const updated = [...lines];
    updated[index] = { ...updated[index], [field]: value };
    setLines(updated);
  };

  const handleProductChange = (index: number, productId: number) => {
    const prod = products.find((p) => p.id === productId);
    const pres = prod?.presentations && prod.presentations.length > 0 ? prod.presentations[0] : undefined;

    const updated = [...lines];
    updated[index] = {
      ...updated[index],
      product_id: productId,
      product_presentation_id: pres?.id || 0,
      unit_cost: pres?.cost || prod?.cost || 0,
      selectedProduct: prod,
      selectedPresentation: pres,
    };
    setLines(updated);
  };

  const handlePresentationChange = (index: number, presentationId: number) => {
    const updated = [...lines];
    const currentProd = updated[index].selectedProduct;
    const pres = currentProd?.presentations?.find((pr) => pr.id === presentationId);

    updated[index] = {
      ...updated[index],
      product_presentation_id: presentationId,
      unit_cost: pres?.cost || updated[index].unit_cost,
      selectedPresentation: pres,
    };
    setLines(updated);
  };

  const calculateSubtotal = () => {
    return lines.reduce((acc, line) => {
      const q = Number(line.quantity) || 0;
      const c = Number(line.unit_cost) || 0;
      return acc + q * c;
    }, 0);
  };

  const calculateTotal = () => {
    const sub = calculateSubtotal();
    const disc = Number(headerData.discount) || 0;
    return Math.max(0, sub - disc);
  };

  const handleSavePurchase = async (confirmImmediately: boolean) => {
    if (!headerData.company_id) {
      setCreateError('Debes seleccionar un proveedor para la compra.');
      return;
    }
    if (lines.length === 0) {
      setCreateError('Debes agregar al menos un producto en la compra.');
      return;
    }

    setIsSaving(true);
    setCreateError(null);

    const payload = {
      purchase: {
        company_id: Number(headerData.company_id),
        document_type: headerData.document_type,
        series: headerData.series.trim() || null,
        number: headerData.number.trim() || null,
        purchase_date: headerData.purchase_date,
        discount: Number(headerData.discount) || 0,
        notes: headerData.notes.trim() || null,
        purchase_items_attributes: lines.map((l) => ({
          product_id: l.product_id,
          product_presentation_id: l.product_presentation_id || null,
          quantity: Number(l.quantity),
          unit_cost: Number(l.unit_cost),
          batch_number: l.batch_number.trim() || null,
          expiration_date: l.expiration_date || null,
        })),
      },
    };

    try {
      const createRes = await api.createPurchase(payload.purchase);
      const purchaseId = createRes.purchase.id;

      if (confirmImmediately) {
        await api.confirmPurchase(purchaseId);
      }

      setIsCreateOpen(false);
      invalidatePurchases();
    } catch (err: any) {
      setCreateError(err.message || 'Error al guardar la compra');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmPurchase = async (purchaseId: number) => {
    if (window.confirm('¿Confirmar esta compra? Los productos y lotes ingresarán formalmente al inventario.')) {
      try {
        await api.confirmPurchase(purchaseId);
        invalidatePurchases();
        if (selectedPurchase && selectedPurchase.id === purchaseId) {
          const res = await api.getPurchase(purchaseId);
          setSelectedPurchase(res.purchase);
        }
      } catch (err: any) {
        alert(err.message || 'Error al confirmar la compra');
      }
    }
  };

  const handleOpenDetail = async (p: Purchase) => {
    try {
      const res = await api.getPurchase(p.id);
      setSelectedPurchase(res.purchase);
      setIsDetailOpen(true);
    } catch (err: any) {
      alert(err.message || 'Error al cargar detalle');
    }
  };

  const handleOpenCancelModal = (p: Purchase) => {
    setCancelPurchaseTarget(p);
    setCancelReason('');
    setIsCancelModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancelPurchaseTarget) return;
    setIsCancelling(true);
    try {
      await api.cancelPurchase(cancelPurchaseTarget.id, cancelReason);
      setIsCancelModalOpen(false);
      invalidatePurchases();
      if (selectedPurchase && selectedPurchase.id === cancelPurchaseTarget.id) {
        const res = await api.getPurchase(cancelPurchaseTarget.id);
        setSelectedPurchase(res.purchase);
      }
    } catch (err: any) {
      alert(err.message || 'Error al cancelar la compra');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDeleteDraft = async (purchaseId: number) => {
    if (window.confirm('¿Deseas eliminar este borrador de compra?')) {
      try {
        await api.deletePurchase(purchaseId);
        invalidatePurchases();
        if (selectedPurchase && selectedPurchase.id === purchaseId) {
          setIsDetailOpen(false);
        }
      } catch (err: any) {
        alert(err.message || 'Error al eliminar compra');
      }
    }
  };

  return (
    <div className="catalog-container">
      {/* Encabezado */}
      <div className="catalog-header-clean">
        <div>
          <h1 className="catalog-header-title">Compras a Proveedores</h1>
          <p className="catalog-header-desc">
            Registro de facturas, boletas, control de lotes y entrada a inventario
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="btn-lg-primary"
          id="btn-new-purchase"
        >
          <Plus size={18} />
          <span>+ Registrar compra</span>
        </button>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div className="filter-bar-clean">
        <div className="search-input-clean">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Buscar por proveedor, RUC, serie, número o notas..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div className="filter-pills-row">
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('all');
                setPage(1);
              }}
            >
              Todos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'draft' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('draft');
                setPage(1);
              }}
            >
              Borradores
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'confirmed' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('confirmed');
                setPage(1);
              }}
            >
              Confirmadas
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'cancelled' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter('cancelled');
                setPage(1);
              }}
            >
              Canceladas
            </button>
          </div>

          <button
            onClick={() => refetchPurchases()}
            className="btn-icon"
            title="Recargar compras"
          >
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="alert-error" style={{ marginBottom: '1.5rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla de Compras con TanStack Table + Paginación 10 en 10 */}
      <div className="products-card-table">
        <DataTable
          data={purchases}
          columns={useMemo<ColumnDef<Purchase, any>[]>(
            () => [
              {
                accessorKey: 'purchase_date',
                header: 'Fecha',
                cell: ({ row }) => (
                  <span className="font-mono text-sm">{row.original.purchase_date}</span>
                ),
              },
              {
                id: 'supplier',
                header: 'Proveedor',
                cell: ({ row }) => {
                  const p = row.original;
                  return (
                    <div>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        {p.company?.business_name || 'Sin proveedor'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', fontFamily: 'monospace' }}>
                        RUC: {p.company?.ruc}
                      </div>
                    </div>
                  );
                },
              },
              {
                accessorKey: 'document_type',
                header: 'Documento',
                cell: ({ row }) => (
                  <span style={{ textTransform: 'capitalize' }}>{row.original.document_type}</span>
                ),
              },
              {
                accessorKey: 'number',
                header: 'Número',
                cell: ({ row }) => {
                  const p = row.original;
                  return (
                    <span className="font-mono font-medium">
                      {p.series ? `${p.series}-${p.number}` : p.number || <span style={{ color: '#94a3b8' }}>—</span>}
                    </span>
                  );
                },
              },
              {
                accessorKey: 'total',
                header: 'Total',
                cell: ({ row }) => (
                  <span style={{ fontWeight: 800, color: '#15803d', fontFamily: 'monospace', fontSize: '1rem' }}>
                    S/ {Number(row.original.total).toFixed(2)}
                  </span>
                ),
              },
              {
                accessorKey: 'status',
                header: 'Estado',
                cell: ({ row }) => {
                  const p = row.original;
                  if (p.status === 'confirmed') {
                    return (
                      <span className="badge-pill badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <CheckCircle size={13} /> Confirmada
                      </span>
                    );
                  }
                  if (p.status === 'cancelled') {
                    return (
                      <span className="badge-pill badge-gray" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <XCircle size={13} /> Cancelada
                      </span>
                    );
                  }
                  return (
                    <span className="badge-pill badge-yellow" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Clock size={13} /> Borrador
                    </span>
                  );
                },
              },
              {
                accessorKey: 'user_name',
                header: 'Registrado Por',
                cell: ({ row }) => (
                  <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {row.original.user_name || 'Administrador'}
                  </span>
                ),
              },
              {
                id: 'actions',
                header: () => <div style={{ textAlign: 'right' }}>Acciones</div>,
                cell: ({ row }) => {
                  const p = row.original;
                  return (
                    <div style={{ textAlign: 'right' }}>
                      <div className="prod-action-btn-row">
                        <button
                          onClick={() => handleOpenDetail(p)}
                          className="btn-tbl-pres"
                          title="Ver detalle de la compra"
                        >
                          <Eye size={14} />
                          <span>Ver detalle</span>
                        </button>

                        {p.status === 'draft' && (
                          <>
                            <button
                              onClick={() => handleConfirmPurchase(p.id)}
                              className="btn-tbl-act"
                              title="Confirmar compra e ingresar stock"
                            >
                              <Check size={14} />
                              <span>Confirmar</span>
                            </button>
                            <button
                              onClick={() => handleDeleteDraft(p.id)}
                              className="btn-tbl-deact"
                              title="Eliminar borrador"
                            >
                              <Trash2 size={14} />
                              <span>Eliminar</span>
                            </button>
                          </>
                        )}

                        {p.status === 'confirmed' && (
                          <button
                            onClick={() => handleOpenCancelModal(p)}
                            className="btn-tbl-deact"
                            title="Anular compra y revertir stock"
                          >
                            <Ban size={14} />
                            <span>Anular</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                },
              },
            ],
            [selectedPurchase]
          )}
          wrapClassName=""
          tableClassName="products-table-clean"
          isLoading={isLoading}
          emptyMessage="No se encontraron compras registradas."
        />
        <PaginationControls
          pagination={pagination}
          currentCount={purchases.length}
          itemLabel="compras"
          isFetching={isFetching}
          onPageChange={setPage}
        />
      </div>

      {/* Modal Nueva Compra (Rediseño Estructurado) */}
      {isCreateOpen && (
        <div className="modal-backdrop">
          <div className="modal-container max-w-4xl">
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Receipt size={24} className="text-primary" />
                <div>
                  <h2 className="modal-title">Registrar Compra</h2>
                  <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Complete los datos del comprobante y los productos recibidos.
                  </p>
                </div>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="modal-close-btn">&times;</button>
            </div>

            <div className="modal-form">
              {createError && (
                <div className="alert-error">
                  <AlertCircle size={18} />
                  <span>{createError}</span>
                </div>
              )}

              {/* 1. DATOS DE LA COMPRA */}
              <div>
                <div className="form-section-title">
                  <Building2 size={18} />
                  <span>1. DATOS DE LA COMPRA</span>
                </div>

                <div className="form-grid-3">
                  <div className="form-group">
                    <label className="form-label">
                      Proveedor *
                    </label>
                    <select
                      className="form-select"
                      value={headerData.company_id}
                      onChange={(e) => setHeaderData({ ...headerData, company_id: e.target.value })}
                      required
                    >
                      <option value="">Seleccione proveedor...</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.business_name} ({c.ruc})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Fecha de compra *
                    </label>
                    <input
                      type="date"
                      className="form-input"
                      value={headerData.purchase_date}
                      onChange={(e) => setHeaderData({ ...headerData, purchase_date: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Tipo de documento</label>
                    <select
                      className="form-select"
                      value={headerData.document_type}
                      onChange={(e) => setHeaderData({ ...headerData, document_type: e.target.value as any })}
                    >
                      <option value="factura">Factura</option>
                      <option value="boleta">Boleta</option>
                      <option value="ticket">Ticket</option>
                      <option value="otro">Otro</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Serie</label>
                    <input
                      type="text"
                      className="form-input font-mono uppercase"
                      placeholder="F001"
                      value={headerData.series}
                      onChange={(e) => setHeaderData({ ...headerData, series: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Número</label>
                    <input
                      type="text"
                      className="form-input font-mono"
                      placeholder="000123"
                      value={headerData.number}
                      onChange={(e) => setHeaderData({ ...headerData, number: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Notas</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Observaciones adicionales..."
                      value={headerData.notes}
                      onChange={(e) => setHeaderData({ ...headerData, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* 2. AGREGAR PRODUCTOS (ESCANEO) */}
              <div>
                <div className="form-section-title">
                  <ScanLine size={18} />
                  <span>2. AGREGAR PRODUCTOS</span>
                </div>

                <div className="form-scanner-card">
                  <div className="form-scanner-header">
                    <div className="form-scanner-title">
                      <ScanLine size={20} />
                      <span>📷 ESCANEAR PRODUCTO</span>
                    </div>
                    <span style={{ fontSize: '0.82rem', color: '#0369a1' }}>
                      Al escanear varias veces se acumula la cantidad automáticamente
                    </span>
                  </div>

                  <div className="form-scanner-input-row">
                    <input
                      ref={scanInputRef}
                      type="text"
                      className="form-scanner-input"
                      placeholder="Escanee el código de barras del producto o presentación..."
                      value={scanBarcode}
                      onChange={(e) => setScanBarcode(e.target.value)}
                      onKeyDown={handleScanKeyDown}
                    />
                    <button
                      type="button"
                      onClick={() => handleProcessBarcodeScan()}
                      className="btn-scanner-verify"
                      disabled={isScanningBarcode || !scanBarcode.trim()}
                    >
                      {isScanningBarcode ? 'Buscando...' : 'Escanear'}
                    </button>
                  </div>

                  {scanMessage && (
                    <div
                      className={scanMessage.type === 'success' ? 'scanner-status-ok' : 'scanner-status-dup'}
                    >
                      {scanMessage.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                      <span>{scanMessage.text}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. PRODUCTOS COMPRADOS */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div className="form-section-title" style={{ margin: 0, border: 'none' }}>
                    <Package size={18} />
                    <span>3. PRODUCTOS COMPRADOS</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="btn-tbl-pres"
                    style={{ padding: '0.5rem 0.9rem', fontSize: '0.88rem' }}
                  >
                    <Plus size={15} />
                    <span>+ Agregar producto manual</span>
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {lines.map((line, idx) => {
                    const presUnits = line.selectedPresentation?.quantity_in_base_units || 1;
                    const baseQty = (Number(line.quantity) || 0) * presUnits;
                    const lineSubtotal = (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0);
                    const costPerBase = presUnits > 0 ? (Number(line.unit_cost) || 0) / presUnits : 0;

                    return (
                      <div key={idx} className="purchase-item-card">
                        <div className="purchase-item-header">
                          <span className="purchase-item-title">
                            Ítem #{idx + 1}: <strong>{line.selectedProduct?.name}</strong>
                          </span>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(idx)}
                              className="btn-tbl-deact"
                              style={{ padding: '0.3rem 0.6rem', fontSize: '0.82rem' }}
                            >
                              <Trash2 size={13} />
                              <span>Quitar</span>
                            </button>
                          )}
                        </div>

                        <div className="form-grid-3">
                          {/* Producto Selector */}
                          <div className="form-group form-group-full">
                            <label className="form-label">Producto</label>
                            <select
                              className="form-select"
                              value={line.product_id}
                              onChange={(e) => handleProductChange(idx, Number(e.target.value))}
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.internal_code}) — Unidad base: {p.base_unit}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Presentación */}
                          <div className="form-group">
                            <label className="form-label">Forma de venta / Presentación</label>
                            <select
                              className="form-select"
                              value={line.product_presentation_id}
                              onChange={(e) => handlePresentationChange(idx, Number(e.target.value))}
                            >
                              {line.selectedProduct?.presentations?.map((pres) => (
                                <option key={pres.id} value={pres.id}>
                                  {pres.name} (x{pres.quantity_in_base_units} {line.selectedProduct?.base_unit})
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Cantidad */}
                          <div className="form-group">
                            <label className="form-label">Cantidad</label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              className="form-input font-mono"
                              value={line.quantity}
                              onChange={(e) => handleLineChange(idx, 'quantity', e.target.value)}
                            />
                          </div>

                          {/* Costo */}
                          <div className="form-group">
                            <label className="form-label">Costo (S/)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-input font-mono"
                              value={line.unit_cost}
                              onChange={(e) => handleLineChange(idx, 'unit_cost', e.target.value)}
                            />
                          </div>

                          {/* Subtotal Línea */}
                          <div className="form-group">
                            <label className="form-label">Subtotal Línea</label>
                            <div style={{ height: '46px', display: 'flex', alignItems: 'center', fontWeight: 800, color: '#15803d', fontSize: '1.1rem', fontFamily: 'monospace' }}>
                              S/ {lineSubtotal.toFixed(2)}
                            </div>
                          </div>
                        </div>

                        {/* Conversión Amigable a Inventario */}
                        <div className="purchase-conversion-badge">
                          <span>
                            📦 <strong>Ingresa {baseQty} {line.selectedProduct?.base_unit}s al inventario</strong>
                            {' '}({line.quantity} {line.selectedPresentation?.name || 'unidad'} &times; {presUnits} {line.selectedProduct?.base_unit}s)
                          </span>
                          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            Costo por unidad base: S/ {costPerBase.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TOTALES */}
              <div className="purchase-totals-card">
                <div className="purchase-total-row">
                  <span>Subtotal:</span>
                  <span className="purchase-total-amount">S/ {calculateSubtotal().toFixed(2)}</span>
                </div>
                <div className="purchase-total-row">
                  <span>Descuento (S/):</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input font-mono"
                    style={{ width: '120px', height: '38px', textAlign: 'right' }}
                    value={headerData.discount}
                    onChange={(e) => setHeaderData({ ...headerData, discount: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="purchase-total-row grand-total">
                  <span>TOTAL DE COMPRA:</span>
                  <span className="purchase-total-amount grand-total-amount">
                    S/ {calculateTotal().toFixed(2)}
                  </span>
                </div>
              </div>

              {/* ACCIONES */}
              <div className="modal-actions">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="btn-lg-secondary"
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePurchase(false)}
                  className="btn-lg-secondary"
                  disabled={isSaving}
                >
                  Guardar como borrador
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePurchase(true)}
                  className="btn-lg-primary"
                  disabled={isSaving}
                  id="btn-confirm-save-purchase"
                >
                  {isSaving ? 'Confirmando ingreso...' : 'Confirmar compra'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detalle de Compra */}
      {isDetailOpen && selectedPurchase && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '800px' }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Detalle de Compra #{selectedPurchase.id}</h2>
                <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  Registrada el {selectedPurchase.purchase_date} por {selectedPurchase.user_name}
                </p>
              </div>
              <button onClick={() => setIsDetailOpen(false)} className="modal-close-btn">&times;</button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Información Proveedor y Comprobante */}
              <div className="form-grid-3" style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div>
                  <span style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase' }}>Proveedor</span>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedPurchase.company?.business_name}</div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>RUC: {selectedPurchase.company?.ruc}</div>
                </div>

                <div>
                  <span style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase' }}>Comprobante</span>
                  <div style={{ fontWeight: 600, color: '#0f172a', textTransform: 'capitalize' }}>
                    {selectedPurchase.document_type}: {selectedPurchase.series ? `${selectedPurchase.series}-` : ''}{selectedPurchase.number || 'S/N'}
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase' }}>Estado</span>
                  <div>
                    {selectedPurchase.status === 'confirmed' ? (
                      <span className="badge-pill badge-green">Confirmada</span>
                    ) : selectedPurchase.status === 'cancelled' ? (
                      <span className="badge-pill badge-gray">Cancelada</span>
                    ) : (
                      <span className="badge-pill badge-yellow">Borrador</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Items Comprados */}
              <div className="products-card-table">
                <table className="products-table-clean">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Presentación</th>
                      <th>Cantidad</th>
                      <th>Costo</th>
                      <th style={{ textAlign: 'right' }}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPurchase.purchase_items?.map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontWeight: 600, color: '#0f172a' }}>{item.product_name}</td>
                        <td>{item.presentation_name || 'Unidad base'}</td>
                        <td>{item.quantity}</td>
                        <td>S/ {Number(item.unit_cost).toFixed(2)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#15803d' }}>
                          S/ {Number(item.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totales */}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.5rem', background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#64748b' }}>
                    <span>Subtotal:</span>
                    <span>S/ {Number(selectedPurchase.subtotal).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#64748b' }}>
                    <span>Descuento:</span>
                    <span>S/ {Number(selectedPurchase.discount).toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 800, color: '#15803d', borderTop: '1px solid #cbd5e1', paddingTop: '0.5rem' }}>
                    <span>TOTAL:</span>
                    <span>S/ {Number(selectedPurchase.total).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="btn-lg-secondary"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cancelar / Anular Compra */}
      {isCancelModalOpen && cancelPurchaseTarget && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <h2 className="modal-title" style={{ color: '#dc2626' }}>Anular Compra #{cancelPurchaseTarget.id}</h2>
              <button onClick={() => setIsCancelModalOpen(false)} className="modal-close-btn">&times;</button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '0.95rem', color: '#1e293b' }}>
                ¿Estás seguro de anular la compra de <strong>{cancelPurchaseTarget.company?.business_name}</strong> por <strong>S/ {Number(cancelPurchaseTarget.total).toFixed(2)}</strong>?
              </p>
              <div style={{ padding: '0.85rem', background: '#fee2e2', borderRadius: '8px', border: '1px solid #fca5a5', fontSize: '0.88rem', color: '#b91c1c' }}>
                ⚠ Esta acción revertirá automáticamente el stock y los lotes que ingresaron al almacén con esta compra.
              </div>

              <div className="form-group">
                <label className="form-label">Motivo de la anulación (opcional)</label>
                <textarea
                  rows={2}
                  className="form-input"
                  style={{ height: 'auto' }}
                  placeholder="Ej: Error en comprobante, mercadería devuelta al proveedor..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="btn-lg-secondary"
                disabled={isCancelling}
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="btn-lg-primary"
                style={{ background: '#dc2626' }}
                disabled={isCancelling}
              >
                {isCancelling ? 'Anulando...' : 'Confirmar anulación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
