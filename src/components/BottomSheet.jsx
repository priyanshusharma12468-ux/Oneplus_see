import { Presence } from './Motion.jsx';
import { X } from 'lucide-react';
import {useDialogFocus} from '../hooks/useDialogFocus.js';

export function BottomSheet({ open, onClose, title, children }) {
  const panel=useDialogFocus(open,onClose);

  return (
    <Presence show={open} effect="fade"
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div ref={panel}
        className="sheet-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ fontSize: 17, fontWeight: 650 }}>{title}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close sheet"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </Presence>
  );
}
