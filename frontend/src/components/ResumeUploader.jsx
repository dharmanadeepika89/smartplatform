import { useEffect, useRef, useState } from 'react';
import {
  UploadCloud, FileText, Eye, Download, Trash2, RefreshCw, AlertCircle,
  CheckCircle2, X, ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';

export const MAX_RESUME_BYTES = 200 * 1024 * 1024; // 200 MB
const ALLOWED_EXTS = ['.pdf', '.doc', '.docx'];
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '',
]);

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateResumeFile(file) {
  if (!file) return 'Please choose a resume file (PDF, DOC, or DOCX).';
  const name = file.name || '';
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  if (!ALLOWED_EXTS.includes(ext)) {
    return `Invalid file type (${ext || 'unknown'}). Only PDF, DOC, and DOCX files are allowed.`;
  }
  if (file.type && !ALLOWED_MIMES.has(file.type)) {
    return `Unsupported MIME type (${file.type}). Please upload a valid PDF, DOC, or DOCX document.`;
  }
  if (file.size <= 0) {
    return 'The selected file is empty. Please pick a valid resume document.';
  }
  if (file.size > MAX_RESUME_BYTES) {
    return `File is too large (${formatFileSize(file.size)}). Maximum allowed size is 200 MB.`;
  }
  return '';
}

