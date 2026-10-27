// A modal dialog (native <dialog>): a bottom sheet on phones, centred on bigger screens.
// Closes on ✕, Escape and a tap on the backdrop.
import { useEffect, useRef, type ReactNode } from 'react';
import s from './ui.module.css';

export function Dialog({
  open,
  onClose,
  title,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`${s.dialog} ${wide ? s.wide : ''}`}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={s.dialogBody}>
        <div className={s.dialogHead}>
          <h3>{title}</h3>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
