import {
  PIP_AVATAR_LIGHTING as lighting,
  logoAvatarPaint,
  PIP_ANTENNA,
  PIP_BEZEL_PATH,
  PIP_BODY_PATH,
  PIP_CHEEKS,
  PIP_EARS,
  PIP_VISOR_COLORS,
  PIP_VISOR_PATH,
  PIP_VISOR_SHINE_PATH,
} from "@ploomi/core";
import { memo } from "react";

const antenna = PIP_ANTENNA;

/** Pip's sphere, ears, antenna and face screen; LogoAvatar draws the eyes over the screen. */
export const PipAvatarBody = memo(function PipAvatarBody({
  id,
  color,
}: {
  id: string;
  color: string;
}) {
  const paint = logoAvatarPaint(color);
  return (
    <g className="logo-avatar-art">
      <defs>
        <clipPath id={`pip-body-${id}`}>
          <path d={PIP_BODY_PATH} />
        </clipPath>
        <radialGradient id={`pip-fill-${id}`} {...lighting.body}>
          <stop stopColor={paint.light} />
          <stop offset=".42" stopColor={paint.base} />
          <stop offset=".86" stopColor={paint.edge} />
          <stop offset="1" stopColor={paint.shadow} />
        </radialGradient>
        <radialGradient id={`pip-flank-${id}`} {...lighting.flank}>
          <stop stopColor={paint.flank} stopOpacity=".72" />
          <stop offset=".55" stopColor={paint.flank} stopOpacity=".3" />
          <stop offset="1" stopColor={paint.flank} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`pip-contact-${id}`} {...lighting.contact}>
          <stop stopColor={paint.contact} stopOpacity=".6" />
          <stop offset="1" stopColor={paint.contact} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`pip-specular-${id}`} {...lighting.specular}>
          <stop stopColor="white" stopOpacity=".6" />
          <stop offset=".45" stopColor="white" stopOpacity=".18" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`pip-rim-${id}`} {...lighting.rim}>
          <stop stopColor={paint.rim} stopOpacity="0" />
          <stop offset=".62" stopColor={paint.rim} stopOpacity="0" />
          <stop offset="1" stopColor={paint.rim} stopOpacity=".9" />
        </linearGradient>
        <linearGradient id={`pip-visor-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={PIP_VISOR_COLORS.top} />
          <stop offset="1" stopColor={PIP_VISOR_COLORS.bottom} />
        </linearGradient>
        <radialGradient id={`pip-bulb-${id}`} {...lighting.bulb}>
          <stop stopColor={antenna.peach} />
          <stop offset=".55" stopColor={antenna.color} />
          <stop offset="1" stopColor={antenna.deep} />
        </radialGradient>
      </defs>
      <g
        className="pip-avatar-antenna"
        style={{ transformOrigin: `${antenna.pivot.x}px ${antenna.pivot.y}px` }}
      >
        <rect {...antenna.stalk} fill={paint.deep} />
        <circle {...antenna.bulb} fill={antenna.deep} />
        <g className="pip-avatar-light">
          <circle {...antenna.halo} fill={antenna.color} opacity=".35" />
          <circle {...antenna.bulb} fill={`url(#pip-bulb-${id})`} />
        </g>
        <circle {...antenna.glint} fill="white" opacity=".8" />
      </g>
      <ellipse {...antenna.base} fill={paint.shadow} />
      <path d={PIP_BODY_PATH} fill={`url(#pip-fill-${id})`} />
      <g clipPath={`url(#pip-body-${id})`}>
        <path d={PIP_BODY_PATH} fill={`url(#pip-flank-${id})`} />
        <path d={PIP_BODY_PATH} fill={`url(#pip-contact-${id})`} />
        <path d={PIP_BODY_PATH} fill={`url(#pip-specular-${id})`} />
        <path d={PIP_BODY_PATH} fill="none" stroke={`url(#pip-rim-${id})`} strokeWidth="3" />
      </g>
      {PIP_EARS.map((ear) => (
        <g key={ear.rim.cx}>
          <ellipse {...ear.rim} fill={paint.shadow} />
          <ellipse {...ear.face} fill={paint.light} />
        </g>
      ))}
      <path d={PIP_BEZEL_PATH} fill={paint.deep} opacity=".55" />
      <path d={PIP_VISOR_PATH} fill={`url(#pip-visor-${id})`} />
      <path
        d={PIP_VISOR_SHINE_PATH}
        fill="none"
        stroke="white"
        strokeOpacity=".2"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {PIP_CHEEKS.map((cheek) => (
        <ellipse key={cheek.cx} {...cheek} fill={antenna.color} opacity=".45" />
      ))}
    </g>
  );
});

/** A glowing capsule eye with a lit core, centred on (x, cy). */
export function PipAvatarEye({
  x,
  cy,
  width,
  height,
  glow,
}: {
  x: number;
  cy: number;
  width: number;
  height: number;
  glow: string;
}) {
  return (
    <>
      <rect
        x={x - width / 2 - 2.3}
        y={cy - height / 2 - 2.3}
        width={width + 4.6}
        height={height + 4.6}
        rx={width / 2 + 2.3}
        fill={glow}
        opacity=".22"
      />
      <rect
        x={x - width / 2}
        y={cy - height / 2}
        width={width}
        height={height}
        rx={width / 2}
        fill={glow}
      />
      <rect
        x={x - width / 2 + 1.6}
        y={cy - height / 2 + 1.6}
        width={width / 2 - 0.4}
        height={height / 2}
        rx={width / 4 - 0.2}
        fill="white"
        opacity=".55"
      />
    </>
  );
}
