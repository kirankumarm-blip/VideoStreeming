import React from 'react';
import logoImg from '../../assets/logo.png';

const getDirectSectionTab = (title) => {
  if (title === 'Dashboard') return 'overview';
  if (title === 'Author Management' || title === 'Author Admin') return 'author_admin';
  if (title === 'Client Management') return 'client_management';
  if (title === 'Reports') return 'rep_export';
  return null;
};

const isSectionActive = (title, activeTab) => {
  if (title === 'Dashboard') return activeTab === 'overview';
  if (title === 'Author Management' || title === 'Author Admin') return activeTab === 'author_admin';
  if (title === 'Client Management') return activeTab === 'client_management';
  if (title === 'Reports') return activeTab === 'rep_export' || activeTab.startsWith('rep_');
  return false;
};

const SuperAdminSidebar = ({
  isSidebarOpen,
  toggleSidebar,
  isMobile,
  menuStructure,
  activeTab,
  setActiveTab,
  setError,
  expandedSections,
  toggleSection,
  fetchDropdownAdmins,
  t
}) => {
  const closeMobileSidebar = () => {
    if (isSidebarOpen && toggleSidebar) toggleSidebar();
  };

  const handleSectionClick = (sectionTitle) => {
    const directTab = getDirectSectionTab(sectionTitle);
    if (!directTab) {
      toggleSection(sectionTitle);
      return;
    }
    if (directTab !== activeTab || directTab !== 'rep_export') {
      setActiveTab(directTab);
    }
    if (directTab === 'overview') {
      fetchDropdownAdmins();
    }
    setError('');
    closeMobileSidebar();
  };

  return (
    <div
      style={{
        width: '260px',
        flexShrink: 0,
        background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border-color)',
        padding: '12px',
        marginTop: '0px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        position: 'fixed',
        top: '60px',
        left: '0px',
        bottom: '0px',
        height: 'calc(100vh - 60px)',
        overflowY: 'auto',
        zIndex: 995,
        transition: 'transform 0.3s ease, left 0.3s ease'
      }}
      className={`youtube-sidebar ${isSidebarOpen ? 'open' : ''}`}
    >
      {isMobile && (
        <div
          className="mobile-sidebar-brand-header"
          style={{
            alignItems: 'center',
            gap: '16px',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-color)',
            marginBottom: '10px',
            width: '100%',
            justifyContent: 'flex-start'
          }}
        >
          <button
            onClick={toggleSidebar}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-primary)',
              fontSize: '20px',
              cursor: 'pointer',
              padding: 0,
              display: 'flex',
              alignItems: 'center'
            }}
            type="button"
            aria-label="Close sidebar"
          >
            ✕
          </button>
          <img src={logoImg} alt="XLurn" width={140} height={40} decoding="async" style={{ height: '40px', width: 'auto', objectFit: 'contain' }} />
        </div>
      )}

      {menuStructure.map((section) => {
        const hasDirectRoute = Boolean(getDirectSectionTab(section.title));
        const selected = isSectionActive(section.title, activeTab);
        return (
          <div key={section.title} style={{ marginBottom: '6px', marginTop: '0px' }}>
            <button
              onClick={() => handleSectionClick(section.title)}
              className="admin-sidebar-header"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: selected ? 'var(--menu-active-bg)' : 'none',
                border: 'none',
                color: selected ? 'var(--menu-active-color)' : 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
                cursor: 'pointer',
                borderRadius: '8px',
                textAlign: 'left',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = 'rgba(139, 92, 246, 0.08)'; }}
              onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = 'none'; }}
              type="button"
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className={section.iconClass || 'fa-solid fa-circle'} style={{ fontSize: '15px', color: section.iconColor || 'var(--accent-primary)', width: '18px', textAlign: 'center' }} />
                <span>{t(`admin.menu.${section.title.toLowerCase().replaceAll(' & ', '_and_').replace(/\s+/g, '_')}`, section.title)}</span>
              </span>
              {!hasDirectRoute && (
                <i className={`fa-solid ${expandedSections[section.title] ? 'fa-chevron-down' : 'fa-chevron-right'}`} style={{ fontSize: '11px', opacity: 0.7 }} />
              )}
            </button>

            {expandedSections[section.title] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '12px', borderLeft: '1px solid var(--border-color)', paddingLeft: '8px', marginTop: '4px' }}>
                {section.items.map((item) => {
                  const isItemSelected = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setError('');
                        closeMobileSidebar();
                      }}
                      style={{
                        padding: '8px 12px',
                        background: isItemSelected ? 'var(--menu-active-bg)' : 'none',
                        border: 'none',
                        borderRadius: '6px',
                        color: isItemSelected ? 'var(--menu-active-color)' : 'var(--text-primary)',
                        fontSize: '13px',
                        fontWeight: isItemSelected ? 700 : 500,
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'background 0.2s',
                        width: '100%',
                        outline: 'none'
                      }}
                      onMouseEnter={(e) => { if (!isItemSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                      onMouseLeave={(e) => { if (!isItemSelected) e.currentTarget.style.background = 'none'; }}
                      type="button"
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {item.iconClass && <i className={item.iconClass} style={{ fontSize: '13px', width: '16px', opacity: 0.85, textAlign: 'center' }} />}
                        <span>{t(`admin.menu.${item.id}`, item.label)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default SuperAdminSidebar;
