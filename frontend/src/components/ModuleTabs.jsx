import React, { useEffect } from 'react';

export default function ModuleTabs({ tabs, activeTab, onChange, children }) {
  const visibleTabs = tabs.filter(Boolean);
  const current = visibleTabs.some((t) => t.id === activeTab)
    ? activeTab
    : visibleTabs[0]?.id || '';

  useEffect(() => {
    if (current && current !== activeTab) {
      onChange(current);
    }
  }, [current, activeTab, onChange]);

  return (
    <div className="module-workspace">
      <div className="module-tabs" role="tablist" aria-label="Secciones del módulo">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === current;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`module-tab ${isActive ? 'active' : ''}`}
              onClick={() => onChange(tab.id)}
            >
              {Icon && <Icon size={15} aria-hidden="true" />}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
                <span className={`module-tab-badge ${tab.badgeTone || ''}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="module-panel" role="tabpanel">
        {typeof children === 'function' ? children(current) : children}
      </div>
    </div>
  );
}
