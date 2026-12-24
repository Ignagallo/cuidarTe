'use client';

import { LoaderCircle } from 'lucide-react';

export function buttonClass(variant = 'secondary', appearance = 'solid', size = 'md') {
  return `cu-button cu-button--${variant} cu-button--${appearance} cu-button--${size}`;
}

export default function Button({ variant = 'secondary', appearance = 'solid', size = 'md', icon: Icon, busy = false, disabled, className = '', children, type = 'button', ...props }) {
  return <button {...props} type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={`${buttonClass(variant, appearance, size)} ${className}`}>
    <span className={`cu-button-content ${busy ? 'opacity-0' : ''}`}>{Icon && <Icon size={17} aria-hidden="true" className="shrink-0" />}{children}</span>
    {busy && <LoaderCircle aria-hidden="true" className="cu-button-spinner motion-safe:animate-spin" size={19} />}
  </button>;
}
