import { useCallback, useEffect, useRef, useState } from 'react';

function stopMediaStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  }
}

export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const attemptIdRef = useRef(0);
  const mountedRef = useRef(true);
  const cameraIndexRef = useRef(0);

  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [permissionState, setPermissionState] = useState('prompt');
  const [error, setError] = useState(null);

  const stopCamera = useCallback(() => {
    attemptIdRef.current += 1;
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
    setIsStarting(false);
  }, []);

  const tryOpenStream = async (constraints) => {
    return navigator.mediaDevices.getUserMedia(constraints);
  };

  const startCamera = useCallback(
    async (requestedFacing = facingMode, preferredDeviceId = null, { immediate = false } = {}) => {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermissionState('unsupported');
        setError('Camera access requires HTTPS or localhost in a supported browser.');
        return false;
      }

      const hadActiveStream = Boolean(streamRef.current);
      stopCamera();

      const attemptId = ++attemptIdRef.current;
      setIsStarting(true);
      setError(null);

      // Defer auto-start briefly so React StrictMode's immediate unmount cancels cleanly
      // before touching OS camera hardware; explicit clicks can pass { immediate: true }.
      const delayMs = hadActiveStream ? 120 : immediate ? 0 : 80;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }

      if (!mountedRef.current || attemptId !== attemptIdRef.current) {
        return false;
      }

      try {
        let stream = null;
        let lastError = null;

        const candidateConstraints = preferredDeviceId
          ? [{ video: { deviceId: { exact: preferredDeviceId } }, audio: false }]
          : [
              {
                video: {
                  facingMode: { ideal: requestedFacing },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
                audio: false,
              },
              { video: true, audio: false },
            ];

        for (const constraints of candidateConstraints) {
          try {
            stream = await tryOpenStream(constraints);
            break;
          } catch (err) {
            lastError = err;
            if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
              throw err;
            }
          }
        }

        // If default camera was busy/locked on multi-camera systems (e.g., Windows Hello IR + RGB webcam),
        // try each videoinput device individually.
        if (!stream && !preferredDeviceId && navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
          for (const device of videoInputs) {
            if (!mountedRef.current || attemptId !== attemptIdRef.current) break;
            try {
              stream = await tryOpenStream({
                video: { deviceId: { exact: device.deviceId } },
                audio: false,
              });
              break;
            } catch (err) {
              lastError = err;
            }
          }
        }

        if (!stream) {
          throw lastError || new Error('Unable to access camera.');
        }

        // If unmounted or superseded while awaiting permission/stream, immediately release lock!
        if (!mountedRef.current || attemptId !== attemptIdRef.current) {
          stopMediaStream(stream);
          return false;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setPermissionState('granted');
        setIsActive(true);
        return true;
      } catch (err) {
        if (!mountedRef.current || attemptId !== attemptIdRef.current) {
          return false;
        }
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setPermissionState('denied');
          setError('Camera permission was denied. Allow camera access or choose a photo.');
        } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
          setError('No camera hardware was detected on this device.');
        } else if (err?.name === 'NotReadableError' || /in use|notreadable/i.test(err?.message || '')) {
          setError(
            'Camera is busy in another app or tab. Close other camera apps, or use Photo / Upload below.'
          );
        } else {
          setError(err?.message || 'Unable to start camera preview.');
        }
        setIsActive(false);
        return false;
      } finally {
        if (mountedRef.current && attemptId === attemptIdRef.current) {
          setIsStarting(false);
        }
      }
    },
    [facingMode, stopCamera]
  );

  const switchCamera = useCallback(async () => {
    const devices = navigator?.mediaDevices?.enumerateDevices
      ? (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(
          (d) => d.kind === 'videoinput' && d.deviceId
        )
      : [];

    if (devices.length > 1) {
      cameraIndexRef.current = (cameraIndexRef.current + 1) % devices.length;
      if (isActive) {
        await startCamera(facingMode, devices[cameraIndexRef.current].deviceId);
      }
      return;
    }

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

  // Reset mountedRef on mount (essential for React StrictMode double-mount!) and stop stream on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
