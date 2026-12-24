'use client';

import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button';

export default function Modal({ title, children, onClose, size = 'max-w-lg', bodyClassName = 'px-6 py-5', closeOnEscape = true, showCloseButton = true, zIndexClass = 'z-50', side = false }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (closeRef.current || dialogRef.current?.querySelector('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'))?.focus();

    const handleKeyDown = (event) => {
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) return;

      if (closeOnEscape && event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
      }
      if (event.key !== 'Tab') return;

      const focusable = [...(dialogRef.current?.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ) || [])].filter((element) => element.getClientRects().length);
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [closeOnEscape, side]);

  return (
    <div className={`fixed inset-0 ${zIndexClass} flex bg-black/50 ${side ? 'justify-end' : 'items-center justify-center overflow-y-auto p-3 backdrop-blur-sm sm:p-6'}`} onClick={side ? (event) => { if (event.target === event.currentTarget) onClose(); } : undefined}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`
          flex w-full flex-col
          bg-white text-slate-800
          ${side ? 'h-dvh rounded-none sm:rounded-l-2xl' : 'my-auto max-h-[min(90dvh,56rem)] rounded-2xl'}
          shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)]
          border border-gray-200
          motion-safe:animate-[fadeIn_0.25s_ease-out]
          ${size}
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-[var(--cu-brand)]">
            {title}
          </h2>
          {showCloseButton && <Button
            ref={closeRef}
            onClick={onClose}
            aria-label="Cerrar diálogo"
            title="Cerrar diálogo"
            icon={X}
            size="icon"
            appearance="soft"
          />}
        </div>

        {/* Content */}
        <div className={`min-h-0 overflow-y-auto ${bodyClassName}`}>
          {children}
        </div>
      </div>
    </div>
  );
}
