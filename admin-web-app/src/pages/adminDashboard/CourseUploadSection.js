import React from 'react';
import PremiumSelect from '../../components/PremiumSelect';
import { decryptUrl } from '../../utils/crypto';
import {
  getResourceFileType,
  getResourceIcon,
  formatResourceSize,
  isImageFile,
  isMp4File
} from './adminHelpers';

const buildAuthorOptions = (authorAdminsList, authorAdmins, adminsList) => {
  const formatAdminEntry = (a) => {
    const fullName = a.first_name ? `${a.first_name} ${a.last_name || ''}`.trim() : '';
    return {
      id: String(a.id || a.admin_id || a.user_id || ''),
      name: a.name || fullName || a.username || a.email || String(a.id || '')
    };
  };

  const combined = [
    ...(authorAdminsList || []),
    ...(authorAdmins || []).map(formatAdminEntry),
    ...(adminsList || []).map(formatAdminEntry)
  ];

  const deduped = [];
  const seenIds = new Set();
  for (const item of combined) {
    const itemId = String(item.id || '').trim();
    const itemName = String(item.name || '').trim();
    if (!itemId || !itemName || seenIds.has(itemId)) continue;
    seenIds.add(itemId);
    deduped.push({ id: itemId, name: itemName });
  }
  return deduped;
};

const buildClientOptions = (adminsList, authorAdminsList) => {
  const deduped = [];
  const seenIds = new Set();
  for (const item of [...adminsList, ...authorAdminsList]) {
    const itemId = String(item.id || item.admin_id || item.user_id || '');
    if (!itemId || seenIds.has(itemId)) continue;
    seenIds.add(itemId);
    deduped.push({
      id: itemId,
      name: item.name || item.username || item.email || item.label || `Client ${itemId}`
    });
  }
  return deduped;
};

