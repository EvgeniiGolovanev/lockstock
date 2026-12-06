import { useEffect, useId, useRef, type ReactNode } from "react";

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

type AccessibilityDialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  showCloseButton?: boolean;
  closeLabel?: string;
  closeAriaLabel?: string;
  cardClassName?: string;
};

function isFocusable(element: HTMLElement | null): element is HTMLElement {
  if (!element) {
    return false;
  }

  return !element.hasAttribute("disabled") && element.tabIndex !== -1;
}

export function AccessibilityDialog({ title, onClose, children, showCloseButton = true, closeLabel = "Close", closeAriaLabel = "Close dialog", cardClassName }: AccessibilityDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const focusInitial = () => {
      const initialFocus = dialog.querySelector<HTMLElement>("[data-dialog-initial-focus]");
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable);
      const target = initialFocus ?? focusables[0] ?? closeButtonRef.current;
      target?.focus();
    };

    focusInitial();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const currentIndex = activeElement ? focusables.indexOf(activeElement) : -1;
      const nextIndex = event.shiftKey
        ? (currentIndex <= 0 ? focusables.length - 1 : currentIndex - 1)
        : (currentIndex === -1 || currentIndex === focusables.length - 1 ? 0 : currentIndex + 1);

      event.preventDefault();
      focusables[nextIndex]?.focus();
    };

    dialog.addEventListener("keydown", onKeyDown);

    return () => {
      dialog.removeEventListener("keydown", onKeyDown);
      restoreFocusRef.current?.focus();
    };
  }, []);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef}>
      <div className={cardClassName ? `modal-card ${cardClassName}` : "modal-card"}>
        <div className="title-row">
          <h4 id={titleId}>{title}</h4>
          {showCloseButton ? <button type="button" className="ghost-btn" aria-label={closeAriaLabel} onClick={onClose} ref={closeButtonRef}>
            {closeLabel}
          </button> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
