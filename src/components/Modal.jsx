import { Presence } from './Motion.jsx';
import { X } from 'lucide-react';
import {useDialogFocus} from '../hooks/useDialogFocus.js';

export function Modal({ open, onClose, title, heading = title, children, footer = null }) {
  const panel=useDialogFocus(open,onClose);

  return (
    <Presence show={open} effect="fade"
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div ref={panel}
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ fontSize: 18, fontWeight: 650 }}>{heading}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>
        <div>{children}</div>
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            {footer}
          </div>
        )}
      </div>
    </Presence>
  );
}
