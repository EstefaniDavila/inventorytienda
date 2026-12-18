import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import type { BusinessSetting } from '../types';
import { ProductsView } from './ProductsView';
import { CategoriesView } from './CategoriesView';
import { BrandsView } from './BrandsView';
import { CompaniesView } from './CompaniesView';
import { PurchasesView } from './PurchasesView';
import { InventoryView } from './InventoryView';
import { PosView } from './PosView';
import { ExpensesView } from './ExpensesView';
import {
  LogOut,
  Shield,
  Building2,
  Package,
  FolderTree,
  Tag,
  ShoppingBag,
  Boxes,
  ShoppingCart,
  Wallet
} from 'lucide-react';

type ActiveTab = 'pos' | 'products' | 'categories' | 'brands' | 'inventory' | 'purchases' | 'expenses' | 'companies';

export const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [businessSetting, setBusinessSetting] = useState<BusinessSetting | null>(null);

  useEffect(() => {
    const loadSetting = async () => {
      try {
        const settingData = await api.getBusinessSetting();
        if (settingData.business_setting) {
          setBusinessSetting(settingData.business_setting);
        }
      } catch (err) {
        console.error('Error fetching business setting:', err);
      }
    };
    loadSetting();
  }, []);

  return (
    <div className="dashboard-container">
      {/* Top Navbar */}
      <header className="navbar">
        <div className="nav-brand">
          <div className="nav-logo" style={{ padding: 0, overflow: 'hidden' }}>
            <img
              src="/logo-tienda.png"
              alt="Logo Casa de Productos Naturales Dayan"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
          <div>
            <div className="brand-badge-row">
              <span className="brand-short-pill">DAYAN</span>
              <h1>{businessSetting?.nombre_comercial || 'Casa de Productos Naturales Dayan'}</h1>
            </div>
            <span className="nav-sub">Sistema de Ventas e Inventario</span>
          </div>
        </div>

        {/* Center Main Module Navigation */}
        <nav className="nav-tabs">
          <button
            onClick={() => setActiveTab('pos')}
            className={`nav-tab-btn ${activeTab === 'pos' ? 'active' : ''}`}
            id="nav-btn-pos"
          >
            <ShoppingCart size={18} />
            <span>Caja</span>
          </button>
          <button
            onClick={() => setActiveTab('products')}
            className={`nav-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
            id="nav-btn-products"
          >
            <Package size={18} />
            <span>Productos</span>
          </button>
          <button
            onClick={() => setActiveTab('categories')}
            className={`nav-tab-btn ${activeTab === 'categories' ? 'active' : ''}`}
            id="nav-btn-categories"
          >
            <FolderTree size={18} />
            <span>Categorías</span>
          </button>
          <button
            onClick={() => setActiveTab('brands')}
            className={`nav-tab-btn ${activeTab === 'brands' ? 'active' : ''}`}
            id="nav-btn-brands"
          >
            <Tag size={18} />
            <span>Marcas</span>
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`nav-tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
            id="nav-btn-inventory"
          >
            <Boxes size={18} />
            <span>Inventario</span>
          </button>
          <button
            onClick={() => setActiveTab('purchases')}
            className={`nav-tab-btn ${activeTab === 'purchases' ? 'active' : ''}`}
            id="nav-btn-purchases"
          >
            <ShoppingBag size={18} />
            <span>Compras</span>
          </button>
          <button
            onClick={() => setActiveTab('expenses')}
            className={`nav-tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
            id="nav-btn-expenses"
          >
            <Wallet size={18} />
            <span>Gastos</span>
          </button>
          <button
            onClick={() => setActiveTab('companies')}
            className={`nav-tab-btn ${activeTab === 'companies' ? 'active' : ''}`}
            id="nav-btn-suppliers"
          >
            <Building2 size={18} />
            <span>Proveedores</span>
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
        {activeTab === 'products' && <ProductsView />}
        {activeTab === 'categories' && <CategoriesView />}
        {activeTab === 'brands' && <BrandsView />}
        {activeTab === 'inventory' && <InventoryView />}
        {activeTab === 'purchases' && <PurchasesView />}
        {activeTab === 'expenses' && <ExpensesView />}
        {activeTab === 'companies' && <CompaniesView />}
      </main>
    </div>
  );
};
