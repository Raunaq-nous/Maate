// ============================================
// Maate Design System — Fields
// Large, plain, one label each
// ============================================

import { cn } from '@/lib/utils';
import * as React from 'react';

interface Extra {
  label?: string;
  error?: string;
  hint?: string;
}

function Wrap({
  id,
  label,
  error,
  hint,
  children,
}: Extra & React.PropsWithChildren<{ id: string }>) {
  return (
    <div className="w-full">
      {label && (
        <label className="label" htmlFor={id}>
          {label}
        </label>
      )}
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={cn('small mt-2', error && 'text-bad')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

const Field = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & Extra
>(({ className, label, error, hint, id, ...props }, ref) => {
  const auto = React.useId();
  const key = id ?? auto;
  return (
    <Wrap id={key} label={label} error={error} hint={hint}>
      <input
        ref={ref}
        id={key}
        className={cn('field', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${key}-note` : undefined}
        {...props}
      />
    </Wrap>
  );
});
Field.displayName = 'Field';

const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & Extra
>(({ className, label, error, hint, id, ...props }, ref) => {
  const auto = React.useId();
  const key = id ?? auto;
  return (
    <Wrap id={key} label={label} error={error} hint={hint}>
      <select ref={ref} id={key} className={cn('field', className)} {...props} />
    </Wrap>
  );
});
Select.displayName = 'Select';

export { Field, Select };
