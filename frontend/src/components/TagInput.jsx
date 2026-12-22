import { useState } from 'react';
import { X } from 'lucide-react';

export function TagInput({ values = [], onChange, placeholder = 'Type and press Enter', suggestions = [] }) {
  const [draft, setDraft] = useState('');

  const addTag = (raw) => {
    const clean = raw.trim();
    if (!clean) return;
    if (values.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...values, clean]);
    setDraft('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === 'Backspace' && !draft && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  const remainingSuggestions = suggestions.filter(
    (s) => !values.some((v) => v.toLowerCase() === s.toLowerCase())
  );

  return (
    <div>
      <div className="tag-input-wrap">
        {values.map((tag) => (
          <span key={tag} className="tag-chip">
            {tag}
            <button
              type="button"
              onClick={() => onChange(values.filter((t) => t !== tag))}
              aria-label={`Remove ${tag}`}
            >
              <X size={13} />
            </button>
          </span>
        ))}
        <input
          type="text"
          className="tag-input-field"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => { if (draft.trim()) addTag(draft); }}
          placeholder={placeholder}
        />
      </div>
      {remainingSuggestions.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
          {remainingSuggestions.slice(0, 10).map((s) => (
            <button
              key={s}
              type="button"
              className="badge badge-neutral"
              style={{ cursor: 'pointer', background: 'transparent' }}
              onClick={() => addTag(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