const ImageUploadField = ({
  label,
  inputId,
  previewSrc,
  storedUrl,
  altText,
  imgWidth,
  fallbackSrc,
  emptyErrorMsg,
  uploading,
  uploadingText,
  isCourseViewOnly,
  palette,
  verifyFileContent,
  showError,
  onFileAccepted
}) => {
  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size === 0) {
      e.target.value = '';
      showError(emptyErrorMsg);
      return;
    }
    if (!isImageFile(file)) {
      e.target.value = '';
      showError('Unsupported file format. Please select an image file (JPG, PNG, WebP).');
      return;
    }
    if (await verifyFileContent(file)) {
      e.target.value = '';
      return;
    }
    onFileAccepted(file);
  };

  const resolvedSrc = previewSrc || decryptUrl(storedUrl);
  const aspectRatioValue = imgWidth === 100 ? '25 / 12' : '16 / 9';

  return (
    <div className="form-group" style={{ margin: 0 }}>
      <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>{label}</label>
      {previewSrc || storedUrl ? (
        <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '12px', padding: '8px', borderRadius: '8px', border: `1px solid ${palette.inputBorder}`, backgroundColor: palette.inputBg }}>
          <img
            src={resolvedSrc}
            alt={altText}
            width={imgWidth}
            height={48}
            loading="lazy"
            decoding="async"
            style={{ width: `${imgWidth}px`, height: '48px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)', aspectRatio: aspectRatioValue }}
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = fallbackSrc;
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {!isCourseViewOnly && (
              <label htmlFor={inputId} style={{ cursor: 'pointer', padding: '4px 10px', fontSize: '11px', fontWeight: 600, backgroundColor: '#3f3f46', color: '#ffffff', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                ✏️ Edit Image
              </label>
            )}
            <span style={{ fontSize: '10px', color: '#10b981' }}>✔️ Loaded</span>
          </div>
          <input
            id={inputId}
            type="file"
            accept="image/*,.jpg,.jpeg,.png,.webp"
            style={{ display: 'none' }}
            disabled={isCourseViewOnly}
            onChange={handleFileChange}
          />
        </div>
      ) : (
        <input
          type="file"
          accept="image/*,.jpg,.jpeg,.png,.webp"
          className="form-input"
          style={{ fontSize: '12px', padding: '8px', backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
          disabled={isCourseViewOnly}
          onChange={handleFileChange}
        />
      )}
      {uploading && <span style={{ fontSize: '11px', color: '#e50914', display: 'block', marginTop: '4px' }}>{uploadingText}</span>}
    </div>
  );
};

const VideoUploadStatus = ({ vid }) => {
  const subtitleLangs = vid.subtitles ? Object.keys(vid.subtitles).filter((k) => vid.subtitles[k]) : [];
  const hasVideo = Boolean(vid.videoUrl || vid.video_url);

  return (
    <>
      {vid.uploadStatus === 'uploading' && (
        <span style={{ fontSize: '10px', color: '#e50914' }}>Uploading: {vid.uploadProgress || 0}%</span>
      )}
      {vid.uploadStatus === 'success' && !vid.videoUrl && (
        <span style={{ fontSize: '10px', color: '#10b981' }}>✔️ Done</span>
      )}
      {vid.uploadStatus === 'error' && (
        <span style={{ fontSize: '10px', color: '#ef4444' }}>❌ Error</span>
      )}
      {subtitleLangs.length > 0 && (
        <span style={{ fontSize: '10px', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 500 }}>
          💬 Subtitles: {subtitleLangs.map((l) => l.toUpperCase()).join(', ')}
        </span>
      )}
      {subtitleLangs.length === 0 && hasVideo && (
        <span style={{ fontSize: '10px', color: '#60a5fa', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          ⏳ Subtitles & Transcript Ready on Save
        </span>
      )}
    </>
  );
};

const ChapterVideoRow = ({
  chId,
  vid,
  vidIdx,
  isCourseViewOnly,
  palette,
  updateVideoProp,
  removeVideoFromChapter,
  handleChapterVideoUpload,
  handleChapterThumbnailUpload,
  getVideoDuration,
  formatSecondsToTime,
  verifyFileContent,
  showError
}) => {
  const handleVideoFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size === 0) {
      e.target.value = '';
      showError('The selected video file is empty (0 bytes). Please select a valid video file.');
      return;
    }
    if (!isMp4File(file)) {
      e.target.value = '';
      showError('Unsupported file format. Please select an MP4 video file (.mp4).');
      return;
    }
    const capturedDuration = await getVideoDuration(file);
    if (capturedDuration > 0) {
      updateVideoProp(chId, vid.id, 'duration', formatSecondsToTime(capturedDuration));
    }
    if (await verifyFileContent(file)) {
      e.target.value = '';
      return;
    }
    void handleChapterVideoUpload(chId, vid.id, file);
  };

  const handleThumbFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size === 0) {
      e.target.value = '';
      showError('The selected thumbnail file is empty (0 bytes). Please select a valid image file.');
      return;
    }
    if (!isImageFile(file)) {
      e.target.value = '';
      showError('Unsupported file format. Please select an image file (JPG, PNG, WebP).');
      return;
    }
    if (await verifyFileContent(file)) {
      e.target.value = '';
      return;
    }
    void handleChapterThumbnailUpload(chId, vid.id, file);
  };

  const hasVideoUrl = Boolean(vid.videoUrl || vid.video_url);
  const hasThumbUrl = Boolean(vid.thumbnailUrl || vid.thumbnail);

  return (
    <tr style={{ borderBottom: `1px solid ${palette.borderColor}`, backgroundColor: palette.containerBg }}>
      <td style={{ padding: '10px', color: palette.textColor }}>{vidIdx + 1}</td>
      <td style={{ padding: '10px' }}>
        <input
          type="text"
          className="form-input"
          style={{ padding: '4px 8px', fontSize: '12px', backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px' }}
          value={vid.title}
          onChange={(e) => updateVideoProp(chId, vid.id, 'title', e.target.value)}
          disabled={isCourseViewOnly}
          readOnly={isCourseViewOnly}
        />
      </td>
      <td style={{ padding: '10px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {hasVideoUrl ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                🎬 Video Loaded
              </span>
              {!isCourseViewOnly && (
                <label htmlFor={`vid-file-${chId}-${vid.id}`} style={{ cursor: 'pointer', fontSize: '10px', color: '#a1a1aa', textDecoration: 'underline' }}>
                  Change
                </label>
              )}
              <input
                id={`vid-file-${chId}-${vid.id}`}
                type="file"
                accept=".mp4,video/mp4"
                style={{ display: 'none' }}
                disabled={isCourseViewOnly}
                onChange={handleVideoFileChange}
              />
            </div>
          ) : (
            <input
              type="file"
              accept=".mp4,video/mp4"
              style={{ fontSize: '10px', maxWidth: '120px', color: palette.textColor }}
              disabled={isCourseViewOnly}
              onChange={handleVideoFileChange}
            />
          )}
          <VideoUploadStatus vid={vid} />
        </div>
      </td>
      <td style={{ padding: '10px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {hasThumbUrl ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <img
                src={vid.thumbnailPreview || decryptUrl(vid.thumbnailUrl || vid.thumbnail)}
                alt="Lesson Thumb"
                width={36}
                height={22}
                loading="lazy"
                decoding="async"
                style={{ width: '36px', height: '22px', objectFit: 'cover', borderRadius: '4px', border: '1px solid var(--border-color)', aspectRatio: '16 / 9' }}
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400';
                }}
              />
              {!isCourseViewOnly && (
                <label htmlFor={`vid-thumb-${chId}-${vid.id}`} style={{ cursor: 'pointer', fontSize: '10px', color: '#a1a1aa', textDecoration: 'underline' }}>
                  Change
                </label>
              )}
              <input
                id={`vid-thumb-${chId}-${vid.id}`}
                type="file"
                accept="image/*,.jpg,.jpeg,.png,.webp"
                style={{ display: 'none' }}
                disabled={isCourseViewOnly}
                onChange={handleThumbFileChange}
              />
            </div>
          ) : (
            <input
              type="file"
              accept="image/*,.jpg,.jpeg,.png,.webp"
              style={{ fontSize: '10px', maxWidth: '120px', color: palette.textColor }}
              disabled={isCourseViewOnly}
              onChange={handleThumbFileChange}
            />
          )}
          {vid.thumbStatus === 'uploading' && <span style={{ fontSize: '10px', color: '#e50914' }}>Uploading...</span>}
          {vid.thumbStatus === 'success' && !vid.thumbnailUrl && <span style={{ fontSize: '10px', color: '#10b981' }}>✔️ Done</span>}
          {vid.thumbStatus === 'error' && <span style={{ fontSize: '10px', color: '#ef4444' }}>❌ Error</span>}
        </div>
      </td>
      <td style={{ padding: '10px' }}>
        <input
          type="text"
          className="form-input"
          style={{ padding: '4px 8px', fontSize: '12px', textAlign: 'center', backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px' }}
          value={vid.duration}
          onChange={(e) => updateVideoProp(chId, vid.id, 'duration', e.target.value)}
          disabled={isCourseViewOnly}
          readOnly={isCourseViewOnly}
        />
      </td>
      <td style={{ textAlign: 'center', padding: '10px' }}>
        <input
          type="checkbox"
          checked={vid.isPreview}
          disabled={isCourseViewOnly}
          onChange={(e) => updateVideoProp(chId, vid.id, 'isPreview', e.target.checked)}
        />
      </td>
      <td style={{ textAlign: 'center', padding: '10px' }}>
        {!isCourseViewOnly && (
          <button type="button" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px' }} onClick={() => removeVideoFromChapter(chId, vid.id)}>
            🗑️
          </button>
        )}
      </td>
    </tr>
  );
};

const ChapterResourceRow = ({
  chId,
  res,
  resIdx,
  isLight,
  isCourseViewOnly,
  palette,
  updateResourceProp,
  removeResourceFromChapter,
  handleChapterResourceUpload,
  verifyFileContent
}) => {
  const resType = res.type || getResourceFileType(res.fileName || '', '');
  const resIcon = getResourceIcon(resType);
  const resHref = res.fileUrl || res.file_url;

  const handleResourceChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (await verifyFileContent(file)) {
      e.target.value = '';
      return;
    }
    void handleChapterResourceUpload(chId, res.id, file);
  };

  return (
    <tr style={{ borderBottom: `1px solid ${palette.borderColor}`, backgroundColor: palette.containerBg }}>
      <td style={{ padding: '10px', color: palette.textColor }}>{resIdx + 1}</td>
      <td style={{ padding: '10px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, backgroundColor: isLight ? '#e5e7eb' : 'rgba(255, 255, 255, 0.08)', color: palette.textColor }}>
          <span>{resIcon}</span>
          <span style={{ textTransform: 'capitalize' }}>{resType}</span>
        </span>
      </td>
      <td style={{ padding: '10px' }}>
        <input
          type="text"
          className="form-input"
          style={{ padding: '4px 8px', fontSize: '12px', backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px' }}
          placeholder="e.g. Lecture Notes, Podcast Audio, Assignment PDF"
          value={res.title || ''}
          onChange={(e) => updateResourceProp(chId, res.id, 'title', e.target.value)}
          disabled={isCourseViewOnly}
          readOnly={isCourseViewOnly}
        />
      </td>
      <td style={{ padding: '10px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {resHref ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <a href={resHref} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: '#10b981', fontWeight: 600, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                📎 {res.fileName || 'View Resource'}
              </a>
              {!isCourseViewOnly && (
                <label htmlFor={`res-file-${chId}-${res.id}`} style={{ cursor: 'pointer', fontSize: '10px', color: '#a1a1aa', textDecoration: 'underline' }}>
                  Change
                </label>
              )}
              <input
                id={`res-file-${chId}-${res.id}`}
                type="file"
                accept="audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.rar"
                style={{ display: 'none' }}
                disabled={isCourseViewOnly}
                onChange={handleResourceChange}
              />
            </div>
          ) : (
            <input
              type="file"
              accept="audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.rar"
              style={{ fontSize: '10px', maxWidth: '140px', color: palette.textColor }}
              disabled={isCourseViewOnly}
              onChange={handleResourceChange}
            />
          )}
          {res.uploadStatus === 'uploading' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '80px', height: '4px', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: '2px', overflow: 'hidden' }}>
                <div style={{ width: `${res.uploadProgress || 0}%`, height: '100%', backgroundColor: '#e50914' }} />
              </div>
              <span style={{ fontSize: '10px', color: '#e50914' }}>{res.uploadProgress || 0}%</span>
            </div>
          )}
          {res.uploadStatus === 'success' && !res.fileUrl && <span style={{ fontSize: '10px', color: '#10b981' }}>✔️ Uploaded</span>}
          {res.uploadStatus === 'error' && <span style={{ fontSize: '10px', color: '#ef4444' }}>❌ Error</span>}
        </div>
      </td>
      <td style={{ padding: '10px', color: palette.subtitleColor, fontSize: '11px' }}>
        {formatResourceSize(res.fileSize || res.file_size)}
      </td>
      <td style={{ textAlign: 'center', padding: '10px' }}>
        {!isCourseViewOnly && (
          <button type="button" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px' }} onClick={() => removeResourceFromChapter(chId, res.id)}>
            🗑️
          </button>
        )}
      </td>
    </tr>
  );
};

const resolveQuestionTypeFlags = (q) => {
  const currentQType = String(q.type || q.questionType || '1').trim();
  const qTypeLower = currentQType.toLowerCase();
  const isTF = currentQType === '2' || qTypeLower.includes('true') || qTypeLower.includes('tf');
  const isBlank = currentQType === '3' || qTypeLower.includes('blank') || qTypeLower.includes('fill');
  return { currentQType, isTF, isBlank, isMCQ: !isTF && !isBlank };
};

const QuizTrueFalseSelector = ({ chId, q, palette, isCourseViewOnly, updateQuestionTFAnswer }) => {
  const isTrueSelected = (q.tfAnswer || 'true').toLowerCase() === 'true';
  const isFalseSelected = (q.tfAnswer || '').toLowerCase() === 'false';
  const tfChoices = [
    { value: 'true', label: 'True', selected: isTrueSelected, color: '#10b981', tint: 'rgba(16, 185, 129, 0.12)' },
    { value: 'false', label: 'False', selected: isFalseSelected, color: '#ef4444', tint: 'rgba(239, 68, 68, 0.12)' }
  ];

  return (
    <div style={{ marginBottom: '10px' }}>
      <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor, marginBottom: '8px', display: 'block' }}>Correct Answer *</label>
      <div style={{ display: 'flex', gap: '16px' }}>
        {tfChoices.map((choice) => (
          <label
            key={choice.value}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              padding: '8px 18px',
              borderRadius: '8px',
              border: `1px solid ${choice.selected ? choice.color : palette.inputBorder}`,
              backgroundColor: choice.selected ? choice.tint : palette.inputBg,
              color: palette.textColor,
              fontWeight: 600,
              fontSize: '13px'
            }}
          >
            <input
              type="radio"
              name={`tf_ans_${chId}_${q.id}`}
              checked={choice.selected}
              disabled={isCourseViewOnly}
              onChange={() => updateQuestionTFAnswer(chId, q.id, choice.value)}
              style={{ accentColor: choice.color, cursor: 'pointer' }}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </div>
  );
};

