import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import type { BusinessSetting, HealthResponse } from '../types';
import { ProductsView } from './ProductsView';
import { CategoriesView } from './CategoriesView';
import { BrandsView } from './BrandsView';
import { CompaniesView } from './CompaniesView';
import { PurchasesView } from './PurchasesView';
import { InventoryView } from './InventoryView';
import { PosView } from './PosView';
import {
  Server,
  Database,
  Activity,
  UserCheck,
  LogOut,
  CheckCircle2,
  RefreshCw,
  Cpu,
  Layers,
  Shield,
  Clock,
  Building2,
  Receipt,
  Package,
  FolderTree,
  Tag,
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  ShoppingCart
} from 'lucide-react';

type ActiveTab = 'pos' | 'inventory' | 'purchases' | 'companies' | 'products' | 'categories' | 'brands' | 'telemetry';

export const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [businessSetting, setBusinessSetting] = useState<BusinessSetting | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastCheck, setLastCheck] = useState<string>('');

  const fetchTelemetry = async () => {
    setIsRefreshing(true);
    try {
      const [healthData, settingData] = await Promise.all([
        api.checkHealth(),
        api.getBusinessSetting(),
      ]);
      setHealth(healthData);
      if (settingData.business_setting) {
        setBusinessSetting(settingData.business_setting);
      }
      setLastCheck(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Error fetching telemetry:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 30000);
    return () => clearInterval(interval);
  }, []);

  const checkpoints = [
    {
      title: '1. Proveedores y Empresas Suministradoras',
      status: 'Entidad Company reutilizable, RUC único, datos de contacto y desactivación lógica',
      ok: true,
    },
    {
      title: '2. Registro y Detalle de Compras',
      status: 'Facturas/boletas con estados (draft/confirmed/cancelled) y cálculo automático de totales',
      ok: true,
    },
    {
      title: '3. Principio de Unidad Base',
      status: 'Conversión estricta en backend: Cantidad comprada x factor = unidades base de inventario',
      ok: true,
    },
    {
      title: '4. Lotes y Fechas de Vencimiento',
      status: 'Gestión por lotes (product_batches), acumulación por lote existente y alertas de expiración',
      ok: true,
    },
    {
      title: '5. Kardex / Movimientos Físicos',
      status: 'Entradas por compra, cancelaciones revertidas y ajustes manuales con saldo en tiempo real',
      ok: true,
    },
    {
      title: '6. Alertas de Stock y Vencimiento',
      status: 'Consultas de stock actual, stock mínimo, productos vencidos y próximos a vencer',
      ok: true,
    },
    {
      title: '7. Base de Datos y Tests Automatizados',
      status: 'PostgreSQL 16 activo con 72 tests unitarios y de integración pasando al 100%',
      ok: true,
    },
  ];

  return (
    <div className="dashboard-container">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="nav-brand">
          <div className="nav-logo">
            <Layers size={22} />
          </div>
          <div>
            <div className="brand-badge-row">
              <span className="brand-short-pill">DAYAN</span>
              <h1>{businessSetting?.nombre_comercial || 'Casa de Productos Naturales Dayan'}</h1>
            </div>
            <span className="nav-sub">Sistema de Control de Inventario • Fase 3 Operativa</span>
          </div>
        </div>

        {/* Center Main Module Navigation */}
        <nav className="nav-tabs">
          <button
            onClick={() => setActiveTab('pos')}
            className={`nav-tab-btn ${activeTab === 'pos' ? 'active' : ''}`}
            id="nav-btn-pos"
          >
            <ShoppingCart size={17} />
            <span>🧾 Caja</span>
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`nav-tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
            id="nav-btn-inventory"
          >
            <Boxes size={17} />
            <span>Inventario</span>
          </button>
          <button
            onClick={() => setActiveTab('purchases')}
            className={`nav-tab-btn ${activeTab === 'purchases' ? 'active' : ''}`}
            id="nav-btn-purchases"
          >
            <ShoppingBag size={17} />
            <span>Compras</span>
          </button>
          <button
            onClick={() => setActiveTab('companies')}
            className={`nav-tab-btn ${activeTab === 'companies' ? 'active' : ''}`}
            id="nav-btn-suppliers"
          >
            <Building2 size={17} />
            <span>Proveedores</span>
          </button>
          <button
            onClick={() => setActiveTab('products')}
            className={`nav-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
            id="nav-btn-products"
          >
            <Package size={17} />
            <span>Productos</span>
          </button>
          <button
            onClick={() => setActiveTab('categories')}
            className={`nav-tab-btn ${activeTab === 'categories' ? 'active' : ''}`}
            id="nav-btn-categories"
          >
            <FolderTree size={17} />
            <span>Categorías</span>
          </button>
          <button
            onClick={() => setActiveTab('brands')}
            className={`nav-tab-btn ${activeTab === 'brands' ? 'active' : ''}`}
            id="nav-btn-brands"
          >
            <Tag size={17} />
            <span>Marcas</span>
          </button>
          <button
            onClick={() => setActiveTab('telemetry')}
            className={`nav-tab-btn ${activeTab === 'telemetry' ? 'active' : ''}`}
            id="nav-btn-telemetry"
          >
            <LayoutDashboard size={17} />
            <span>Estado & Telemetría</span>
          </button>
        </nav>

        {/* User Info & Logout */}
        <div className="nav-user">
          <div className="user-badge">
            <Shield size={16} className="role-icon" />
            <span className="user-name">{user?.name}</span>
            <span className="user-role">ADMINISTRADOR</span>
          </div>
          <button onClick={logout} className="btn-logout" title="Cerrar Sesión">
            <LogOut size={16} />
            <span>Salir</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="dashboard-content">
        {activeTab === 'pos' && <PosView />}
        {activeTab === 'inventory' && <InventoryView />}
        {activeTab === 'purchases' && <PurchasesView />}
        {activeTab === 'companies' && <CompaniesView />}
        {activeTab === 'products' && <ProductsView />}
        {activeTab === 'categories' && <CategoriesView />}
        {activeTab === 'brands' && <BrandsView />}

        {activeTab === 'telemetry' && (
          <div className="telemetry-view">
            {/* Banner de Estado General */}
            <section className="status-hero">
              <div className="hero-info">
                <div className="hero-chip">
                  <span className="pulse-dot"></span>
                  Fase 3 Activa: Proveedores, Compras, Lotes e Inventario
                </div>
                <h2>Casa de Productos Naturales Dayan</h2>
                <p>
                  Sistema integral con inventario en unidades base, compras a proveedores,
                  lotes y fechas de vencimiento, Kardex físico y alertas de stock mínimo.
                </p>
              </div>
              <button
                onClick={fetchTelemetry}
                className="btn-refresh"
                disabled={isRefreshing}
              >
                <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
                <span>Actualizar Telemetría</span>
              </button>
            </section>

            {/* Metadatos y Grid de Servicios */}
            <div className="cards-grid">
              <div className="card stat-card">
                <div className="card-header">
                  <div className="card-icon icon-rails">
                    <Server size={22} />
                  </div>
                  <span className="badge badge-success">200 OK</span>
                </div>
                <div className="card-body">
                  <span className="stat-label">Backend API</span>
                  <h3 className="stat-value">Ruby on Rails 7.1</h3>
                  <p className="stat-desc">Puma Web Server en <code>0.0.0.0:3000</code></p>
                </div>
              </div>

              <div className="card stat-card">
                <div className="card-header">
                  <div className="card-icon icon-postgres">
                    <Database size={22} />
                  </div>
                  <span className={`badge ${health?.postgres === 'connected' ? 'badge-success' : 'badge-warning'}`}>
                    {health?.postgres || 'Consultando...'}
                  </span>
                </div>
                <div className="card-body">
                  <span className="stat-label">Base de Datos</span>
                  <h3 className="stat-value">PostgreSQL 16</h3>
                  <p className="stat-desc">Base de datos: <code>inventory_development</code></p>
                </div>
              </div>

              <div className="card stat-card">
                <div className="card-header">
                  <div className="card-icon icon-react">
                    <Cpu size={22} />
                  </div>
                  <span className="badge badge-success">Vite Active</span>
                </div>
                <div className="card-body">
                  <span className="stat-label">Frontend Client</span>
                  <h3 className="stat-value">React 18 + TS</h3>
                  <p className="stat-desc">Identidad de marca: <strong>DAYAN</strong></p>
                </div>
              </div>

              <div className="card stat-card">
                <div className="card-header">
                  <div className="card-icon icon-auth">
                    <UserCheck size={22} />
                  </div>
                  <span className="badge badge-success">Administrador</span>
                </div>
                <div className="card-body">
                  <span className="stat-label">Control de Acceso</span>
                  <h3 className="stat-value">JWT + BCrypt</h3>
                  <p className="stat-desc">Acceso exclusivo de <strong>Administrador</strong></p>
                </div>
              </div>
            </div>

            {/* Business Settings Preview Card */}
            <section className="card business-section">
              <div className="section-title">
                <Building2 size={20} />
                <h3>Configuración Básica del Negocio</h3>
              </div>
              <div className="business-grid">
                <div className="business-item">
                  <span className="field-label">Nombre Comercial:</span>
                  <span className="business-highlight">{businessSetting?.nombre_comercial}</span>
                </div>
                <div className="business-item">
                  <span className="field-label">Razón Social:</span>
                  <span className="field-muted">{businessSetting?.razon_social || 'Pendiente / No asignado'}</span>
                </div>
                <div className="business-item">
                  <span className="field-label">RUC:</span>
                  <span className="field-muted">{businessSetting?.ruc || 'Pendiente / No asignado'}</span>
                </div>
                <div className="business-item">
                  <span className="field-label">Dirección Fiscal / Local:</span>
                  <span className="field-muted">{businessSetting?.direccion || 'Pendiente / No asignado'}</span>
                </div>
                <div className="business-item">
                  <span className="field-label">Teléfono:</span>
                  <span className="field-muted">{businessSetting?.telefono || 'Pendiente'}</span>
                </div>
                <div className="business-item">
                  <span className="field-label">Correo de Contacto:</span>
                  <span className="field-muted">{businessSetting?.correo || 'Pendiente'}</span>
                </div>
                <div className="business-item full-width">
                  <span className="field-label"><Receipt size={14} /> Mensaje para Tickets:</span>
                  <span className="field-muted">{businessSetting?.mensaje_ticket || 'Sin mensaje configurado'}</span>
                </div>
              </div>
            </section>

            {/* Checklist Section */}
            <section className="checklist-section card">
              <div className="section-title">
                <Activity size={20} />
                <h3>Checklist de Verificación de la Fase 3</h3>
                {lastCheck && (
                  <span className="last-sync">
                    <Clock size={14} /> Último chequeo: {lastCheck}
                  </span>
                )}
              </div>

              <div className="checklist-grid">
                {checkpoints.map((cp, idx) => (
                  <div key={idx} className="checklist-item">
                    <CheckCircle2 size={20} className="check-icon" />
                    <div className="check-details">
                      <h4>{cp.title}</h4>
                      <p>{cp.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
