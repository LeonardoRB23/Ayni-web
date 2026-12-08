import React, { useEffect, useRef } from 'react';

// Una pestaña puede agrupar varias secciones con `sections: ['a', 'b']`: se muestran una debajo de otra.
// Si activeTab apunta a una sección agrupada, se abre su pestaña y se desplaza hasta esa sección.
// Con una sola pestaña visible no se dibuja la barra de pestañas.
export default function ModuleTabs({ tabs, activeTab, onChange, children }) {
  const visibleTabs = tabs.filter(Boolean);
  const owner =
    visibleTabs.find((t) => t.id === activeTab) ||
    visibleTabs.find((t) => t.sections?.includes(activeTab));
  const currentTab = owner || visibleTabs[0];
  const current = currentTab?.id || '';
  const scrollTarget = useRef(null);

  useEffect(() => {
    if (current && current !== activeTab) {
      if (owner && owner.sections?.includes(activeTab)) scrollTarget.current = activeTab;
      onChange(current);
    }
  }, [current, activeTab, onChange, owner]);

  useEffect(() => {
    if (!scrollTarget.current) return;
    const el = document.getElementById(`section-${scrollTarget.current}`);
    scrollTarget.current = null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const render = (id) => (typeof children === 'function' ? children(id) : children);
  const sections = currentTab?.sections || [current];

  return (
    <div className="module-workspace">
      {visibleTabs.length > 1 && (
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
      )}

      <div className="module-panel" role={visibleTabs.length > 1 ? 'tabpanel' : undefined}>
        {sections.length === 1
          ? render(sections[0])
          : sections.map((id, index) => (
              <section
                key={id}
                id={`section-${id}`}
                style={index ? { marginTop: '1.5rem' } : undefined}
              >
                {render(id)}
              </section>
            ))}
      </div>
    </div>
  );
}
