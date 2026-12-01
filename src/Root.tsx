import React from "react";
import { Composition } from "remotion";
import { Film, FPS, DUR } from "./dyatlov/Film";
import { Film as Tide, FPS as TFPS, DUR as TDUR } from "./tide/Film";
export const Root: React.FC = () => (
  <>
    <Composition id="Film" component={Film} durationInFrames={Math.round(DUR * FPS)} fps={FPS} width={1080} height={1920} />
    <Composition id="Tide" component={Tide} durationInFrames={Math.round(TDUR * TFPS)} fps={TFPS} width={1080} height={1920} />
  </>
);