const QuizMcqOptionsGrid = ({ chId, q, palette, isCourseViewOnly, updateQuestionCorrectAnswer, updateQuestionOption }) => (
  <div style={{ marginBottom: '10px' }}>
    <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor, marginBottom: '6px', display: 'block' }}>Options & Mark Correct Answer *</label>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
      {(q.options || ['', '', '', '']).map((opt, optIdx) => {
        const isSelected = q.correctAnswer === optIdx;
        const optVal = typeof opt === 'object' && opt !== null ? (opt.text || opt.option_text || '') : (opt || '');
        const letter = String.fromCodePoint(65 + optIdx);
        return (
          <div key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: isSelected ? 'rgba(16, 185, 129, 0.1)' : 'transparent', padding: '6px 10px', borderRadius: '6px', border: `1px solid ${isSelected ? '#10b981' : palette.inputBorder}` }}>
            <input type="radio" name={`correct_ans_${chId}_${q.id}`} checked={isSelected} disabled={isCourseViewOnly} onChange={() => updateQuestionCorrectAnswer(chId, q.id, optIdx)} style={{ accentColor: '#10b981', cursor: 'pointer' }} title="Mark as correct answer" />
            <span style={{ fontSize: '12px', fontWeight: 'bold', color: isSelected ? '#10b981' : palette.textColor }}>{letter}.</span>
            <input
              type="text"
              className="form-input"
              style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '4px', fontSize: '12px', flex: 1, padding: '4px 8px' }}
              placeholder={`Option ${letter}`}
              value={optVal}
              onChange={(e) => updateQuestionOption(chId, q.id, optIdx, e.target.value)}
              disabled={isCourseViewOnly}
              readOnly={isCourseViewOnly}
            />
          </div>
        );
      })}
    </div>
  </div>
);

