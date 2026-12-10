import { useEffect, useMemo, useRef } from 'react';

/**
 * Object URLs for files kept on this device (a voice note, screenshots), revoked once the component is really
 * gone: a remount straight after an unmount (React's development check) keeps them.
 */
export function useObjectUrls(blobs: readonly Blob[]): string[] {
  const urls = useMemo(() => blobs.map((blob) => URL.createObjectURL(blob)), [blobs]);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    return () => {
      timer.current = window.setTimeout(
        () => urls.forEach((url) => URL.revokeObjectURL(url)),
        1000,
      );
    };
  }, [urls]);
  return urls;
}
