import React from 'react';
import { Composition } from 'remotion';
import { Guide, TOTAL } from './Guide';

export const Root: React.FC = () => (
  <Composition id="Guide" component={Guide} durationInFrames={TOTAL} fps={30} width={1280} height={720} />
);
