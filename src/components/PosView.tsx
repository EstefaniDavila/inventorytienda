import React, { useState, useEffect, useRef, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { formatStockWithPacks } from '../utils/stockFormat';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import type { Product, ProductPresentation, CashShift, Sale, CreateSalePayload, SalePayment } from '../types';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CheckCircle,
  AlertCircle,
  Clock,
  Printer,
  X,
  CreditCard,
  Smartphone,
  Banknote,
  Receipt,
  RotateCcw,
  Sparkles,
  ArrowRight,
  UserCheck,
  Package,
} from 'lucide-react';

interface CartItem {
  product: Product;
  presentation: ProductPresentation | null;
  quantity: number;
  unit_price: number;
  discount: number;
}

export const PosView: React.FC = () => {
  const queryClient = useQueryClient();

  // Cash Shift State
  const [currentShift, setCurrentShift] = useState<CashShift | null>(null);
  const [loadingShift, setLoadingShift] = useState(true);
  const [showOpenShiftModal, setShowOpenShiftModal] = useState(false);
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
  const [initialAmountInput, setInitialAmountInput] = useState('0.00');
  const [countedCashInput, setCountedCashInput] = useState('');
  const [shiftNotesInput, setShiftNotesInput] = useState('');

  // Catalog State for fast searching (cached via TanStack Query + debounced server backup)
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 250);
  const [isScanning, setIsScanning] = useState(false);

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('Consumidor Final');
  const [customerDoc, setCustomerDoc] = useState('');
  const [documentType, setDocumentType] = useState<'boleta' | 'factura' | 'ticket'>('boleta');
  const [saleDiscount, setSaleDiscount] = useState<number>(0);

  // DNI Lookup State
  const [isQueryingDni, setIsQueryingDni] = useState(false);
  const [dniStatusMessage, setDniStatusMessage] = useState<{ text: string; type: 'error' | 'warning' | 'success' } | null>(null);

  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'yape_plin' | 'card'>('cash');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [digitalRef, setDigitalRef] = useState<string>('');
  const [isProcessingSale, setIsProcessingSale] = useState(false);

  // Ticket / Success Modal State
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // History Modal State
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [selectedHistorySale, setSelectedHistorySale] = useState<Sale | null>(null);

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const { data: catalogRes } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => api.getProducts({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });

  const { data: serverSearchRes } = useQuery({
    queryKey: ['pos-search', debouncedSearchQuery.trim()],
    queryFn: () => api.getProducts({ search: debouncedSearchQuery.trim(), active: true, per_page: 20 }),
    enabled: debouncedSearchQuery.trim().length >= 2,
    staleTime: 30_000,
  });

  const catalog = useMemo(() => {
    const base = catalogRes?.products ?? [];
    const extra = serverSearchRes?.products ?? [];
    if (extra.length === 0) return base;
    const ids = new Set(base.map((p) => p.id));
    const merged = [...base];
    for (const p of extra) {
      if (!ids.has(p.id)) merged.push(p);
    }
    return merged;
  }, [catalogRes?.products, serverSearchRes?.products]);

  const {
    data: salesHistoryRes,
    isLoading: isHistoryLoading,
    isFetching: isHistoryFetching,
    refetch: refetchSalesHistory,
  } = useQuery({
    queryKey: ['sales', { page: historyPage, from: historyDateFilter, to: historyDateFilter }],
    queryFn: () =>
      api.getSales({
        page: historyPage,
        per_page: 10,
        from: historyDateFilter || undefined,
        to: historyDateFilter || undefined,
      }),
    enabled: showHistoryModal,
    placeholderData: keepPreviousData,
  });

  const { items: salesHistory, pagination: salesPagination } = resolvePaginatedData(
    salesHistoryRes?.sales ?? [],
    salesHistoryRes?.pagination,
    historyPage,
    10
  );

  const invalidateSalesAndStock = () => {
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['products-select'] });
    queryClient.invalidateQueries({ queryKey: ['pos-search'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['batches'] });
    queryClient.invalidateQueries({ queryKey: ['movements'] });
    queryClient.invalidateQueries({ queryKey: ['low-stock'] });
    queryClient.invalidateQueries({ queryKey: ['sales'] });
  };

  const loadShift = async () => {
    try {
      setLoadingShift(true);
      const res = await api.getCurrentCashShift();
      if (res.open && res.shift) {
        setCurrentShift(res.shift);
      } else {
        setCurrentShift(null);
      }
    } catch (err: any) {
      console.error('Error cargando turno de caja:', err);
    } finally {
      setLoadingShift(false);
    }
  };

  // Load active shift
  useEffect(() => {
    loadShift();
  }, []);

  // Keep barcode input focused for rapid cashier scanning
  useEffect(() => {
    if (!showPaymentModal && !showOpenShiftModal && !showCloseShiftModal && !completedSale && !showHistoryModal) {
      barcodeInputRef.current?.focus();
    }
  }, [showPaymentModal, showOpenShiftModal, showCloseShiftModal, completedSale, showHistoryModal, cart]);

  // Flash messages helper
  const triggerSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const triggerError = (msg: string) => {
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(null), 5000);
  };

  const getTotalBaseStockUsedInCart = (productId: number): number => {
    return cart
      .filter((i) => i.product.id === productId)
      .reduce((sum, i) => {
        const mult = i.presentation ? Number(i.presentation.quantity_in_base_units) : 1;
        return sum + i.quantity * mult;
      }, 0);
  };

  // Add product to cart (or accumulate if already present)
  const addProductToCart = (product: Product, presentation: ProductPresentation | null = null) => {
    const availableStock = product.current_stock ?? 0;
    const mult = presentation ? Number(presentation.quantity_in_base_units) : 1;
    const currentBaseStockUsed = getTotalBaseStockUsedInCart(product.id);

    if (currentBaseStockUsed + mult > availableStock) {
      triggerError(`Stock insuficiente para "${product.name}". Disponible: ${availableStock}, en carrito: ${currentBaseStockUsed}.`);
      return;
    }

    setCart((prevCart) => {
      const existingIdx = prevCart.findIndex(
        (i) => i.product.id === product.id && (i.presentation?.id ?? null) === (presentation?.id ?? null)
      );

      const price = presentation ? Number(presentation.price) : Number(product.public_price);

      if (existingIdx >= 0) {
        const updated = [...prevCart];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + 1,
        };
        return updated;
      } else {
        return [
          ...prevCart,
          {
            product,
            presentation,
            quantity: 1,
            unit_price: price,
            discount: 0,
          },
        ];
      }
    });

    triggerSuccess(`✓ Agregado: ${product.name} ${presentation ? `(${presentation.name})` : ''}`);
    setSearchQuery('');
  };

  const normalizeSearchText = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const findExactCodeMatch = (rawCode: string, list: Product[]): { product: Product; presentation: ProductPresentation | null } | null => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return null;

    for (const p of list) {
      if ((p.barcodes || []).some((b) => b.active !== false && b.barcode.trim().toLowerCase() === clean)) {
        return { product: p, presentation: null };
      }
      const matchedPres = (p.presentations || []).find(
        (pr) => pr.active !== false && pr.barcode && pr.barcode.trim().toLowerCase() === clean
      );
      if (matchedPres) {
        return { product: p, presentation: matchedPres };
      }
      if (p.internal_code.trim().toLowerCase() === clean) {
        return { product: p, presentation: null };
      }
    }
    return null;
  };

  const filterCatalogMatches = (rawQuery: string, list: Product[]): Product[] => {
    const q = normalizeSearchText(rawQuery);
    if (!q) return [];
    const rawLower = rawQuery.trim().toLowerCase();

    return list
      .filter((p) => {
        const nameNorm = normalizeSearchText(p.name || '');
        const codeNorm = (p.internal_code || '').toLowerCase();
        const catNorm = normalizeSearchText(p.category?.name || '');
        const brandNorm = normalizeSearchText(p.brand?.name || '');
        const hasBarcodeMatch = (p.barcodes || []).some((b) =>
          (b.barcode || '').toLowerCase().includes(rawLower)
        );
        const hasPresBarcodeMatch = (p.presentations || []).some((pr) =>
          (pr.barcode || '').toLowerCase().includes(rawLower)
        );

        return (
          nameNorm.includes(q) ||
          codeNorm.includes(rawLower) ||
          hasBarcodeMatch ||
          hasPresBarcodeMatch ||
          brandNorm.includes(q) ||
          catNorm.includes(q)
        );
      })
      .sort((a, b) => {
        const aExact =
          a.internal_code.toLowerCase() === rawLower ||
          (a.barcodes || []).some((bc) => bc.barcode.toLowerCase() === rawLower);
        const bExact =
          b.internal_code.toLowerCase() === rawLower ||
          (b.barcodes || []).some((bc) => bc.barcode.toLowerCase() === rawLower);
        if (aExact !== bExact) return aExact ? -1 : 1;

        const aStarts = normalizeSearchText(a.name).startsWith(q);
        const bStarts = normalizeSearchText(b.name).startsWith(q);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;

        return a.name.localeCompare(b.name);
      })
      .slice(0, 8);
  };

  // Unified Scanner & Name/Code Search Submit
  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    // 1. Coincidencia exacta local (código de barras de producto, presentación o código interno)
    const localExact = findExactCodeMatch(query, catalog);
    if (localExact) {
      const extraPres = (localExact.product.presentations || []).filter(
        (pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1
      );
      if (localExact.presentation || extraPres.length === 0) {
        addProductToCart(localExact.product, localExact.presentation);
      } else {
        triggerSuccess(`Encontrado: ${localExact.product.name}. Elige abajo la presentación.`);
      }
      return;
    }

    // 2. Coincidencia por nombre o texto en el catálogo cargado
    const localTextMatches = filterCatalogMatches(query, catalog);
    if (localTextMatches.length === 1) {
      const onlyMatch = localTextMatches[0];
      const extraPres = (onlyMatch.presentations || []).filter(
        (pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1
      );
      if (extraPres.length === 0) {
        addProductToCart(onlyMatch, null);
      } else {
        triggerSuccess(`Producto encontrado: ${onlyMatch.name}. Selecciona cómo lo vendes abajo.`);
      }
      return;
    }
    if (localTextMatches.length > 1) {
      triggerSuccess(`Se encontraron ${localTextMatches.length} productos. Haz clic en el que buscas abajo.`);
      return;
    }

    // 3. Si no está en memoria local (ej. recién creado), buscar en el servidor
    setIsScanning(true);
    try {
      try {
        const result = await api.lookupBarcode(query);
        if (result && result.product) {
          addProductToCart(result.product, result.matched_presentation || null);
          queryClient.invalidateQueries({ queryKey: ['products-select'] });
          return;
        }
      } catch {
        // No era código exacto; probar búsqueda general por nombre/código
      }

      const searchRes = await api.getProducts({ search: query, active: true, per_page: 20 });
      const found = searchRes.products || [];
      if (found.length > 0) {
        queryClient.setQueryData(['pos-search', query], searchRes);

        if (found.length === 1) {
          const extraPres = (found[0].presentations || []).filter(
            (pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1
          );
          if (extraPres.length === 0) {
            addProductToCart(found[0], null);
          } else {
            triggerSuccess(`Producto encontrado: ${found[0].name}. Selecciona cómo lo vendes abajo.`);
          }
        } else {
          triggerSuccess(`Se encontraron ${found.length} productos. Elige uno de la lista.`);
        }
      } else {
        triggerError(`No se encontró ningún producto llamado o con código "${query}".`);
      }
    } catch (err: any) {
      triggerError(`Error al buscar producto: ${err.message || 'Intente nuevamente'}`);
    } finally {
      setIsScanning(false);
    }
  };

  // Update item quantity
  const updateQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) {
      removeFromCart(index);
      return;
    }

    const item = cart[index];
    const mult = item.presentation ? Number(item.presentation.quantity_in_base_units) : 1;
    const availableStock = item.product.current_stock ?? 0;

    // Calculate other items using same product
    const otherBaseUsed = cart
      .filter((_, idx) => idx !== index && cart[idx].product.id === item.product.id)
      .reduce((sum, i) => sum + i.quantity * (i.presentation ? Number(i.presentation.quantity_in_base_units) : 1), 0);

    const neededBase = otherBaseUsed + newQty * mult;
    if (neededBase > availableStock) {
      triggerError(`Stock insuficiente para "${item.product.name}". Disponible: ${availableStock}.`);
      return;
    }

    setCart((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], quantity: newQty };
      return updated;
    });
  };

  // Remove item
  const removeFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Switch between base unit and pack presentations right in the cart
  const changeCartPresentation = (index: number, presentationId: string) => {
    const item = cart[index];
    const prod = item.product;
    const chosenPres = presentationId
      ? prod.presentations?.find((pr) => String(pr.id) === presentationId) || null
      : null;

    const newMult = chosenPres ? Number(chosenPres.quantity_in_base_units) : 1;
    const availableStock = prod.current_stock ?? 0;
    const otherBaseUsed = cart
      .filter((_, idx) => idx !== index && cart[idx].product.id === prod.id)
      .reduce((sum, i) => sum + i.quantity * (i.presentation ? Number(i.presentation.quantity_in_base_units) : 1), 0);

    if (otherBaseUsed + item.quantity * newMult > availableStock) {
      triggerError(
        `No alcanza stock para vender "${prod.name}" por ${chosenPres?.name || prod.base_unit} (necesita ${item.quantity * newMult} ${prod.base_unit}s y solo hay ${availableStock} registradas). Revisa su stock en Productos → Editar.`
      );
      return;
    }

    const newPrice = chosenPres ? Number(chosenPres.price) : Number(prod.public_price);
    setCart((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        presentation: chosenPres,
        unit_price: newPrice,
      };
      return updated;
    });
  };

  // Calculations
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  }, [cart]);

  const total = useMemo(() => {
    return Math.max(0, subtotal - (saleDiscount || 0));
  }, [subtotal, saleDiscount]);

  // Filtered products for instant search (name, internal code, barcodes, brand, category)
  const searchResults = useMemo(() => {
    return filterCatalogMatches(searchQuery, catalog);
  }, [catalog, searchQuery]);

  // Open Checkout Modal
  const handleOpenPayment = () => {
    if (cart.length === 0) {
      triggerError('El carrito está vacío. Agregue productos antes de cobrar.');
      return;
    }
    if (!currentShift) {
      setShowOpenShiftModal(true);
      triggerError('Debe abrir la caja antes de registrar ventas.');
      return;
    }

    setCashTendered(total.toFixed(2));
    setDigitalRef('');
    setShowPaymentModal(true);
  };

  // Calculate Cash Change
  const cashGiven = parseFloat(cashTendered) || 0;
  const cashChange = Math.max(0, cashGiven - total);

  // Submit Sale
  const handleConfirmSale = async () => {
    if (isProcessingSale) return;

    let paymentsPayload: SalePayment[] = [];

    if (paymentMethod === 'cash') {
      if (cashGiven < total) {
        triggerError(`El monto entregado (S/ ${cashGiven.toFixed(2)}) es menor al total a pagar (S/ ${total.toFixed(2)}).`);
        return;
      }
      paymentsPayload = [
        {
          payment_method: 'cash',
          amount: total,
          amount_tendered: cashGiven,
          change_amount: cashChange,
        },
      ];
    } else if (paymentMethod === 'yape_plin') {
      paymentsPayload = [
        {
          payment_method: 'yape_plin',
          amount: total,
          reference: digitalRef.trim() || undefined,
        },
      ];
    } else if (paymentMethod === 'card') {
      paymentsPayload = [
        {
          payment_method: 'card',
          amount: total,
          reference: digitalRef.trim() || undefined,
        },
      ];
    }

    const payload: CreateSalePayload = {
      customer_name: customerName.trim() || 'Consumidor Final',
      customer_document: customerDoc.trim() || undefined,
      document_type: documentType,
      discount: saleDiscount,
      items: cart.map((i) => ({
        product_id: i.product.id,
        product_presentation_id: i.presentation?.id || null,
        quantity: i.quantity,
        unit_price: i.unit_price,
        discount: i.discount,
      })),
      payments: paymentsPayload as any,
    };

    try {
      setIsProcessingSale(true);
      const res = await api.createSale(payload);
      setCompletedSale(res.sale);
      setShowPaymentModal(false);
      setCart([]);
      setSaleDiscount(0);
      setCustomerName('Consumidor Final');
      setCustomerDoc('');
      setDniStatusMessage(null);
      triggerSuccess('✓ ¡Venta completada con éxito!');
      loadShift();
      invalidateSalesAndStock();
    } catch (err: any) {
      triggerError(`Error al procesar la venta: ${err.message || 'Error desconocido'}`);
    } finally {
      setIsProcessingSale(false);
    }
  };

  // DNI Lookup Handler
  const handleLookupDni = async () => {
    const trimmed = customerDoc.trim();
    if (trimmed.length !== 8 || !/^\d{8}$/.test(trimmed)) {
      setDniStatusMessage({ text: 'El DNI debe tener 8 dígitos.', type: 'error' });
      return;
    }

    setIsQueryingDni(true);
    setDniStatusMessage(null);

    try {
      const res = await api.lookupDni(trimmed);
      if (res.success && res.data) {
        setCustomerName(res.data.nombre_completo);
        setCustomerDoc(res.data.dni);
        setDniStatusMessage({ text: `✓ ${res.data.nombre_completo}`, type: 'success' });
      } else {
        setDniStatusMessage({
          text: res.message || '❌ No se encontró información para este DNI.',
          type: 'error',
        });
      }
    } catch (err: any) {
      if (err.status === 404 || err.message?.includes('No se encontró')) {
        setDniStatusMessage({ text: '❌ No se encontró información para este DNI.', type: 'error' });
      } else if (err.status === 400 || err.message?.includes('8 dígitos')) {
        setDniStatusMessage({ text: 'El DNI debe tener 8 dígitos.', type: 'error' });
      } else {
        setDniStatusMessage({
          text: '⚠️ No se pudo consultar el DNI en este momento. Puedes ingresar el nombre manualmente.',
          type: 'warning',
        });
      }
    } finally {
      setIsQueryingDni(false);
    }
  };

  // Open Shift
  const handleConfirmOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const initialAmt = parseFloat(initialAmountInput) || 0;
    try {
      const res = await api.openCashShift({ initial_amount: initialAmt, notes: shiftNotesInput });
      setCurrentShift(res.shift);
      setShowOpenShiftModal(false);
      setInitialAmountInput('0.00');
      setShiftNotesInput('');
      triggerSuccess('✓ Caja abierta correctamente.');
    } catch (err: any) {
      triggerError(`No se pudo abrir la caja: ${err.message}`);
    }
  };

  // Close Shift
  const handleConfirmCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const counted = parseFloat(countedCashInput) || 0;
    try {
      await api.closeCashShift({ counted_cash_amount: counted, notes: shiftNotesInput });
      setCurrentShift(null);
      setShowCloseShiftModal(false);
      setCountedCashInput('');
      setShiftNotesInput('');
      triggerSuccess('✓ Caja cerrada correctamente.');
    } catch (err: any) {
      triggerError(`No se pudo cerrar la caja: ${err.message}`);
    }
  };

  // Cancel Sale
  const handleCancelSale = async (saleId: number) => {
    if (!window.confirm('¿Está seguro de anular esta venta? El inventario será revertido automáticamente.')) return;
    try {
      await api.cancelSale(saleId, 'Anulación solicitada desde caja');
      triggerSuccess('✓ Venta anulada y stock revertido correctamente.');
      invalidateSalesAndStock();
      loadShift();
      setSelectedHistorySale(null);
    } catch (err: any) {
      triggerError(`Error al anular venta: ${err.message}`);
    }
  };

  // Quick cash buttons
  const setQuickCash = (amt: number) => {
    setCashTendered(amt.toFixed(2));
  };

  return (
    <div className="pos-container">
      {/* Alert Notifications */}
      {successMessage && (
        <div className="alert-success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '0.85rem 1.25rem', borderRadius: '10px', fontWeight: 600 }}>
          <CheckCircle size={20} color="#10b981" />
          <span>{successMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.85rem 1.25rem', borderRadius: '10px', fontWeight: 600 }}>
          <AlertCircle size={20} color="#dc2626" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Top POS Header & Shift Status Bar */}
      <div className="pos-header-card">
        <div className="pos-header-info">
          <div className="pos-header-icon">
            <ShoppingCart size={28} />
          </div>
          <div className="pos-header-text">
            <h1>🧾 CAJA / PUNTO DE VENTA</h1>
            <p>Casa de Productos Naturales Dayan — Atención y Ventas</p>
          </div>
        </div>

        {/* Shift Badge and Action Buttons */}
        <div className="pos-header-actions">
          {loadingShift ? (
            <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Verificando turno de caja...</span>
          ) : currentShift ? (
            <div className="pos-shift-badge open">
              <span className="pos-dot-pulse"></span>
              <span>Caja abierta — Fondo inicial: S/ {Number(currentShift.initial_amount).toFixed(2)}</span>
            </div>
          ) : (
            <div className="pos-shift-badge closed">
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#d97706', display: 'inline-block' }}></span>
              <span>Caja cerrada</span>
            </div>
          )}

          {currentShift ? (
            <button
              onClick={() => setShowCloseShiftModal(true)}
              className="btn-secondary"
              style={{ height: '42px', padding: '0 1rem' }}
            >
              <Clock size={16} />
              <span>Cerrar turno</span>
            </button>
          ) : (
            <button
              onClick={() => setShowOpenShiftModal(true)}
              className="btn-primary"
              style={{ height: '42px', padding: '0 1.2rem', background: '#16a34a' }}
            >
              <Plus size={16} />
              <span>+ Abrir caja</span>
            </button>
          )}

          <button
            onClick={() => {
              setHistoryPage(1);
              setShowHistoryModal(true);
              refetchSalesHistory();
            }}
            className="btn-secondary"
            style={{ height: '42px', padding: '0 1rem' }}
          >
            <Receipt size={16} />
            <span>Historial de ventas</span>
          </button>
        </div>
      </div>

      {/* Main 2-Panel POS Workspace */}
      <div className="pos-layout">
        {/* Left Column: Fast Scanner & Shopping Cart */}
        <div className="pos-main-col">
          {/* Unified Scanner & Name/Code Search Bar */}
          <div className="pos-scan-card">
            <div className="pos-scan-label">
              <Search size={16} color="#2563eb" />
              <span>AGREGAR PRODUCTO</span>
            </div>
            <p style={{ fontSize: '0.86rem', color: '#475569', marginBottom: '0.75rem' }}>
              Escanee el código de barras o escriba el nombre / código del producto en este mismo cuadro:
            </p>

            <div style={{ position: 'relative' }}>
              <form onSubmit={handleBarcodeSubmit} className="pos-scan-group">
                <div className="pos-scan-input-wrapper">
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    placeholder="Escanee código de barras o escriba el nombre (ej: Tocolecic)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pos-scan-input"
                    style={{ paddingRight: searchQuery ? '2.5rem' : '1rem' }}
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        barcodeInputRef.current?.focus();
                      }}
                      title="Limpiar búsqueda"
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: '#64748b',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isScanning || !searchQuery.trim()}
                  className="pos-btn-scan"
                >
                  {isScanning ? <RotateCcw size={18} className="animate-spin" /> : <Search size={18} />}
                  <span>Buscar / Agregar</span>
                </button>
              </form>

              {/* Instant Search Results Dropdown */}
              {searchResults.length > 0 && (
                <div className="pos-dropdown-results">
                  {searchResults.map((prod) => {
                    const extraPres = (prod.presentations || []).filter(
                      (pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1
                    );
                    const stockSummary = formatStockWithPacks(prod.current_stock ?? 0, prod.base_unit, prod.presentations);
                    const primaryBarcode = (prod.barcodes || []).find((b) => b.active !== false)?.barcode;

                    return (
                      <div
                        key={prod.id}
                        className="pos-dropdown-item"
                        style={{ flexWrap: 'wrap', gap: '0.65rem' }}
                        onClick={() => addProductToCart(prod)}
                      >
                        <div style={{ flex: 1, minWidth: '200px', paddingRight: '0.75rem' }}>
                          <div className="pos-dropdown-name">{prod.name}</div>
                          <div className="pos-dropdown-sub" style={{ flexWrap: 'wrap' }}>
                            <span>Cód: {prod.internal_code}</span>
                            {primaryBarcode && (
                              <>
                                <span>•</span>
                                <span>Barras: {primaryBarcode}</span>
                              </>
                            )}
                            <span>•</span>
                            <span style={{ color: (prod.current_stock ?? 0) <= 0 ? '#dc2626' : '#16a34a', fontWeight: 700 }}>
                              Stock: {stockSummary.primary} {stockSummary.detail || ''}
                            </span>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addProductToCart(prod, null);
                            }}
                            className="btn-primary"
                            style={{ padding: '0.45rem 0.85rem', fontSize: '0.86rem' }}
                          >
                            + {prod.base_unit} (S/ {Number(prod.public_price).toFixed(2)})
                          </button>
                          {extraPres.map((pr) => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addProductToCart(prod, pr);
                              }}
                              className="btn-secondary"
                              style={{ padding: '0.45rem 0.85rem', fontSize: '0.86rem' }}
                            >
                              + {pr.name} (S/ {Number(pr.price).toFixed(2)})
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Cart Items List */}
          <div className="pos-cart-card">
            <div className="pos-cart-header">
              <div className="pos-cart-title">
                <ShoppingCart size={18} color="#2563eb" />
                <span>CARRITO ({cart.reduce((s, i) => s + i.quantity, 0)} productos)</span>
              </div>
              {cart.length > 0 && (
                <button
                  onClick={() => setCart([])}
                  className="pos-btn-clear-cart"
                  title="Vaciar carrito de compras"
                >
                  <Trash2 size={14} />
                  <span>Vaciar carrito</span>
                </button>
              )}
            </div>

            {errorMessage && (
              <div
                className="alert-error"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  fontWeight: 600,
                  margin: '0.75rem 1rem 0',
                  fontSize: '0.9rem',
                }}
              >
                <AlertCircle size={18} color="#dc2626" style={{ flexShrink: 0 }} />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pos-cart-list">
              {cart.length === 0 ? (
                <div className="pos-cart-empty">
                  <div className="pos-empty-icon">
                    <ShoppingCart size={36} />
                  </div>
                  <h3>🛒 Carrito vacío</h3>
                  <p>Escanea un producto con el lector de barras o búscalo por nombre arriba para comenzar la venta.</p>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <div
                    key={`${item.product.id}-${item.presentation?.id ?? 'unit'}`}
                    className="pos-cart-item"
                  >
                    {/* Thumbnail Image */}
                    <div className="pos-item-img">
                      {item.product.image_url ? (
                        <img src={item.product.image_url} alt={item.product.name} />
                      ) : (
                        <Package size={24} color="#94a3b8" />
                      )}
                    </div>

                    {/* Product Name & Presentation */}
                    <div className="pos-item-details">
                      <div className="pos-item-title">{item.product.name}</div>
                      <div className="pos-item-meta" style={{ flexWrap: 'wrap', gap: '0.45rem' }}>
                        {(item.product.presentations || []).filter((pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1).length > 0 ? (
                          <select
                            className="form-select"
                            style={{ width: 'auto', minHeight: '32px', padding: '0.2rem 1.85rem 0.2rem 0.55rem', fontSize: '0.84rem' }}
                            value={item.presentation?.id ? String(item.presentation.id) : ''}
                            onChange={(e) => changeCartPresentation(idx, e.target.value)}
                          >
                            <option value="">
                              {item.product.base_unit} (S/ {Number(item.product.public_price).toFixed(2)})
                            </option>
                            {(item.product.presentations || [])
                              .filter((pr) => pr.active && pr.can_be_sold && Number(pr.quantity_in_base_units) > 1)
                              .map((pr) => {
                                const needed = item.quantity * Number(pr.quantity_in_base_units);
                                const avail = item.product.current_stock ?? 0;
                                const lacksStock = needed > avail;
                                return (
                                  <option key={pr.id} value={String(pr.id)}>
                                    {pr.name} (x{pr.quantity_in_base_units}) — S/ {Number(pr.price).toFixed(2)}
                                    {lacksStock ? ` (Falta stock: hay ${avail} ${item.product.base_unit}s)` : ''}
                                  </option>
                                );
                              })}
                          </select>
                        ) : (
                          <span className="pos-presentation-pill">
                            {item.presentation?.name || item.product.base_unit || 'Unidad'}
                          </span>
                        )}
                        <span>S/ {item.unit_price.toFixed(2)} c/u</span>
                      </div>
                    </div>

                    {/* Quantity Controls [-] [qty] [+] */}
                    <div className="pos-qty-controls">
                      <button
                        type="button"
                        onClick={() => updateQuantity(idx, item.quantity - 1)}
                        className="pos-qty-btn"
                        title="Disminuir cantidad"
                      >
                        <Minus size={16} />
                      </button>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateQuantity(idx, parseFloat(e.target.value) || 0)}
                        className="pos-qty-input"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuantity(idx, item.quantity + 1)}
                        className="pos-qty-btn"
                        title="Aumentar cantidad"
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    {/* Line Total */}
                    <div className="pos-item-subtotal">
                      S/ {(item.quantity * item.unit_price).toFixed(2)}
                    </div>

                    {/* Delete Item */}
                    <button
                      type="button"
                      onClick={() => removeFromCart(idx)}
                      className="pos-item-delete"
                      title="Eliminar producto"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Customer Info, Summary & Giant Cobrar Button */}
        <div className="pos-side-col">
          {/* Customer & Document Information */}
          <div className="pos-customer-card">
            <div className="pos-card-header">
              <span className="pos-customer-header-icon">
                <UserCheck size={16} />
              </span>
              <span>DATOS DEL CLIENTE</span>
            </div>

            <div className="pos-customer-row">
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Tipo de Cliente</label>
                <select
                  value={customerName === 'Consumidor Final' && !customerDoc ? 'final' : 'custom'}
                  onChange={(e) => {
                    if (e.target.value === 'final') {
                      setCustomerName('Consumidor Final');
                      setCustomerDoc('');
                      setDniStatusMessage(null);
                    } else {
                      if (customerName === 'Consumidor Final') setCustomerName('');
                    }
                  }}
                  className="form-select"
                >
                  <option value="final">Consumidor Final</option>
                  <option value="custom">Cliente con DNI / Personalizado</option>
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Comprobante</label>
                <select
                  value={documentType}
                  onChange={(e: any) => setDocumentType(e.target.value)}
                  className="form-select"
                >
                  <option value="boleta">Boleta B001</option>
                  <option value="factura">Factura F001</option>
                  <option value="ticket">Ticket T001</option>
                </select>
              </div>
            </div>

            {/* DNI with Consultar Button */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>DNI (8 dígitos)</span>
                {customerDoc && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: customerDoc.length === 8 ? '#16a34a' : '#64748b' }}>
                    {customerDoc.length}/8 dígitos
                  </span>
                )}
              </label>
              <div className="pos-dni-row">
                <input
                  type="text"
                  value={customerDoc}
                  maxLength={8}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 8);
                    setCustomerDoc(val);
                    if (dniStatusMessage) setDniStatusMessage(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupDni();
                    }
                  }}
                  placeholder="Ej: 46027897"
                  className="form-input pos-dni-input"
                />
                <button
                  type="button"
                  onClick={handleLookupDni}
                  disabled={isQueryingDni}
                  className="btn pos-dni-btn"
                  title="Consultar DNI en Reniec"
                >
                  <Search size={16} />
                  {isQueryingDni ? 'Consultando...' : 'Consultar'}
                </button>
              </div>

              {/* Status or error feedback */}
              {isQueryingDni && (
                <div style={{ marginTop: '0.45rem', fontSize: '0.85rem', color: '#2563eb', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ width: '12px', height: '12px', border: '2px solid #93c5fd', borderTopColor: '#2563eb', borderRadius: '50%', display: 'inline-block', animation: 'spin 1s linear infinite' }} />
                  Consultando DNI...
                </div>
              )}

              {dniStatusMessage && !isQueryingDni && (
                <div
                  style={{
                    marginTop: '0.45rem',
                    fontSize: '0.84rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    fontWeight: 500,
                    lineHeight: 1.4,
                    backgroundColor:
                      dniStatusMessage.type === 'error'
                        ? '#fee2e2'
                        : dniStatusMessage.type === 'warning'
                        ? '#fef3c7'
                        : '#dcfce7',
                    color:
                      dniStatusMessage.type === 'error'
                        ? '#991b1b'
                        : dniStatusMessage.type === 'warning'
                        ? '#92400e'
                        : '#166534',
                    border: `1px solid ${
                      dniStatusMessage.type === 'error'
                        ? '#fca5a5'
                        : dniStatusMessage.type === 'warning'
                        ? '#fde68a'
                        : '#86efac'
                    }`,
                  }}
                >
                  {dniStatusMessage.text}
                </div>
              )}
            </div>

            {/* Nombre completo */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Nombre completo</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Consumidor Final / Nombre del cliente"
                className="form-input pos-customer-name-input"
              />
            </div>
          </div>

          {/* Totals & Discount Card */}
          <div className="pos-summary-card">
            <div className="pos-card-header">
              <Receipt size={16} color="#2563eb" />
              <span>RESUMEN DE LA VENTA</span>
            </div>

            <div className="pos-summary-row">
              <span>Subtotal</span>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>S/ {subtotal.toFixed(2)}</span>
            </div>

            <div className="pos-summary-row">
              <span>Descuento (S/)</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={saleDiscount || ''}
                onChange={(e) => setSaleDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                placeholder="0.00"
                style={{ width: '90px', height: '34px', textAlign: 'right', padding: '0 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 700 }}
              />
            </div>

            <div className="pos-summary-row total-row">
              <span className="total-label">TOTAL A COBRAR</span>
              <span className="total-val">S/ {total.toFixed(2)}</span>
            </div>

            {/* Giant COBRAR Button */}
            <button
              type="button"
              onClick={handleOpenPayment}
              disabled={cart.length === 0}
              className="pos-btn-cobrar"
            >
              <Banknote size={28} />
              <span>💵 COBRAR S/ {total.toFixed(2)}</span>
              <ArrowRight size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: PANTALLA DE PAGO                                 */}
      {/* ========================================================= */}
      {showPaymentModal && (
        <div className="modal-backdrop">
          <div className="modal-container pos-payment-modal">
            {/* Modal Header */}
            <div className="modal-header" style={{ background: '#2563eb', color: '#ffffff', borderRadius: '16px 16px 0 0' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>COBRAR VENTA</h2>
                <p style={{ fontSize: '0.82rem', color: '#bfdbfe', margin: '0.2rem 0 0 0' }}>
                  {documentType.toUpperCase()} — {customerName}
                </p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="modal-close-btn"
                style={{ color: '#ffffff' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '1.5rem' }}>
              {/* Prominent Total Header */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', textAlign: 'center', marginBottom: '1.25rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  TOTAL A COBRAR
                </span>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#0f172a', marginTop: '0.25rem', fontFamily: 'monospace' }}>
                  S/ {total.toFixed(2)}
                </div>
              </div>

              {/* Payment Methods Selector Tabs */}
              <div>
                <label className="form-label" style={{ marginBottom: '0.5rem' }}>
                  FORMA DE PAGO
                </label>
                <div className="pos-payment-methods">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`pos-method-btn ${paymentMethod === 'cash' ? 'active' : ''}`}
                  >
                    <Banknote size={24} color="#16a34a" />
                    <span>💵 EFECTIVO</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('yape_plin')}
                    className={`pos-method-btn ${paymentMethod === 'yape_plin' ? 'active' : ''}`}
                  >
                    <Smartphone size={24} color="#9333ea" />
                    <span>📱 YAPE / PLIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`pos-method-btn ${paymentMethod === 'card' ? 'active' : ''}`}
                  >
                    <CreditCard size={24} color="#2563eb" />
                    <span>💳 TARJETA</span>
                  </button>
                </div>
              </div>

              {/* Dynamic Payment Body */}
              {paymentMethod === 'cash' && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.25rem' }}>
                  <div className="form-group">
                    <label className="form-label">Cliente entrega (S/)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="form-input"
                      style={{ height: '48px', fontSize: '1.25rem', fontWeight: 800 }}
                      placeholder="0.00"
                    />
                  </div>

                  {/* Quick Cash Buttons */}
                  <div className="pos-quick-cash-row">
                    <button
                      type="button"
                      onClick={() => setQuickCash(total)}
                      className="pos-quick-cash-btn"
                    >
                      Exacto S/ {total.toFixed(2)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickCash(Math.ceil(total / 10) * 10)}
                      className="pos-quick-cash-btn"
                    >
                      S/ {Math.ceil(total / 10) * 10}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickCash(50)}
                      className="pos-quick-cash-btn"
                    >
                      S/ 50.00
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickCash(100)}
                      className="pos-quick-cash-btn"
                    >
                      S/ 100.00
                    </button>
                  </div>

                  {/* Change calculation display */}
                  <div className="pos-change-box">
                    <span className="change-label">Vuelto a entregar:</span>
                    <span className="change-val">S/ {cashChange.toFixed(2)}</span>
                  </div>
                </div>
              )}

              {paymentMethod === 'yape_plin' && (
                <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: '12px', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', fontWeight: 700, color: '#6b21a8' }}>
                    <span>Monto recibido por Yape / Plin:</span>
                    <span style={{ fontSize: '1.25rem' }}>S/ {total.toFixed(2)}</span>
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ color: '#6b21a8' }}>Número de operación / Referencia (opcional)</label>
                    <input
                      type="text"
                      value={digitalRef}
                      onChange={(e) => setDigitalRef(e.target.value)}
                      placeholder="Ej: OP-987654"
                      className="form-input"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'card' && (
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', fontWeight: 700, color: '#1e40af' }}>
                    <span>Monto cobrado por Tarjeta:</span>
                    <span style={{ fontSize: '1.25rem' }}>S/ {total.toFixed(2)}</span>
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ color: '#1e40af' }}>Número de operación POS (opcional)</label>
                    <input
                      type="text"
                      value={digitalRef}
                      onChange={(e) => setDigitalRef(e.target.value)}
                      placeholder="Ej: 001234"
                      className="form-input"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="modal-actions" style={{ padding: '1.25rem 1.5rem', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="btn-secondary"
                style={{ height: '48px', padding: '0 1.5rem' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSale}
                disabled={isProcessingSale}
                className="btn-primary"
                style={{ height: '48px', padding: '0 2rem', background: '#16a34a', fontSize: '1.05rem', fontWeight: 800 }}
              >
                {isProcessingSale ? (
                  <>
                    <RotateCcw size={18} className="animate-spin" />
                    <span>Procesando venta...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} />
                    <span>CONFIRMAR PAGO</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: TICKET DE VENTA EXITOSA / RESUMEN                */}
      {/* ========================================================= */}
      {completedSale && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '440px' }}>
            <div className="modal-header" style={{ background: '#16a34a', color: '#ffffff', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '1.25rem' }}>
              <Sparkles size={32} />
              <h2 style={{ fontSize: '1.3rem', fontWeight: 900, marginTop: '0.25rem' }}>✓ VENTA REALIZADA</h2>
              <p style={{ fontSize: '0.85rem', color: '#dcfce7', margin: 0 }}>
                {completedSale.sale_number}
              </p>
            </div>

            {/* Printable Ticket Preview */}
            <div style={{ padding: '1.25rem', maxHeight: '400px', overflowY: 'auto' }}>
              <div className="pos-ticket-paper">
                <div style={{ textAlign: 'center', marginBottom: '0.5rem' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>CASA DE PRODUCTOS NATURALES DAYAN</div>
                  <div>RUC: 20601234567</div>
                  <div>Comprobante: {completedSale.sale_number}</div>
                  <div>Fecha: {new Date(completedSale.created_at).toLocaleString()}</div>
                  <div>Cliente: {completedSale.customer_name}</div>
                </div>

                <div className="pos-ticket-divider"></div>

                <div>
                  {completedSale.items.map((i) => (
                    <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{i.product_name}</div>
                        <div style={{ color: '#64748b' }}>
                          {i.quantity} × S/ {i.unit_price.toFixed(2)}
                        </div>
                      </div>
                      <div style={{ fontWeight: 800 }}>S/ {i.total.toFixed(2)}</div>
                    </div>
                  ))}
                </div>

                <div className="pos-ticket-divider"></div>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>S/ {completedSale.subtotal.toFixed(2)}</span>
                </div>
                {completedSale.discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                    <span>Descuento:</span>
                    <span>-S/ {completedSale.discount.toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.05rem', marginTop: '0.35rem', paddingTop: '0.35rem', borderTop: '1px solid #cbd5e1' }}>
                  <span>TOTAL:</span>
                  <span>S/ {completedSale.total.toFixed(2)}</span>
                </div>

                {completedSale.payments.map((p) => (
                  <div key={p.id} style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed #e2e8f0', color: '#475569' }}>
                    <div>Pago: {p.payment_method.toUpperCase()}</div>
                    {p.amount_tendered && <div>Recibido: S/ {p.amount_tendered.toFixed(2)}</div>}
                    {p.change_amount !== null && p.change_amount !== undefined && (
                      <div style={{ fontWeight: 700, color: '#16a34a' }}>
                        Vuelto: S/ {p.change_amount.toFixed(2)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="modal-actions" style={{ padding: '1rem 1.25rem', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary"
                style={{ height: '42px', padding: '0 1rem' }}
              >
                <Printer size={16} />
                <span>🖨 Imprimir</span>
              </button>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="btn-primary"
                style={{ height: '42px', padding: '0 1.5rem', background: '#2563eb' }}
              >
                <Plus size={16} />
                <span>+ Nueva venta</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: APERTURA DE CAJA                                 */}
      {/* ========================================================= */}
      {showOpenShiftModal && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Apertura de Turno de Caja</h2>
              <button onClick={() => setShowOpenShiftModal(false)} className="modal-close-btn">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmOpenShift} style={{ padding: '1.5rem' }}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Monto inicial en efectivo (S/)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={initialAmountInput}
                  onChange={(e) => setInitialAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="form-input"
                  style={{ height: '48px', fontSize: '1.25rem', fontWeight: 800 }}
                  required
                />
                <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.25rem' }}>
                  Efectivo base para dar vuelto al inicio del turno.
                </p>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Observaciones (opcional)</label>
                <textarea
                  value={shiftNotesInput}
                  onChange={(e) => setShiftNotesInput(e.target.value)}
                  rows={2}
                  className="form-input"
                  style={{ height: 'auto', padding: '0.5rem' }}
                  placeholder="Ej: Turno mañana"
                />
              </div>

              <div className="modal-actions" style={{ padding: 0 }}>
                <button
                  type="button"
                  onClick={() => setShowOpenShiftModal(false)}
                  className="btn-secondary"
                  style={{ height: '42px', padding: '0 1rem' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ height: '42px', padding: '0 1.5rem', background: '#16a34a' }}
                >
                  Abrir Caja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: CIERRE DE CAJA                                   */}
      {/* ========================================================= */}
      {showCloseShiftModal && currentShift && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Cierre de Turno de Caja</h2>
              <button onClick={() => setShowCloseShiftModal(false)} className="modal-close-btn">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmCloseShift} style={{ padding: '1.5rem' }}>
              {/* Stats Breakdown */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Fondo inicial:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>S/ {Number(currentShift.initial_amount).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Ventas en efectivo:</span>
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>+ S/ {Number(currentShift.cash_sales_total).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Ventas Yape / Plin:</span>
                  <span style={{ fontWeight: 700, color: '#9333ea' }}>S/ {Number(currentShift.yape_plin_sales_total).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Ventas Tarjeta:</span>
                  <span style={{ fontWeight: 700, color: '#2563eb' }}>S/ {Number(currentShift.card_sales_total).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.5rem', borderTop: '1px solid #cbd5e1', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                  <span>Efectivo esperado:</span>
                  <span style={{ color: '#2563eb' }}>
                    S/ {Number(currentShift.expected_cash_amount).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Efectivo contado en gaveta (S/)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                  placeholder="0.00"
                  className="form-input"
                  style={{ height: '48px', fontSize: '1.25rem', fontWeight: 800 }}
                  required
                />
                {countedCashInput && (
                  <p
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      marginTop: '0.35rem',
                      color: parseFloat(countedCashInput) - Number(currentShift.expected_cash_amount) < 0 ? '#dc2626' : '#16a34a',
                    }}
                  >
                    Diferencia: S/{' '}
                    {(parseFloat(countedCashInput) - Number(currentShift.expected_cash_amount)).toFixed(2)}
                  </p>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Observaciones de cierre (opcional)</label>
                <textarea
                  value={shiftNotesInput}
                  onChange={(e) => setShiftNotesInput(e.target.value)}
                  rows={2}
                  className="form-input"
                  style={{ height: 'auto', padding: '0.5rem' }}
                  placeholder="Observaciones de cierre..."
                />
              </div>

              <div className="modal-actions" style={{ padding: 0 }}>
                <button
                  type="button"
                  onClick={() => setShowCloseShiftModal(false)}
                  className="btn-secondary"
                  style={{ height: '42px', padding: '0 1rem' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ height: '42px', padding: '0 1.5rem', background: '#0f172a' }}
                >
                  Confirmar Cierre
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: HISTORIAL DE VENTAS                              */}
      {/* ========================================================= */}
      {showHistoryModal && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '850px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Receipt size={20} color="#2563eb" />
                <h2 className="modal-title">Historial de Ventas</h2>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="modal-close-btn">
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '0.85rem 1.25rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setHistoryDateFilter(today);
                    setHistoryPage(1);
                  }}
                  className={historyDateFilter ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '0.35rem 0.85rem', fontSize: '0.84rem', height: 'auto' }}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryDateFilter('');
                    setHistoryPage(1);
                  }}
                  className={!historyDateFilter ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '0.35rem 0.85rem', fontSize: '0.84rem', height: 'auto' }}
                >
                  Todas
                </button>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>Por día:</span>
                  <input
                    type="date"
                    className="form-input"
                    style={{ width: 'auto', height: '34px', padding: '0.2rem 0.6rem', fontSize: '0.84rem' }}
                    value={historyDateFilter}
                    onChange={(e) => {
                      setHistoryDateFilter(e.target.value);
                      setHistoryPage(1);
                    }}
                  />
                </div>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                Total página:{' '}
                <span style={{ color: '#16a34a' }}>
                  S/ {salesHistory.filter((s) => s.status === 'completed').reduce((sum, s) => sum + s.total, 0).toFixed(2)}
                </span>
              </div>
            </div>

            <div style={{ padding: '1.25rem', overflowY: 'auto', flex: 1 }}>
              <DataTable
                data={salesHistory}
                columns={[
                  {
                    accessorKey: 'sale_number',
                    header: 'Comprobante',
                    cell: ({ row }) => (
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{row.original.sale_number}</span>
                    ),
                  },
                  {
                    accessorKey: 'created_at',
                    header: 'Fecha y Hora',
                    cell: ({ row }) => (
                      <span style={{ color: '#64748b' }}>
                        {new Date(row.original.created_at).toLocaleString()}
                      </span>
                    ),
                  },
                  {
                    accessorKey: 'customer_name',
                    header: 'Cliente',
                    cell: ({ row }) => (
                      <span style={{ fontWeight: 600 }}>{row.original.customer_name}</span>
                    ),
                  },
                  {
                    id: 'payments',
                    header: 'Forma de Pago',
                    cell: ({ row }) => (
                      <span style={{ color: '#475569' }}>
                        {row.original.payments.map((p) => p.payment_method).join(', ')}
                      </span>
                    ),
                  },
                  {
                    accessorKey: 'total',
                    header: () => <div style={{ textAlign: 'right' }}>Total</div>,
                    cell: ({ row }) => (
                      <div style={{ textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                        S/ {row.original.total.toFixed(2)}
                      </div>
                    ),
                  },
                  {
                    accessorKey: 'status',
                    header: () => <div style={{ textAlign: 'center' }}>Estado</div>,
                    cell: ({ row }) => {
                      const s = row.original;
                      return (
                        <div style={{ textAlign: 'center' }}>
                          <span
                            className={`badge ${s.status === 'completed' ? 'badge-confirmed' : 'badge-cancelled'}`}
                            style={{
                              padding: '0.2rem 0.6rem',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background: s.status === 'completed' ? '#ecfdf5' : '#fef2f2',
                              color: s.status === 'completed' ? '#065f46' : '#991b1b',
                              border: s.status === 'completed' ? '1px solid #a7f3d0' : '1px solid #fecaca',
                            }}
                          >
                            {s.status === 'completed' ? '✓ Completada' : '🔴 Anulada'}
                          </span>
                        </div>
                      );
                    },
                  },
                  {
                    id: 'actions',
                    header: () => <div style={{ textAlign: 'right' }}>Acciones</div>,
                    cell: ({ row }) => {
                      const s = row.original;
                      return (
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedHistorySale(s)}
                              className="btn-secondary"
                              style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem', height: 'auto' }}
                            >
                              Ver
                            </button>
                            {s.status === 'completed' && (
                              <button
                                type="button"
                                onClick={() => handleCancelSale(s.id)}
                                className="btn-danger"
                                style={{ padding: '0.25rem 0.6rem', fontSize: '0.78rem', height: 'auto' }}
                              >
                                Anular
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    },
                  },
                ] as ColumnDef<Sale, any>[]}
                wrapClassName=""
                tableClassName="data-table"
                isLoading={isHistoryLoading}
                emptyMessage="No hay ventas registradas aún."
              />
              <PaginationControls
                pagination={salesPagination}
                currentCount={salesHistory.length}
                itemLabel="ventas"
                isFetching={isHistoryFetching}
                onPageChange={setHistoryPage}
              />
            </div>

            <div className="modal-actions" style={{ padding: '1rem 1.25rem', borderTop: '1px solid #e2e8f0', background: '#f8fafc' }}>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="btn-secondary"
                style={{ height: '40px', padding: '0 1.25rem' }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sale Detail Viewer inside History */}
      {selectedHistorySale && (
        <div className="modal-backdrop" style={{ zIndex: 60 }}>
          <div className="modal-container" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Detalle de Venta: {selectedHistorySale.sale_number}</h3>
              <button onClick={() => setSelectedHistorySale(null)} className="modal-close-btn">
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: '1.25rem', fontSize: '0.85rem' }}>
              <div style={{ paddingBottom: '0.75rem', marginBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <div>Cliente: <strong>{selectedHistorySale.customer_name}</strong></div>
                <div>Cajero: <strong>{selectedHistorySale.user.name}</strong></div>
                <div>Fecha: <strong>{new Date(selectedHistorySale.created_at).toLocaleString()}</strong></div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                {selectedHistorySale.items.map((it) => (
                  <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.35rem', borderBottom: '1px dashed #f1f5f9' }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{it.product_name}</div>
                      <div style={{ color: '#64748b', fontSize: '0.78rem' }}>{it.quantity} × S/ {it.unit_price.toFixed(2)}</div>
                    </div>
                    <div style={{ fontWeight: 800 }}>S/ {it.total.toFixed(2)}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: '1.2rem', paddingTop: '0.5rem', borderTop: '2px solid #e2e8f0', color: '#0f172a' }}>
                <span>TOTAL:</span>
                <span style={{ color: '#2563eb' }}>S/ {selectedHistorySale.total.toFixed(2)}</span>
              </div>
            </div>
            <div className="modal-actions" style={{ padding: '0.75rem 1.25rem', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
              <button
                type="button"
                onClick={() => setSelectedHistorySale(null)}
                className="btn-secondary"
                style={{ height: '38px', padding: '0 1rem' }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
