import type { ParsedChat } from '@briefready/shared';
import { ChatParseError, parseWhatsApp } from '@briefready/shared';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Reads a WhatsApp "Export chat" file in the browser (nothing is uploaded): the .txt itself, or the .zip the
 * phone produces, from which the chat's .txt is taken (JSZip loads only for zips). Throws ChatParseError
 * with a friendly message when there's no chat to read.
 */
export async function readChatFile(file: File): Promise<ParsedChat> {
  if (file.size > MAX_FILE_BYTES)
    throw new ChatParseError('This file is too large to be a chat export.');
  let text: string;
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(file);
    const entry = Object.values(zip.files)
      .filter((f) => !f.dir && /\.txt$/i.test(f.name))
      // "WhatsApp Chat with ….txt" (Android) or "_chat.txt" (iPhone); otherwise the largest text file.
      .sort((a, b) => Number(/chat/i.test(b.name)) - Number(/chat/i.test(a.name)))[0];
    if (!entry) throw new ChatParseError();
    text = await entry.async('string');
  } else {
    text = await file.text();
  }
  return parseWhatsApp(text);
}
