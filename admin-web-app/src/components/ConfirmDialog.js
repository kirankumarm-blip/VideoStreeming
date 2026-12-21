import React from 'react';

const getAccentColor = (dialogType) => {
  if (dialogType === 'danger') return '#ef4444';
  if (dialogType === 'warning') return '#f59e0b';
  return '#3b82f6';
};

/**
 * Reusable accessible Confirmation Dialog for destructive operations (delete, deactivate, etc.)
 */
export const ConfirmDialog = ({
  isOpen,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'danger', // 'danger' | 'warning' | 'primary'
  onConfirm,
  onCancel,
  isLoading = false
}) => {
  if (!isOpen) return null;

  const isDanger = type === 'danger';
  const accentColor = getAccentColor(type);

  return (
    <div className="modal-overlay">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={() => {
          if (!isLoading && onCancel) {
            onCancel();
          }
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          background: 'transparent',
          border: 'none',
          padding: 0,
          cursor: 'default'
        }}
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="glass-card animate-fade-in modal-dialog"
        style={{ position: 'relative', margin: 0 }}
      >
        <div
          className="modal-icon-circle"
          style={{
            background: `${accentColor}1f`,
            color: accentColor
          }}
        >
          {isDanger ? (
            <i className="fa-solid fa-triangle-exclamation">⚠</i>
          ) : (
            <i className="fa-solid fa-circle-question">?</i>
          )}
        </div>

        <h3 id="confirm-dialog-title" className="modal-title">
          {title}
        </h3>

        <p id="confirm-dialog-desc" className="modal-desc">
          {message}
        </p>

        <div className="modal-actions">
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="btn btn-secondary modal-btn-cancel"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className="btn modal-btn-confirm"
            style={{
              background: accentColor,
              boxShadow: `0 4px 14px ${accentColor}40`
            }}
          >
            {isLoading ? 'Processing...' : confirmText}
          </button>
        </div>
      </dialog>
    </div>
  );
};

export default ConfirmDialog;
