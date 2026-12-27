'use client';

import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Button, IconButton, Notice } from './ui';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  wide?: boolean;
  /** The content brings a `DialogBody` that scrolls and a `DialogFooter` that stays in place. */
  fixedFooter?: boolean;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, description, wide, fixedFooter, children }: DialogProps) {
  const opener = useRef<Element | null>(null);
  return (
    <Radix.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Radix.Content
          // A stray click beside the form must not throw away what was typed.
          onInteractOutside={(event) => event.preventDefault()}
          // Radix gives the focus back to its own trigger only, and these dialogs are opened by a state change.
          onOpenAutoFocus={(event) => {
            opener.current = document.activeElement;
            // Where to start typing, if the dialog has such a field. Otherwise the first control, as usual.
            const first = (event.target as HTMLElement).querySelector<HTMLElement>('[data-autofocus]');
            if (!first) return;
            event.preventDefault();
            first.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current instanceof HTMLElement) opener.current.focus();
          }}
          {...(!description && { 'aria-describedby': undefined })}
          className={cx(
            'fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] rounded-t-panel bg-ground shadow-float sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[calc(100vw-4rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-panel',
            fixedFooter ? 'flex flex-col overflow-hidden' : 'overflow-y-auto p-4 sm:p-8',
            wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
          )}
        >
          <div className={cx('flex shrink-0 items-start justify-between gap-4', fixedFooter ? 'px-4 pt-4 pb-2 sm:px-8 sm:pt-6' : 'mb-4')}>
            <div>
              <Radix.Title className="text-2xl leading-10 font-extrabold">{title}</Radix.Title>
              {description && <Radix.Description className="max-w-prose text-muted">{description}</Radix.Description>}
            </div>
            <Radix.Close asChild>
              <IconButton label="Close" className="-mr-2">
                <X size={20} aria-hidden />
              </IconButton>
            </Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Padded on all sides, so the focus ring of a field at the edge is not cut off. */
export const DialogBody = ({ children }: { children: ReactNode }) => (
  <div
    // Browsers leave a tall field half behind the footer when it gets the focus.
    onFocus={({ target }) => target.matches(':focus-visible') && target.scrollIntoView({ block: 'nearest' })}
    className="min-h-0 flex-1 scroll-py-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 sm:px-8"
  >
    {children}
  </div>
);

export const DialogFooter = ({ children }: { children: ReactNode }) => (
  <div className="shrink-0 border-t bg-ground px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-4">{children}</div>
);

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  action: string;
  busy: boolean;
  error?: string;
  onConfirm: () => void;
}

export function ConfirmDialog({ open, onClose, title, description, action, busy, error, onConfirm }: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {error && (
        <Notice tone="error" className="mb-4">
          {error}
        </Notice>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="danger" busy={busy} onClick={onConfirm}>
          {action}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}
