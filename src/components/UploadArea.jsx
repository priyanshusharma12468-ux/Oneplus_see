import { ImagePlus, Upload } from 'lucide-react';
import { useRef } from 'react';

export function UploadArea({
  onFileInputChange,
  dragHandlers,
  isDragging = false,
  error = null,
  disabled = false,
  compact = false,
}) {
  const inputRef = useRef(null);

  return (
    <div
      className={`upload-dropzone ${isDragging ? 'dragging' : ''}`}
      style={compact ? { padding: '18px 16px' } : undefined}
      {...dragHandlers}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        onChange={onFileInputChange}
        disabled={disabled}
        aria-label="Upload image file"
      />

      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '9999px',
          background: 'var(--bg-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-primary)',
        }}
      >
        <ImagePlus size={20} />
      </div>

      <div>
        <div style={{ fontWeight: 600, fontSize: 14 }}>
          {isDragging ? 'Drop image to preview' : 'Upload or drop an image'}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
          JPEG, PNG, WebP or HEIC up to 10 MB
        </div>
      </div>

      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        style={{ marginTop: 4 }}
      >
        <Upload size={16} />
        <span>Choose from device</span>
      </button>

      {error && (
        <p role="alert" style={{ color: 'var(--accent-danger)', fontSize: 13, marginTop: 4 }}>
          {error}
        </p>
      )}
    </div>
  );
}
