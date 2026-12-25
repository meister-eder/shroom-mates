import { useEffect, useRef } from "react";

export type SumUpResponseType =
  | "sent"
  | "invalid"
  | "auth-screen"
  | "error"
  | "success"
  | "fail";

declare global {
  interface Window {
    SumUpCard?: {
      mount(config: {
        id: string;
        checkoutId: string;
        locale?: string;
        showSubmitButton?: boolean;
        onLoad?: () => void;
        onResponse?: (
          type: SumUpResponseType,
          body: Record<string, unknown>,
        ) => void;
      }): { unmount?: () => void; submit?: () => void } | void;
    };
  }
}

const SUMUP_SDK_URL = "https://gateway.sumup.com/gateway/ecom/card/v2/sdk.js";
const SUMUP_WIDGET_ID = "sumup-card-widget";
/** Without onLoad by then (e.g. blocked locale request), show the load error. */
const SUMUP_LOAD_TIMEOUT_MS = 15_000;

let sdkPromise: Promise<void> | null = null;

function loadSumUpSdk(): Promise<void> {
  if (window.SumUpCard) return Promise.resolve();
  sdkPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SUMUP_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      // Allow a later mount to try again.
      sdkPromise = null;
      script.remove();
      reject(new Error("Failed to load SumUp SDK"));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

export type SumUpCardHandle = { submit: () => void };

interface SumUpWidgetProps {
  checkoutId: string;
  onResponse: (type: SumUpResponseType, body: Record<string, unknown>) => void;
  onLoadError: () => void;
  /**
   * Called with a handle once mounted. The widget's own "Bezahlen" button is
   * hidden: the binding click must be our "Zahlungspflichtig bestellen"
   * button (§ 312j BGB), which calls handle.submit().
   */
  onReady: (handle: SumUpCardHandle | null) => void;
}

/**
 * Mounts the SumUp Card Widget for a checkout while this component is
 * rendered, and tears it down on unmount or when the checkout ID changes.
 * The widget shows every payment method enabled on the SumUp merchant
 * account (SumUp Dashboard → Settings → Payment Methods).
 */
export const SumUpWidget = ({
  checkoutId,
  onResponse,
  onLoadError,
  onReady,
}: SumUpWidgetProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // Keep the latest callbacks without remounting the widget.
  const callbacks = useRef({ onResponse, onLoadError, onReady });
  callbacks.current = { onResponse, onLoadError, onReady };

  useEffect(() => {
    const container = containerRef.current;
    let cancelled = false;
    let instance: { unmount?: () => void; submit?: () => void } | void;
    let loaded = false;
    let lastSubmit = 0;
    const loadTimer = window.setTimeout(() => {
      if (!cancelled && !loaded) callbacks.current.onLoadError();
    }, SUMUP_LOAD_TIMEOUT_MS);

    loadSumUpSdk()
      .then(() => {
        if (cancelled || !container || !window.SumUpCard) return;
        container.innerHTML = "";
        instance = window.SumUpCard.mount({
          id: SUMUP_WIDGET_ID,
          checkoutId,
          locale: "de-DE",
          showSubmitButton: false,
          onLoad: () => {
            loaded = true;
            window.clearTimeout(loadTimer);
          },
          onResponse: (type, body) => callbacks.current.onResponse(type, body),
        });
        const card = instance;
        callbacks.current.onReady(
          card?.submit
            ? {
                submit: () => {
                  // Bis SumUp mit "sent" antwortet, zählt ein Doppelklick einmal.
                  if (Date.now() - lastSubmit < 1500) return;
                  lastSubmit = Date.now();
                  card.submit?.();
                },
              }
            : null,
        );
      })
      .catch(() => {
        window.clearTimeout(loadTimer);
        if (!cancelled) callbacks.current.onLoadError();
      });

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      callbacks.current.onReady(null);
      instance?.unmount?.();
      if (container) container.innerHTML = "";
    };
  }, [checkoutId]);

  return (
    <div id={SUMUP_WIDGET_ID} ref={containerRef} className="sumup-widget" />
  );
};
