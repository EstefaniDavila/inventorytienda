import React, { useState, useRef, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { formatStockWithPacks } from '../utils/stockFormat';
import { SearchableSelect } from './SearchableSelect';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import type { Product, ProductBarcode, ProductPresentation, BarcodeLookupResult } from '../types';
import {
  Package,
  Plus,
  Search,
  Edit2,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  Barcode as BarcodeIcon,
  Layers,
  Trash2,
  ScanLine,
  AlertTriangle,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Eye,
} from 'lucide-react';

const BASE_UNIT_OPTIONS = [
  { value: 'unidad', label: 'Unidad (pieza)' },
  { value: 'cápsula', label: 'Cápsula (suelta)' },
  { value: 'sobre', label: 'Sobre' },
  { value: 'sachet', label: 'Sachet' },
  { value: 'gramo', label: 'Gramo (harinas / granel)' },
  { value: 'pote', label: 'Pote' },
  { value: 'frasco', label: 'Frasco' },
  { value: 'caja', label: 'Caja' },
  { value: 'bolsa', label: 'Bolsa' },
  { value: 'tableta', label: 'Tableta' },
  { value: 'botella', label: 'Botella' },
  { value: 'pomo', label: 'Pomo' },
  { value: 'ml', label: 'Mililitro (ml)' },
];

const PACK_CONTAINER_OPTIONS = ['Frasco', 'Pote', 'Caja', 'Bolsa', 'Paquete'];

const LOOSE_UNIT_OPTIONS = [
  { value: 'cápsula', label: 'Cápsula' },
  { value: 'sobre', label: 'Sobre' },
  { value: 'sachet', label: 'Sachet' },
  { value: 'gramo', label: 'Gramo' },
  { value: 'tableta', label: 'Tableta' },
  { value: 'unidad', label: 'Unidad' },
];

const BARCODE_TYPES = ['EAN-13', 'EAN-8', 'UPC', 'CODE-128', 'INTERNAL', 'OTHER'];

// Auto-detección inteligente del tipo de código de barras para que el usuario no tenga que elegirlo
function detectBarcodeType(code: string): string {
  const clean = code.trim();
  if (/^PRD-\d+$/i.test(clean)) return 'INTERNAL';
  if (/^\d{13}$/.test(clean)) return 'EAN-13';
  if (/^\d{8}$/.test(clean)) return 'EAN-8';
  if (/^\d{12}$/.test(clean)) return 'UPC';
  if (/^[A-Za-z0-9\-_.]+$/i.test(clean)) return 'CODE-128';
  return 'OTHER';
}

export const ProductsView: React.FC = () => {
  const queryClient = useQueryClient();

  // Filtros y búsqueda
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedActive, setSelectedActive] = useState<string>('');
  const [page, setPage] = useState(1);

  // Modal para ver presentaciones de un producto
  const [viewingPresentationsProduct, setViewingPresentationsProduct] = useState<Product | null>(null);

  // Modal de escáner / consulta rápida externa
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanResult, setScanResult] = useState<BarcodeLookupResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Modal de Crear / Editar Producto
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);

  // Escáner de código de barras en formulario de creación
  const [formScanInput, setFormScanInput] = useState('');
  const [isFormScanning, setIsFormScanning] = useState(false);
  const [formScanStatus, setFormScanStatus] = useState<'idle' | 'available' | 'duplicate'>('idle');
  const [duplicateProduct, setDuplicateProduct] = useState<Product | null>(null);
  const [duplicateMatchedBarcode, setDuplicateMatchedBarcode] = useState('');
  const scanInputRef = useRef<HTMLInputElement>(null);

  // Campos principales del formulario
  const [name, setName] = useState('');
  const [internalCode, setInternalCode] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [brandId, setBrandId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [baseUnit, setBaseUnit] = useState('frasco');
  const [publicPrice, setPublicPrice] = useState<number | string>('');
  const [cost, setCost] = useState<number | string>('');
  const [minimumStock, setMinimumStock] = useState<number | string>('5');
  const [initialStock, setInitialStock] = useState<number | string>('');
  const [initialLooseStock, setInitialLooseStock] = useState<number | string>('');
  const [stockWasEdited, setStockWasEdited] = useState(false);
  const [initialBatchNumber, setInitialBatchNumber] = useState('');
  const [initialExpirationDate, setInitialExpirationDate] = useState('');
  const [tracksExpiration, setTracksExpiration] = useState(false);
  const [allowsFractionalSale, setAllowsFractionalSale] = useState(false);
  const [active, setActive] = useState(true);

  // Modo de venta sencillo (Solo 1 forma vs Entero + Suelto)
  const [saleMode, setSaleMode] = useState<'single' | 'pack_and_loose'>('single');
  const [packType, setPackType] = useState('Frasco');
  const [packQty, setPackQty] = useState<string>('30');
  const [looseUnit, setLooseUnit] = useState('cápsula');
  const [packPrice, setPackPrice] = useState<string>('');
  const [packCost, setPackCost] = useState<string>('');
  const [loosePrice, setLoosePrice] = useState<string>('');
  const [packBarcode, setPackBarcode] = useState('');
  const [convertExistingStock, setConvertExistingStock] = useState(true);

  // Colecciones anidadas
  const [barcodes, setBarcodes] = useState<ProductBarcode[]>([]);
  const [presentations, setPresentations] = useState<ProductPresentation[]>([]);

  // Subida de imagen
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: categoriesSelectRes, refetch: refetchCatSelect } = useQuery({
    queryKey: ['categories-select'],
    queryFn: () => api.getCategories({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const categories = useMemo(
    () => (categoriesSelectRes?.categories ?? []).filter((c) => c.active),
    [categoriesSelectRes]
  );

  const { data: brandsSelectRes, refetch: refetchBrandSelect } = useQuery({
    queryKey: ['brands-select'],
    queryFn: () => api.getBrands({ active: true, per_page: 500 }),
    staleTime: 2 * 60_000,
  });
  const brands = useMemo(
    () => (brandsSelectRes?.brands ?? []).filter((b) => b.active),
    [brandsSelectRes]
  );

  const {
    data: productsRes,
    isLoading,
    isFetching,
    error: queryError,
    refetch: refetchProducts,
  } = useQuery({
    queryKey: [
      'products',
      {
        page,
        search: debouncedSearch,
        category_id: selectedCategory,
        brand_id: selectedBrand,
        active: selectedActive,
      },
    ],
    queryFn: () =>
      api.getProducts({
        search: debouncedSearch,
        category_id: selectedCategory,
        brand_id: selectedBrand,
        active: selectedActive,
        page,
        per_page: 10,
      }),
    placeholderData: keepPreviousData,
  });

  const { items: products, pagination } = resolvePaginatedData(
    productsRes?.products ?? [],
    productsRes?.pagination,
    page,
    10
  );
  const error = queryError ? (queryError as Error).message : null;

  const loadInitialData = async () => {
    const [cRes, bRes] = await Promise.all([refetchCatSelect(), refetchBrandSelect()]);
    return {
      activeCats: (cRes.data?.categories ?? []).filter((c) => c.active),
      activeBrs: (bRes.data?.brands ?? []).filter((b) => b.active),
    };
  };

  const invalidateProducts = () => {
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['products-select'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['batches'] });
    queryClient.invalidateQueries({ queryKey: ['movements'] });
    queryClient.invalidateQueries({ queryKey: ['low-stock'] });
  };

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setName('');
    setInternalCode('');
    const activeCats = categories.filter((c) => c.active);
    setCategoryId(activeCats.length > 0 ? String(activeCats[0].id) : '');
    setBrandId('');
    loadInitialData().then(({ activeCats: freshCats }) => {
      if (freshCats.length > 0) {
        setCategoryId((prev) =>
          prev && freshCats.some((c) => String(c.id) === prev) ? prev : String(freshCats[0].id)
        );
      }
    });
    setDescription('');
    setBaseUnit('frasco');
    setPublicPrice('');
    setCost('');
    setMinimumStock('5');
    setInitialStock('');
    setInitialLooseStock('');
    setStockWasEdited(false);
    setInitialBatchNumber('');
    setInitialExpirationDate('');
    setTracksExpiration(false);
    setAllowsFractionalSale(false);
    setActive(true);
    setShowAdvancedOptions(false);

    setSaleMode('single');
    setPackType('Frasco');
    setPackQty('30');
    setLooseUnit('cápsula');
    setPackPrice('');
    setPackCost('');
    setLoosePrice('');
    setPackBarcode('');
    setConvertExistingStock(true);

    // Plantilla inicial de código y presentación
    setBarcodes([
      { barcode: '', barcode_type: 'EAN-13', is_primary: true, active: true },
    ]);
    setPresentations([
      {
        name: 'Unidad',
        quantity_in_base_units: 1,
        price: 35.0,
        cost: 22.0,
        barcode: '',
        can_be_sold: true,
        active: true,
      },
    ]);

    setFormError(null);
    setFormScanInput('');
    setFormScanStatus('idle');
    setDuplicateProduct(null);
    setImagePreview(null);
    setImageFile(null);
    setRemoveImage(false);
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);

    setTimeout(() => {
      scanInputRef.current?.focus();
    }, 150);
  };

  const handleOpenEdit = (p: Product) => {
    loadInitialData();
    setEditingProduct(p);
    setName(p.name);
    setInternalCode(p.internal_code);
    setCategoryId(p.category ? String(p.category.id) : '');
    setBrandId(p.brand ? String(p.brand.id) : '');
    setDescription(p.description || '');
    setBaseUnit(p.base_unit);
    setPublicPrice(p.public_price);
    setCost(p.cost);
    setInitialBatchNumber('');
    setInitialExpirationDate('');
    setTracksExpiration(p.tracks_expiration);
    setAllowsFractionalSale(p.allows_fractional_sale);
    setActive(p.active);
    setShowAdvancedOptions(false);
    setStockWasEdited(false);

    setBarcodes(
      p.barcodes && p.barcodes.length > 0
        ? p.barcodes.map((b) => ({ ...b }))
        : [{ barcode: '', barcode_type: 'EAN-13', is_primary: true, active: true }]
    );

    setPresentations(
      p.presentations && p.presentations.length > 0
        ? p.presentations.map((pr) => ({ ...pr }))
        : [
          {
            name: 'Unidad',
            quantity_in_base_units: 1,
            price: p.public_price,
            cost: p.cost,
            barcode: '',
            can_be_sold: true,
            active: true,
          },
        ]
    );

    const existingPack = (p.presentations || []).find(
      (pr) => pr.active && Number(pr.quantity_in_base_units) > 1
    );

    if (existingPack) {
      const guessedType =
        PACK_CONTAINER_OPTIONS.find((opt) =>
          existingPack.name.toLowerCase().includes(opt.toLowerCase())
        ) || 'Frasco';
      const qty = Number(existingPack.quantity_in_base_units) || 1;
      const cur = Number(p.current_stock ?? 0);
      const wholePacks = Math.floor(cur / qty);
      const remLoose = Math.round((cur - wholePacks * qty) * 100) / 100;
      setSaleMode('pack_and_loose');
      setPackType(guessedType);
      setPackQty(String(qty));
      setLooseUnit(p.base_unit || 'cápsula');
      setPackPrice(String(existingPack.price));
      setPackCost(
        existingPack.cost && Number(existingPack.cost) > 0
          ? String(existingPack.cost)
          : String((Number(p.cost) * qty).toFixed(2))
      );
      setLoosePrice(String(p.public_price));
      setPackBarcode(existingPack.barcode || '');
      setConvertExistingStock(false);
      setInitialStock(String(wholePacks));
      setInitialLooseStock(String(remLoose));
      setMinimumStock(
        p.minimum_stock >= qty
          ? String(Math.floor(p.minimum_stock / qty))
          : String(Math.floor(p.minimum_stock))
      );
    } else {
      const guessedFromBase =
        PACK_CONTAINER_OPTIONS.find((opt) =>
          (p.base_unit || '').toLowerCase().includes(opt.toLowerCase())
        ) || 'Frasco';
      setSaleMode('single');
      setPackType(guessedFromBase);
      setPackQty('30');
      setLooseUnit(
        guessedFromBase === 'Caja'
          ? 'sobre'
          : guessedFromBase === 'Bolsa'
            ? 'gramo'
            : 'cápsula'
      );
      setPackPrice(String(p.public_price || ''));
      setPackCost(String(p.cost || ''));
      setLoosePrice('');
      setPackBarcode('');
      setConvertExistingStock((p.current_stock ?? 0) > 0);
      setInitialStock(String(p.current_stock ?? 0));
      setInitialLooseStock('');
      setMinimumStock(String(p.minimum_stock));
    }

    setFormError(null);
    setFormScanInput('');
    setFormScanStatus('idle');
    setDuplicateProduct(null);
    setImagePreview(p.image_url || null);
    setImageFile(null);
    setRemoveImage(false);
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);
  };

  // Verificación de código de barras en formulario con escáner HID
  const handleCheckFormBarcode = async (codeToCheck?: string) => {
    const raw = codeToCheck !== undefined ? codeToCheck : formScanInput;
    const code = raw.trim();
    if (!code) return;

    setIsFormScanning(true);
    setFormScanStatus('idle');
    setDuplicateProduct(null);

    const detectedType = detectBarcodeType(code);

    try {
      const res = await api.lookupBarcode(code);
      // El código ya existe en el catálogo
      setDuplicateProduct(res.product);
      setDuplicateMatchedBarcode(res.matched_barcode);
      setFormScanStatus('duplicate');
    } catch {
      // 404: ¡Código disponible!
      setFormScanStatus('available');
      setDuplicateProduct(null);

      // Asignar automáticamente como código de barras principal con el tipo auto-detectado
      setBarcodes((prev) => {
        if (prev.length === 0) {
          return [{ barcode: code, barcode_type: detectedType, is_primary: true, active: true }];
        }
        const updated = [...prev];
        updated[0] = { ...updated[0], barcode: code, barcode_type: detectedType, is_primary: true };
        return updated;
      });
    } finally {
      setIsFormScanning(false);
    }
  };

  const handleFormScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCheckFormBarcode();
    }
  };

  const handleSetNoCommercialBarcode = () => {
    setFormScanStatus('available');
    setDuplicateProduct(null);
    setFormScanInput('');
    setBarcodes([
      { barcode: '', barcode_type: 'INTERNAL', is_primary: true, active: true },
    ]);
  };

  // Manejo de imagen
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setImageError('Solo se permiten imágenes en formato JPG, PNG o WEBP.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const maxSize = 5 * 1024 * 1024; // 5 MB
    if (file.size > maxSize) {
      setImageError('La imagen no debe superar los 5 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setImageFile(file);
    setRemoveImage(false);

    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setRemoveImage(true);
    setImageError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Códigos de barras adicionales
  const handleAddBarcode = () => {
    setBarcodes([
      ...barcodes,
      { barcode: '', barcode_type: 'EAN-13', is_primary: false, active: true },
    ]);
  };

  const handleRemoveBarcode = (index: number) => {
    const b = barcodes[index];
    if (b.id) {
      setBarcodes(barcodes.map((item, i) => (i === index ? { ...item, _destroy: true } : item)));
    } else {
      setBarcodes(barcodes.filter((_, i) => i !== index));
    }
  };

  const handleSetPrimaryBarcode = (index: number) => {
    setBarcodes(
      barcodes.map((b, i) => ({
        ...b,
        is_primary: i === index,
      }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('El nombre del producto es obligatorio');
      return;
    }
    if (!categoryId) {
      setFormError('Debes seleccionar una categoría');
      return;
    }
    if (formScanStatus === 'duplicate') {
      setFormError('El código de barras ingresado ya pertenece a otro producto. Modifíquelo antes de guardar.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    const parsedPackQty = Number(packQty);
    if (saleMode === 'pack_and_loose') {
      if (!looseUnit.trim()) {
        setFormError('Elige la unidad suelta (ej: cápsula, sobre, gramo).');
        setIsSaving(false);
        return;
      }
      if (!parsedPackQty || parsedPackQty <= 1) {
        setFormError('La cantidad que trae cada envase debe ser mayor a 1 (ej: 30, 25, 60).');
        setIsSaving(false);
        return;
      }
      if (packPrice === '' || Number(packPrice) < 0 || loosePrice === '' || Number(loosePrice) < 0) {
        setFormError('Ingresa tanto el precio del envase entero como el precio por unidad suelta.');
        setIsSaving(false);
        return;
      }
    }

    const effectiveBaseUnit = saleMode === 'pack_and_loose' ? looseUnit.trim() : baseUnit.trim();
    const effectivePublicPrice = saleMode === 'pack_and_loose' ? Number(loosePrice) : Number(publicPrice);
    const effectiveCost =
      saleMode === 'pack_and_loose'
        ? Number(((Number(packCost) || 0) / parsedPackQty).toFixed(2))
        : Number(cost);

    let syncedPresentations = presentations.filter((pr) => (pr.name && pr.name.trim() !== '') || pr._destroy);

    if (saleMode === 'pack_and_loose') {
      const basePres = syncedPresentations.find(
        (pr) => !pr._destroy && Number(pr.quantity_in_base_units) === 1
      );
      const packPres = syncedPresentations.find(
        (pr) => !pr._destroy && Number(pr.quantity_in_base_units) > 1
      );
      const otherPres = syncedPresentations.filter(
        (pr) => pr !== basePres && pr !== packPres
      );

      syncedPresentations = [
        ...otherPres,
        {
          id: basePres?.id,
          name: 'Unidad',
          quantity_in_base_units: 1,
          price: effectivePublicPrice,
          cost: effectiveCost,
          barcode: basePres?.barcode || '',
          can_be_sold: true,
          active: true,
        },
        {
          id: packPres?.id,
          name: `${packType} x ${parsedPackQty}`,
          quantity_in_base_units: parsedPackQty,
          price: Number(packPrice),
          cost: Number(packCost) || 0,
          barcode: packBarcode.trim(),
          can_be_sold: true,
          active: true,
        },
      ];
    } else {
      syncedPresentations = syncedPresentations
        .map((pr) => (Number(pr.quantity_in_base_units) > 1 && pr.id ? { ...pr, _destroy: true } : pr))
        .filter((pr) => Number(pr.quantity_in_base_units) === 1 || pr._destroy);
    }

    const stockMultiplier = saleMode === 'pack_and_loose' ? parsedPackQty : 1;
    const effectiveMinimumStock =
      saleMode === 'pack_and_loose'
        ? Math.round((Number(minimumStock) || 0) * parsedPackQty)
        : Number(minimumStock) || 0;

    const payload = {
      name: name.trim(),
      internal_code: internalCode.trim() || undefined,
      category_id: Number(categoryId),
      brand_id: brandId ? Number(brandId) : null,
      description: description.trim() || null,
      base_unit: effectiveBaseUnit,
      public_price: effectivePublicPrice,
      cost: effectiveCost,
      minimum_stock: effectiveMinimumStock,
      tracks_expiration: tracksExpiration || Boolean(initialExpirationDate),
      allows_fractional_sale: allowsFractionalSale,
      active,
      product_barcodes_attributes: barcodes
        .filter((b) => (b.barcode && b.barcode.trim() !== '') || b._destroy)
        .map((b) => ({
          id: b.id,
          barcode: b.barcode?.trim(),
          barcode_type: b.barcode_type || detectBarcodeType(b.barcode || ''),
          is_primary: b.is_primary,
          active: b.active,
          _destroy: b._destroy,
        })),
      product_presentations_attributes: syncedPresentations.map((pr) => {
        const isBaseUnitPres =
          saleMode === 'single' &&
          Number(pr.quantity_in_base_units) === 1 &&
          pr.name?.trim().toLowerCase() === 'unidad';
        return {
          id: pr.id,
          name: pr.name.trim(),
          quantity_in_base_units: Number(pr.quantity_in_base_units),
          price: isBaseUnitPres ? effectivePublicPrice : Number(pr.price),
          cost: isBaseUnitPres ? effectiveCost : Number(pr.cost) || 0,
          barcode: pr.barcode ? pr.barcode.trim() : null,
          can_be_sold: pr.can_be_sold,
          active: pr.active,
          _destroy: pr._destroy,
        };
      }),
    };

    const totalCalculatedStock =
      saleMode === 'pack_and_loose'
        ? Math.round((Number(initialStock || 0) * stockMultiplier + Number(initialLooseStock || 0)) * 100) / 100
        : Number(initialStock || 0);

    if (!editingProduct) {
      if (totalCalculatedStock > 0) {
        (payload as any).initial_stock = totalCalculatedStock;
      }
      if (initialBatchNumber.trim()) {
        (payload as any).batch_number = initialBatchNumber.trim();
      }
      if (initialExpirationDate) {
        (payload as any).expiration_date = initialExpirationDate;
      }
    } else {
      if (stockWasEdited && totalCalculatedStock >= 0) {
        (payload as any).set_stock = totalCalculatedStock;
      } else if (
        saleMode === 'pack_and_loose' &&
        convertExistingStock &&
        (editingProduct.current_stock ?? 0) > 0 &&
        !(editingProduct.presentations || []).some((pr) => pr.active && Number(pr.quantity_in_base_units) > 1)
      ) {
        (payload as any).convert_stock_multiplier = parsedPackQty;
      }
      if (initialBatchNumber.trim()) {
        (payload as any).batch_number = initialBatchNumber.trim();
      }
      if (initialExpirationDate) {
        (payload as any).expiration_date = initialExpirationDate;
      }
    }

    if (imageFile && imagePreview) {
      (payload as any).image = imagePreview;
    } else if (removeImage) {
      (payload as any).remove_image = true;
    }

    try {
      if (editingProduct) {
        await api.updateProduct(editingProduct.id, payload);
      } else {
        await api.createProduct(payload);
      }

      setIsModalOpen(false);
      invalidateProducts();
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar el producto');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    const actionText = p.active ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Estás seguro de ${actionText} el producto "${p.name}"?`)) {
      return;
    }

    try {
      if (p.active) {
        await api.deleteProduct(p.id);
      } else {
        await api.updateProduct(p.id, { active: true });
      }
      invalidateProducts();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar estado del producto');
    }
  };

  const handleSearchBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    setIsScanning(true);
    setScanError(null);
    setScanResult(null);

    try {
      const res = await api.lookupBarcode(barcodeInput.trim());
      setScanResult(res);
    } catch (err: any) {
      setScanError(err.message || 'Código de barras no encontrado');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="catalog-container">
      {/* Encabezado limpio y luminoso */}
      <div className="catalog-header-clean">
        <div>
          <h2 className="catalog-header-title">Productos del Catálogo</h2>
          <p className="catalog-header-desc">
            Administración de productos naturales, precios y presentaciones.
          </p>
        </div>
        <div className="catalog-header-actions">
          <button
            onClick={() => {
              setIsScannerOpen(true);
              setScanResult(null);
              setScanError(null);
              setBarcodeInput('');
            }}
            className="btn-lg-secondary"
            title="Consultar producto por código de barras"
          >
            <ScanLine size={18} />
            <span>Consultar Barcode</span>
          </button>
          <button onClick={handleOpenCreate} className="btn-lg-primary" id="btn-create-product">
            <Plus size={18} />
            <span>+ Nuevo producto</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Barra de Búsqueda y Filtros Simplificados */}
      <div className="catalog-toolbar-clean">
        <div className="catalog-search-clean">
          <Search size={18} className="catalog-search-icon" />
          <input
            type="text"
            className="catalog-search-input"
            placeholder="Buscar producto, código, código de barras, categoría o marca..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="catalog-filters-clean">
          {/* Píldoras de estado: Todos, Activos, Inactivos */}
          <div className="filter-pills-row">
            <button
              type="button"
              className={`filter-pill-btn ${selectedActive === '' ? 'active' : ''}`}
              onClick={() => {
                setSelectedActive('');
                setPage(1);
              }}
            >
              Todos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${selectedActive === 'true' ? 'active' : ''}`}
              onClick={() => {
                setSelectedActive('true');
                setPage(1);
              }}
            >
              Activos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${selectedActive === 'false' ? 'active' : ''}`}
              onClick={() => {
                setSelectedActive('false');
                setPage(1);
              }}
            >
              Inactivos
            </button>
          </div>

          <select
            className="catalog-select-clean"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas las Categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="catalog-select-clean"
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas las Marcas</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button onClick={() => refetchProducts()} className="btn-icon" title="Actualizar lista">
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Tabla Limpia y Legible de Productos con TanStack Table + Paginación 10 en 10 */}
      <div className="products-card-table">
        <DataTable
          data={products}
          columns={[
            {
              id: 'image',
              header: () => <div style={{ textAlign: 'center' }}>Imagen</div>,
              cell: ({ row }) => {
                const p = row.original;
                return (
                  <div style={{ textAlign: 'center' }}>
                    <div className="prod-thumb-box">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          className="prod-thumb-img"
                          loading="lazy"
                        />
                      ) : (
                        <span className="prod-thumb-placeholder" title="Sin imagen">
                          📦
                        </span>
                      )}
                    </div>
                  </div>
                );
              },
            },
            {
              accessorKey: 'internal_code',
              header: 'Código',
              cell: ({ row }) => {
                const p = row.original;
                const primaryBarcode = p.barcodes?.find((b) => b.is_primary)?.barcode || p.barcodes?.[0]?.barcode;
                return (
                  <div>
                    <div className="prod-code-main">{p.internal_code}</div>
                    {primaryBarcode && (
                      <div className="prod-barcode-sub" title={`Código de barras: ${primaryBarcode}`}>
                        <BarcodeIcon size={12} /> {primaryBarcode}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              accessorKey: 'name',
              header: 'Producto',
              cell: ({ row }) => {
                const p = row.original;
                return (
                  <div>
                    <div className="prod-name-main">{p.name}</div>
                    {p.tracks_expiration && (
                      <span className="prod-badge-exp">Controla vencimiento</span>
                    )}
                  </div>
                );
              },
            },
            {
              id: 'category',
              header: 'Categoría',
              cell: ({ row }) => {
                const p = row.original;
                return (
                  <div>
                    <div className="prod-cat-text">{p.category?.name || 'Sin Categoría'}</div>
                    <div className="prod-brand-text">{p.brand?.name || 'Genérico'}</div>
                  </div>
                );
              },
            },
            {
              accessorKey: 'public_price',
              header: 'Precio',
              cell: ({ row }) => {
                const p = row.original;
                return (
                  <div>
                    <div className="prod-price-text">S/ {p.public_price.toFixed(2)}</div>
                    <div className="prod-cost-sub">Costo: S/ {p.cost.toFixed(2)}</div>
                  </div>
                );
              },
            },
            {
              id: 'stock',
              header: 'Stock',
              cell: ({ row }) => {
                const p = row.original;
                const stockVal = p.current_stock ?? 0;
                const minStock = p.minimum_stock || 0;
                const stockInfo = formatStockWithPacks(stockVal, p.base_unit, p.presentations);
                return (
                  <div>
                    <span
                      className={`stock-pill ${stockVal > minStock
                        ? 'stock-pill-ok'
                        : stockVal > 0
                          ? 'stock-pill-low'
                          : 'stock-pill-out'
                        }`}
                    >
                      {stockInfo.primary}
                    </span>
                    {stockInfo.detail && (
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem', fontWeight: 600 }}>
                        {stockInfo.detail}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              accessorKey: 'active',
              header: 'Estado',
              cell: ({ row }) =>
                row.original.active ? (
                  <span className="badge-pill badge-green">Activo</span>
                ) : (
                  <span className="badge-pill badge-red">Inactivo</span>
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
                      {p.presentations && p.presentations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setViewingPresentationsProduct(p)}
                          className="btn-tbl-pres"
                          title="Ver presentaciones del producto"
                        >
                          <Eye size={14} />
                          <span>Presentaciones</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(p)}
                        className="btn-tbl-edit"
                        title="Editar producto"
                      >
                        <Edit2 size={14} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleActive(p)}
                        className={p.active ? 'btn-tbl-deact' : 'btn-tbl-act'}
                        title={p.active ? 'Desactivar producto' : 'Activar producto'}
                      >
                        {p.active ? (
                          <>
                            <XCircle size={14} />
                            <span>Desactivar</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle size={14} />
                            <span>Activar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              },
            },
          ] as ColumnDef<Product, any>[]}
          wrapClassName=""
          tableClassName="products-table-clean"
          isLoading={isLoading}
          emptyMessage="No se encontraron productos con los filtros seleccionados."
          getRowClassName={(p) => (!p.active ? 'row-inactive' : '')}
        />
        <PaginationControls
          pagination={pagination}
          currentCount={products.length}
          itemLabel="productos"
          isFetching={isFetching}
          onPageChange={setPage}
        />
      </div>

      {/* Modal: Ver Presentaciones */}
      {viewingPresentationsProduct && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div className="modal-title-row">
                <Layers size={22} className="text-primary" />
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                    Presentaciones de {viewingPresentationsProduct.name}
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    Unidad base: <strong>{viewingPresentationsProduct.base_unit}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingPresentationsProduct(null)}
                className="btn-close"
              >
                ×
              </button>
            </div>

            <div className="pres-cards-grid">
              {viewingPresentationsProduct.presentations.map((pr) => (
                <div key={pr.id} className="pres-card-item">
                  <div className="pres-card-title">{pr.name}</div>
                  <div className="pres-card-equiv">
                    Contiene: <strong>{pr.quantity_in_base_units} {viewingPresentationsProduct.base_unit}s</strong>
                  </div>
                  <div className="pres-card-prices">
                    <span className="pres-card-price-val">S/ {pr.price.toFixed(2)}</span>
                    <span className="pres-card-cost-val">Costo: S/ {pr.cost.toFixed(2)}</span>
                  </div>
                  {pr.barcode && (
                    <div className="pres-card-barcode">
                      🏷️ Código: {pr.barcode}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <button
                type="button"
                onClick={() => setViewingPresentationsProduct(null)}
                className="btn-lg-secondary"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Formulario Producto (Flujo Intuitivo) */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card modal-large">
            <div className="modal-header">
              <div className="modal-title-row">
                <Package size={22} className="modal-icon" />
                <div>
                  <h3 style={{ fontSize: '1.3rem', fontWeight: 700 }}>
                    {editingProduct ? `Editar: ${editingProduct.name}` : 'Nuevo Producto'}
                  </h3>
                  <span className="modal-sub">
                    {editingProduct
                      ? `Código interno: ${editingProduct.internal_code}`
                      : 'Complete los datos del producto. Los marcados con (*) son obligatorios.'}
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

            <form onSubmit={handleSubmit}>
              {/* PASO 1: ESCANEAR CÓDIGO DE BARRAS */}
              {!editingProduct && (
                <div className="form-scanner-card">
                  <div className="form-scanner-header">
                    <div className="form-scanner-title">
                      <ScanLine size={20} />
                      <span>Escanear código de barras</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSetNoCommercialBarcode}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#0284c7',
                        textDecoration: 'underline',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      Producto sin código comercial
                    </button>
                  </div>

                  <div className="form-scanner-input-row">
                    <input
                      ref={scanInputRef}
                      type="text"
                      className="form-scanner-input"
                      placeholder="Escanee con el lector o escriba el código y presione Enter..."
                      value={formScanInput}
                      onChange={(e) => {
                        setFormScanInput(e.target.value);
                        setFormScanStatus('idle');
                      }}
                      onKeyDown={handleFormScanKeyDown}
                    />
                    <button
                      type="button"
                      onClick={() => handleCheckFormBarcode()}
                      className="btn-scanner-verify"
                      disabled={isFormScanning || !formScanInput.trim()}
                    >
                      {isFormScanning ? 'Verificando...' : 'Verificar'}
                    </button>
                  </div>

                  {/* Estado: Código disponible */}
                  {formScanStatus === 'available' && (
                    <div className="scanner-status-ok">
                      <CheckCircle size={18} />
                      <span>
                        ✓ Código disponible: <strong className="font-mono">{barcodes[0]?.barcode || formScanInput}</strong>.
                        Se asignará como código principal del producto.
                      </span>
                    </div>
                  )}

                  {/* Estado: Código ya registrado */}
                  {formScanStatus === 'duplicate' && duplicateProduct && (
                    <div className="scanner-status-dup">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                        <AlertTriangle size={18} />
                        <span>⚠ Este código de barras ya está registrado en el catálogo</span>
                      </div>

                      <div style={{ background: '#ffffff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #fde68a', color: '#0f172a' }}>
                        <div><strong>Producto:</strong> {duplicateProduct.name}</div>
                        <div style={{ display: 'flex', gap: '1rem', color: '#64748b', fontSize: '0.88rem', marginTop: '0.25rem' }}>
                          <span>Código interno: <strong>{duplicateProduct.internal_code}</strong></span>
                          <span>Código barras: <strong>{duplicateMatchedBarcode}</strong></span>
                          <span>Precio: <strong>S/ {duplicateProduct.public_price.toFixed(2)}</strong></span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setFormScanInput('');
                            setFormScanStatus('idle');
                            setDuplicateProduct(null);
                          }}
                          className="btn-lg-secondary"
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                        >
                          Cancelar / Escanear otro
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsModalOpen(false);
                            handleOpenEdit(duplicateProduct);
                          }}
                          className="btn-lg-primary"
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                        >
                          <Edit2 size={13} />
                          <span>Ver producto</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PASO 2: IMAGEN DEL PRODUCTO */}
              <div className="form-image-row">
                <div className="form-image-preview">
                  {imagePreview ? (
                    <img src={imagePreview} alt="Foto del producto" />
                  ) : (
                    <span>📦</span>
                  )}
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.25rem' }}>
                    Imagen del producto
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '0.6rem' }}>
                    Seleccione una foto clara del producto (JPG, PNG o WEBP, hasta 5 MB).
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    id="product-image-input"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    style={{ display: 'none' }}
                  />

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-lg-secondary"
                      style={{ padding: '0.5rem 1rem', fontSize: '0.88rem' }}
                      id="btn-select-product-image"
                    >
                      <ImageIcon size={16} />
                      <span>{imagePreview ? 'Cambiar imagen' : 'Seleccionar imagen'}</span>
                    </button>

                    {imagePreview && (
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="btn-tbl-deact"
                        style={{ padding: '0.5rem 1rem', fontSize: '0.88rem' }}
                        id="btn-remove-product-image"
                      >
                        <Trash2 size={14} />
                        <span>Quitar imagen</span>
                      </button>
                    )}
                  </div>

                  {imageError && (
                    <div style={{ color: '#dc2626', fontSize: '0.82rem', marginTop: '0.4rem' }}>
                      {imageError}
                    </div>
                  )}
                </div>
              </div>

              {/* PASO 3: DATOS DEL PRODUCTO */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="form-group">
                  <label style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    required
                    className="inv-form-input"
                    placeholder="Ej: Hierro Gomitas, Spirulina, Moringa..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
                      Categoría *
                    </label>
                    <SearchableSelect
                      value={categoryId}
                      onChange={setCategoryId}
                      options={categories
                        .filter((c) => c.active)
                        .map((c) => ({ value: String(c.id), label: c.name }))}
                      placeholder="Selecciona Categoría"
                      searchPlaceholder="Buscar categoría..."
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
                      Marca
                    </label>
                    <SearchableSelect
                      value={brandId}
                      onChange={setBrandId}
                      options={brands
                        .filter((b) => b.active)
                        .map((b) => ({ value: String(b.id), label: b.name }))}
                      emptyOptionLabel="Sin Marca (Genérico)"
                      placeholder="Sin Marca (Genérico)"
                      searchPlaceholder="Buscar marca..."
                    />
                  </div>
                </div>

                {/* Selector sencillo de 2 opciones: Solo entero/1 forma vs Envase entero + suelto */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '1rem 1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.9rem',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.45rem' }}>
                      ¿Cómo se vende este producto? *
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                      <button
                        type="button"
                        onClick={() => setSaleMode('single')}
                        style={{
                          padding: '0.75rem 0.9rem',
                          borderRadius: '10px',
                          textAlign: 'left',
                          cursor: 'pointer',
                          border: saleMode === 'single' ? '2px solid #2563eb' : '1.5px solid #cbd5e1',
                          background: saleMode === 'single' ? '#eff6ff' : '#ffffff',
                          color: '#0f172a',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.94rem', color: saleMode === 'single' ? '#1d4ed8' : '#0f172a' }}>
                          1. Solo una forma de venta (entero o unidad)
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.15rem' }}>
                          Ej: solo por frasco sellado, solo por unidad o solo por sobre
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSaleMode('pack_and_loose');
                          if (!packPrice && publicPrice) setPackPrice(String(publicPrice));
                          if (!packCost && cost) setPackCost(String(cost));
                        }}
                        style={{
                          padding: '0.75rem 0.9rem',
                          borderRadius: '10px',
                          textAlign: 'left',
                          cursor: 'pointer',
                          border: saleMode === 'pack_and_loose' ? '2px solid #2563eb' : '1.5px solid #cbd5e1',
                          background: saleMode === 'pack_and_loose' ? '#eff6ff' : '#ffffff',
                          color: '#0f172a',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.94rem', color: saleMode === 'pack_and_loose' ? '#1d4ed8' : '#0f172a' }}>
                          2. Envase entero Y también suelto
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.15rem' }}>
                          Ej: Frasco x 30 cápsulas, Caja x 25 sobres, Bolsa x 250g
                        </div>
                      </button>
                    </div>
                  </div>

                  {saleMode === 'single' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                          Unidad de venta *
                        </label>
                        <select
                          className="inv-form-select"
                          value={BASE_UNIT_OPTIONS.some((u) => u.value === baseUnit) ? baseUnit : '__custom__'}
                          onChange={(e) => {
                            if (e.target.value === '__custom__') {
                              setBaseUnit('');
                            } else {
                              setBaseUnit(e.target.value);
                            }
                          }}
                        >
                          {BASE_UNIT_OPTIONS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                          <option value="__custom__">Otra unidad (escribir)...</option>
                        </select>
                        {!BASE_UNIT_OPTIONS.some((u) => u.value === baseUnit) && (
                          <input
                            type="text"
                            required
                            className="inv-form-input"
                            style={{ marginTop: '0.45rem' }}
                            placeholder="Escribe la unidad..."
                            value={baseUnit}
                            onChange={(e) => setBaseUnit(e.target.value)}
                          />
                        )}
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                          Precio público (S/) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          className="inv-form-input"
                          placeholder="Ej: 175.00"
                          value={publicPrice}
                          onChange={(e) => setPublicPrice(e.target.value)}
                        />
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
                          Precio comprador (S/) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          className="inv-form-input"
                          placeholder="Ej: 83.00"
                          value={cost}
                          onChange={(e) => setCost(e.target.value)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            Envase entero *
                          </label>
                          <select
                            className="inv-form-select"
                            value={packType}
                            onChange={(e) => setPackType(e.target.value)}
                          >
                            {PACK_CONTAINER_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            ¿Cuántas trae adentro? *
                          </label>
                          <input
                            type="number"
                            min="2"
                            step="any"
                            required
                            className="inv-form-input"
                            placeholder="Ej: 30, 25, 60"
                            value={packQty}
                            onChange={(e) => setPackQty(e.target.value)}
                          />
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            Unidad suelta adentro *
                          </label>
                          <select
                            className="inv-form-select"
                            value={LOOSE_UNIT_OPTIONS.some((u) => u.value === looseUnit) ? looseUnit : '__custom__'}
                            onChange={(e) => {
                              if (e.target.value === '__custom__') {
                                setLooseUnit('');
                              } else {
                                setLooseUnit(e.target.value);
                              }
                            }}
                          >
                            {LOOSE_UNIT_OPTIONS.map((u) => (
                              <option key={u.value} value={u.value}>{u.label}</option>
                            ))}
                            <option value="__custom__">Otra unidad...</option>
                          </select>
                          {!LOOSE_UNIT_OPTIONS.some((u) => u.value === looseUnit) && (
                            <input
                              type="text"
                              required
                              className="inv-form-input"
                              style={{ marginTop: '0.45rem' }}
                              placeholder="Ej: tableta, ml..."
                              value={looseUnit}
                              onChange={(e) => setLooseUnit(e.target.value)}
                            />
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            Precio público {packType} entero (S/) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            className="inv-form-input"
                            placeholder="Ej: 175.00"
                            value={packPrice}
                            onChange={(e) => setPackPrice(e.target.value)}
                          />
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            Precio comprador {packType} entero (S/) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            className="inv-form-input"
                            placeholder="Ej: 83.00"
                            value={packCost}
                            onChange={(e) => setPackCost(e.target.value)}
                          />
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                            Precio público por 1 {looseUnit || 'unidad'} suelta (S/) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            className="inv-form-input"
                            placeholder={packPrice && Number(packQty) > 0 ? `Sugerido: ${(Number(packPrice) / Number(packQty)).toFixed(2)}` : 'Ej: 6.50'}
                            value={loosePrice}
                            onChange={(e) => setLoosePrice(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>
                          Código de barras del {packType} (opcional — solo si es distinto al código de arriba)
                        </label>
                        <input
                          type="text"
                          className="inv-form-input font-mono"
                          placeholder="Opcional"
                          value={packBarcode}
                          onChange={(e) => setPackBarcode(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Stock real, Stock mínimo y Fecha de vencimiento SIEMPRE VISIBLES */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.45rem' }}>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Stock real, Stock mínimo y Fecha de vencimiento
                    </div>
                    {editingProduct && (
                      <span
                        style={{
                          fontSize: '0.86rem',
                          fontWeight: 700,
                          color: '#1d4ed8',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          padding: '0.25rem 0.65rem',
                          borderRadius: '9999px',
                        }}
                      >
                        Stock actual:{' '}
                        {formatStockWithPacks(
                          editingProduct.current_stock ?? 0,
                          editingProduct.base_unit,
                          editingProduct.presentations
                        ).primary}{' '}
                        {formatStockWithPacks(
                          editingProduct.current_stock ?? 0,
                          editingProduct.base_unit,
                          editingProduct.presentations
                        ).detail || ''}
                      </span>
                    )}
                  </div>

                  {editingProduct &&
                    saleMode === 'pack_and_loose' &&
                    (editingProduct.current_stock ?? 0) > 0 &&
                    Number(packQty) > 1 &&
                    (editingProduct.current_stock ?? 0) >= Number(packQty) &&
                    (editingProduct.current_stock ?? 0) % Number(packQty) !== 0 && (() => {
                      const cur = editingProduct.current_stock ?? 0;
                      const qty = Number(packQty);
                      const whole = Math.floor(cur / qty);
                      const rem = Math.round((cur - whole * qty) * 100) / 100;
                      return (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.6rem',
                            fontWeight: 600,
                            fontSize: '0.88rem',
                            color: '#92400e',
                            background: '#fffbeb',
                            border: '1px solid #fcd34d',
                            borderRadius: '8px',
                            padding: '0.6rem 0.85rem',
                            marginBottom: '0.75rem',
                          }}
                        >
                          <span>
                            Tienes <strong>{whole} {packType}s + {rem} {looseUnit}s</strong> sueltas ({cur} en total).
                            ¿Quieres dejarlo en <strong>{whole} {packType}s exactos</strong>?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setInitialStock(String(whole));
                              setInitialLooseStock('0');
                              setStockWasEdited(true);
                            }}
                            className="btn-primary"
                            style={{ padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
                          >
                            Dejar en {whole} {packType}s exactos ({whole * qty} {looseUnit}s)
                          </button>
                        </div>
                      );
                    })()}

                  {editingProduct &&
                    saleMode === 'pack_and_loose' &&
                    (editingProduct.current_stock ?? 0) > 0 &&
                    Number(packQty) > 1 &&
                    (editingProduct.current_stock ?? 0) < Number(packQty) && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '0.6rem',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                          color: '#92400e',
                          background: '#fffbeb',
                          border: '1px solid #fcd34d',
                          borderRadius: '8px',
                          padding: '0.6rem 0.85rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <span>
                          Actualmente figuran <strong>{editingProduct.current_stock} {looseUnit}s</strong> sueltas (&lt; 1 {packType}).
                          ¿En realidad tienes <strong>{editingProduct.current_stock} {packType}s enteros</strong>?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setInitialStock(String(editingProduct.current_stock));
                            setInitialLooseStock('0');
                            setStockWasEdited(true);
                          }}
                          className="btn-primary"
                          style={{ padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
                        >
                          Sí, poner {editingProduct.current_stock} {packType}s ({(editingProduct.current_stock ?? 0) * Number(packQty)} {looseUnit}s)
                        </button>
                      </div>
                    )}

                  {editingProduct &&
                    saleMode === 'pack_and_loose' &&
                    (editingProduct.current_stock ?? 0) >= Number(packQty || 2) &&
                    !(editingProduct.presentations || []).some((pr) => pr.active && Number(pr.quantity_in_base_units) > 1) &&
                    Number(packQty) > 1 && (
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          color: '#1d4ed8',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          padding: '0.55rem 0.75rem',
                          marginBottom: '0.75rem',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={convertExistingStock}
                          onChange={(e) => setConvertExistingStock(e.target.checked)}
                        />
                        <span>
                          Convertir mi stock actual ({editingProduct.current_stock}) a {editingProduct.current_stock} {packType}(s) = {(editingProduct.current_stock ?? 0) * Number(packQty)} {looseUnit}s
                        </span>
                      </label>
                    )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.85rem' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                        {saleMode === 'pack_and_loose'
                          ? `${packType}s sellados`
                          : `Stock real (${baseUnit || 'unid.'}s)`}
                      </label>
                      <input
                        type="number"
                        step={saleMode === 'pack_and_loose' ? '1' : 'any'}
                        min="0"
                        className="inv-form-input"
                        placeholder="0"
                        value={initialStock}
                        onChange={(e) => {
                          setInitialStock(e.target.value);
                          setStockWasEdited(true);
                        }}
                      />
                    </div>

                    {saleMode === 'pack_and_loose' && (
                      <div className="form-group" style={{ margin: 0 }}>
                        <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                          {looseUnit || 'Unidad'}s sueltas (opcional)
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          className="inv-form-input"
                          placeholder="0"
                          value={initialLooseStock}
                          onChange={(e) => {
                            setInitialLooseStock(e.target.value);
                            setStockWasEdited(true);
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {saleMode === 'pack_and_loose' &&
                    Number(packQty) > 0 &&
                    (Number(initialStock || 0) > 0 || Number(initialLooseStock || 0) > 0) && (
                      <div style={{ fontSize: '0.86rem', color: '#1d4ed8', fontWeight: 700, marginTop: '0.55rem', marginBottom: '0.35rem' }}>
                        Total calculado:{' '}
                        {Math.round(
                          (Number(initialStock || 0) * Number(packQty) + Number(initialLooseStock || 0)) * 100
                        ) / 100}{' '}
                        {looseUnit}s ({Number(initialStock || 0)} {packType}s × {packQty} + {Number(initialLooseStock || 0)} sueltas)
                      </div>
                    )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.85rem', marginTop: '0.65rem' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                        {saleMode === 'pack_and_loose'
                          ? `Stock mínimo (aviso en ${packType}s)`
                          : 'Stock mínimo (aviso)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        className="inv-form-input"
                        placeholder="Ej: 5"
                        value={minimumStock}
                        onChange={(e) => setMinimumStock(e.target.value)}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                        Fecha de vencimiento
                      </label>
                      <input
                        type="date"
                        className="inv-form-input"
                        value={initialExpirationDate}
                        onChange={(e) => setInitialExpirationDate(e.target.value)}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label style={{ fontSize: '0.88rem', fontWeight: 600, color: '#334155' }}>
                        Lote (opcional)
                      </label>
                      <input
                        type="text"
                        className="inv-form-input"
                        placeholder="Automático"
                        value={initialBatchNumber}
                        onChange={(e) => setInitialBatchNumber(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* OPCIONES AVANZADAS (Colapsables para no abrumar al usuario) */}
              <button
                type="button"
                className="adv-accordion-toggle"
                onClick={() => setShowAdvancedOptions(!showAdvancedOptions)}
              >
                <span>⚙️ Opciones avanzadas (código interno, descripción, códigos extra...)</span>
                {showAdvancedOptions ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {showAdvancedOptions && (
                <div className="adv-accordion-content">
                  <div className="form-group">
                    <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155' }}>
                      Código Interno (opcional)
                    </label>
                    <input
                      type="text"
                      className="inv-form-input"
                      placeholder="Auto: PRD-XXXXXX"
                      value={internalCode}
                      onChange={(e) => setInternalCode(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155' }}>
                      Descripción / Indicaciones
                    </label>
                    <textarea
                      rows={2}
                      className="inv-form-textarea"
                      placeholder="Propiedades, indicaciones de uso o precauciones..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>

                  {/* Toggles */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.92rem', color: '#1e293b', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={tracksExpiration}
                        onChange={(e) => setTracksExpiration(e.target.checked)}
                      />
                      <span>Controla lotes y fecha de vencimiento</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.92rem', color: '#1e293b', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={allowsFractionalSale}
                        onChange={(e) => setAllowsFractionalSale(e.target.checked)}
                      />
                      <span>Permite venta fraccionada (ej: unidades sueltas)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.92rem', color: '#1e293b', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => setActive(e.target.checked)}
                      />
                      <span>Producto activo para la venta</span>
                    </label>
                  </div>

                  {/* Códigos de barras técnicos */}
                  <div style={{ paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <h5 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                        Códigos de barras del producto
                      </h5>
                      <button
                        type="button"
                        onClick={handleAddBarcode}
                        className="btn-tbl-pres"
                        style={{ fontSize: '0.8rem' }}
                      >
                        <Plus size={13} /> Agregar código
                      </button>
                    </div>

                    {barcodes.filter((b) => !b._destroy).length === 0 ? (
                      <p style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        Sin código registrado. Se generará automáticamente el código interno PRD.
                      </p>
                    ) : (
                      barcodes.map((b, idx) => {
                        if (b._destroy) return null;
                        return (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.75rem',
                              padding: '0.5rem',
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              marginBottom: '0.5rem',
                            }}
                          >
                            <input
                              type="text"
                              className="inv-form-input font-mono"
                              style={{ flex: 2, height: '38px', fontSize: '0.9rem' }}
                              placeholder="Ej: 7751234567890"
                              value={b.barcode}
                              onChange={(e) => {
                                const val = e.target.value;
                                const updated = [...barcodes];
                                updated[idx].barcode = val;
                                updated[idx].barcode_type = detectBarcodeType(val);
                                setBarcodes(updated);
                              }}
                            />
                            <select
                              className="inv-form-select"
                              style={{ flex: 1, height: '38px', fontSize: '0.85rem' }}
                              value={b.barcode_type}
                              onChange={(e) => {
                                const updated = [...barcodes];
                                updated[idx].barcode_type = e.target.value;
                                setBarcodes(updated);
                              }}
                            >
                              {BARCODE_TYPES.map((t) => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="primary_barcode"
                                checked={b.is_primary}
                                onChange={() => handleSetPrimaryBarcode(idx)}
                              />
                              <span>Principal</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleRemoveBarcode(idx)}
                              className="btn-tbl-deact"
                              style={{ padding: '0.35rem' }}
                              title="Eliminar código"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                </div>
              )}

              {/* BOTONES PRINCIPALES GRANDES */}
              <div className="form-actions-clean">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-lg-secondary"
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-lg-primary"
                  disabled={isSaving}
                  id="btn-save-product"
                >
                  {isSaving ? 'Guardando...' : editingProduct ? 'Actualizar Producto' : 'Guardar Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Consulta Rápida por Código de Barras */}
      {isScannerOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div className="modal-title-row">
                <ScanLine size={20} className="modal-icon" />
                <h3>Consulta Rápida por Código de Barras</h3>
              </div>
              <button onClick={() => setIsScannerOpen(false)} className="btn-close">×</button>
            </div>

            <form onSubmit={handleSearchBarcode} className="barcode-lookup-form">
              <div className="form-group">
                <label style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
                  Escanee el código o escríbalo manualmente:
                </label>
                <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.4rem' }}>
                  <input
                    type="text"
                    autoFocus
                    className="inv-form-input font-mono"
                    placeholder="Ej: 7751234567890 o PRD-000001..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                  />
                  <button type="submit" className="btn-lg-primary" disabled={isScanning}>
                    {isScanning ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>
              </div>
            </form>

            {scanError && (
              <div className="alert-error" style={{ marginTop: '1rem' }}>
                <AlertCircle size={16} />
                <span>{scanError}</span>
              </div>
            )}

            {scanResult && (
              <div style={{ marginTop: '1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <span className="badge-pill badge-green">
                    {scanResult.barcode_source === 'product' ? 'Código de Producto' : 'Código de Presentación'}
                  </span>
                  <span className="font-mono" style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {scanResult.matched_barcode}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <div className="prod-thumb-box" style={{ width: '60px', height: '60px' }}>
                    {scanResult.product.image_url ? (
                      <img src={scanResult.product.image_url} alt="" className="prod-thumb-img" />
                    ) : (
                      <span className="prod-thumb-placeholder">📦</span>
                    )}
                  </div>
                  <div>
                    <h4 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{scanResult.product.name}</h4>
                    <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                      Código: <strong>{scanResult.product.internal_code}</strong> &bull; Categoría: {scanResult.product.category?.name || 'Genérico'}
                    </div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#16a34a', marginTop: '0.25rem' }}>
                      S/ {scanResult.product.public_price.toFixed(2)}
                    </div>
                  </div>
                </div>

                {scanResult.matched_presentation && (
                  <div style={{ marginTop: '0.75rem', padding: '0.6rem', background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.88rem' }}>
                    <strong>Presentación:</strong> {scanResult.matched_presentation.name} (S/ {scanResult.matched_presentation.price.toFixed(2)})
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <button
                    onClick={() => {
                      setIsScannerOpen(false);
                      handleOpenEdit(scanResult.product);
                    }}
                    className="btn-tbl-edit"
                  >
                    <Edit2 size={14} />
                    <span>Editar Producto</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
