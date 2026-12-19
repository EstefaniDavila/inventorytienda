import React, { useState, useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Company } from '../types';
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
  Phone,
  Mail,
  User as UserIcon,
  Building2,
  MapPin,
} from 'lucide-react';

export const CompaniesView: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [formData, setFormData] = useState({
    ruc: '',
    business_name: '',
    trade_name: '',
    contact_name: '',
    phone: '',
    email: '',
    address: '',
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
    queryKey: ['companies', { page, search: debouncedSearch, active: activeFilter }],
    queryFn: () => api.getCompanies({ search: debouncedSearch, active: activeParam, page, per_page: 10 }),
    placeholderData: keepPreviousData,
  });

  const { items: companies, pagination } = resolvePaginatedData(
    data?.companies ?? [],
    data?.pagination,
    page,
    10
  );
  const error = queryError ? (queryError as Error).message : null;

  const invalidateCompanies = () => {
    queryClient.invalidateQueries({ queryKey: ['companies'] });
    queryClient.invalidateQueries({ queryKey: ['companies-select'] });
  };

  const handleOpenCreate = () => {
    setEditingCompany(null);
    setFormData({
      ruc: '',
      business_name: '',
      trade_name: '',
      contact_name: '',
      phone: '',
      email: '',
      address: '',
      active: true,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (comp: Company) => {
    setEditingCompany(comp);
    setFormData({
      ruc: comp.ruc || '',
      business_name: comp.business_name,
      trade_name: comp.trade_name || '',
      contact_name: comp.contact_name || '',
      phone: comp.phone || '',
      email: comp.email || '',
      address: comp.address || '',
      active: comp.active,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.ruc.trim()) {
      setFormError('El RUC es obligatorio para registrar un proveedor');
      return;
    }
    if (!formData.business_name.trim()) {
      setFormError('La Razón Social es obligatoria');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      if (editingCompany) {
        await api.updateCompany(editingCompany.id, formData);
      } else {
        await api.createCompany(formData);
      }
      setIsModalOpen(false);
      invalidateCompanies();
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar proveedor');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (comp: Company) => {
    const actionText = comp.active ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Estás seguro de ${actionText} al proveedor "${comp.business_name}"?`)) {
      return;
    }

    try {
      if (comp.active) {
        await api.deleteCompany(comp.id);
      } else {
        await api.updateCompany(comp.id, { active: true });
      }
      invalidateCompanies();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar estado del proveedor');
    }
  };

  const columns = useMemo<ColumnDef<Company, any>[]>(
    () => [
      {
        accessorKey: 'ruc',
        header: 'RUC',
        cell: ({ row }) => (
          <span className="font-mono font-medium" style={{ color: '#0f172a' }}>
            {row.original.ruc}
          </span>
        ),
      },
      {
        accessorKey: 'business_name',
        header: 'Razón Social',
        cell: ({ row }) => {
          const comp = row.original;
          return (
            <div>
              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.98rem' }}>
                {comp.business_name}
              </div>
              {comp.address && (
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: '#64748b',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    marginTop: '0.15rem',
                  }}
                >
                  <MapPin size={12} /> {comp.address}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'trade_name',
        header: 'Nombre Comercial',
        cell: ({ row }) =>
          row.original.trade_name ? (
            <span style={{ fontWeight: 500, color: '#334155' }}>{row.original.trade_name}</span>
          ) : (
            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
          ),
      },
      {
        accessorKey: 'contact_name',
        header: 'Contacto',
        cell: ({ row }) =>
          row.original.contact_name ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
              <UserIcon size={14} style={{ color: '#64748b' }} />
              {row.original.contact_name}
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
          ),
      },
      {
        accessorKey: 'phone',
        header: 'Teléfono',
        cell: ({ row }) =>
          row.original.phone ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
              <Phone size={14} style={{ color: '#64748b' }} />
              {row.original.phone}
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
          ),
      },
      {
        accessorKey: 'email',
        header: 'Correo',
        cell: ({ row }) =>
          row.original.email ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
              <Mail size={14} style={{ color: '#64748b' }} />
              {row.original.email}
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
          ),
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
          const comp = row.original;
          return (
            <div style={{ textAlign: 'right' }}>
              <div className="prod-action-btn-row">
                <button
                  onClick={() => handleOpenEdit(comp)}
                  className="btn-tbl-edit"
                  title="Editar proveedor"
                >
                  <Edit2 size={14} />
                  <span>Editar</span>
                </button>
                <button
                  onClick={() => handleToggleStatus(comp)}
                  className={comp.active ? 'btn-tbl-deact' : 'btn-tbl-act'}
                  title={comp.active ? 'Desactivar proveedor' : 'Activar proveedor'}
                >
                  {comp.active ? (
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
      {/* Encabezado Principal */}
      <div className="catalog-header-clean">
        <div>
          <h1 className="catalog-header-title">Proveedores</h1>
          <p className="catalog-header-desc">
            Gestión de empresas suministradoras y datos de contacto de proveedores
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="btn-lg-primary"
          id="btn-create-supplier"
        >
          <Plus size={18} />
          <span>+ Nuevo proveedor</span>
        </button>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div className="filter-bar-clean">
        <div className="search-input-clean">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Buscar por RUC, razón social, nombre comercial o contacto..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* Píldoras de estado */}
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
            title="Recargar proveedores"
          >
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Alerta de Error */}
      {error && (
        <div className="alert-error" style={{ marginBottom: '1.5rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla Limpia y Luminosa de Proveedores con TanStack Table */}
      <div className="products-card-table">
        <DataTable
          data={companies}
          columns={columns}
          wrapClassName=""
          tableClassName="products-table-clean"
          isLoading={isLoading}
          emptyMessage="No se encontraron proveedores registrados."
          getRowClassName={(comp) => (!comp.active ? 'row-inactive' : '')}
        />
        <PaginationControls
          pagination={pagination}
          currentCount={companies.length}
          itemLabel="proveedores"
          isFetching={isFetching}
          onPageChange={setPage}
        />
      </div>

      {/* Modal Crear / Editar Proveedor (Rediseño en 2 Columnas) */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '720px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Building2 size={24} className="text-primary" />
                <div>
                  <h2 className="modal-title">
                    {editingCompany ? 'Editar Proveedor' : 'Nuevo Proveedor'}
                  </h2>
                  <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Ingrese los datos tributarios y de contacto de la empresa suministradora.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="modal-close-btn"
                title="Cerrar modal"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-form">
                {formError && (
                  <div className="alert-error">
                    <AlertCircle size={18} />
                    <span>{formError}</span>
                  </div>
                )}

                {/* SECCIÓN 1: Información de la empresa */}
                <div>
                  <div className="form-section-title">
                    <Building2 size={18} />
                    <span>Información de la empresa</span>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">
                        RUC *
                      </label>
                      <input
                        type="text"
                        className="form-input font-mono"
                        placeholder="20XXXXXXXXX"
                        maxLength={11}
                        value={formData.ruc}
                        onChange={(e) => setFormData({ ...formData, ruc: e.target.value.replace(/\D/g, '') })}
                        required
                        autoFocus
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        Nombre comercial
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Ej. Dayan Natural"
                        value={formData.trade_name}
                        onChange={(e) => setFormData({ ...formData, trade_name: e.target.value })}
                      />
                    </div>

                    <div className="form-group form-group-full">
                      <label className="form-label">
                        Razón social *
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Ej. Distribuidora Natural Dayan S.A.C."
                        value={formData.business_name}
                        onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 2: Contacto */}
                <div>
                  <div className="form-section-title">
                    <UserIcon size={18} />
                    <span>Contacto</span>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">
                        Persona de contacto
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Ej. Juan Pérez"
                        value={formData.contact_name}
                        onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        Teléfono
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Ej. 987654321"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </div>

                    <div className="form-group form-group-full">
                      <label className="form-label">
                        Correo electrónico
                      </label>
                      <input
                        type="email"
                        className="form-input"
                        placeholder="ventas@proveedor.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>

                    <div className="form-group form-group-full">
                      <label className="form-label">
                        Dirección fiscal / almacén
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Av. Los Fresnos 123, Lima"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      />
                    </div>
                  </div>

                  <label className="form-checkbox-clean">
                    <input
                      type="checkbox"
                      checked={formData.active}
                      onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                    />
                    <span>Proveedor activo en el sistema</span>
                  </label>
                </div>
              </div>

              {/* Pie con Botones Grandes */}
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
                  id="btn-save-supplier"
                >
                  {isSaving ? 'Guardando...' : editingCompany ? 'Actualizar proveedor' : 'Guardar proveedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
