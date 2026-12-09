import type { ParsedChat } from '@briefready/shared';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { SenderPicker } from './SenderPicker';

export interface ChatState {
  parsed: ParsedChat;
  client: string;
  fileName: string;
}

/** "Who is the client?" after a WhatsApp import: only their words can confirm a point. */
export function ChatClientSheet({
  picking,
  onPick,
  onUse,
}: {
  picking: ChatState | null;
  onPick: (state: ChatState | null) => void;
  onUse: (state: ChatState) => void;
}) {
  const { t } = useTranslation();
  return (
    <ResponsiveSheet
      open={Boolean(picking)}
      onOpenChange={(open) => !open && onPick(null)}
      title={t('chat.whoIsClient')}
      description={t('home.whoHint')}
      footer={
        <Button
          className="w-full sm:w-auto"
          onClick={() => {
            if (picking) onUse(picking);
            onPick(null);
          }}
        >
          {t('home.useClient')}
        </Button>
      }
    >
      {picking && (
        <SenderPicker
          value={picking.client}
          onChange={(client) => onPick({ ...picking, client })}
          senders={picking.parsed.senders.map((s) => ({
            name: s.name,
            messages: s.messageCount,
            preview: s.preview,
          }))}
        />
      )}
    </ResponsiveSheet>
  );
}
