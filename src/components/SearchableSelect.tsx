import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  emptyOptionLabel?: string;
  searchPlaceholder?: string;
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Selecciona una opción...',
  emptyOptionLabel,
  searchPlaceholder = 'Escribir para buscar...',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
    }
  }, [isOpen]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return options;
    return options.filter((opt) => normalizeText(opt.label).includes(q));
  }, [options, query]);

  const displayLabel = selectedOption
    ? selectedOption.label
    : !value && emptyOptionLabel
    ? emptyOptionLabel
    : placeholder;

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="inv-form-select"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          textAlign: 'left',
          cursor: 'pointer',
          color: selectedOption ? '#0f172a' : '#475569',
          fontWeight: selectedOption ? 600 : 500,
          background: '#ffffff',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: '0.5rem' }}>
          {displayLabel}
        </span>
        <ChevronDown
          size={18}
          style={{
            flexShrink: 0,
            color: '#475569',
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 80,
            background: '#ffffff',
            border: '1.5px solid #2563eb',
            borderRadius: '12px',
            boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.2)',
            overflow: 'hidden',
          }}
        >
          {/* Buscador dentro del desplegable */}
          <div style={{ padding: '0.6rem', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', position: 'relative' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '1.15rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748b',
                pointerEvents: 'none',
              }}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                width: '100%',
                padding: '0.55rem 2rem 0.55rem 2.15rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.94rem',
                color: '#0f172a',
                background: '#ffffff',
                outline: 'none',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{
                  position: 'absolute',
                  right: '1.05rem',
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
                <X size={15} />
              </button>
            )}
          </div>

          {/* Lista de opciones */}
          <div style={{ maxHeight: '230px', overflowY: 'auto' }}>
            {emptyOptionLabel && (!query.trim() || normalizeText(emptyOptionLabel).includes(normalizeText(query))) && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setIsOpen(false);
                }}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.9rem',
                  textAlign: 'left',
                  border: 'none',
                  borderBottom: '1px solid #f1f5f9',
                  background: value === '' ? '#eff6ff' : '#ffffff',
                  color: value === '' ? '#1d4ed8' : '#475569',
                  fontWeight: value === '' ? 700 : 500,
                  fontSize: '0.94rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{emptyOptionLabel}</span>
                {value === '' && <Check size={16} />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.88rem', color: '#64748b' }}>
                No se encontraron coincidencias para "{query}"
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.68rem 0.9rem',
                      textAlign: 'left',
                      border: 'none',
                      borderBottom: '1px solid #f1f5f9',
                      background: isSelected ? '#eff6ff' : '#ffffff',
                      color: isSelected ? '#1d4ed8' : '#0f172a',
                      fontWeight: isSelected ? 700 : 500,
                      fontSize: '0.95rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check size={16} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