const QuizQuestionCard = ({
  chId,
  q,
  qIdx,
  totalQuestions,
  isCourseViewOnly,
  palette,
  quizTypesList,
  loadingQuizTypes,
  removeQuizQuestion,
  updateQuestionType,
  updateQuestionText,
  updateQuestionTFAnswer,
  updateQuestionBlankAnswer,
  updateQuestionCorrectAnswer,
  updateQuestionOption
}) => {
  const { currentQType, isTF, isBlank, isMCQ } = resolveQuestionTypeFlags(q);

  return (
    <div style={{ backgroundColor: palette.containerBg, border: `1px solid ${palette.borderColor}`, padding: '16px', borderRadius: '10px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <span style={{ fontSize: '13px', fontWeight: 'bold', color: '#e50914' }}>Question {qIdx + 1}</span>
        {!isCourseViewOnly && totalQuestions > 1 && (
          <button type="button" style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '12px', cursor: 'pointer', fontWeight: 500 }} onClick={() => removeQuizQuestion(chId, q.id)}>
            🗑️ Remove Question
          </button>
        )}
      </div>

      <div className="form-group" style={{ marginBottom: '14px' }}>
        <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor }}>Question Type *</label>
        <PremiumSelect
          options={quizTypesList.map((qt) => ({ id: String(qt.id), name: qt.name }))}
          value={currentQType}
          onChange={(e) => updateQuestionType(chId, q.id, e.target.value)}
          disabled={isCourseViewOnly || loadingQuizTypes}
          placeholder={loadingQuizTypes ? 'Loading Question Types...' : 'Select Question Type'}
          icon="fa-solid fa-list-check"
        />
      </div>

      <div className="form-group" style={{ marginBottom: '14px' }}>
        <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor }}>
          {isBlank ? 'Question Statement (Use ___ for blank) *' : 'Question Statement *'}
        </label>
        <input
          type="text"
          className="form-input"
          style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px', fontSize: '13px' }}
          placeholder={isBlank ? 'e.g. Python was created by ___ in 1991.' : 'Enter question text...'}
          value={q.question || ''}
          onChange={(e) => updateQuestionText(chId, q.id, e.target.value)}
          disabled={isCourseViewOnly}
          readOnly={isCourseViewOnly}
        />
      </div>

      {isTF && <QuizTrueFalseSelector chId={chId} q={q} palette={palette} isCourseViewOnly={isCourseViewOnly} updateQuestionTFAnswer={updateQuestionTFAnswer} />}

      {isBlank && (
        <div className="form-group" style={{ marginBottom: '10px' }}>
          <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor }}>Correct Answer (Free Text) *</label>
          <input
            type="text"
            className="form-input"
            style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px', fontSize: '13px' }}
            placeholder="e.g. Guido van Rossum"
            value={q.blankAnswer || ''}
            disabled={isCourseViewOnly}
            readOnly={isCourseViewOnly}
            onChange={(e) => updateQuestionBlankAnswer(chId, q.id, e.target.value)}
          />
        </div>
      )}

      {isMCQ && (
        <QuizMcqOptionsGrid
          chId={chId}
          q={q}
          palette={palette}
          isCourseViewOnly={isCourseViewOnly}
          updateQuestionCorrectAnswer={updateQuestionCorrectAnswer}
          updateQuestionOption={updateQuestionOption}
        />
      )}
    </div>
  );
};

