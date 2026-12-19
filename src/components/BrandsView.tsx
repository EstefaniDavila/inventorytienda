import React, { useState, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Brand } from '../types';
import { useDebounce } from '../hooks/useDebounce';
import { DataTable, type DataTableColumnDef as ColumnDef } from './DataTable';
import { PaginationControls } from './PaginationControls';
import { resolvePaginatedData } from '../utils/pagination';
import {
  Plus,
  Search,
  Edit2,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  Tag,
} from 'lucide-react';

export const BrandsView: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    active: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const activeParam = activeFilter === 'all' ? undefined : activeFilter === 'active';

  const {
    data,
    isLoading,
    isFetching,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['brands', { page, search: debouncedSearch, active: activeFilter }],
    queryFn: () => api.getBrands({ search: debouncedSearch, active: activeParam, page, per_page: 10 }),
    placeholderData: keepPreviousData,
  });

  const { items: brands, pagination } = resolvePaginatedData(
    data?.brands ?? [],
    data?.pagination,
    page,
    10
  );
  const error = queryError ? (queryError as Error).message : null;

  const invalidateBrands = () => {
    queryClient.invalidateQueries({ queryKey: ['brands'] });
    queryClient.invalidateQueries({ queryKey: ['brands-select'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
  };

  const handleOpenCreate = () => {
    setEditingBrand(null);
    setFormData({ name: '', description: '', active: true });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (brand: Brand) => {
    setEditingBrand(brand);
    setFormData({
      name: brand.name,
      description: brand.description || '',
      active: brand.active,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('El nombre de la marca es obligatorio');
      return;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      if (editingBrand) {
        await api.updateBrand(editingBrand.id, formData);
      } else {
        await api.createBrand(formData);
      }
      setIsModalOpen(false);
      invalidateBrands();
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar la marca');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (brand: Brand) => {
    const actionText = brand.active ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Estás seguro de ${actionText} la marca "${brand.name}"?`)) {
      return;
    }

    try {
      if (brand.active) {
        await api.deleteBrand(brand.id);
      } else {
        await api.updateBrand(brand.id, { active: true });
      }
      invalidateBrands();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar estado de la marca');
    }
  };

  const columns = useMemo<ColumnDef<Brand, any>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        cell: ({ row }) => (
          <span className="font-mono text-sm" style={{ color: '#64748b' }}>
            #{row.original.id}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Nombre de Marca',
        cell: ({ row }) => (
          <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Descripción / Procedencia',
        cell: ({ row }) => (
          <span style={{ color: '#475569' }}>{row.original.description || '—'}</span>
        ),
      },
      {
        accessorKey: 'products_count',
        header: 'Productos Asociados',
        cell: ({ row }) => (
          <span
            className="badge-pill badge-green"
            style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }}
          >
            {row.original.products_count ?? 0} productos
          </span>
        ),
      },
      {
        accessorKey: 'active',
        header: 'Estado',
        cell: ({ row }) =>
          row.original.active ? (
            <span className="badge-pill badge-green">Activa</span>
          ) : (
            <span className="badge-pill badge-red">Inactiva</span>
          ),
      },
      {
        id: 'actions',
        header: () => <div style={{ textAlign: 'right' }}>Acciones</div>,
        cell: ({ row }) => {
          const b = row.original;
          return (
            <div style={{ textAlign: 'right' }}>
              <div className="prod-action-btn-row">
                <button
                  onClick={() => handleOpenEdit(b)}
                  className="btn-tbl-edit"
                  title="Editar marca"
                >
                  <Edit2 size={14} />
                  <span>Editar</span>
                </button>
                <button
                  onClick={() => handleToggleActive(b)}
                  className={b.active ? 'btn-tbl-deact' : 'btn-tbl-act'}
                  title={b.active ? 'Desactivar marca' : 'Activar marca'}
                >
                  {b.active ? (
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
    ],
    []
  );

  return (
    <div className="catalog-container">
      {/* Encabezado */}
      <div className="catalog-header-clean">
        <div>
          <h1 className="catalog-header-title">Marcas y Fabricantes</h1>
          <p className="catalog-header-desc">
            Administra los fabricantes y líneas comerciales de productos naturales
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="btn-lg-primary"
          id="btn-create-brand"
        >
          <Plus size={18} />
          <span>+ Nueva marca</span>
        </button>
      </div>

      {/* Barra de Filtros */}
      <div className="filter-bar-clean">
        <div className="search-input-clean">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Buscar por marca o laboratorio..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="filter-pills-row">
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('all');
                setPage(1);
              }}
            >
              Todos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'active' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('active');
                setPage(1);
              }}
            >
              Activos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'inactive' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('inactive');
                setPage(1);
              }}
            >
              Inactivos
            </button>
          </div>

          <button
            onClick={() => refetch()}
            className="btn-icon"
            title="Recargar marcas"
          >
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-error" style={{ marginBottom: '1.5rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla con TanStack Table + Paginación 10 en 10 */}
      <div className="products-card-table">
        <DataTable
          data={brands}
          columns={columns}
          wrapClassName=""
          tableClassName="products-table-clean"
          isLoading={isLoading}
          emptyMessage="No se encontraron marcas registradas."
          getRowClassName={(b) => (!b.active ? 'row-inactive' : '')}
        />
        <PaginationControls
          pagination={pagination}
          currentCount={brands.length}
          itemLabel="marcas"
          isFetching={isFetching}
          onPageChange={setPage}
        />
      </div>

      {/* Modal Crear / Editar Marca */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Tag size={22} className="text-primary" />
                <div>
                  <h2 className="modal-title">
                    {editingBrand ? 'Editar Marca' : 'Nueva Marca'}
                  </h2>
                  <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Ingrese el nombre y procedencia del fabricante o marca comercial.
                  </p>
                </div>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="modal-close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-form">
                {formError && (
                  <div className="alert-error">
                    <AlertCircle size={18} />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">
                    Nombre de la marca / laboratorio *
                  </label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="Ej: Tiens, Shadai, Bionaturista, Fitana..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Descripción / Procedencia</label>
                  <textarea
                    rows={3}
                    className="form-input"
                    style={{ height: 'auto' }}
                    placeholder="Detalles sobre el fabricante, procedencia o certificaciones..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                <label className="form-checkbox-clean">
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  />
                  <span>Marca activa en el catálogo</span>
                </label>
              </div>

              <div className="modal-actions">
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
                  id="btn-save-brand"
                >
                  {isSaving ? 'Guardando...' : editingBrand ? 'Actualizar marca' : 'Guardar marca'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
