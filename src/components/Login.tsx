import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { Lock, Mail, Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [businessName, setBusinessName] = useState('Casa de Productos Naturales Dayan');

  useEffect(() => {
    api.getBusinessSetting()
      .then((res) => {
        if (res.business_setting?.nombre_comercial) {
          setBusinessName(res.business_setting.nombre_comercial);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión. Verifica tus credenciales de administrador.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-split-card">
        {/* Panel izquierdo con el logo de la tienda */}
        <div className="login-brand-panel">
          <div className="login-logo-frame">
            <img
              src="/logo-tienda.png"
              alt="Casa de Productos Naturales DG"
              className="login-logo-img"
            />
          </div>
          <div className="login-brand-caption">
            Suplementos • Vitaminas • Medicina Natural
          </div>
        </div>

        {/* Panel derecho con el formulario */}
        <div className="login-form-panel">
          <div className="brand-header" style={{ textAlign: 'left', marginBottom: '1.5rem' }}>
            <span className="login-pill">PORTAL ADMINISTRATIVO</span>
            <h2 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0f172a', marginTop: '0.6rem', lineHeight: 1.2 }}>
              {businessName}
            </h2>
            <span className="brand-tag" style={{ fontSize: '0.95rem', marginTop: '0.35rem' }}>
              Ingresa tus datos para abrir Caja e Inventario
            </span>
          </div>

          {error && (
            <div className="alert-error" style={{ background: '#fef2f2', borderColor: '#fca5a5', color: '#b91c1c', fontWeight: 600 }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="email" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1e293b' }}>
                Correo electrónico
              </label>
              <div className="input-wrapper">
                <Mail className="input-icon" size={18} />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@casadayan.com"
                  style={{ fontSize: '1rem', paddingTop: '0.9rem', paddingBottom: '0.9rem' }}
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1e293b' }}>
                Contraseña
              </label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={18} />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  style={{ fontSize: '1rem', paddingTop: '0.9rem', paddingBottom: '0.9rem' }}
                  required
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn-login-green"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="spinner">Ingresando al sistema...</span>
              ) : (
                <>
                  <span>Ingresar al Sistema</span>
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
