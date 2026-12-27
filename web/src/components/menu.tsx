'use client';

import { Check } from 'lucide-react';
import { DropdownMenu as Radix } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

const ITEM = 'flex min-h-10 cursor-pointer items-center gap-3 px-4 py-2 outline-none select-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-primary data-[highlighted]:text-on-primary';

interface MenuProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  onCloseAutoFocus?: ComponentProps<typeof Radix.Content>['onCloseAutoFocus'];
}

export function Menu({ trigger, children, align = 'end', onCloseAutoFocus }: MenuProps) {
  return (
    <Radix.Root modal={false}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align={align}
          sideOffset={4}
          collisionPadding={8}
          onCloseAutoFocus={onCloseAutoFocus}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 overflow-y-auto rounded-panel border bg-surface py-2 text-ink shadow-float"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export const MenuItem = ({ className, ...props }: ComponentProps<typeof Radix.Item>) => (
  <Radix.Item {...props} className={cx(ITEM, className)} />
);
export const MenuLabel = (props: { children: ReactNode }) => <Radix.Label {...props} className="px-4 py-2 text-sm text-muted" />;
export const MenuSeparator = () => <Radix.Separator className="my-2 border-t" />;

export function MenuRadioGroup({ value, onChange, children }: { value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <Radix.RadioGroup value={value} onValueChange={onChange}>
      {children}
    </Radix.RadioGroup>
  );
}

export const MenuRadioItem = ({ value, children }: { value: string; children: ReactNode }) => (
  <Radix.RadioItem value={value} className={cx(ITEM, 'justify-between')}>
    {children}
    <Radix.ItemIndicator>
      <Check size={16} aria-hidden />
    </Radix.ItemIndicator>
  </Radix.RadioItem>
);
