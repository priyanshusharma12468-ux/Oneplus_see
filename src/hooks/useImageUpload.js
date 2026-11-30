import { useCallback, useEffect, useState } from 'react';
import { optimizeImageForUpload, validateImageFile } from '../utils/imageOptimizer.js';

export function useImageUpload() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearImage = useCallback(() => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setFile(null);
    setPreviewUrl(null);
    setError(null);
  }, [previewUrl]);

  const selectFile = useCallback(
    async (candidateFile) => {
      setError(null);
      const validation = validateImageFile(candidateFile);
      if (!validation.valid) {
        setError(validation.error);
        return false;
      }

      const optimized = await optimizeImageForUpload(candidateFile);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      const nextUrl = URL.createObjectURL(optimized);
      setFile(optimized);
      setPreviewUrl(nextUrl);
      return true;
    },
    [previewUrl]
  );

  const handleInputChange = useCallback(
    async (event) => {
      const selected = event.target.files?.[0];
      if (selected) {
        await selectFile(selected);
      }
      event.target.value = '';
    },
    [selectFile]
  );

  const dragHandlers = {
    onDragOver(e) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    },
    onDragLeave(e) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
    },
    async onDrop(e) {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) {
        await selectFile(dropped);
      }
    },
  };

  return {
    file,
    previewUrl,
    error,
    isDragging,
    selectFile,
    clearImage,
    handleInputChange,
    dragHandlers,
    setError,
  };
}