export function ResumeUploader({
  label = 'Upload Resume (Optional)',
  helperText = 'Accepted formats: PDF, DOC, DOCX · Max size: 200 MB',
  required = false,
  selectedFile = null,        // Local File object before submit (Register/Apply)
  onFileSelect,               // (file | null) => void
  uploadedResume = null,      // Saved backend resume metadata object
  onDownload,                 // Optional download handler for saved resume
  onDeleteSaved,              // Optional delete handler for saved resume
  uploadProgress = null,      // 0..100 or null
  uploading = false,
  externalError = '',
  onRetry,                    // Optional retry callback
}) {
  const inputRef = useRef(null);
  const [localError, setLocalError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewMeta, setPreviewMeta] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const error = externalError || localError;

  // Clean up object URLs
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handlePickedFile = (file) => {
    if (!file) return;
    const err = validateResumeFile(file);
    if (err) {
      setLocalError(err);
      if (onFileSelect) onFileSelect(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setLocalError('');
    if (onFileSelect) onFileSelect(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    handlePickedFile(file);
  };

  const openLocalPreview = () => {
    if (!selectedFile) return;
    const isPdf = selectedFile.name.toLowerCase().endsWith('.pdf') || selectedFile.type === 'application/pdf';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = isPdf ? URL.createObjectURL(selectedFile) : '';
    setPreviewUrl(url);
    setPreviewMeta({
      name: selectedFile.name,
      size: formatFileSize(selectedFile.size),
      isPdf,
      ext: selectedFile.name.slice(selectedFile.name.lastIndexOf('.')).toUpperCase(),
    });
  };

  const openServerPreview = async () => {
    if (!uploadedResume) return;
    setPreviewLoading(true);
    setLocalError('');
    try {
      const blob = await api.fetchResumeBlob(uploadedResume.id, true);
      const isPdf = (uploadedResume.extension || '').toLowerCase() === '.pdf' || blob.type === 'application/pdf';
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = isPdf ? URL.createObjectURL(blob) : '';
      setPreviewUrl(url);
      setPreviewMeta({
        name: uploadedResume.file_name,
        size: formatFileSize(uploadedResume.file_size),
        isPdf,
        ext: (uploadedResume.extension || '').toUpperCase() || 'DOC',
        uploadedAt: uploadedResume.uploaded_at,
        serverId: uploadedResume.id,
      });
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const triggerBrowse = () => {
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.click();
    }
  };

  const removeLocal = () => {
    setLocalError('');
    if (onFileSelect) onFileSelect(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const hasLocal = Boolean(selectedFile);
  const hasSaved = Boolean(uploadedResume) && !hasLocal;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span>{label}</span>
        {required && <span style={{ color: 'var(--danger)' }}>*</span>}
      </label>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        style={{ display: 'none' }}
        onChange={(e) => handlePickedFile(e.target.files?.[0])}
      />

      {/* Empty Dropzone */}
      {!hasLocal && !hasSaved && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          style={{
            border: `2px dashed ${error ? 'var(--danger)' : dragActive ? '#218653' : 'var(--border-strong)'}`,
            background: dragActive ? 'var(--teal-soft)' : 'var(--ivory)',
            borderRadius: 'var(--radius-md)',
            padding: '18px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 8,
            transition: 'all 0.16s ease',
          }}
        >
          <UploadCloud size={26} color={error ? '#B42318' : '#23364D'} />
          <div className="text-sm fw-600" style={{ color: 'var(--navy)' }}>
            Drag & drop your resume here, or browse your device
          </div>
          <div className="text-xs text-muted">{helperText}</div>
          <button type="button" className="btn btn-outline btn-sm" onClick={triggerBrowse} disabled={uploading}>
            Browse / Choose File
          </button>
        </div>
      )}

      {/* Local Selected File Card */}
      {hasLocal && (
        <div
          style={{
            background: 'var(--white)',
            border: '1.5px solid #78A98B',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div className="kpi-icon teal"><FileText size={17} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="text-sm fw-700" style={{ color: 'var(--navy)', wordBreak: 'break-word' }}>{selectedFile.name}</div>
                <div className="text-xs text-secondary">
                  {formatFileSize(selectedFile.size)} · Ready to upload
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={openLocalPreview} disabled={uploading}>
                <Eye size={13} /> Preview
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={triggerBrowse} disabled={uploading}>
                <RefreshCw size={13} /> Replace
              </button>
              <button type="button" className="btn btn-danger-outline btn-sm" onClick={removeLocal} disabled={uploading}>
                <Trash2 size={13} /> Remove
              </button>
            </div>
          </div>

          {(uploading || (uploadProgress !== null && uploadProgress > 0)) && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span className="fw-600 text-teal">{uploading ? 'Uploading securely...' : 'Uploaded'}</span>
                <span className="mono fw-700">{uploadProgress ?? 0}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill orange" style={{ width: `${uploadProgress ?? 0}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Already Saved Server Resume Card */}
      {hasSaved && (
        <div
          style={{
            background: 'var(--white)',
            border: '1.5px solid #218653',
            borderRadius: 'var(--radius-md)',
            padding: '13px 15px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="kpi-icon orange"><CheckCircle2 size={18} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="text-sm fw-700" style={{ color: 'var(--navy)', wordBreak: 'break-word' }}>{uploadedResume.file_name}</div>
              <div className="text-xs text-secondary" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span>{formatFileSize(uploadedResume.file_size)}</span>
                {uploadedResume.uploaded_at && <span>· Uploaded {uploadedResume.uploaded_at.slice(0, 10)}</span>}
                <span className="badge badge-teal" style={{ padding: '1px 6px', fontSize: 10.5 }}>
                  <ShieldCheck size={10} /> {uploadedResume.storage_provider === 'firebase_cloud_storage' ? 'Firebase Storage' : 'Private Storage'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={openServerPreview} disabled={previewLoading || uploading}>
              <Eye size={13} /> {previewLoading ? 'Opening...' : 'Preview'}
            </button>
            {onDownload && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onDownload(uploadedResume)} disabled={uploading}>
                <Download size={13} /> Download
              </button>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={triggerBrowse} disabled={uploading}>
              <RefreshCw size={13} /> Replace
            </button>
            {onDeleteSaved && (
              <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => onDeleteSaved(uploadedResume)} disabled={uploading}>
                <Trash2 size={13} /> Delete
              </button>
            )}
          </div>
        </div>
      )}

      {/* Validation / Upload Error */}
      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            border: '1px solid rgba(180,35,24,0.2)',
            borderRadius: 8,
            padding: '8px 11px',
            fontSize: 12.5,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} /> {error}
          </span>
          {onRetry && selectedFile && (
            <button type="button" className="btn btn-danger-outline btn-sm" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewMeta && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Resume Preview">
          <div className="modal-panel" style={{ maxWidth: 820, width: '95%' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: 18 }}>Resume Preview</h2>
                <p className="text-xs text-muted">{previewMeta.name} · {previewMeta.size}</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl('');
                  setPreviewMeta(null);
                }}
              >
                <X size={18} />
              </button>
            </div>

            {previewMeta.isPdf && previewUrl ? (
              <iframe
                title={`Preview ${previewMeta.name}`}
                src={previewUrl}
                style={{ width: '100%', height: '65vh', border: '1px solid var(--border)', borderRadius: 8, background: '#fff' }}
              />
            ) : (
              <div style={{ background: 'var(--ivory)', border: '1px solid var(--border)', borderRadius: 10, padding: 32, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                <FileText size={38} color="#23364D" />
                <h3>{previewMeta.name}</h3>
                <p className="text-sm text-secondary" style={{ maxWidth: 420 }}>
                  Word documents ({previewMeta.ext}) cannot be rendered directly inside web browsers without external conversion. Your file is verified and ready.
                </p>
                <div className="badge badge-teal">{previewMeta.size} · Verified {previewMeta.ext}</div>
                {previewMeta.serverId && onDownload && (
                  <button type="button" className="btn btn-auth btn-sm" onClick={() => onDownload(uploadedResume)}>
                    <Download size={14} /> Download to View
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
