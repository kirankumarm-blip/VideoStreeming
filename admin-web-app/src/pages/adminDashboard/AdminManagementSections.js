import React from 'react';
import { DonutChart, LineChart } from '../../components/SVGCharts';
import PaginatedTable, {
  UserAvatar,
  TableStatusBadge,
  TableActionButton,
  getUserStatusConfig
} from '../../components/PaginatedTable';
import PremiumSelect from '../../components/PremiumSelect';
import { formatMetricValue, getMetricNumber } from '../../utils/metricFormatter';
import {
  deduplicateSubCategories,
  getAssignedAdminName,
  resolveMediaUrl
} from './adminHelpers';
import { PlaybackLogRow, resolveWatchLogsList } from './ContentTablesSection';

const DIRECT_SECTION_TABS = {
  Dashboard: 'overview',
  'Author Management': 'author_admin',
  'Author Admin': 'author_admin',
  Reports: 'rep_export',
  'Virtual Classroom': 'live_webcasts'
};

export const AdminSidebarNav = ({
  t,
  justContent,
  isMobile,
  isSidebarOpen,
  toggleSidebar,
  logoImg,
  visibleMenuStructure,
  activeTab,
  expandedSections,
  toggleSection,
  setActiveTab,
  setError,
  resetCourseFormToDefault,
  resetVideoFormToDefault
}) => {
  if (justContent) return null;

  const handleSectionClick = (section) => {
    const directTab = DIRECT_SECTION_TABS[section.title];
    if (!directTab) {
      toggleSection(section.title);
      return;
    }
    setActiveTab(directTab);
    setError('');
    if (isSidebarOpen && toggleSidebar) {
      toggleSidebar();
    }
  };

  const handleSubItemClick = (itemId) => {
    if (itemId === 'course_upload') {
      resetCourseFormToDefault();
    } else if (itemId === 'video_upload') {
      resetVideoFormToDefault();
    }
    setActiveTab(itemId);
    setError('');
    if (isSidebarOpen && toggleSidebar) {
      toggleSidebar();
    }
  };

  return (
    <div
      style={{
        width: '260px',
        flexShrink: 0,
        background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border-color)',
        paddingTop: '12px',
        paddingBottom: '12px',
        paddingLeft: '12px',
        paddingRight: '12px',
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
            style={{ background: 'none', border: 'none', color: 'var(--text-primary)', fontSize: '20px', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
            type="button"
          >
            ✕
          </button>
          <img src={logoImg} alt="XLurn" width={140} height={40} decoding="async" style={{ height: '40px', width: 'auto', objectFit: 'contain' }} />
        </div>
      )}

      {visibleMenuStructure.map((section) => {
        const directTab = DIRECT_SECTION_TABS[section.title];
        const isSelected = Boolean(directTab && activeTab === directTab);
        const showChevron = section.title !== 'Dashboard' && section.title !== 'Reports' && section.title !== 'Author Management' && section.title !== 'Author Admin';

        return (
          <div key={section.title} style={{ marginBottom: '6px', marginTop: '0px' }}>
            <button
              onClick={() => handleSectionClick(section)}
              className="admin-sidebar-header"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: isSelected ? 'var(--menu-active-bg)' : 'none',
                border: 'none',
                color: isSelected ? 'var(--menu-active-color)' : 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
                cursor: 'pointer',
                borderRadius: '8px',
                textAlign: 'left',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => {
                if (!isSelected) e.currentTarget.style.background = 'rgba(139, 92, 246, 0.08)';
              }}
              onMouseLeave={(e) => {
                if (!isSelected) e.currentTarget.style.background = 'none';
              }}
              type="button"
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className={section.iconClass || 'fa-solid fa-circle'} style={{ fontSize: '15px', color: section.iconColor || 'var(--accent-primary)', width: '18px', textAlign: 'center' }}></i>
                <span>{t(`admin.menu.${section.title.toLowerCase().replaceAll(' & ', '_and_').replaceAll(/\s+/g, '_')}`, section.title)}</span>
              </span>
              {showChevron && (
                <i className={`fa-solid ${expandedSections[section.title] ? 'fa-chevron-down' : 'fa-chevron-right'}`} style={{ fontSize: '11px', opacity: 0.7 }}></i>
              )}
            </button>

            {expandedSections[section.title] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '12px', borderLeft: '1px solid var(--border-color)', paddingLeft: '8px', marginTop: '4px' }}>
                {section.items.map((item) => {
                  const isItemSelected = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSubItemClick(item.id)}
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
                      onMouseEnter={(e) => {
                        if (!isItemSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isItemSelected) e.currentTarget.style.background = 'none';
                      }}
                      type="button"
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {item.iconClass && <i className={item.iconClass} style={{ fontSize: '13px', width: '16px', opacity: 0.85, textAlign: 'center' }}></i>}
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

export const AuthorAdminSection = ({
  authorAdmins,
  handleAddAuthorAdminClick,
  handleEditAuthorAdminClick,
  handleToggleAuthorAdminStatus,
  handleDeleteAuthorAdmin
}) => (
  <div className="animate-fade-in glass-card">
    <div className="admin-section-header">
      <div>
        <h2 className="admin-section-title">Author Admin</h2>
        <p className="admin-section-subtitle">Manage author admin accounts, profiles, and publishing access.</p>
      </div>
      <button type="button" onClick={handleAddAuthorAdminClick} className="btn btn-primary">
        <i className="fa-solid fa-plus"></i> Add Author Admin
      </button>
    </div>

    <div className="table-container">
      <PaginatedTable
        headers={['Name', 'Email', 'Mobile', 'Status', 'Actions']}
        data={authorAdmins}
        emptyMessage="No author admins registered yet"
        renderRow={(item, index) => {
          const admin = item?.json ? item.json : item;
          const isAdminActive = admin.status === true || String(admin.status).toLowerCase() === 'true' || String(admin.status).toLowerCase() === 'active';
          const fullName = admin.first_name ? `${admin.first_name} ${admin.last_name || ''}`.trim() : admin.name || 'Author Admin';
          return (
            <tr key={admin.id || index}>
              <td>
                <UserAvatar name={fullName} index={index} />
              </td>
              <td style={{ color: 'var(--text-primary)' }}>{admin.email || '-'}</td>
              <td style={{ color: 'var(--text-primary)' }}>{admin.phonenumber || admin.mobile || '-'}</td>
              <td>
                <TableStatusBadge status={isAdminActive} />
              </td>
              <td>
                <div className="flex-align-center gap-sm">
                  <TableActionButton icon="fa-solid fa-pen" title="Edit Author Admin" onClick={() => handleEditAuthorAdminClick(admin)} />
                  <button
                    type="button"
                    onClick={() => handleToggleAuthorAdminStatus(admin)}
                    className={isAdminActive ? 'status-toggle-btn status-toggle-deactivate' : 'status-toggle-btn status-toggle-activate'}
                    title={isAdminActive ? 'Deactivate Author Admin' : 'Activate Author Admin'}
                  >
                    {isAdminActive ? 'InActive' : 'Active'}
                  </button>
                  <TableActionButton icon="fa-solid fa-trash-can" type="delete" title="Delete Author Admin" onClick={() => handleDeleteAuthorAdmin(admin)} />
                </div>
              </td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

export const UsersAllSection = ({
  t,
  users,
  userStatusFilter,
  setUserStatusFilter,
  isAuthorAdminUser,
  setEditingUser,
  setUserForm,
  setUserCountry,
  defaultCountry,
  setShowUserModal,
  setBulkFile,
  setBulkFileError,
  setShowBulkUserModal,
  handleEditClick,
  handleToggleUserStatus
}) => {
  const filteredUsers = (Array.isArray(users) ? users : []).filter((user) => {
    const isUserActive = user.status === true || String(user.status).toLowerCase() === 'true' || String(user.status).toLowerCase() === 'active';
    if (userStatusFilter === 'active') return isUserActive;
    if (userStatusFilter === 'inactive') return !isUserActive;
    return true;
  });

  const handleOpenAddUser = () => {
    setEditingUser(null);
    setUserForm({
      firstName: '',
      lastName: '',
      email: '',
      mobile: '',
      gender: '',
      dob: '',
      city: '',
      state: '',
      zipcode: '',
      address: ''
    });
    setUserCountry(defaultCountry);
    setShowUserModal(true);
  };

  return (
    <div className="animate-fade-in glass-card">
      <div className="admin-section-header">
        <h2 className="admin-section-title">{t('admin.tabUsers')}</h2>
        <div className="flex-align-center gap-md">
          <PremiumSelect
            options={[
              { id: 'all', name: 'All Status' },
              { id: 'active', name: 'Active' },
              { id: 'inactive', name: 'Inactive' }
            ]}
            value={userStatusFilter}
            onChange={(e) => setUserStatusFilter(e.target.value)}
            searchable={false}
            icon="fa-solid fa-filter"
            style={{ width: '135px', minWidth: '135px' }}
          />
          {!isAuthorAdminUser && (
            <div className="flex-align-center gap-sm">
              <button type="button" onClick={handleOpenAddUser} className="btn btn-primary">
                {t('admin.addUser')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkFile(null);
                  setBulkFileError('');
                  setShowBulkUserModal(true);
                }}
                className="btn btn-secondary"
                style={{ backgroundColor: '#10b981', color: '#ffffff', border: 'none' }}
              >
                <i className="fa-solid fa-file-excel" style={{ fontSize: '14px' }} /> Bulk User
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={['Name', t('auth.emailAddress'), 'Mobile', 'Status', t('admin.tableActions')]}
          data={filteredUsers}
          emptyMessage="No users registered under this administrator"
          renderRow={(user, index) => {
            const statusConfig = getUserStatusConfig(user.status);
            const isUserActive = statusConfig.key === 'active';
            return (
              <tr key={user.id || index}>
                <td style={{ fontWeight: 600 }}>{user.first_name ? `${user.first_name} ${user.last_name || ''}` : user.name || 'User'}</td>
                <td>{user.email}</td>
                <td>{user.phonenumber || user.mobile}</td>
                <td>
                  <span className={`badge ${statusConfig.className}`} style={{ background: statusConfig.background, color: statusConfig.color }}>
                    {statusConfig.label}
                  </span>
                </td>
                <td role="presentation" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <div className="flex-align-center gap-sm">
                    <button type="button" onClick={() => handleEditClick(user)} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleUserStatus(user, !isUserActive)}
                      className={isUserActive ? 'btn-action-icon btn-action-danger' : 'btn-action-icon btn-action-success'}
                    >
                      {isUserActive ? 'Disable' : 'Enable'}
                    </button>
                    <button type="button" onClick={() => handleToggleUserStatus(user, false, true)} className="btn-action-icon btn-action-warning">
                      Block
                    </button>
                  </div>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

export const CourseDraftsSection = ({
  courseDrafts,
  hideAssignAdminColumn,
  handleUploadDraft,
  handleDeleteCourseDraft
}) => {
  const validDraftData = (Array.isArray(courseDrafts) ? courseDrafts : []).filter(
    (c) => c && typeof c === 'object' && Object.keys(c).length > 0 && (c.id || c.title || c.course_title || c.name)
  );
  const headers = hideAssignAdminColumn
    ? ['Banner', 'Course Title', 'Instructor', 'Category', 'Chapters', 'Lessons', 'Actions']
    : ['Banner', 'Course Title', 'Instructor', 'Category', 'Chapters', 'Lessons', 'ASSIGN AUTHOR', 'Actions'];

  const countDraftLessons = (draft) => {
    if (draft.totalLessons) return draft.totalLessons;
    if (draft.lessons) return draft.lessons;
    if (!Array.isArray(draft.chapters)) return draft.videos || 0;
    return draft.chapters.reduce((acc, ch) => {
      if (Array.isArray(ch.videos)) return acc + ch.videos.length;
      if (Array.isArray(ch.lessons)) return acc + ch.lessons.length;
      return acc;
    }, 0);
  };

  return (
    <div className="animate-fade-in glass-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <h2 style={{ fontSize: '20px', margin: 0 }}>Course Drafts</h2>
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={headers}
          data={validDraftData}
          showStatusFilter={false}
          emptyMessage="No draft courses found"
          renderRow={(draft, index) => {
            const displayTitle = draft.course_title || draft.title || 'Untitled Draft';
            const courseBanner = resolveMediaUrl(draft.banner || draft.banner_image || draft.thumbnail || draft.thumbnailUrl || draft.thumbnail_image || '');
            const chaptersCount = Array.isArray(draft.chapters) ? draft.chapters.length : (draft.totalChapters || draft.chapters || 0);
            const lessonsCount = countDraftLessons(draft);

            return (
              <tr key={draft.id || displayTitle || index}>
                <td>
                  {courseBanner ? (
                    <img
                      src={courseBanner}
                      alt={displayTitle}
                      width={80}
                      height={45}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '80px', height: '45px', objectFit: 'cover', borderRadius: '4px', aspectRatio: '16 / 9' }}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800';
                      }}
                    />
                  ) : (
                    <div style={{ width: '80px', height: '45px', borderRadius: '4px', backgroundColor: '#18181b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#a1a1aa' }}>
                      📝
                    </div>
                  )}
                </td>
                <td style={{ fontWeight: 'bold' }}>{displayTitle}</td>
                <td>{draft.instructor || 'N/A'}</td>
                <td>{draft.category || draft.category_name || 'N/A'}</td>
                <td>{chaptersCount}</td>
                <td>{lessonsCount}</td>
                {!hideAssignAdminColumn && (
                  <td style={{ color: 'var(--accent-secondary)', fontWeight: 500 }}>
                    {getAssignedAdminName(draft) || 'None'}
                  </td>
                )}
                <td>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '6px 14px', fontSize: '12px', backgroundColor: '#e50914', color: '#ffffff', border: 'none', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}
                      onClick={() => handleUploadDraft(draft)}
                    >
                      <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '11px' }} /> Upload
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '6px 10px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => handleDeleteCourseDraft(draft)}
                      title="Delete Draft"
                    >
                      <i className="fa-solid fa-trash-can" style={{ fontSize: '12px' }} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

export const CategoriesSection = ({
  theme,
  categories,
  setEditingCategory,
  setCategoryForm,
  setShowCategoryModal,
  handleDeleteCategory
}) => {
  const isLight = theme === 'light';
  const cardBg = isLight ? '#ffffff' : 'var(--bg-secondary)';
  const textColor = isLight ? '#18181b' : 'var(--text-primary)';
  const borderColor = isLight ? '#e4e4e7' : 'var(--border-color)';

  return (
    <div className="animate-fade-in glass-card" style={{ backgroundColor: cardBg, color: textColor, border: `1px solid ${borderColor}`, boxShadow: isLight ? '0 10px 30px rgba(0,0,0,0.04)' : 'none', padding: '24px', borderRadius: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h2 style={{ fontSize: '20px', color: textColor, margin: 0 }}>Video Categories</h2>
        <button
          type="button"
          onClick={() => {
            setEditingCategory(null);
            setCategoryForm({ name: '', description: '' });
            setShowCategoryModal(true);
          }}
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontSize: '13px' }}
        >
          Add Category
        </button>
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={['Category Name', 'Description', 'Actions']}
          data={categories}
          emptyMessage="No categories found"
          renderRow={(cat, index) => (
            <tr key={cat.id || index}>
              <td style={{ fontWeight: 600 }}>{cat.name || cat.json?.name}</td>
              <td style={{ color: isLight ? '#71717a' : 'var(--text-secondary)' }}>{cat.description || cat.json?.description || '-'}</td>
              <td>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory(cat);
                      setCategoryForm({ name: cat.name || cat.json?.name || '', description: cat.description || cat.json?.description || '' });
                      setShowCategoryModal(true);
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '12px' }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="btn"
                    style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          )}
        />
      </div>
    </div>
  );
};

export const SubCategoriesSection = ({
  theme,
  categories,
  subCategories,
  fetchCategories,
  setEditingSubCategory,
  setSubCategoryForm,
  setShowSubCategoryModal,
  handleDeleteSubCategory
}) => {
  const isLight = theme === 'light';
  const cardBg = isLight ? '#ffffff' : 'var(--bg-secondary)';
  const textColor = isLight ? '#18181b' : 'var(--text-primary)';
  const borderColor = isLight ? '#e4e4e7' : 'var(--border-color)';

  const handleOpenEditSubCat = async (subCat, subCatId, catIdVal) => {
    if (categories.length === 0) {
      await fetchCategories();
    }
    setEditingSubCategory(subCat);
    setSubCategoryForm({
      id: subCatId,
      cat_id: catIdVal,
      name: subCat.name || subCat.sub_category_name || subCat.json?.name || '',
      description: subCat.description || subCat.json?.description || ''
    });
    setShowSubCategoryModal(true);
  };

  return (
    <div className="animate-fade-in glass-card" style={{ backgroundColor: cardBg, color: textColor, border: `1px solid ${borderColor}`, boxShadow: isLight ? '0 10px 30px rgba(0,0,0,0.04)' : 'none', padding: '24px', borderRadius: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h2 style={{ fontSize: '20px', color: textColor, margin: 0 }}>Video Sub Categories</h2>
        <button
          type="button"
          onClick={() => {
            void fetchCategories();
            setEditingSubCategory(null);
            setSubCategoryForm({
              id: '',
              cat_id: categories[0]?.id || categories[0]?.category_id || '',
              name: '',
              description: ''
            });
            setShowSubCategoryModal(true);
          }}
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontSize: '13px' }}
        >
          Add Sub Category
        </button>
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={['Sub Category Name', 'Parent Category', 'Description', 'Actions']}
          data={deduplicateSubCategories(subCategories)}
          emptyMessage="No sub categories found"
          renderRow={(subCat, index) => {
            const subCatParentId = String(subCat.cat_id || subCat.category_id || subCat.catId || subCat.category);
            const subCatParentName = String(subCat.category || subCat.cat_name || subCat.category_name).toLowerCase();
            const matchedCat = categories.find(
              (c) =>
                String(c.id || c.category_id) === subCatParentId ||
                String(c.name || c.category_name).toLowerCase() === subCatParentName
            );
            const parentCatName = matchedCat ? (matchedCat.name || matchedCat.category_name) : (subCat.category || subCat.category_name || subCat.cat_name || 'N/A');
            const subCatId = subCat.id || subCat.sub_category_id;
            const catIdVal = matchedCat ? String(matchedCat.id || matchedCat.category_id) : String(subCat.cat_id || subCat.category_id || subCat.category || '');

            return (
              <tr key={subCatId || index}>
                <td style={{ fontWeight: 600 }}>{subCat.name || subCat.sub_category_name}</td>
                <td>
                  <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(124, 58, 237, 0.15)', color: '#7c3aed' }}>
                    {parentCatName}
                  </span>
                </td>
                <td style={{ color: isLight ? '#71717a' : 'var(--text-secondary)' }}>{subCat.description || subCat.json?.description || '-'}</td>
                <td>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => { void handleOpenEditSubCat(subCat, subCatId, catIdVal); }} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
                      Edit
                    </button>
                    <button type="button" onClick={() => handleDeleteSubCategory(subCatId)} className="btn" style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

const renderDynamicUserActions = (activeTab, u, isUActive, handleUnblockUser, handleEditClick, handleToggleUserStatus) => {
  if (activeTab === 'users_blocked') {
    return (
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          onClick={() => handleUnblockUser(u)}
          className="btn"
          style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}
        >
          Unblock
        </button>
      </div>
    );
  }
  const toggleBtnColor = isUActive ? '#ef4444' : '#10b981';
  const toggleBtnBg = isUActive ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)';
  return (
    <div style={{ display: 'flex', gap: '8px' }}>
      <button type="button" onClick={() => handleEditClick(u)} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
        Edit
      </button>
      <button
        type="button"
        onClick={() => handleToggleUserStatus(u, !isUActive)}
        className="btn"
        style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: toggleBtnBg, color: toggleBtnColor }}
      >
        {isUActive ? 'Disable' : 'Enable'}
      </button>
      <button
        type="button"
        onClick={() => handleToggleUserStatus(u, false, true)}
        className="btn"
        style={{ padding: '6px 12px', fontSize: '12px', border: 'none', backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b' }}
      >
        Block
      </button>
    </div>
  );
};

export const DynamicUsersSection = ({
  activeTab,
  users,
  handleUnblockUser,
  handleEditClick,
  handleToggleUserStatus
}) => {
  const filteredUsers = (Array.isArray(users) ? users : []).filter((u) => {
    const isUActive = u.status === true || String(u.status).toLowerCase() === 'true' || String(u.status).toLowerCase() === 'active';
    if (activeTab === 'users_active') return isUActive;
    if (activeTab === 'users_inactive') return !isUActive;
    return true;
  });

  return (
    <div className="animate-fade-in glass-card">
      <h2 style={{ fontSize: '20px', marginBottom: '24px', textTransform: 'capitalize' }}>
        {activeTab.replaceAll('_', ' ')}
      </h2>
      <div className="table-container">
        <PaginatedTable
          headers={['Name', 'Email', 'Mobile', 'Role', 'Status', 'Actions']}
          data={filteredUsers}
          emptyMessage="No users found in this tab status"
          renderRow={(u, index) => {
            const statusConfig = getUserStatusConfig(u.status);
            const isUActive = statusConfig.key === 'active';
            return (
              <tr key={u.id || index}>
                <td style={{ fontWeight: 600 }}>{u.first_name ? `${u.first_name} ${u.last_name || ''}` : u.name || 'User'}</td>
                <td>{u.email}</td>
                <td>{u.phonenumber || u.mobile}</td>
                <td><span style={{ fontSize: '11px', textTransform: 'uppercase' }}>{u.role || 'user'}</span></td>
                <td>
                  <span className={`badge ${statusConfig.className}`} style={{ background: statusConfig.background, color: statusConfig.color }}>
                    {statusConfig.label}
                  </span>
                </td>
                <td role="presentation" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  {renderDynamicUserActions(activeTab, u, isUActive, handleUnblockUser, handleEditClick, handleToggleUserStatus)}
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

export const UserActivityLogsSection = ({ userLogs }) => (
  <div className="animate-fade-in glass-card">
    <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>User Watch Activity Logs</h2>
    <div className="table-container">
      <PaginatedTable
        headers={['User', 'Video', 'Date/Time', 'Action']}
        data={userLogs || []}
        emptyMessage="No user watch activity logs found."
        renderRow={(act, i) => {
          const logItem = act.json || act;
          const lowerActivity = String(logItem.watch_activity || '').toLowerCase();
          const isCompleted = lowerActivity.includes('complete') || lowerActivity.includes('finish');
          return (
            <tr key={logItem.id || i}>
              <td style={{ fontWeight: 600 }}>{logItem.user_name || ''}</td>
              <td>{logItem.video || ''}</td>
              <td>{logItem.date || ''}</td>
              <td>
                <span style={{ color: isCompleted ? '#10b981' : '#3b82f6', fontWeight: 500 }}>
                  {logItem.watch_activity || ''}
                </span>
              </td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

export const AnalyticsSection = ({
  userAnalytics,
  userGrowthData,
  engagementAnalytics,
  streamingAnalytics,
  stats
}) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
      <div className="glass-card">
        <h3>User Growth Analytics</h3>
        <LineChart data={userAnalytics?.registrations || userGrowthData} />
        <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '12px', marginTop: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <span>DAU: <strong>{formatMetricValue(userAnalytics?.dau)}</strong></span>
          <span>MAU: <strong>{formatMetricValue(userAnalytics?.mau)}</strong></span>
          <span>Retention: <strong>{formatMetricValue(userAnalytics?.retentionRate, { suffix: '%' })}</strong></span>
        </div>
      </div>

      <div className="glass-card">
        <h3>Device Statistics</h3>
        <DonutChart data={userAnalytics?.deviceUsage || []} />
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
      <div className="glass-card">
        <h3>Engagement KPI Summary</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Likes:</span>
            <span style={{ fontWeight: 700 }}>{formatMetricValue(engagementAnalytics?.likes)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Comments:</span>
            <span style={{ fontWeight: 700 }}>{formatMetricValue(engagementAnalytics?.comments)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Shares:</span>
            <span style={{ fontWeight: 700 }}>{formatMetricValue(engagementAnalytics?.shares)}</span>
          </div>
        </div>
      </div>

      <div className="glass-card">
        <h3>Buffering & Playback metrics</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>CDN latency:</span>
            <span style={{ fontWeight: 700, color: '#10b981' }}>{formatMetricValue(streamingAnalytics?.cdnPerformanceMs, { suffix: ' ms' })}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Buffering Ratio:</span>
            <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{formatMetricValue(streamingAnalytics?.bufferingRatioPercent, { suffix: '%' })}</span>
          </div>
        </div>
      </div>
    </div>

    <div className="glass-card" style={{ marginTop: '24px' }}>
      <h3 style={{ fontSize: '18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        👤 User Video Playback Behavior Metrics
      </h3>
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <PaginatedTable
          headers={[
            'User', 'Category', 'Video',
            { label: 'Views', style: { textAlign: 'center' } },
            { label: 'Completed', style: { textAlign: 'center' } },
            'Completion %', 'Watch Time',
            { label: 'Paused', style: { textAlign: 'center' } },
            { label: 'Forwarded', style: { textAlign: 'center' } },
            { label: 'Backward', style: { textAlign: 'center' } },
            { label: 'Last Position', style: { textAlign: 'center' } }
          ]}
          data={resolveWatchLogsList(stats, userAnalytics)}
          emptyMessage="No playback logs registered yet."
          renderRow={(item, idx) => <PlaybackLogRow key={item.id || idx} item={item} idx={idx} />}
        />
      </div>
    </div>
  </div>
);

const formatReportPercentage = (rawVal) => {
  const str = String(rawVal ?? 0).trim();
  if (str.endsWith('%')) return str;
  const num = Number.parseFloat(str);
  return Number.isNaN(num) ? str : `${Math.round(num)}%`;
};

const renderReportStatusBadge = (status) => (
  <span className={`badge ${String(status || '').toLowerCase() === 'inactive' ? 'badge-disabled' : 'badge-active'}`}>
    {String(status || 'Active').toUpperCase()}
  </span>
);

export const ReportsSection = ({ adminReportType, setAdminReportType, adminReportData }) => (
  <div className="animate-fade-in glass-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>Reports</h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
          Select a report type to view detailed analytics and performance metrics.
        </p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label htmlFor="report-select" style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Report:
          </label>
          <select
            id="report-select"
            name="report"
            value={adminReportType}
            onChange={(e) => setAdminReportType(e.target.value)}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              minWidth: '200px',
              outline: 'none'
            }}
          >
            <option value="course_analytics">Course Analytics</option>
            <option value="engagement_analytics">Content Engagement</option>
            <option value="user_analytics">User Activity Log</option>
          </select>
        </div>
      </div>
    </div>

    <div className="table-container">
      {adminReportType === 'course_analytics' && (
        <PaginatedTable
          headers={['Course', 'Enrolled', 'Completed', 'Completion %', 'Avg Time', 'Drop-off', 'Status']}
          data={adminReportData || []}
          emptyMessage="No details available"
          renderRow={(item, i) => (
            <tr key={item.id || i}>
              <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {item.course_name || item.course || item.courseName || item.title || 'N/A'}
              </td>
              <td>{item.enrolled ?? item.enrolled_count ?? item.enrolledCount ?? item.total_enrolled ?? 0}</td>
              <td>{item.completed_count ?? item.completed ?? item.completedCount ?? 0}</td>
              <td>{formatReportPercentage(item.complete_percentage ?? item.completion_percentage ?? item.completionPercentage)}</td>
              <td>{item.avg_watch_time || item.avg_time || item.avgWatchTime || '0m'}</td>
              <td>{item.drop_off || item.drop_off_rate || item.dropOff || '0%'}</td>
              <td>{renderReportStatusBadge(item.status)}</td>
            </tr>
          )}
        />
      )}

      {adminReportType === 'engagement_analytics' && (
        <PaginatedTable
          headers={['Course', 'Views', 'Watch Time', 'Avg Completion', 'Most Viewed Video', 'Least Viewed Video', 'Downloads']}
          data={adminReportData || []}
          emptyMessage="No details available"
          renderRow={(item, i) => (
            <tr key={item.id || i}>
              <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {item.course_name || item.course || item.courseName || item.title || 'N/A'}
              </td>
              <td>{item.views ?? item.total_views ?? item.views_count ?? 0}</td>
              <td>{item.watch_time || item.watchTime || item.total_watch_time || '0m'}</td>
              <td>{formatReportPercentage(item.complete_percentage ?? item.avg_completion ?? item.completion_percentage)}</td>
              <td>{item.most_viewed || item.most_viewed_video || item.mostViewedVideo || 'N/A'}</td>
              <td>{item.least_viewed || item.least_viewed_video || item.leastViewedVideo || 'N/A'}</td>
              <td>{item.downloads ?? item.download_count ?? item.total_downloads ?? 0}</td>
            </tr>
          )}
        />
      )}

      {adminReportType === 'user_analytics' && (
        <PaginatedTable
          headers={['User', 'Login Frequency', 'Last Login', 'Avg Session', 'Watch Time', 'Course Completed', 'Incomplete Course', 'Last Accessed Course', 'Status']}
          data={adminReportData || []}
          emptyMessage="No details available"
          renderRow={(item, i) => (
            <tr key={item.id || i}>
              <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {item.user_name || item.user || item.userName || item.name || 'N/A'}
              </td>
              <td>{item.login_frequency || item.loginFrequency || item.frequency || '0'}</td>
              <td>{item.last_login || item.lastLogin || item.last_login_at || 'N/A'}</td>
              <td>{item.avg_session || item.avgSession || item.avg_session_duration || '0m'}</td>
              <td>{item.watch_time || item.watchTime || item.total_watch_time || '0m'}</td>
              <td>{item.course_completed ?? item.courses_completed ?? item.completed_courses ?? 0}</td>
              <td>{item.incomplete_course ?? item.incomplete_courses ?? item.courses_in_progress ?? 0}</td>
              <td>{item.last_accessed_course || item.lastAccessedCourse || item.recent_course || 'N/A'}</td>
              <td>{renderReportStatusBadge(item.status)}</td>
            </tr>
          )}
        />
      )}
    </div>
  </div>
);

export const MonitoringSection = ({ serverMonitoring, liveStreams }) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px' }}>
      <div className="glass-card">
        <h4>CPU Load</h4>
        <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${getMetricNumber(serverMonitoring?.cpuUsage, 0)}%`, height: '100%', background: '#3b82f6' }} />
        </div>
        <span style={{ fontSize: '13px', marginTop: '8px', display: 'block' }}>{formatMetricValue(serverMonitoring?.cpuUsage, { suffix: '%' })}</span>
      </div>

      <div className="glass-card">
        <h4>RAM Allocation</h4>
        <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${getMetricNumber(serverMonitoring?.ramUsage, 0)}%`, height: '100%', background: '#10b981' }} />
        </div>
        <span style={{ fontSize: '13px', marginTop: '8px', display: 'block' }}>{formatMetricValue(serverMonitoring?.ramUsage, { suffix: '%' })}</span>
      </div>
    </div>

    <div className="glass-card">
      <h3>Active Live Stream Health Indicators</h3>
      <div className="table-container">
        <PaginatedTable
          headers={['Stream Title', 'Viewers', 'Bitrate', 'FPS', 'Status']}
          data={liveStreams}
          emptyMessage="No active streams found"
          renderRow={(stream, index) => (
            <tr key={stream.id || index}>
              <td style={{ fontWeight: 600 }}>{stream.title}</td>
              <td>{stream.viewers} Concurrent</td>
              <td style={{ color: 'var(--accent-secondary)' }}>{stream.bitrateKbps} Kbps</td>
              <td>{stream.fps} FPS</td>
              <td><span className="badge badge-active" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>LIVE</span></td>
            </tr>
          )}
        />
      </div>
    </div>
  </div>
);

export const SettingsSection = ({ activeTab, settings, setSettings, showSuccess }) => (
  <div className="animate-fade-in glass-card" style={{ maxWidth: '540px', margin: '0 auto' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '24px', textTransform: 'capitalize' }}>
      {activeTab.replace('set_', '').replaceAll('_', ' ')} Settings
    </h2>
    <form
      onSubmit={(e) => {
        e.preventDefault();
        showSuccess('Settings updated successfully!');
      }}
    >
      {activeTab === 'set_general' ? (
        <>
          <div className="form-group">
            <label className="form-label">Default Streaming Quality</label>
            <select
              className="form-input"
              value={settings.defaultQuality || '1080p'}
              onChange={(e) => setSettings({ ...settings, defaultQuality: e.target.value })}
            >
              <option value="1080p">1080p (Full HD)</option>
              <option value="720p">720p (HD)</option>
              <option value="480p">480p (Standard)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">CDN Provider</label>
            <input
              type="text"
              className="form-input"
              value={settings.cdnProvider || 'Cloudflare'}
              onChange={(e) => setSettings({ ...settings, cdnProvider: e.target.value })}
            />
          </div>
        </>
      ) : (
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
          Configuration parameters for **{activeTab.replace('set_', '').toUpperCase()}** are managed by Super Admins.
        </p>
      )}
      <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '24px' }}>
        Save Settings
      </button>
    </form>
  </div>
);

export const FallbackModuleSection = ({ activeTab, showSuccess }) => (
  <div className="glass-card animate-fade-in" style={{ padding: '32px' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '12px', textTransform: 'capitalize' }}>
      {activeTab.replaceAll('_', ' ')} Module
    </h2>
    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '24px' }}>
      This page represents the dedicated portal for **{activeTab.replaceAll('_', ' ').toUpperCase()}**. Full mock details, telemetry records, and management parameters are synchronized with the cloud core.
    </p>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', marginTop: '24px' }}>
      <div className="glass-card" style={{ background: 'var(--bg-tertiary)', border: 'none' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Status Parameters</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Module Status:</span>
            <span style={{ color: '#10b981', fontWeight: 700 }}>ACTIVE</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Last Sync Time:</span>
            <span>Just now</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Database Cluster:</span>
            <span>Healthy (Primary)</span>
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ background: 'var(--bg-tertiary)', border: 'none' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Operations</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button type="button" className="btn btn-primary" style={{ fontSize: '12px', padding: '8px 12px' }} onClick={() => showSuccess(`${activeTab} execution triggered successfully!`)}>
            Trigger Task Run
          </button>
          <button type="button" className="btn btn-secondary" style={{ fontSize: '12px', padding: '8px 12px' }} onClick={() => showSuccess('Report generated and queued for export.')}>
            Generate Module Report
          </button>
        </div>
      </div>
    </div>
  </div>
);
