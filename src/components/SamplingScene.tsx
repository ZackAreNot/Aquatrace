import { useId } from "react";
import samplingLayers from "@/assets/sampling-layers.webp";

export function SamplingScene() {
  const id = useId();
  const sheet = `#${id}`;

  return (
    <div className="auth-art">
      <svg viewBox="0 0 1120 840" role="img" aria-label="Petugas mengambil sampel air danau dari dermaga.">
        <defs>
          <image id={id} href={samplingLayers} width="1120" height="1144" />
        </defs>
        {/* The top of the sheet is the lakeshore. Each viewBox below crops a Figma layer from the strip beneath it. */}
        <use href={sheet} />
        <g className="auth-clouds">
          <svg x="662" y="217" width="275" height="87" viewBox="688 1008 275 87">
            <use href={sheet} />
          </svg>
        </g>
        <g className="auth-near-trees">
          <svg x="67" y="105" width="356" height="295" viewBox="0 844 356 295">
            <use href={sheet} />
          </svg>
        </g>
        <g className="auth-far-tree">
          <svg x="900" y="277" width="137" height="114" viewBox="824 844 137 114">
            <use href={sheet} />
          </svg>
        </g>
        <g className="auth-sampler">
          <svg x="293" y="345" width="315" height="283" viewBox="364 844 315 283">
            <use href={sheet} />
          </svg>
          <g className="auth-bottle-arm">
            <svg x="530" y="553" width="129" height="158" viewBox="688 844 129 158">
              <use href={sheet} />
            </svg>
          </g>
        </g>
      </svg>
      <span className="auth-ripples" aria-hidden="true" />
    </div>
  );
}
