import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * MediaUnavailable - Displayed inside the video player container whenever
 * the lesson's video URL is missing, invalid, or fails to load.
 */
const MediaUnavailable = ({
  title,
  message,
  onRetry
}) => {
  const { t } = useLanguage();

  return (
    <div
      className="video-player-container animate-fade-in"
      role="alert"
      aria-live="polite"
      data-testid="media-unavailable"
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        minHeight: '300px',
        background: 'linear-gradient(135deg, #0b0f19 0%, #111827 100%)',
        border: '1px solid rgba(239, 68, 68, 0.35)',
        borderRadius: '12px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 24px',
        textAlign: 'center',
        gap: '12px',
        color: '#f8fafc',
        overflow: 'hidden'
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'rgba(239, 68, 68, 0.14)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '24px',
          color: '#f87171'
        }}
      >
        <i className="fa-solid fa-video-slash" />
      </div>

      <h3
        style={{
          margin: 0,
          fontSize: '18px',
          fontWeight: 700,
          color: '#f8fafc'
        }}
      >
        {t('watch.mediaUnavailableTitle', 'Media Unavailable')}
      </h3>

      <p
        style={{
          margin: 0,
          maxWidth: '460px',
          fontSize: '14px',
          lineHeight: 1.6,
          color: '#cbd5e1'
        }}
      >
        {message ||
          t(
            'watch.mediaUnavailableMessage',
            title
              ? `The video for "${title}" could not be loaded or is not available.`
              : 'This lesson video could not be loaded or is not available.'
          )}
      </p>

      {typeof onRetry === 'function' && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-primary"
          style={{
            marginTop: '8px',
            padding: '8px 18px',
            fontSize: '13px',
            fontWeight: 600,
            borderRadius: '8px',
            cursor: 'pointer'
          }}
        >
          {t('watch.retryMedia', 'Retry')}
        </button>
      )}
    </div>
  );
};

export default MediaUnavailable;
