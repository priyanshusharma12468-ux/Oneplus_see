import { useCallback, useEffect, useRef, useState } from 'react';

export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [permissionState, setPermissionState] = useState('prompt'); // prompt | granted | denied | unsupported
  const [error, setError] = useState(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, []);

  const startCamera = useCallback(
    async (requestedFacing = facingMode) => {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermissionState('unsupported');
        setError('Camera access requires HTTPS or localhost in a supported browser.');
        return false;
      }

      stopCamera();
      setIsStarting(true);
      setError(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setPermissionState('granted');
        setIsActive(true);
        return true;
      } catch (err) {
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setPermissionState('denied');
          setError('Camera permission was denied. Enable camera access or upload an image instead.');
        } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
          setError('No camera hardware was detected on this device.');
        } else {
          setError(err?.message || 'Unable to start camera preview.');
        }
        setIsActive(false);
        return false;
      } finally {
        setIsStarting(false);
      }
    },
    [facingMode, stopCamera]
  );

  const switchCamera = useCallback(async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (isActive) {
      await startCamera(nextFacing);
    }
  }, [facingMode, isActive, startCamera]);

  const capturePhoto = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !isActive || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera frame is not ready yet.');
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    );
    if (!blob) return null;

    const file = new File([blob], `osee-capture-${Date.now()}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });

    stopCamera();
    return file;
  }, [isActive, stopCamera]);

  // Ensure hardware camera stream always stops when unmounting or leaving scanner
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    isActive,
    isStarting,
    facingMode,
    permissionState,
    error,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
  };
}
