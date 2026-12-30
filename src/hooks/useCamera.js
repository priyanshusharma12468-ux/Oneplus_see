import {openCamera,releaseStream,resolution as constraintsFor} from '../performance/camera.js';
import {subscribeQuality} from '../performance/engine.js';
import {encodeHDR} from '../performance/capture.js';
import {performanceProfile} from '../utils/preferences.js';
import { createZoomWriter } from '../utils/cameraZoom.js';
import { cameraFrame, toneMap } from '../utils/cameraFrame.js';
import { useCallback, useEffect, useRef, useState } from 'react';

function stopMediaStream(stream) {
  if (!stream) return;
  releaseStream(stream);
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
  const facing=useRef('environment');
  const resume=useRef(false);
  const device=useRef(null);
  const cameraIndexRef = useRef(0);

  const [canSwitch,setCanSwitch]=useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [permissionState, setPermissionState] = useState('prompt');
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [minZoom, setMinZoom] = useState(1);
  const [maxZoom, setMaxZoom] = useState(5);
  const [hardwareZoomSupported, setHardwareZoomSupported] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [screenLightOn, setScreenLightOn] = useState(false);

  const zoomWriter = useRef(null);
  const [baseZoom, setBaseZoom] = useState(1);
  const zoomRef = useRef(1);
  const hardwareZoomRef = useRef(false);

  const capture=useRef(null);
  const cancelCapture=useCallback(()=>capture.current?.abort(),[]);
  const stopCamera = useCallback(() => {
    capture.current?.abort();
    resume.current=false;
    attemptIdRef.current += 1;
    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks?.()[0];
      if (track && typeof track.applyConstraints === 'function') {
        track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
      }
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    zoomWriter.current?.stop();
    zoomWriter.current = null;
    setBaseZoom(1);
    zoomRef.current = 1;
    hardwareZoomRef.current = false;
    setZoom(1);
    setHardwareZoomSupported(false);
    setTorchSupported(false);
    setTorchOn(false);
    setScreenLightOn(false);
    setIsActive(false);
    setIsStarting(false);
  }, []);



  const startCamera = useCallback(
    async (requestedFacing = facing.current, preferredDeviceId = device.current, { immediate = false } = {}) => {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setPermissionState('unsupported');
        setError('Camera access requires HTTPS or localhost in a supported browser.');
        return false;
      }

      if(!mountedRef.current)return false;
      if(document.hidden){resume.current=true;return false;}
      if(streamRef.current?.active && requestedFacing===facing.current && preferredDeviceId===device.current)return true;
      const hadActiveStream = Boolean(streamRef.current);
      stopCamera();

      const attemptId = ++attemptIdRef.current;
      setIsStarting(true);
      setError(null);

      // Defer auto-start briefly so React StrictMode's immediate unmount cancels cleanly
      // before touching OS camera hardware; explicit clicks can pass { immediate: true }.
      const delayMs = hadActiveStream ? 120 : immediate || import.meta.env.PROD ? 0 : 80;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }

      if (!mountedRef.current || attemptId !== attemptIdRef.current) {
        return false;
      }

      try {
        let stream = null;
        let lastError = null;

        const resolution=constraintsFor(performanceProfile());
        const tryOpenStream=c=>openCamera(c,()=>mountedRef.current && attemptIdRef.current===attemptId && !document.hidden);
        const candidateConstraints = preferredDeviceId
          ? [{ video: { ...resolution, deviceId: { exact: preferredDeviceId } }, audio: false }]
          : [
              {
                video: {
                  facingMode: { ideal: requestedFacing },
                  ...resolution,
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
            if(err?.name==='AbortError')throw err;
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
                video: { ...resolution, deviceId: { exact: device.deviceId } },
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

        facing.current=requestedFacing;
        device.current=preferredDeviceId;
        streamRef.current = stream;
        const activeTrack = stream.getVideoTracks?.()[0];
        const capabilities = activeTrack?.getCapabilities?.() || {};
        const hasHwZoom = Boolean(activeTrack?.applyConstraints && capabilities.zoom && Number(capabilities.zoom.max) > 1);
        const computedMinZoom = hasHwZoom
          ? Math.max(0.5, Number(capabilities.zoom.min) || 1)
          : 1;
        const computedMaxZoom = hasHwZoom
          ? Math.min(Number(capabilities.zoom.max) || 5, 8)
          : 5;
        zoomWriter.current?.stop();
        setBaseZoom(1);
        zoomWriter.current = hasHwZoom ? createZoomWriter(activeTrack, base => {
          if (streamRef.current !== stream) return;
          zoomWriter.current = null;
          hardwareZoomRef.current = false;
          setHardwareZoomSupported(false);
          setBaseZoom(base);
          setMinZoom(base);
          setMaxZoom(base * 5);
          zoomRef.current = Math.max(base, Math.min(base * 5, zoomRef.current));
          setZoom(zoomRef.current);
        }) : null;
        hardwareZoomRef.current = hasHwZoom;
        setHardwareZoomSupported(hasHwZoom);
        setMinZoom(Number(computedMinZoom.toFixed(1)));
        setMaxZoom(computedMaxZoom);
        setZoom(1);
        zoomRef.current = 1;
        setTorchSupported(Boolean(capabilities.torch));
        setTorchOn(false);
        setScreenLightOn(false);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try{await videoRef.current.play()}
          catch{
            if(streamRef.current===stream){
              stopCamera();
              setError('Preview could not start. Tap Camera to retry or choose a photo.');
            }
            return false;
          }
          activeTrack?.addEventListener?.('ended',()=>{
            if(streamRef.current!==stream)return;
            stopCamera();
            setError('Camera disconnected. Reconnect it and tap Camera.');
          },{once:true});
        }
        if(attemptId!==attemptIdRef.current || !mountedRef.current)return false;
        setPermissionState('granted');
        setIsActive(true);
        navigator.mediaDevices.enumerateDevices?.().then(devices=>{
          if(streamRef.current===stream)setCanSwitch(devices.filter(d=>d.kind==='videoinput').length>1);
        }).catch(()=>{});
        return true;
      } catch (err) {
        if (!mountedRef.current || attemptId !== attemptIdRef.current) {
          return false;
        }
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setPermissionState('denied');
          setError('Camera blocked. Allow Camera in site settings, then tap Camera, or choose a photo.');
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
    [stopCamera]
  );

  useEffect(()=>{
    const suspend=()=>{
      if(streamRef.current || isStarting){
        stopCamera();
        resume.current=true;
      }
    };
    const visibility=()=>{
      if(document.hidden)suspend();
      else if(resume.current){
        resume.current=false;
        startCamera(undefined,undefined,{immediate:true});
      }
    };
    const off=subscribeQuality(profile=>{
      const track=streamRef.current?.getVideoTracks()[0];
      track?.applyConstraints?.({...track.getConstraints?.(),...constraintsFor(profile)}).catch(()=>{});
    });
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',suspend);
    window.addEventListener('pageshow',visibility);
    return ()=>{
      off();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',suspend);
      window.removeEventListener('pageshow',visibility);
    };
  },[stopCamera,startCamera,isStarting]);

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
      await startCamera(nextFacing,null);
    }
  }, [facingMode, isActive, startCamera]);

  const applyZoom = useCallback(
    (requestedZoom) => {
      const clamped = Math.max(minZoom, Math.min(maxZoom, Number(requestedZoom) || 1));
      const rounded = Number(clamped.toFixed(2));
      if (rounded === zoomRef.current) return rounded;
      zoomRef.current = rounded;
      setZoom(rounded);

      zoomWriter.current?.request(rounded);
      return rounded;
    },
    [minZoom, maxZoom]
  );

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (track && torchSupported && typeof track.applyConstraints === 'function') {
      const next = !torchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: next }] });
        setTorchOn(next);
        return { mode: 'torch', active: next };
      } catch {
        setTorchSupported(false);
      }
    }
    const nextLight = !screenLightOn;
    setScreenLightOn(nextLight);
    return { mode: 'screen', active: nextLight };
  }, [torchSupported, torchOn, screenLightOn]);

  const capturePhoto = useCallback(async (ratio, hdr) => {
    const video = videoRef.current;
    if (!video || !isActive || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera frame is not ready yet.');
      return null;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const activeDigitalZoom = hardwareZoomRef.current ? 1 : Math.max(1, zoomRef.current / baseZoom);

    const portrait = video.clientHeight > video.clientWidth;
    const {w,h,sx,sy,sw,sh} = cameraFrame(vw, vh, ratio, portrait, activeDigitalZoom);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx){setError('Could not capture this frame. Try a photo instead.');return null;}

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
    capture.current?.abort();
    const controller=new AbortController();
    capture.current=controller;
    const processed=hdr ? await encodeHDR(canvas,controller.signal) : null;
    if(controller.signal.aborted)return null;
    if (hdr && !processed) {
      const frame = ctx.getImageData(0,0,w,h);
      toneMap(frame.data);
      ctx.putImageData(frame,0,0);
    }

    const blob = processed || await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    );
    if (controller.signal.aborted || !blob) return null;

    const file = new File([blob], `luminous-capture-${Date.now()}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });

    // Scanner releases the stream when the optimized preview replaces the video.
    return file;
  }, [isActive, baseZoom]);

  // Reset mountedRef on mount (essential for React StrictMode double-mount!) and stop stream on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const digitalZoomScale = hardwareZoomSupported ? 1 : zoom / baseZoom;

  return {
    videoRef,
    isActive,
    isStarting,
    facingMode,
    permissionState,
    error,
    zoom,
    minZoom,
    maxZoom,
    digitalZoomScale,
    hardwareZoomSupported,
    torchSupported,
    torchOn,
    screenLightOn,
    applyZoom,
    toggleTorch,
    startCamera,
    stopCamera,
    switchCamera,
    canSwitch,
    capturePhoto,
    cancelCapture,
  };
}