const ChapterResourcesSection = (props) => {
  const { ch, isLight, isCourseViewOnly, palette, addResourceToChapter, handleBatchResourceUpload } = props;
  const resourceCount = ch.resources ? ch.resources.length : 0;

  return (
    <div style={{ marginTop: '20px', borderTop: `1px dashed ${palette.borderColor}`, paddingTop: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 'bold', color: palette.textColor }}>
            📚 Learning Aids & Resources <span style={{ fontSize: '11px', fontWeight: 'normal', color: palette.subtitleColor }}>(Audio, PDF, Docs, PPT)</span>
          </span>
          {resourceCount > 0 && (
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '12px', backgroundColor: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontWeight: 600 }}>
              {resourceCount} Resource{resourceCount === 1 ? '' : 's'} Added
            </span>
          )}
        </div>
        {!isCourseViewOnly && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <label
              htmlFor={`batch-resource-${ch.id}`}
              className="btn"
              style={{ padding: '5px 12px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', backgroundColor: isLight ? '#f3f4f6' : 'rgba(255, 255, 255, 0.08)', color: palette.textColor, border: `1px solid ${palette.borderColor}`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', margin: 0 }}
            >
              📂 Upload Files
            </label>
            <input
              id={`batch-resource-${ch.id}`}
              type="file"
              multiple
              accept="audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.rar"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files?.length > 0) {
                  void handleBatchResourceUpload(ch.id, e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button type="button" className="btn btn-primary" style={{ padding: '5px 12px', fontSize: '12px', backgroundColor: '#e50914', border: 'none', color: '#ffffff', cursor: 'pointer', borderRadius: '6px' }} onClick={() => addResourceToChapter(ch.id)}>
              + Add Resource
            </button>
          </div>
        )}
      </div>

      <div className="table-container" style={{ marginBottom: '16px', border: `1px solid ${palette.borderColor}`, borderRadius: '8px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table className="data-table" style={{ fontSize: '12px', width: '100%', borderCollapse: 'collapse', backgroundColor: palette.containerBg }}>
          <thead>
            <tr style={{ backgroundColor: palette.tableHeaderBg, borderBottom: `1px solid ${palette.borderColor}` }}>
              <th style={{ width: '40px', padding: '10px', color: palette.textColor }}>#</th>
              <th style={{ width: '100px', color: palette.textColor, padding: '10px' }}>Type</th>
              <th style={{ color: palette.textColor, padding: '10px' }}>Resource Title</th>
              <th style={{ color: palette.textColor, padding: '10px' }}>Resource File</th>
              <th style={{ width: '90px', color: palette.textColor, padding: '10px' }}>File Size</th>
              <th style={{ width: '50px', color: palette.textColor, padding: '10px', textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!ch.resources || ch.resources.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '18px', color: palette.subtitleColor, backgroundColor: palette.containerBg }}>
                  No learning aids added yet. Click "+ Add Resource" or "Upload Files" to attach audio, PDF, or documents.
                </td>
              </tr>
            ) : (
              ch.resources.map((res, resIdx) => (
                <ChapterResourceRow key={res.id} chId={ch.id} res={res} resIdx={resIdx} {...props} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const ChapterQuizSection = (props) => {
  const { ch, isLight, isCourseViewOnly, palette, toggleChapterQuiz, updateQuizTitle, addQuizQuestion } = props;
  const questionsList = ch.quiz?.questions || [];
  const toggleBtnColor = ch.quiz ? '#ef4444' : '#e50914';
  const toggleBtnBg = ch.quiz ? 'rgba(239, 68, 68, 0.1)' : 'rgba(229, 9, 20, 0.1)';

  return (
    <div style={{ marginTop: '20px', borderTop: `1px dashed ${palette.borderColor}`, paddingTop: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: 'bold', color: palette.textColor }}>📝 Chapter Quiz (Optional)</span>
          {ch.quiz && (
            <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '12px', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontWeight: 600 }}>
              {questionsList.length} Question{questionsList.length === 1 ? '' : 's'} Added
            </span>
          )}
        </div>
        {!isCourseViewOnly && (
          <button
            type="button"
            className="btn"
            style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', backgroundColor: toggleBtnBg, color: toggleBtnColor, border: `1px solid ${toggleBtnColor}`, cursor: 'pointer' }}
            onClick={() => toggleChapterQuiz(ch.id)}
          >
            {ch.quiz ? '🗑️ Remove Quiz' : '➕ Add Quiz to Chapter'}
          </button>
        )}
      </div>

      {ch.quiz && (
        <div style={{ backgroundColor: isLight ? '#f9fafb' : 'rgba(255, 255, 255, 0.02)', border: `1px solid ${palette.borderColor}`, padding: '16px', borderRadius: '8px', marginTop: '12px' }}>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ fontSize: '12px', fontWeight: '600', color: palette.textColor }}>Quiz Title</label>
            <input
              type="text"
              className="form-input"
              style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '6px', fontSize: '13px' }}
              placeholder="e.g. Chapter 1 Knowledge Assessment"
              value={ch.quiz.title || ''}
              onChange={(e) => updateQuizTitle(ch.id, e.target.value)}
              disabled={isCourseViewOnly}
              readOnly={isCourseViewOnly}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {questionsList.map((q, qIdx) => (
              <QuizQuestionCard
                key={q.id || qIdx}
                chId={ch.id}
                q={q}
                qIdx={qIdx}
                totalQuestions={questionsList.length}
                {...props}
              />
            ))}

            {!isCourseViewOnly && (
              <button
                type="button"
                className="btn"
                style={{ padding: '8px 14px', fontSize: '12px', fontWeight: 600, border: `1px solid ${palette.inputBorder}`, backgroundColor: palette.inputBg, color: palette.textColor, borderRadius: '6px', alignSelf: 'flex-start', cursor: 'pointer' }}
                onClick={() => addQuizQuestion(ch.id)}
              >
                ➕ Add Question
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const ChapterCard = (props) => {
  const {
    ch,
    chIdx,
    isCourseViewOnly,
    palette,
    visibilities,
    updateChapterProp,
    removeChapter,
    addVideoToChapter,
    showError
  } = props;

  return (
    <div style={{ border: `1px solid ${palette.borderColor}`, borderRadius: '10px', padding: '16px', marginBottom: '20px', backgroundColor: palette.containerBg }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', color: '#e50914', fontWeight: 'bold' }}>Chapter {chIdx + 1}</span>
          <input
            type="text"
            className="form-input"
            style={{ width: '200px', padding: '6px 12px', fontSize: '13px', backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
            value={ch.title}
            onChange={(e) => updateChapterProp(ch.id, 'title', e.target.value)}
            disabled={isCourseViewOnly}
            readOnly={isCourseViewOnly}
          />
        </div>
        {!isCourseViewOnly && (
          <button type="button" style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '13px', cursor: 'pointer' }} onClick={() => removeChapter(ch.id)}>
            🗑️ Remove Chapter
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '16px' }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '12px', color: palette.textColor, fontWeight: '600' }}>Chapter Description (Optional)</label>
          <input
            type="text"
            className="form-input"
            style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
            placeholder="e.g. This chapter covers the basics..."
            value={ch.description}
            onChange={(e) => updateChapterProp(ch.id, 'description', e.target.value)}
            disabled={isCourseViewOnly}
            readOnly={isCourseViewOnly}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '12px', color: palette.textColor, fontWeight: '600' }}>Chapter Order</label>
          <input
            type="number"
            min="1"
            className="form-input"
            style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
            value={ch.order}
            disabled={isCourseViewOnly}
            readOnly={isCourseViewOnly}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10);
              if (chIdx === 0 && !Number.isNaN(parsed) && parsed !== 1) {
                showError('First chapter order must start from 1');
              }
              updateChapterProp(ch.id, 'order', Number.isNaN(parsed) ? '' : parsed);
            }}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontSize: '12px', color: palette.textColor, fontWeight: '600' }}>Visibility *</label>
          <PremiumSelect
            options={visibilities.map((vis) => ({ id: String(vis.id), name: vis.name || vis.visibility || vis.title || vis.id }))}
            value={ch.visibility || ''}
            onChange={(e) => updateChapterProp(ch.id, 'visibility', e.target.value)}
            disabled={isCourseViewOnly}
            placeholder="Select Visibility"
            icon="fa-solid fa-eye"
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
        <span style={{ fontSize: '12px', color: palette.textColor, fontWeight: 'bold' }}>Videos in this chapter</span>
        {!isCourseViewOnly && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: '#e50914', border: 'none', color: '#ffffff', cursor: 'pointer', borderRadius: '6px' }} onClick={() => addVideoToChapter(ch.id)}>
              + Add Video
            </button>
          </div>
        )}
      </div>

      <div className="table-container" style={{ marginBottom: '16px', border: `1px solid ${palette.borderColor}`, borderRadius: '8px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table className="data-table" style={{ fontSize: '12px', width: '100%', borderCollapse: 'collapse', backgroundColor: palette.containerBg }}>
          <thead>
            <tr style={{ backgroundColor: palette.tableHeaderBg, borderBottom: `1px solid ${palette.borderColor}` }}>
              <th style={{ width: '40px', padding: '10px', color: palette.textColor }}>#</th>
              <th style={{ color: palette.textColor, padding: '10px' }}>Video Title</th>
              <th style={{ color: palette.textColor, padding: '10px' }}>Video File</th>
              <th style={{ color: palette.textColor, padding: '10px' }}>Thumbnail</th>
              <th style={{ width: '90px', color: palette.textColor, padding: '10px' }}>Duration</th>
              <th style={{ width: '60px', color: palette.textColor, padding: '10px' }}>Preview</th>
              <th style={{ width: '50px', color: palette.textColor, padding: '10px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {ch.videos.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: palette.subtitleColor, backgroundColor: palette.containerBg }}>
                  No videos added yet. Click "+ Add Video" or drop files below.
                </td>
              </tr>
            ) : (
              ch.videos.map((vid, vidIdx) => (
                <ChapterVideoRow key={vid.id} chId={ch.id} vid={vid} vidIdx={vidIdx} {...props} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {!isCourseViewOnly && (
        <div style={{ border: `2px dashed ${palette.borderColor}`, borderRadius: '8px', padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer', backgroundColor: palette.dragBg }}>
          <span style={{ fontSize: '28px' }}>☁️</span>
          <span style={{ fontSize: '13px', color: palette.subtitleColor }}>
            Drag & drop videos here or <span style={{ color: '#e50914', textDecoration: 'underline' }}>click to browse</span>
          </span>
          <span style={{ fontSize: '11px', color: palette.subtitleColor }}>You can upload multiple videos at once</span>
        </div>
      )}

      <ChapterResourcesSection {...props} />
      <ChapterQuizSection {...props} />
    </div>
  );
};

const buildCourseUploadPalette = (isLight) => ({
  containerBg: isLight ? '#ffffff' : 'var(--bg-secondary)',
  textColor: isLight ? '#18181b' : 'var(--text-primary)',
  borderColor: isLight ? '#e4e4e7' : 'rgba(255,255,255,0.08)',
  inputBg: isLight ? '#ffffff' : 'rgba(255,255,255,0.04)',
  inputBorder: isLight ? '#d4d4d8' : 'rgba(255,255,255,0.12)',
  subtitleColor: isLight ? '#71717a' : 'var(--text-secondary)',
  dragBg: isLight ? '#f9fafb' : 'rgba(255,255,255,0.01)',
  tableHeaderBg: isLight ? '#f4f4f5' : 'rgba(255,255,255,0.03)'
});

const resolveCourseHeaderText = (isCourseViewOnly, editingCourse) => {
  if (isCourseViewOnly) {
    return { headerTitle: 'Course Details', headerSubtitle: 'View course details, chapters, and videos.' };
  }
  if (editingCourse) {
    return { headerTitle: 'Edit Course', headerSubtitle: 'Update details, chapters, and videos for this course.' };
  }
  return { headerTitle: 'Upload Course', headerSubtitle: 'Add course details, chapters and multiple videos.' };
};

const CourseVisibilityClientFields = ({
  palette,
  visibilities,
  courseForm,
  isCourseViewOnly,
  editingCourse,
  handleVisibilityChange,
  isVisibilityPrivate,
  handleToggleCourseUploadForClient,
  clientOpts,
  loadingAdminsList,
  handleClientChange
}) => {
  const showClientFields = isVisibilityPrivate(courseForm.visibility);
  return (
    <>
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Visibility *</label>
        <PremiumSelect
          options={visibilities.map((vis) => ({ id: vis.id, name: vis.name || vis.visibility || vis.title || vis.id }))}
          value={courseForm.visibility}
          disabled={isCourseViewOnly || Boolean(editingCourse)}
          onChange={handleVisibilityChange}
          placeholder="Select Visibility"
          icon="fa-solid fa-eye"
        />
      </div>
      {showClientFields && (
        <>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ visibility: 'hidden' }}>&nbsp;</label>
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', backgroundColor: 'var(--input-bg, rgba(255, 255, 255, 0.04))', borderRadius: '12px', border: '1px solid var(--border-color, rgba(0, 0, 0, 0.12))', boxSizing: 'border-box', height: '50px', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <i className="fa-solid fa-user-gear" style={{ color: courseForm.uploadForClient ? 'var(--accent-primary, #6366f1)' : 'var(--text-secondary, #94a3b8)', fontSize: '13px' }}></i>
                <span style={{ fontSize: '14px', fontWeight: 600, color: palette.textColor || 'var(--text-primary, #fff)', whiteSpace: 'nowrap' }}>
                  Upload for the Client
                </span>
              </div>
              <label htmlFor="course-upload-for-client-toggle" style={{ position: 'relative', display: 'inline-block', width: '40px', height: '22px', cursor: 'pointer', margin: 0, flexShrink: 0 }}>
                <input
                  id="course-upload-for-client-toggle"
                  type="checkbox"
                  checked={Boolean(courseForm.uploadForClient)}
                  onChange={(e) => handleToggleCourseUploadForClient(e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span style={{ position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: courseForm.uploadForClient ? 'var(--accent-primary, #6366f1)' : '#64748b', borderRadius: '22px', transition: '0.25s ease', display: 'block' }}>
                  <span style={{ position: 'absolute', content: '""', height: '16px', width: '16px', left: courseForm.uploadForClient ? '21px' : '3px', bottom: '3px', backgroundColor: '#ffffff', borderRadius: '50%', transition: '0.25s ease', boxShadow: '0 2px 4px rgba(0,0,0,0.25)' }} />
                </span>
              </label>
            </div>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Client *</label>
            <PremiumSelect
              options={clientOpts}
              value={courseForm.adminId}
              disabled={isCourseViewOnly || loadingAdminsList || Boolean(editingCourse)}
              onChange={handleClientChange}
              placeholder={loadingAdminsList ? 'Loading...' : 'Select Client'}
              icon="fa-solid fa-user-gear"
            />
          </div>
        </>
      )}
    </>
  );
};

const CourseInstructorField = ({
  palette,
  isRegularAdmin,
  allAuthorOpts,
  courseForm,
  setCourseForm,
  isCourseViewOnly,
  loadingAuthorAdmins
}) => {
  const isWaitingAuthors = loadingAuthorAdmins && allAuthorOpts.length === 0;
  const authorPlaceholder = isWaitingAuthors ? 'Loading...' : 'Select Instructor / Author';

  const handleSelectAuthor = (e) => {
    const selectedId = e.target.value;
    const foundAuthor = allAuthorOpts.find((a) => String(a.id) === String(selectedId));
    setCourseForm((prev) => ({
      ...prev,
      author_id: selectedId,
      instructor: foundAuthor ? foundAuthor.name : selectedId
    }));
  };

  return (
    <div className="form-group" style={{ margin: 0 }}>
      <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Instructor / Author *</label>
      {isRegularAdmin ? (
        <PremiumSelect
          options={allAuthorOpts}
          value={courseForm.author_id}
          disabled={isCourseViewOnly || isWaitingAuthors}
          onChange={handleSelectAuthor}
          placeholder={authorPlaceholder}
          icon="fa-solid fa-user-tie"
        />
      ) : (
        <input
          type="text"
          className="form-input"
          style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
          placeholder="e.g. John Doe"
          value={courseForm.instructor}
          onChange={(e) => {
            setCourseForm({ ...courseForm, instructor: e.target.value });
            e.target.setCustomValidity('');
          }}
          onInvalid={(e) => e.target.setCustomValidity('Please fill out instructor')}
          onInput={(e) => e.target.setCustomValidity('')}
          disabled={isCourseViewOnly}
          readOnly={isCourseViewOnly}
          required
        />
      )}
    </div>
  );
};

const CourseFormSubmitBar = ({
  isCourseViewOnly,
  editingCourse,
  palette,
  uploadProgress,
  progressLabel,
  submitLabel,
  handleBackToCourses,
  handleCourseSubmit
}) => {
  if (isCourseViewOnly) {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginTop: '24px' }}>
        <button type="button" className="btn btn-secondary" style={{ padding: '10px 24px', borderRadius: '8px', fontWeight: '600' }} onClick={handleBackToCourses}>
          ← Back to All Courses
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginTop: '24px' }}>
      {!editingCourse && (
        <button
          type="button"
          className="btn"
          style={{ padding: '10px 24px', border: `1px solid ${palette.inputBorder}`, backgroundColor: palette.inputBg, color: palette.textColor, borderRadius: '8px', fontWeight: '600' }}
          onClick={(e) => handleCourseSubmit(e, true)}
          disabled={Boolean(uploadProgress)}
        >
          Save as Draft
        </button>
      )}
      <button type="submit" className="btn btn-primary" style={{ padding: '10px 24px', backgroundColor: '#e50914', border: 'none', color: '#ffffff', borderRadius: '8px', fontWeight: '600' }} disabled={Boolean(uploadProgress)}>
        {uploadProgress ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-circle-notch fa-spin"></i> {progressLabel}
          </span>
        ) : (
          submitLabel
        )}
      </button>
    </div>
  );
};

const CourseUploadSection = (props) => {
  const {
    theme,
    isCourseViewOnly,
    setIsCourseViewOnly,
    editingCourse,
    courseForm,
    setCourseForm,
    resetCourseFormToDefault,
    changeTab,
    handleCourseSubmit,
    categories,
    setCategories,
    subCategories,
    setSubCategories,
    loadingSubCategories,
    lastFetchedSubCatIdRef,
    lastFetchedDropdownRef,
    isFetchingDropdownDataRef,
    fetchSubCategories,
    fetchDropdownDataWithClient,
    fetchAdminsList,
    languages,
    loadingLanguages,
    visibilities,
    isVisibilityPrivate,
    isSuperAdmin,
    isSuperAdminView,
    isAuthorAdminUser,
    isRegularAdmin,
    selectedAdminId,
    adminsList,
    authorAdminsList,
    authorAdmins,
    loadingAdminsList,
    loadingAuthorAdmins,
    handleToggleCourseUploadForClient,
    levels,
    courseThumbnailPreview,
    courseThumbnailUrl,
    thumbnailUploading,
    handleCourseThumbnailUpload,
    courseBannerPreview,
    courseBannerUrl,
    bannerUploading,
    handleCourseBannerUpload,
    chapters,
    addChapter,
    uploadProgress,
    verifyFileContent,
    showError
  } = props;

  const isLight = theme === 'light';
  const palette = buildCourseUploadPalette(isLight);
  const { headerTitle, headerSubtitle } = resolveCourseHeaderText(isCourseViewOnly, editingCourse);

  let subCatPlaceholder = 'Select Category First';
  if (loadingSubCategories) subCatPlaceholder = 'Loading...';
  else if (courseForm.category) subCatPlaceholder = 'Select Sub Category';

  const handleBackToCourses = () => {
    resetCourseFormToDefault();
    setIsCourseViewOnly(false);
    changeTab('course_all');
  };

  const handleCategoryChange = (e) => {
    const val = e.target.value;
    setCourseForm((prev) => ({ ...prev, category: val, subCategory: '' }));
    lastFetchedSubCatIdRef.current = null;
    if (!val) {
      setSubCategories([]);
      return;
    }
    const isPrivate = isVisibilityPrivate(courseForm.visibility);
    const clientId = isSuperAdmin && isPrivate && courseForm.uploadForClient ? String(courseForm.adminId || selectedAdminId || '0').trim() : null;
    const uploadType = isSuperAdmin && isPrivate ? Boolean(courseForm.uploadForClient) : null;
    let videoSource = courseForm.videoSource;
    if (videoSource === undefined && uploadType !== null) {
      videoSource = uploadType ? 2 : 1;
    }
    void fetchSubCategories(val, clientId, uploadType, videoSource ?? null, 'course');
  };

  const handleVisibilityChange = async (e) => {
    const val = e.target.value;
    if (String(val || '').toLowerCase() === String(courseForm.visibility || '').toLowerCase()) {
      return;
    }
    setCategories([]);
    setSubCategories([]);
    const isPrivate = isVisibilityPrivate(val);
    setCourseForm((prev) => ({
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
      void fetchDropdownDataWithClient(null, 'course', false, true);
      return;
    }
    const admList = await fetchAdminsList();
    const firstAdmId = Array.isArray(admList) && admList.length > 0 ? (admList[0].id || admList[0].alpha_id || admList[0].admin_id) : courseForm.adminId;
    const targetClientId = String(courseForm.adminId || firstAdmId || '').trim();
    if (!courseForm.adminId && firstAdmId) {
      setCourseForm((p) => ({ ...p, adminId: String(firstAdmId) }));
    }
    const clientParam = targetClientId && targetClientId !== '0' ? targetClientId : null;
    void fetchDropdownDataWithClient(clientParam, 'course', false, true, true);
  };

  const handleClientChange = (e) => {
    const val = e.target.value;
    setCourseForm((prev) => ({ ...prev, adminId: val }));
    if (!courseForm.uploadForClient) return;
    setCategories([]);
    setSubCategories([]);
    setCourseForm((prev) => ({ ...prev, adminId: val, category: '', subCategory: '' }));
    lastFetchedSubCatIdRef.current = null;
    lastFetchedDropdownRef.current = null;
    isFetchingDropdownDataRef.current = false;
    const clientParam = val && val !== '0' ? val : null;
    void fetchDropdownDataWithClient(clientParam, 'course', false, true, true);
  };

  const allAuthorOpts = buildAuthorOptions(authorAdminsList, authorAdmins, adminsList);
  const clientOpts = buildClientOptions(adminsList, authorAdminsList);
  const submitLabel = editingCourse ? 'Update Course' : 'Submit Course';
  const progressLabel = editingCourse ? 'Updating...' : 'Uploading...';

  return (
    <div className="animate-fade-in glass-card" style={{ position: 'relative', maxWidth: '1200px', margin: '0 auto', padding: '24px', backgroundColor: palette.containerBg, color: palette.textColor, border: `1px solid ${palette.borderColor}`, borderRadius: '12px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', margin: 0, color: palette.textColor }}>{headerTitle}</h1>
          <p style={{ color: palette.subtitleColor, fontSize: '14px', marginTop: '4px' }}>{headerSubtitle}</p>
        </div>
        {(editingCourse || isCourseViewOnly) && (
          <button type="button" className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '13px', borderRadius: '8px' }} onClick={handleBackToCourses}>
            {isCourseViewOnly ? '← Back to All Courses' : '❌ Cancel Edit'}
          </button>
        )}
      </div>

      <form onSubmit={handleCourseSubmit}>
        <div style={{ backgroundColor: palette.containerBg, padding: '20px', borderRadius: '12px', border: `1px solid ${palette.borderColor}`, marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#e50914', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 'bold' }}>1</div>
            <h2 style={{ fontSize: '16px', fontWeight: 'bold', margin: 0, color: palette.textColor }}>Course Information</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '20px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Course Title *</label>
              <input
                type="text"
                className="form-input"
                style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
                placeholder="e.g. Complete Python Programming"
                value={courseForm.title}
                onChange={(e) => {
                  setCourseForm({ ...courseForm, title: e.target.value });
                  e.target.setCustomValidity('');
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out course title')}
                onInput={(e) => e.target.setCustomValidity('')}
                disabled={isCourseViewOnly}
                readOnly={isCourseViewOnly}
                required
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Course Description *</label>
              <textarea
                className="form-input"
                rows="1"
                style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
                placeholder="Provide a detailed description of this course..."
                value={courseForm.description}
                onChange={(e) => {
                  setCourseForm({ ...courseForm, description: e.target.value });
                  e.target.setCustomValidity('');
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out course description')}
                onInput={(e) => e.target.setCustomValidity('')}
                disabled={isCourseViewOnly}
                readOnly={isCourseViewOnly}
                required
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Category *</label>
              <PremiumSelect
                options={categories.map((c) => ({ id: c.id, name: c.name }))}
                value={courseForm.category}
                disabled={isCourseViewOnly}
                onChange={handleCategoryChange}
                placeholder="Select Category"
                icon="fa-solid fa-folder"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '20px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Sub Category *</label>
              <PremiumSelect
                options={subCategories.map((sc) => ({ id: String(sc.id || sc.sub_category_id || sc.subcategory_id || ''), name: sc.name || sc.sub_category_name || sc.title || sc.id }))}
                value={courseForm.subCategory}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, subCategory: e.target.value }))}
                placeholder={subCatPlaceholder}
                disabled={isCourseViewOnly || loadingSubCategories || !courseForm.category}
                icon="fa-solid fa-layer-group"
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Language *</label>
              <PremiumSelect
                options={languages.map((lang) => ({ id: lang.id || lang.language_id || lang.name, name: lang.name || lang.title || lang.language_name || lang.id }))}
                value={courseForm.languageId}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, languageId: e.target.value }))}
                placeholder={loadingLanguages ? 'Loading...' : 'Select Language'}
                disabled={isCourseViewOnly || loadingLanguages}
                icon="fa-solid fa-globe"
              />
            </div>
            {isSuperAdmin && (
              <CourseVisibilityClientFields
                palette={palette}
                visibilities={visibilities}
                courseForm={courseForm}
                isCourseViewOnly={isCourseViewOnly}
                editingCourse={editingCourse}
                handleVisibilityChange={handleVisibilityChange}
                isVisibilityPrivate={isVisibilityPrivate}
                handleToggleCourseUploadForClient={handleToggleCourseUploadForClient}
                clientOpts={clientOpts}
                loadingAdminsList={loadingAdminsList}
                handleClientChange={handleClientChange}
              />
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '20px' }}>
            {!isAuthorAdminUser && !isSuperAdminView && (
              <CourseInstructorField
                palette={palette}
                isRegularAdmin={isRegularAdmin}
                allAuthorOpts={allAuthorOpts}
                courseForm={courseForm}
                setCourseForm={setCourseForm}
                isCourseViewOnly={isCourseViewOnly}
                loadingAuthorAdmins={loadingAuthorAdmins}
              />
            )}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Course Level *</label>
              <PremiumSelect
                options={levels.map((lvl) => ({ id: lvl.id || lvl.level, name: lvl.level || lvl.level_name || lvl.name }))}
                value={courseForm.level}
                onChange={(e) => setCourseForm((prev) => ({ ...prev, level: e.target.value }))}
                placeholder="Select Level"
                disabled={isCourseViewOnly}
                icon="fa-solid fa-signal"
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Tags (Comma separated)</label>
              <input
                type="text"
                className="form-input"
                style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
                placeholder="e.g. programming, python, tutorial"
                value={courseForm.tags}
                onChange={(e) => setCourseForm({ ...courseForm, tags: e.target.value })}
                disabled={isCourseViewOnly}
                readOnly={isCourseViewOnly}
              />
            </div>
            <ImageUploadField
              label="Course Thumbnail *"
              inputId="course-thumbnail-upload"
              previewSrc={courseThumbnailPreview}
              storedUrl={courseThumbnailUrl}
              altText="Course Thumbnail"
              imgWidth={80}
              fallbackSrc="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800"
              emptyErrorMsg="The selected thumbnail file is empty (0 bytes). Please select a valid image file."
              uploading={thumbnailUploading}
              uploadingText="Uploading thumbnail..."
              isCourseViewOnly={isCourseViewOnly}
              palette={palette}
              verifyFileContent={verifyFileContent}
              showError={showError}
              onFileAccepted={handleCourseThumbnailUpload}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <ImageUploadField
              label="Course Banner (Optional)"
              inputId="course-banner-upload"
              previewSrc={courseBannerPreview}
              storedUrl={courseBannerUrl}
              altText="Course Banner"
              imgWidth={100}
              fallbackSrc="https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=1000"
              emptyErrorMsg="The selected banner file is empty (0 bytes). Please select a valid image file."
              uploading={bannerUploading}
              uploadingText="Uploading banner..."
              isCourseViewOnly={isCourseViewOnly}
              palette={palette}
              verifyFileContent={verifyFileContent}
              showError={showError}
              onFileAccepted={handleCourseBannerUpload}
            />
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ color: palette.textColor, fontWeight: '600' }}>Total Chapters *</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="^[1-9]\d*$"
                className="form-input"
                style={{ backgroundColor: palette.inputBg, border: `1px solid ${palette.inputBorder}`, color: palette.textColor, borderRadius: '8px' }}
                placeholder="e.g. 10"
                value={courseForm.totalChapters}
                onKeyDown={(e) => {
                  if (['-', '+', '.', 'e', 'E', ','].includes(e.key)) {
                    e.preventDefault();
                  }
                  if (e.key === '0' && (!e.target.value || (e.target.selectionStart === 0 && e.target.selectionEnd === e.target.value.length))) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => {
                  const sanitized = e.target.value.replace(/\D/g, '').replace(/^0+/, '');
                  setCourseForm({ ...courseForm, totalChapters: sanitized });
                  e.target.setCustomValidity('');
                }}
                onInvalid={(e) => e.target.setCustomValidity('Please fill out total chapters')}
                onInput={(e) => e.target.setCustomValidity('')}
                disabled={isCourseViewOnly}
                readOnly={isCourseViewOnly}
                required
              />
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: palette.containerBg, padding: '20px', borderRadius: '12px', border: `1px solid ${palette.borderColor}`, marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#e50914', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 'bold' }}>2</div>
              <h2 style={{ fontSize: '16px', fontWeight: 'bold', margin: 0, color: palette.textColor }}>Chapters & Videos</h2>
            </div>
            {!isCourseViewOnly && (
              <button type="button" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '13px', backgroundColor: '#e50914', border: 'none', color: '#ffffff', cursor: 'pointer', borderRadius: '8px' }} onClick={addChapter}>
                + Add Chapter
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: isLight ? '#f4f4f5' : 'rgba(255,255,255,0.04)', border: `1px solid ${palette.borderColor}`, padding: '12px 16px', borderRadius: '8px', marginBottom: '24px', fontSize: '13px', color: palette.subtitleColor }}>
            <span style={{ fontSize: '14px' }}>ℹ️</span> Add chapters and upload multiple videos for each chapter.
          </div>

          {chapters.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', border: `1px dashed ${palette.borderColor}`, borderRadius: '10px', color: palette.subtitleColor }}>
              No chapters added yet. Click "+ Add Chapter" above to create one.
            </div>
          ) : (
            chapters.map((ch, chIdx) => (
              <ChapterCard
                key={ch.id}
                ch={ch}
                chIdx={chIdx}
                isLight={isLight}
                palette={palette}
                {...props}
              />
            ))
          )}
        </div>

        <CourseFormSubmitBar
          isCourseViewOnly={isCourseViewOnly}
          editingCourse={editingCourse}
          palette={palette}
          uploadProgress={uploadProgress}
          progressLabel={progressLabel}
          submitLabel={submitLabel}
          handleBackToCourses={handleBackToCourses}
          handleCourseSubmit={handleCourseSubmit}
        />
      </form>
    </div>
  );
};

export default CourseUploadSection;
