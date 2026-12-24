import React, { useEffect, useState } from 'react';
import {
  clearCrazyGamesBanner,
  initCrazyGamesSdk,
  requestCrazyGamesBanner,
} from '../../engine/crazyGamesSdk';

interface CrazyGamesBannerProps {
  containerId: string;
  className?: string;
}

/**
 * Mounts an official CrazyGames responsive banner ad container when running on CrazyGames.
 * Renders nothing outside CrazyGames so preview domains stay completely clean.
 */
export const CrazyGamesBanner: React.FC<CrazyGamesBannerProps> = ({
  containerId,
  className = '',
}) => {
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    let active = true;
    void initCrazyGamesSdk().then((ready) => {
      if (active && ready) {
        setSdkReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sdkReady) return;
    void requestCrazyGamesBanner(containerId);
    return () => {
      clearCrazyGamesBanner(containerId);
    };
  }, [sdkReady, containerId]);

  if (!sdkReady) return null;

  return (
    <div
      className={`w-full flex items-center justify-center ${className}`}
      aria-label="Advertisement"
    >
      <div
        id={containerId}
        className="w-full max-w-[728px] min-h-[50px] sm:min-h-[90px] flex items-center justify-center overflow-hidden rounded-md"
      />
    </div>
  );
};
