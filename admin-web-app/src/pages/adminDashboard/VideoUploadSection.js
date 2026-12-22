import React from 'react';
import PremiumSelect from '../../components/PremiumSelect';
import { isImageFile, isMp4File } from './adminHelpers';

const getUploadSubmitLabel = (uploadProgress, editingVideo, t) => {
  if (uploadProgress) {
    return editingVideo ? 'Updating...' : 'Uploading...';
  }
  return editingVideo ? 'Update Video' : t('admin.tabUpload');
};

const resolveVideoMediaPreview = ({ videoPreviewUrl, thumbPreviewUrl, previewTab }) => {
  if (videoPreviewUrl && (previewTab === 'video' || !thumbPreviewUrl)) {
    return (
      <video
        src={videoPreviewUrl}
        poster={thumbPreviewUrl || undefined}
        controls
        controlsList="nodownload"
        onContextMenu={(e) => e.preventDefault()}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    );
  }
  if (thumbPreviewUrl) {
    return (
      <div style={{ width: '100%', height: '100%', position: 'relative' }}>
        <img
          src={thumbPreviewUrl}
          alt="Thumbnail preview"
          width={320}
          height={180}
          loading="lazy"
          decoding="async"
          style={{ width: '100%', height: '100%', objectFit: 'cover', aspectRatio: '16 / 9' }}
        />
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              background: 'rgba(124, 58, 237, 0.9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 20px rgba(124, 58, 237, 0.5)'
            }}
          >
            <i className="fa-solid fa-play" style={{ color: '#ffffff', fontSize: '20px', marginLeft: '3px' }}></i>
          </div>
        </div>
        <span
          style={{
            position: 'absolute',
            bottom: '10px',
            right: '10px',
            padding: '3px 8px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 600,
            background: 'rgba(0,0,0,0.7)',
            color: '#ffffff'
          }}
        >
          Poster Image
        </span>
      </div>
    );
  }
  return (
    <div style={{ textAlign: 'center', padding: '20px' }}>
      <div
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'rgba(124, 58, 237, 0.12)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 12px auto'
        }}
      >
        <i className="fa-solid fa-photo-film" style={{ fontSize: '24px', color: '#7c3aed' }}></i>
      </div>
      <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, fontWeight: 500 }}>
        Select Video & Thumbnail file to preview
      </p>
    </div>
  );
};

const getVideoPreviewBadges = ({ uploadForm, categories, subCategories, languages }) => {
  const selCat = categories.find((c) => String(c.id) === String(uploadForm.category));
  const catName = selCat ? (selCat.name || selCat.category_name) : null;

  const selSubCat = subCategories.find((s) => String(s.id || s.name) === String(uploadForm.subCategory));
  const subCatName = selSubCat ? (selSubCat.name || selSubCat.sub_category_name) : (uploadForm.subCategory || null);

  const selLang = languages.find((l) => String(l.id || l.language_id || l.name) === String(uploadForm.languageId));
  const langName = selLang ? (selLang.name || selLang.title || selLang.language_name) : null;

  return { catName, subCatName, langName };
};

