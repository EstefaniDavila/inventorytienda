import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import type { Category } from '../types';
import {
  Plus,
  Search,
  Edit2,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  FolderTree,
} from 'lucide-react';

export const CategoriesView: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    active: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchCategories = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const activeParam = activeFilter === 'all' ? undefined : activeFilter === 'active';
      const res = await api.getCategories({ search, active: activeParam });
      setCategories(res.categories);
    } catch (err: any) {
      setError(err.message || 'Error al cargar categorías');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [search, activeFilter]);

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setFormData({ name: '', description: '', active: true });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name,
      description: cat.description || '',
      active: cat.active,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('El nombre de la categoría es obligatorio');
      return;
    }

    setIsSaving(true);
    setFormError(null);
    try {
      if (editingCategory) {
        await api.updateCategory(editingCategory.id, formData);
      } else {
        await api.createCategory(formData);
      }
      setIsModalOpen(false);
      fetchCategories();
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar categoría');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (cat: Category) => {
    const actionText = cat.active ? 'desactivar' : 'activar';
    if (!window.confirm(`¿Estás seguro de ${actionText} la categoría "${cat.name}"?`)) {
      return;
    }

    try {
      if (cat.active) {
        await api.deleteCategory(cat.id);
      } else {
        await api.updateCategory(cat.id, { active: true });
      }
      fetchCategories();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar estado de la categoría');
    }
  };

  return (
    <div className="catalog-container">
      {/* Encabezado */}
      <div className="catalog-header-clean">
        <div>
          <h1 className="catalog-header-title">Categorías</h1>
          <p className="catalog-header-desc">
            Organiza el catálogo de productos por familias naturales y especialidades
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="btn-lg-primary"
          id="btn-create-category"
        >
          <Plus size={18} />
          <span>+ Nueva categoría</span>
        </button>
      </div>

      {/* Barra de Filtros */}
      <div className="filter-bar-clean">
        <div className="search-input-clean">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Buscar por nombre o descripción..."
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
            onClick={fetchCategories}
            className="btn-icon"
            title="Recargar categorías"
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
              <th>Nombre de Categoría</th>
              <th>Descripción</th>
              <th>Productos Vinculados</th>
              <th>Estado</th>
              <th style={{ textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  Cargando categorías...
                </td>
              </tr>
            ) : categories.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  No se encontraron categorías registradas.
                </td>
              </tr>
            ) : (
              categories.map((cat) => (
                <tr key={cat.id} className={!cat.active ? 'row-inactive' : ''}>
                  <td className="font-mono text-sm" style={{ color: '#64748b' }}>#{cat.id}</td>
                  <td style={{ fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>{cat.name}</td>
                  <td style={{ color: '#475569' }}>{cat.description || '—'}</td>
                  <td>
                    <span className="badge-pill badge-green" style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }}>
                      {cat.products_count ?? 0} productos
                    </span>
                  </td>
                  <td>
                    {cat.active ? (
                      <span className="badge-pill badge-green">Activa</span>
                    ) : (
                      <span className="badge-pill badge-red">Inactiva</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="prod-action-btn-row">
                      <button
                        onClick={() => handleOpenEdit(cat)}
                        className="btn-tbl-edit"
                        title="Editar categoría"
                      >
                        <Edit2 size={14} />
                        <span>Editar</span>
                      </button>
                      <button
                        onClick={() => handleToggleActive(cat)}
                        className={cat.active ? 'btn-tbl-deact' : 'btn-tbl-act'}
                        title={cat.active ? 'Desactivar categoría' : 'Activar categoría'}
                      >
                        {cat.active ? (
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

      {/* Modal Crear / Editar Categoría */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-container" style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <FolderTree size={22} className="text-primary" />
                <div>
                  <h2 className="modal-title">
                    {editingCategory ? 'Editar Categoría' : 'Nueva Categoría'}
                  </h2>
                  <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Ingrese el nombre y descripción para clasificar los productos.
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
                    Nombre de la categoría *
                  </label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="Ej: Suplementos, Jarabes, Mieles, Vitaminas..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Descripción</label>
                  <textarea
                    rows={3}
                    className="form-input"
                    style={{ height: 'auto' }}
                    placeholder="Breve detalle de los productos incluidos en esta categoría..."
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
                  <span>Categoría activa en el catálogo</span>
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
                  id="btn-save-category"
                >
                  {isSaving ? 'Guardando...' : editingCategory ? 'Actualizar categoría' : 'Guardar categoría'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
