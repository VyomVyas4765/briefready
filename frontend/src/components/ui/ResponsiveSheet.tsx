import type { ReactNode } from 'react';
import { useIsPhone } from '../../lib/useOnline';
import { Dialog } from './Dialog';
import { Sheet } from './Sheet';

/** A bottom sheet on phones and a centred dialog on larger screens, with the same content. */
export function ResponsiveSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}) {
  const phone = useIsPhone();
  const { tall, ...rest } = props;
  return phone ? (
    <Sheet {...rest} height={tall ? 'tall' : 'auto'} />
  ) : (
    <Dialog {...rest} size="md" />
  );
}
