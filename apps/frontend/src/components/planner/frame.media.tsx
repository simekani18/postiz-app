'use client';

import React, { FC, useEffect, useRef } from 'react';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { Frame, getSegments } from './planner.types';
import { assetThumb, assetVideo } from './media.url';

// One frame's media filling its container, honoring fit + background + trim.
export const FrameMedia: FC<{
  frame: Frame;
  playing: boolean;
  sound?: boolean;
}> = ({ frame, playing, sound = false }) => {
  const { backendUrl } = useVariables();
  const videoRef = useRef<HTMLVideoElement>(null);
  const segIdx = useRef(0);
  const objectFit = frame.fit === 'contain' ? 'contain' : 'cover';
  const segs = frame.assetType === 'VIDEO' ? getSegments(frame) : [];
  const segsKey = JSON.stringify(segs);

  // Play the keeper segments of the clip in order, looping back to the first
  // after the last — so a multi-cut clip previews as its stitched result.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || frame.assetType !== 'VIDEO' || !segs.length) return;
    segIdx.current = 0;
    const seekToCurrent = () => {
      const s = segs[Math.min(segIdx.current, segs.length - 1)];
      if (s) v.currentTime = s.inMs / 1000;
    };
    const onLoaded = () => seekToCurrent();
    const onTime = () => {
      const cur = segs[segIdx.current];
      if (!cur) return;
      if (v.currentTime >= cur.outMs / 1000 - 0.02) {
        segIdx.current = (segIdx.current + 1) % segs.length;
        v.currentTime = segs[segIdx.current].inMs / 1000;
      }
    };
    if (v.readyState >= 1) seekToCurrent();
    v.addEventListener('loadedmetadata', onLoaded);
    v.addEventListener('timeupdate', onTime);
    return () => {
      v.removeEventListener('loadedmetadata', onLoaded);
      v.removeEventListener('timeupdate', onTime);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame.assetId, frame.assetType, segsKey]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  }, [playing]);

  if (frame.assetType === 'VIDEO') {
    return (
      <video
        ref={videoRef}
        src={assetVideo(backendUrl, frame.assetId)}
        muted={!sound}
        playsInline
        loop
        className="w-full h-full"
        style={{ objectFit, background: frame.background }}
      />
    );
  }
  return (
    <img
      src={assetThumb(backendUrl, frame.assetId, 'preview')}
      alt=""
      className="w-full h-full"
      style={{ objectFit, background: frame.background }}
    />
  );
};
