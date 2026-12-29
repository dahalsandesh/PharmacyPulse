import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Camera, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';

export default function WebCameraScannerModal({ isOpen, onScan, onClose }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const lastCodeRef = useRef({ code: '', at: 0 });
  const [error, setError] = useState('');
  const [lastScanned, setLastScanned] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    setError('');
    const reader = new BrowserMultiFormatReader();

    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (result) => {
          if (!active || !result) return;
          const code = result.getText().trim();
          const now = Date.now();
          if (!code || (lastCodeRef.current.code === code && now - lastCodeRef.current.at < 1500)) {
            return;
          }
          lastCodeRef.current = { code, at: now };
          setLastScanned(code);
          onScan(code);
        },
      )
      .then((controls) => {
        if (!active) controls.stop();
        else controlsRef.current = controls;
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Camera unavailable. Check browser permissions or use USB/search.');
      });

    return () => {
      active = false;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [isOpen, onScan]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Camera Barcode Scanner" maxWidth="max-w-md">
      <div className="space-y-3">
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-black aspect-[4/3]">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-28 w-56 rounded-lg border-2 border-teal-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          </div>
        )}
        <div className="flex items-center justify-between text-xs text-gray-600">
          <span className="flex items-center gap-1.5">
            <Camera size={14} className="text-teal-600" />
            {lastScanned ? `Last scanned: ${lastScanned}` : 'Hold barcode inside the teal frame'}
          </span>
          <button type="button" onClick={onClose} className="flex items-center gap-1 font-semibold text-gray-700 hover:text-gray-900">
            <X size={14} /> Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
