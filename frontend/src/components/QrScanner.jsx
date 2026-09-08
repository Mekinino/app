import React, { useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

export default function QrScanner({ onScan, onClose }) {
  const ref = useRef(null);
  const idRef = useRef(`qr-reader-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    const scanner = new Html5Qrcode(idRef.current, { verbose: false });
    ref.current = scanner;
    let active = true;
    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => {
          if (!active) return;
          active = false;
          scanner.stop().catch(() => {}).finally(() => onScan(decoded));
        },
        () => {}
      )
      .catch(() => {});
    return () => {
      active = false;
      if (scanner && scanner.isScanning) scanner.stop().catch(() => {});
    };
  }, [onScan]);

  return (
    <div className="mt-4">
      <div id={idRef.current} data-testid="qr-reader" className="rounded-2xl overflow-hidden bg-black/5 border border-amber-100" />
      <button onClick={onClose} data-testid="close-scanner-btn" className="mt-3 text-sm font-semibold text-rose-500">Fechar câmera</button>
    </div>
  );
}
