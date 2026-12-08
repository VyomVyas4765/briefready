import { RadioGroup } from 'radix-ui';
import { useTranslation } from 'react-i18next';

export interface SenderOption {
  /** The masked label, e.g. "[NAME_1]". */
  name: string;
  messages: number;
  /** A short excerpt of their first request-like message. */
  preview: string;
}

/** "Who is the client?" after a chat import: each sender with their message count and a preview. */
export function SenderPicker({
  senders,
  value,
  onChange,
}: {
  senders: readonly SenderOption[];
  value: string;
  onChange: (name: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <RadioGroup.Root
      aria-label={t('chat.whoIsClient')}
      value={value}
      onValueChange={onChange}
      className="grid gap-2"
    >
      {senders.map((sender) => (
        <RadioGroup.Item
          key={sender.name}
          value={sender.name}
          className="group grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1 rounded-md bg-surface p-3.5 text-left transition-colors hover:bg-surface-2 data-[state=checked]:bg-accent-soft data-[state=checked]:shadow-focus"
        >
          <span
            aria-hidden="true"
            className="mt-0.5 size-5 rounded-full bg-bg shadow-control group-data-[state=checked]:shadow-control-on"
          />
          <span className="font-semibold">{sender.name}</span>
          <span className="text-sm text-text-muted tabular-nums">
            {t('chat.messages', { count: sender.messages })}
          </span>
          <span className="col-start-2 col-end-4 line-clamp-2 font-display text-control text-text-muted">
            “{sender.preview}”
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
