import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import type { Brand } from '../types';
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
  const [brands, setBrands] = useState<Brand[]>([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const fetchBrands = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const activeParam = activeFilter === 'all' ? undefined : activeFilter === 'active';
      const res = await api.getBrands({ search, active: activeParam });
      setBrands(res.brands);
    } catch (err: any) {
      setError(err.message || 'Error al cargar marcas');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, [search, activeFilter]);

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
      fetchBrands();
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
      fetchBrands();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar estado de la marca');
    }
  };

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
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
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
            onClick={fetchBrands}
            className="btn-icon"
            title="Recargar marcas"
          >
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-error" style={{ marginBottom: '1.5rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla */}
      <div className="products-card-table">
        <table className="products-table-clean">
          <thead>
            <tr>
              <th style={{ width: '80px' }}>ID</th>
              <th>Nombre de Marca</th>
              <th>Descripción / Procedencia</th>
              <th>Productos Asociados</th>
              <th>Estado</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  Cargando marcas...
                </td>
              </tr>
            ) : brands.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  No se encontraron marcas registradas.
                </td>
              </tr>
            ) : (
              brands.map((b) => (
                <tr key={b.id} className={!b.active ? 'row-inactive' : ''}>
                  <td className="font-mono text-sm" style={{ color: '#64748b' }}>#{b.id}</td>
                  <td style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>{b.name}</td>
                  <td style={{ color: '#475569' }}>{b.description || '—'}</td>
                  <td>
                    <span className="badge-pill badge-green" style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }}>
                      {b.products_count ?? 0} productos
                    </span>
                  </td>
                  <td>
                    {b.active ? (
                      <span className="badge-pill badge-green">Activa</span>
                    ) : (
                      <span className="badge-pill badge-red">Inactiva</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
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
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
