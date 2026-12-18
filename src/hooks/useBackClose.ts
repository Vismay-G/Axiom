import { useEffect, useId, useRef } from 'react';

/**
 * Pushes a lightweight history entry when a modal or overlay opens so
 * Android's hardware Back button / edge gesture closes it cleanly instead
 * of exiting the standalone PWA / TWA immediately.
 */
export function useBackClose(isOpen: boolean, onClose: () => void) {
  const modalId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const activeEntryRef = useRef(false);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const prevState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.pushState({ ...prevState, __axiomModal: modalId }, '');
    activeEntryRef.current = true;

    const handlePopState = () => {
      const currentModal = (
        window.history.state as { __axiomModal?: string } | null
      )?.__axiomModal;
      if (activeEntryRef.current && currentModal !== modalId) {
        activeEntryRef.current = false;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      const currentModal = (
        window.history.state as { __axiomModal?: string } | null
      )?.__axiomModal;
      if (activeEntryRef.current && currentModal === modalId) {
        activeEntryRef.current = false;
        window.history.back();
      } else {
        activeEntryRef.current = false;
      }
    };
  }, [isOpen, modalId]);
}
