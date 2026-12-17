import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import type { Company } from '../types';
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
  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const fetchCompanies = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const activeParam = activeFilter === 'all' ? undefined : activeFilter === 'active';
      const res = await api.getCompanies({ search, active: activeParam });
      setCompanies(res.companies);
    } catch (err: any) {
      setError(err.message || 'Error al cargar proveedores');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies();
  }, [search, activeFilter]);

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
      fetchCompanies();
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
      fetchCompanies();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar estado del proveedor');
    }
  };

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
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* Píldoras de estado */}
          <div className="filter-pills-row">
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setActiveFilter('all')}
            >
              Todos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'active' ? 'active' : ''}`}
              onClick={() => setActiveFilter('active')}
            >
              Activos
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${activeFilter === 'inactive' ? 'active' : ''}`}
              onClick={() => setActiveFilter('inactive')}
            >
              Inactivos
            </button>
          </div>

          <button
            onClick={fetchCompanies}
            className="btn-icon"
            title="Recargar proveedores"
          >
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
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

      {/* Tabla Limpia y Luminosa de Proveedores */}
      <div className="products-card-table">
        <table className="products-table-clean">
          <thead>
            <tr>
              <th style={{ width: '130px' }}>RUC</th>
              <th>Razón Social</th>
              <th>Nombre Comercial</th>
              <th>Contacto</th>
              <th>Teléfono</th>
              <th>Correo</th>
              <th>Estado</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  Cargando proveedores...
                </td>
              </tr>
            ) : companies.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  No se encontraron proveedores registrados.
                </td>
              </tr>
            ) : (
              companies.map((comp) => (
                <tr key={comp.id} className={!comp.active ? 'row-inactive' : ''}>
                  <td className="font-mono font-medium" style={{ color: '#0f172a' }}>
                    {comp.ruc}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.98rem' }}>
                      {comp.business_name}
                    </div>
                    {comp.address && (
                      <div style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.15rem' }}>
                        <MapPin size={12} /> {comp.address}
                      </div>
                    )}
                  </td>
                  <td>
                    {comp.trade_name ? (
                      <span style={{ fontWeight: 500, color: '#334155' }}>{comp.trade_name}</span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                    )}
                  </td>
                  <td>
                    {comp.contact_name ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
                        <UserIcon size={14} style={{ color: '#64748b' }} />
                        {comp.contact_name}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                    )}
                  </td>
                  <td>
                    {comp.phone ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
                        <Phone size={14} style={{ color: '#64748b' }} />
                        {comp.phone}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                    )}
                  </td>
                  <td>
                    {comp.email ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155' }}>
                        <Mail size={14} style={{ color: '#64748b' }} />
                        {comp.email}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                    )}
                  </td>
                  <td>
                    {comp.active ? (
                      <span className="badge-pill badge-green">Activo</span>
                    ) : (
                      <span className="badge-pill badge-red">Inactivo</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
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
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