const VideoPreviewMetaTags = ({ uploadForm, categories, subCategories, languages }) => {
  const { catName, subCatName, langName } = getVideoPreviewBadges({ uploadForm, categories, subCategories, languages });
  const isPrivateVis = uploadForm.visibility === 'private';
  const rawTags = uploadForm.tags ? uploadForm.tags.split(',').map((item) => item.trim()).filter(Boolean) : [];

  return (
    <>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
        {catName && (
          <span style={{ padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(124, 58, 237, 0.15)', color: '#7c3aed' }}>
            <i className="fa-solid fa-folder-open" style={{ marginRight: '6px', fontSize: '11px' }}></i>
            {catName}
          </span>
        )}
        {subCatName && (
          <span style={{ padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
            <i className="fa-solid fa-sitemap" style={{ marginRight: '6px', fontSize: '11px' }}></i>
            {subCatName}
          </span>
        )}
        {langName && (
          <span style={{ padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
            <i className="fa-solid fa-language" style={{ marginRight: '6px', fontSize: '11px' }}></i>
            {langName}
          </span>
        )}
        {uploadForm.visibility && (
          <span
            style={{
              padding: '4px 10px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'capitalize',
              background: isPrivateVis ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
              color: isPrivateVis ? '#ef4444' : '#f59e0b'
            }}
          >
            <i className={`fa-solid ${isPrivateVis ? 'fa-lock' : 'fa-globe'}`} style={{ marginRight: '6px', fontSize: '11px' }}></i>
            {uploadForm.visibility}
          </span>
        )}
      </div>

      {rawTags.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
          {rawTags.map((tagClean, idx) => (
            <span
              key={`${tagClean}-${idx}`}
              style={{
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '11px',
                background: 'var(--bg-tertiary, rgba(255,255,255,0.06))',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-color)'
              }}
            >
              #{tagClean}
            </span>
          ))}
        </div>
      )}
    </>
  );
};

const LiveVideoPreviewCard = ({
  uploadForm,
  categories,
  subCategories,
  languages,
  videoFile,
  thumbnailFile,
  videoPreviewUrl,
  thumbPreviewUrl,
  previewTab,
  setPreviewTab
}) => (
  <div className="glass-card" style={{ margin: 0, padding: '28px', position: 'sticky', top: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'rgba(124, 58, 237, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#7c3aed'
          }}
        >
          <i className="fa-solid fa-eye" style={{ fontSize: '16px' }}></i>
        </div>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Live Video Preview</h3>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Learner View Card</span>
        </div>
      </div>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '4px 10px',
          borderRadius: '20px',
          fontSize: '11px',
          fontWeight: 600,
          background: 'rgba(16, 185, 129, 0.15)',
          color: '#10b981'
        }}
      >
        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }}></span>
        Live Preview
      </span>
    </div>

    {videoPreviewUrl && thumbPreviewUrl && (
      <div
        style={{
          display: 'flex',
          gap: '6px',
          background: 'var(--bg-tertiary, rgba(0,0,0,0.06))',
          padding: '4px',
          borderRadius: '10px',
          border: '1px solid var(--border-color)'
        }}
      >
        <button
          type="button"
          onClick={() => setPreviewTab('video')}
          style={{
            flex: 1,
            padding: '6px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: previewTab === 'video' ? 'var(--accent-color, #7c3aed)' : 'transparent',
            color: previewTab === 'video' ? '#ffffff' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <i className="fa-solid fa-play"></i> Video Player
        </button>
        <button
          type="button"
          onClick={() => setPreviewTab('thumbnail')}
          style={{
            flex: 1,
            padding: '6px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer',
            backgroundColor: previewTab === 'thumbnail' ? 'var(--accent-color, #7c3aed)' : 'transparent',
            color: previewTab === 'thumbnail' ? '#ffffff' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <i className="fa-solid fa-image"></i> Thumbnail Poster
        </button>
      </div>
    )}

    <div
      style={{
        width: '100%',
        height: '210px',
        borderRadius: '12px',
        overflow: 'hidden',
        background: 'var(--bg-tertiary, #09090b)',
        position: 'relative',
        border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      {resolveVideoMediaPreview({ videoPreviewUrl, thumbPreviewUrl, previewTab })}
    </div>

    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <h4 style={{ fontSize: '17px', fontWeight: 700, margin: 0, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
        {uploadForm.title.trim() || 'Untitled Video Lesson'}
      </h4>

      <p
        style={{
          fontSize: '13px',
          color: 'var(--text-secondary)',
          lineHeight: '1.5',
          margin: 0,
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden'
        }}
      >
        {uploadForm.description.trim() || 'Provide a detailed description of this course lesson to see it previewed here in real-time.'}
      </p>

      <VideoPreviewMetaTags uploadForm={uploadForm} categories={categories} subCategories={subCategories} languages={languages} />

      {(videoFile || thumbnailFile) && (
        <div
          style={{
            marginTop: '8px',
            padding: '12px',
            borderRadius: '10px',
            background: 'var(--bg-tertiary, rgba(0,0,0,0.03))',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '12px'
          }}
        >
          {videoFile && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-file-video" style={{ color: '#7c3aed' }}></i>
                Video:
              </span>
              <span style={{ fontWeight: 600, maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {videoFile.name} ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)
              </span>
            </div>
          )}
          {thumbnailFile && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {thumbPreviewUrl ? (
                  <img
                    src={thumbPreviewUrl}
                    alt="Thumbnail preview"
                    width={32}
                    height={20}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '32px', height: '20px', borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--border-color)', aspectRatio: '16 / 9' }}
                  />
                ) : (
                  <i className="fa-solid fa-file-image" style={{ color: '#3b82f6' }}></i>
                )}
                Thumbnail:
              </span>
              <span style={{ fontWeight: 600, maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {thumbnailFile.name} ({(thumbnailFile.size / 1024).toFixed(1)} KB)
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  </div>
);

const VideoFileFields = ({
  editingVideo,
  videoFileError,
  thumbFileError,
  onVideoFileSelected,
  onThumbFileSelected
}) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginTop: '16px' }}>
    <div className="form-group" style={{ margin: 0 }}>
      <label className="form-label" htmlFor="videoInput">Video File {editingVideo ? '' : '*'}</label>
      <input
        type="file"
        id="videoInput"
        accept=".mp4,video/mp4"
        onChange={onVideoFileSelected}
        required={!editingVideo}
        className="form-input"
        style={{ fontSize: '13px', padding: '10px' }}
      />
      {videoFileError && (
        <div style={{ fontSize: '12px', color: '#ef4444', marginTop: '6px', fontWeight: 500 }}>
          ⚠️ {videoFileError}
        </div>
      )}
      {editingVideo ? (
        <div style={{ fontSize: '12px', color: 'var(--accent-secondary)', marginTop: '6px', fontWeight: 500 }}>
          ✓ Existing video file loaded. Choose a new file only to replace it.
        </div>
      ) : (
        <div style={{ fontSize: '11px', color: 'var(--text-secondary, #94a3b8)', marginTop: '4px' }}>
          Supported format: .mp4
        </div>
      )}
    </div>

    <div className="form-group" style={{ margin: 0 }}>
      <label className="form-label" htmlFor="thumbInput">Thumbnail Image {editingVideo ? '' : '*'}</label>
      <input
        type="file"
        id="thumbInput"
        accept="image/*,.jpg,.jpeg,.png,.webp"
        onChange={onThumbFileSelected}
        required={!editingVideo}
        className="form-input"
        style={{ fontSize: '13px', padding: '10px' }}
      />
      {thumbFileError && (
        <div style={{ fontSize: '12px', color: '#ef4444', marginTop: '6px', fontWeight: 500 }}>
          ⚠️ {thumbFileError}
        </div>
      )}
      {editingVideo ? (
        <div style={{ fontSize: '12px', color: 'var(--accent-secondary)', marginTop: '6px', fontWeight: 500 }}>
          ✓ Existing thumbnail loaded. Choose a new file only to replace it.
        </div>
      ) : (
        <div style={{ fontSize: '11px', color: 'var(--text-secondary, #94a3b8)', marginTop: '4px' }}>
          Supported formats: .jpg, .jpeg, .png, .webp
        </div>
      )}
    </div>
  </div>
);

const PrivateVideoOptions = ({
  isSuperAdmin,
  uploadForm,
  setUploadForm,
  handleToggleUploadForClient,
  adminsList,
  loadingAdminsList,
  editingVideo,
  plans,
  loadingPlans,
  setCategories,
  setSubCategories,
  lastFetchedSubCatIdRef,
  lastFetchedDropdownRef,
  isFetchingDropdownDataRef,
  fetchDropdownDataWithClient
}) => {
  if (!isSuperAdmin) {
    return (
      <div className="form-group">
        <label className="form-label">Plan</label>
        <PremiumSelect
          options={plans.map((p) => ({ id: p.id || p.plan_id, name: p.name || p.title || p.plan_name || p.id }))}
          value={uploadForm.planId}
          onChange={(e) => setUploadForm({ ...uploadForm, planId: e.target.value })}
          placeholder={loadingPlans ? 'Loading...' : 'Select Plan'}
          disabled={loadingPlans}
          icon="fa-solid fa-gem"
        />
      </div>
    );
  }

  const handleClientChange = (e) => {
    const val = e.target.value;
    setUploadForm((prev) => ({ ...prev, adminId: val }));
    if (!uploadForm.uploadForClient) return;
    setCategories([]);
    setSubCategories([]);
    setUploadForm((prev) => ({ ...prev, adminId: val, category: '', subCategory: '' }));
    lastFetchedSubCatIdRef.current = null;
    lastFetchedDropdownRef.current = null;
    isFetchingDropdownDataRef.current = false;
    const clientParam = val && val !== '0' ? val : null;
    void fetchDropdownDataWithClient(clientParam, 'video', false, true, true);
  };

  return (
    <>
      <div className="form-group">
        <label className="form-label" style={{ visibility: 'hidden' }}>&nbsp;</label>
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            backgroundColor: 'var(--input-bg, rgba(255, 255, 255, 0.04))',
            borderRadius: '12px',
            border: '1px solid var(--border-color, rgba(0, 0, 0, 0.12))',
            boxSizing: 'border-box',
            height: '50px',
            width: '100%'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <i className="fa-solid fa-user-gear" style={{ color: uploadForm.uploadForClient ? 'var(--accent-primary, #6366f1)' : 'var(--text-secondary, #94a3b8)', fontSize: '13px' }}></i>
            <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary, #fff)', whiteSpace: 'nowrap' }}>
              Upload for the Client
            </span>
          </div>
          <label
            htmlFor="upload-for-client-toggle"
            style={{ position: 'relative', display: 'inline-block', width: '40px', height: '22px', cursor: 'pointer', margin: 0, flexShrink: 0 }}
          >
            <input
              id="upload-for-client-toggle"
              type="checkbox"
              checked={Boolean(uploadForm.uploadForClient)}
              onChange={(e) => handleToggleUploadForClient(e.target.checked)}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span
              style={{
                position: 'absolute',
                cursor: 'pointer',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: uploadForm.uploadForClient ? 'var(--accent-primary, #6366f1)' : '#64748b',
                borderRadius: '22px',
                transition: '0.25s ease',
                display: 'block'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  content: '""',
                  height: '16px',
                  width: '16px',
                  left: uploadForm.uploadForClient ? '21px' : '3px',
                  bottom: '3px',
                  backgroundColor: '#ffffff',
                  borderRadius: '50%',
                  transition: '0.25s ease',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.25)'
                }}
              />
            </span>
          </label>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Client *</label>
        <PremiumSelect
          options={adminsList.map((admin) => ({ id: admin.id || admin.admin_id, name: admin.name || admin.username || admin.email || admin.id }))}
          value={uploadForm.adminId}
          onChange={handleClientChange}
          placeholder={loadingAdminsList ? 'Loading...' : 'Select Client'}
          disabled={loadingAdminsList || Boolean(editingVideo)}
          icon="fa-solid fa-user-gear"
        />
      </div>
    </>
  );
};

export const VideoUploadSection = (props) => {
  const {
    t,
    editingVideo,
    resetVideoFormToDefault,
    changeTab,
    handleVideoUpload,
    uploadForm,
    setUploadForm,
    categories,
    subCategories,
    languages,
    visibilities,
    plans,
    adminsList,
    loadingSubCategories,
    loadingLanguages,
    loadingAdminsList,
    loadingPlans,
    isSuperAdmin,
    isVisibilityPrivate,
    fetchSubCategories,
    setSubCategories,
    setCategories,
    fetchAdminsList,
    fetchDropdownDataWithClient,
    handleToggleUploadForClient,
    lastFetchedSubCatIdRef,
    lastFetchedDropdownRef,
    isFetchingDropdownDataRef,
    videoFile,
    setVideoFile,
    thumbnailFile,
    setThumbnailFile,
    videoFileError,
    setVideoFileError,
    thumbFileError,
    setThumbFileError,
    setThumbPreviewUrl,
    verifyFileContent,
    showError,
    getVideoDuration,
    uploadProgress,
    videoPreviewUrl,
    thumbPreviewUrl,
    previewTab,
    setPreviewTab
  } = props;

  const handleCategoryChange = (e) => {
    const val = e.target.value;
    setUploadForm((prev) => ({ ...prev, category: val, subCategory: '' }));
    lastFetchedSubCatIdRef.current = null;
    if (!val) {
      setSubCategories([]);
      return;
    }
    const isPrivate = isVisibilityPrivate(uploadForm.visibility);
    let uploadType = null;
    if (uploadForm.videoSource !== undefined) {
      uploadType = uploadForm.videoSource === 2 || uploadForm.videoSource === '2';
    } else if (isSuperAdmin && isPrivate) {
      uploadType = Boolean(uploadForm.uploadForClient);
    }

    let videoSource = uploadForm.videoSource;
    if (videoSource === undefined && uploadType !== null) {
      videoSource = uploadType ? 2 : 1;
    }

    const hasAdmin = uploadType && uploadForm.adminId && String(uploadForm.adminId).trim() !== '0';
    const clientId = hasAdmin ? String(uploadForm.adminId).trim() : null;
    void fetchSubCategories(val, clientId, uploadType, videoSource, 'video');
  };

  const handleVisibilityChange = async (e) => {
    const val = e.target.value;
    if (String(val || '').toLowerCase() === String(uploadForm.visibility || '').toLowerCase()) {
      return;
    }
    setCategories([]);
    setSubCategories([]);
    const isPrivate = isVisibilityPrivate(val);
    setUploadForm((prev) => ({
      ...prev,
      visibility: val,
      category: '',
      subCategory: '',
      uploadForClient: true
    }));
    lastFetchedSubCatIdRef.current = null;
    lastFetchedDropdownRef.current = null;
    isFetchingDropdownDataRef.current = false;

    if (!isPrivate) {
      void fetchDropdownDataWithClient(null, 'video', false, true);
      return;
    }
    if (!isSuperAdmin) {
      void fetchDropdownDataWithClient(uploadForm.adminId || null, 'video', false, true);
      return;
    }
    await fetchAdminsList();
    const targetClientId = String(uploadForm.adminId || '').trim();
    const validClient = targetClientId && targetClientId !== '0' ? targetClientId : null;
    void fetchDropdownDataWithClient(validClient, 'video', false, true, true);
  };

  const handleVideoFileSelected = async (e) => {
    const file = e.target.files[0];
    if (!file) {
      setVideoFile(null);
      setVideoFileError('');
      return;
    }
    if (file.size === 0) {
      e.target.value = '';
      setVideoFile(null);
      setVideoFileError('The selected video file is empty (0 bytes).');
      showError('The selected video file is empty (0 bytes). Please select a valid video file.');
      return;
    }
    if (!isMp4File(file)) {
      e.target.value = '';
      setVideoFile(null);
      setVideoFileError('Unsupported file format. Only .mp4 files are allowed.');
      showError('Unsupported file format. Please select an MP4 video file (.mp4).');
      return;
    }
    setVideoFileError('');
    if (await verifyFileContent(file)) {
      e.target.value = '';
      setVideoFile(null);
      return;
    }
    setVideoFile(file);
    const durationSec = await getVideoDuration(file);
    if (durationSec > 0) {
      setUploadForm((prev) => ({ ...prev, duration: durationSec.toString() }));
    }
  };

  const handleThumbFileSelected = async (e) => {
    const file = e.target.files[0];
    if (!file) {
      setThumbnailFile(null);
      setThumbFileError('');
      return;
    }
    if (file.size === 0) {
      e.target.value = '';
      setThumbnailFile(null);
      setThumbPreviewUrl(null);
      setThumbFileError('The selected thumbnail file is empty (0 bytes).');
      showError('The selected thumbnail file is empty (0 bytes). Please select a valid image file.');
      return;
    }
    if (!isImageFile(file)) {
      e.target.value = '';
      setThumbnailFile(null);
      setThumbPreviewUrl(null);
      setThumbFileError('Unsupported file format. Only image files (JPG, PNG, WebP) are allowed.');
      showError('Unsupported file format. Please select an image file (JPG, PNG, WebP).');
      return;
    }
    setThumbFileError('');
    if (await verifyFileContent(file)) {
      e.target.value = '';
      setThumbnailFile(null);
      return;
    }
    setThumbnailFile(file);
  };

  let subCategoryPlaceholder = 'Select Category First';
  if (loadingSubCategories) {
    subCategoryPlaceholder = 'Loading...';
  } else if (uploadForm.category) {
    subCategoryPlaceholder = 'Select Sub Category';
  }

  return (
    <div className="animate-fade-in" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '32px', maxWidth: '1200px', margin: '0 auto', alignItems: 'start' }}>
      <div className="glass-card" style={{ margin: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h2 style={{ fontSize: '20px', margin: 0 }}>{editingVideo ? 'Edit Video' : t('admin.tabUpload')}</h2>
          {editingVideo && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 14px', fontSize: '13px', borderRadius: '8px' }}
              onClick={() => {
                resetVideoFormToDefault();
                changeTab('video_all');
              }}
            >
              ❌ Cancel Edit
            </button>
          )}
        </div>
        <form onSubmit={handleVideoUpload}>
          <div className="form-group">
            <label className="form-label">{t('admin.uploadTitle')} *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Advanced Calculus Lesson 3"
              value={uploadForm.title}
              onChange={(e) => {
                setUploadForm({ ...uploadForm, title: e.target.value });
                e.target.setCustomValidity('');
              }}
              onInvalid={(e) => e.target.setCustomValidity('Please fill out video title')}
              onInput={(e) => e.target.setCustomValidity('')}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">{t('admin.uploadDesc')}</label>
            <textarea
              className="form-input"
              rows="4"
              placeholder="Provide a detailed description of this course lesson..."
              value={uploadForm.description}
              onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
              style={{ resize: 'vertical' }}
            />
          </div>

          <div className="responsive-2col-grid">
            <div className="form-group">
              <label className="form-label">{t('admin.tableCategory')}</label>
              <PremiumSelect
                options={categories.map((c) => ({ id: c.id, name: c.name }))}
                value={uploadForm.category}
                onChange={handleCategoryChange}
                placeholder="Select Category"
                icon="fa-solid fa-folder"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Sub Category *</label>
              <PremiumSelect
                options={subCategories.map((sc) => ({ id: String(sc.id || sc.sub_category_id || sc.subcategory_id || ''), name: sc.name || sc.sub_category_name || sc.title || sc.id }))}
                value={uploadForm.subCategory}
                onChange={(e) => setUploadForm((prev) => ({ ...prev, subCategory: e.target.value }))}
                placeholder={subCategoryPlaceholder}
                disabled={loadingSubCategories || !uploadForm.category}
                icon="fa-solid fa-layer-group"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Language</label>
              <PremiumSelect
                options={languages.map((lang) => ({ id: lang.id || lang.language_id || lang.name, name: lang.name || lang.title || lang.language_name || lang.id }))}
                value={uploadForm.languageId}
                onChange={(e) => setUploadForm({ ...uploadForm, languageId: e.target.value })}
                placeholder={loadingLanguages ? 'Loading...' : 'Select Language'}
                disabled={loadingLanguages}
                icon="fa-solid fa-globe"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Visibility</label>
              <PremiumSelect
                options={visibilities.map((vis) => ({ id: vis.id, name: vis.name || vis.visibility || vis.title || vis.id }))}
                value={uploadForm.visibility}
                disabled={Boolean(editingVideo)}
                onChange={(e) => { void handleVisibilityChange(e); }}
                placeholder="Select Visibility"
                icon="fa-solid fa-eye"
              />
            </div>

            {isVisibilityPrivate(uploadForm.visibility) && (
              <PrivateVideoOptions
                isSuperAdmin={isSuperAdmin}
                uploadForm={uploadForm}
                setUploadForm={setUploadForm}
                handleToggleUploadForClient={handleToggleUploadForClient}
                adminsList={adminsList}
                loadingAdminsList={loadingAdminsList}
                editingVideo={editingVideo}
                plans={plans}
                loadingPlans={loadingPlans}
                setCategories={setCategories}
                setSubCategories={setSubCategories}
                lastFetchedSubCatIdRef={lastFetchedSubCatIdRef}
                lastFetchedDropdownRef={lastFetchedDropdownRef}
                isFetchingDropdownDataRef={isFetchingDropdownDataRef}
                fetchDropdownDataWithClient={fetchDropdownDataWithClient}
              />
            )}
          </div>

          <div className="form-group">
            <label className="form-label">Tags (Comma separated)</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. math, algebra, tutorial"
              value={uploadForm.tags}
              onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
            />
          </div>

          <VideoFileFields
            editingVideo={editingVideo}
            videoFileError={videoFileError}
            thumbFileError={thumbFileError}
            onVideoFileSelected={handleVideoFileSelected}
            onThumbFileSelected={handleThumbFileSelected}
          />

          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '24px' }} disabled={Boolean(uploadProgress)}>
            {uploadProgress ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-circle-notch fa-spin"></i> {getUploadSubmitLabel(uploadProgress, editingVideo, t)}
              </span>
            ) : (
              getUploadSubmitLabel(uploadProgress, editingVideo, t)
            )}
          </button>
        </form>
      </div>

      <LiveVideoPreviewCard
        uploadForm={uploadForm}
        categories={categories}
        subCategories={subCategories}
        languages={languages}
        videoFile={videoFile}
        thumbnailFile={thumbnailFile}
        videoPreviewUrl={videoPreviewUrl}
        thumbPreviewUrl={thumbPreviewUrl}
        previewTab={previewTab}
        setPreviewTab={setPreviewTab}
      />
    </div>
  );
};

export default VideoUploadSection;
