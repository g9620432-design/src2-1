import React from 'react';
import { AbsoluteFill, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { loadFont } from '@remotion/fonts';

export const FONT = 'GuideSans';
loadFont({ family: FONT, url: staticFile('NotoSans.ttf'), weight: '100 900' });

export const C = { bg1: '#140c2c', bg2: '#2a1760', violet: '#8b5cf6', violet2: '#a78bfa', gold: '#f5c451', text: '#f3f0ff', dim: '#b9b0d9', green: '#34d399' };

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const ease = Easing.bezier(0.22, 1, 0.36, 1);

export const useIn = (delay = 0, damping = 18) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping, mass: 0.8 } });
};

export const Bg: React.FC<{ img?: string; dark?: number; blur?: number }> = ({ img, dark = 0.55, blur = 0 }) => {
  const f = useCurrentFrame();
  const stars = Array.from({ length: 60 }, (_, i) => ({ x: random('x' + i) * 1280, y: random('y' + i) * 720, s: 1 + random('s' + i) * 2, p: random('p' + i) * 6.28 }));
  if (img) {
    return (
      <AbsoluteFill>
        <Img src={staticFile(img)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: blur ? `blur(${blur}px)` : undefined, transform: `scale(${1.04 + f * 0.0004})` }} />
        <AbsoluteFill style={{ background: `rgba(10,6,24,${dark})` }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${30 + Math.sin(f / 90) * 10}% 20%, ${C.bg2} 0%, ${C.bg1} 65%)` }}>
      {stars.map((s, i) => (
        <div key={i} style={{ position: 'absolute', left: s.x, top: s.y, width: s.s, height: s.s, borderRadius: 9, background: '#fff', opacity: 0.25 + 0.35 * Math.sin(f / 20 + s.p) ** 2 }} />
      ))}
    </AbsoluteFill>
  );
};

// подпись внизу: шаг + заголовок + пояснение (пояснение можно менять по кадрам)
export const Caption: React.FC<{ step?: string; title: string; subs: Array<[number, string]> }> = ({ step, title, subs }) => {
  const f = useCurrentFrame();
  const a = useIn(4);
  let cur = subs[0], ci = 0;
  subs.forEach((s, i) => { if (f >= s[0]) { cur = s; ci = i; } });
  const sa = interpolate(f - cur[0], [0, 10], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', left: 48, bottom: 40, right: 48, display: 'flex', justifyContent: 'center', opacity: a, transform: `translateY(${(1 - a) * 30}px)` }}>
      <div style={{ background: 'rgba(16,10,36,0.88)', border: '1px solid rgba(167,139,250,0.35)', borderRadius: 18, padding: '16px 26px', boxShadow: '0 12px 40px rgba(0,0,0,0.45)', minWidth: 820, maxWidth: 1100, boxSizing: 'border-box', fontFamily: FONT, color: C.text }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {step ? <span style={{ background: C.violet, color: '#fff', fontWeight: 800, fontSize: 18, padding: '4px 12px', borderRadius: 999 }}>{step}</span> : null}
          <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: -0.3 }}>{title}</span>
        </div>
        <div key={ci} style={{ fontSize: 22, color: C.dim, marginTop: 6, opacity: sa, transform: `translateY(${(1 - sa) * 8}px)`, fontWeight: 500 }}>{cur[1]}</div>
      </div>
    </div>
  );
};

// картинка в рамке окна; дети позиционируются в пикселях исходной картинки
export const Shot: React.FC<{ src: string; nw: number; nh: number; x: number; y: number; w: number; z0?: number; z1?: number; ox?: number; oy?: number; delay?: number; children?: React.ReactNode; radius?: number; dur?: number; zFrom?: number }> = ({ src, nw, nh, x, y, w, z0 = 1, z1 = 1.06, ox = 50, oy = 50, delay = 0, children, radius = 14, dur = 150, zFrom }) => {
  const f = useCurrentFrame();
  const a = useIn(delay);
  const k = w / nw;
  const z = interpolate(f, [zFrom == null ? delay : zFrom, dur], [z0, z1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: nh * k, borderRadius: radius, overflow: 'hidden', boxShadow: '0 24px 70px rgba(0,0,0,0.55), 0 0 0 1px rgba(167,139,250,0.25)', opacity: a, transform: `translateY(${(1 - a) * 40}px)` }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${z})`, transformOrigin: `${ox}% ${oy}%` }}>
        <Img src={staticFile(src)} style={{ width: w, height: nh * k, display: 'block' }} />
        <div style={{ position: 'absolute', left: 0, top: 0, width: nw, height: nh, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div>
      </div>
    </div>
  );
};

// подсветка области (в пикселях картинки)
export const Hi: React.FC<{ x: number; y: number; w: number; h: number; from: number; to?: number; r?: number; color?: string }> = ({ x, y, w, h, from, to = 9999, r = 12, color = C.gold }) => {
  const f = useCurrentFrame();
  const a = interpolate(f, [from, from + 8, to - 6, to], [0, 1, 1, 0], clamp);
  const pulse = 1 + 0.04 * Math.sin((f - from) / 4);
  return <div style={{ position: 'absolute', left: x - 6, top: y - 6, width: w + 12, height: h + 12, borderRadius: r, border: `4px solid ${color}`, boxShadow: `0 0 24px ${color}, inset 0 0 18px ${color}55`, opacity: a, transform: `scale(${pulse})` }} />;
};

// курсор мыши: путь [кадр, x, y], клики — кадры
export const Cursor: React.FC<{ path: Array<[number, number, number]>; clicks?: number[]; scale?: number }> = ({ path, clicks = [], scale = 1 }) => {
  const f = useCurrentFrame();
  const fr = path.map((p) => p[0]);
  const x = interpolate(f, fr, path.map((p) => p[1]), { ...clamp, easing: ease });
  const y = interpolate(f, fr, path.map((p) => p[2]), { ...clamp, easing: ease });
  const op = interpolate(f, [fr[0], fr[0] + 6], [0, 1], clamp);
  const press = clicks.some((c) => f >= c && f < c + 5) ? 0.85 : 1;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', opacity: op }}>
      {clicks.map((c, i) => {
        const t = f - c; if (t < 0 || t > 18) return null;
        return <div key={i} style={{ position: 'absolute', left: x - 30 * scale, top: y - 30 * scale, width: 60 * scale, height: 60 * scale, borderRadius: 99, border: `3px solid ${C.gold}`, opacity: 1 - t / 18, transform: `scale(${0.3 + t / 14})` }} />;
      })}
      <svg width={30 * scale} height={30 * scale} viewBox="0 0 24 24" style={{ position: 'absolute', left: x - 3 * scale, top: y - 2 * scale, transform: `scale(${press})`, transformOrigin: '0 0', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.6))' }}>
        <path d="M3 2 L3 19 L7.5 15 L10.5 22 L13.5 20.7 L10.6 14 L17 14 Z" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

export const Toast: React.FC<{ from: number; text: string; x: number; y: number; color?: string }> = ({ from, text, x, y, color = C.green }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const a = spring({ frame: f - from, fps, config: { damping: 14 } });
  if (f < from) return null;
  return <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%,0) scale(${0.8 + 0.2 * a})`, opacity: a, background: 'rgba(14,24,20,0.95)', border: `2px solid ${color}`, color: '#eafff6', fontFamily: FONT, fontWeight: 700, fontSize: 22, padding: '10px 20px', borderRadius: 14, whiteSpace: 'nowrap', boxShadow: `0 10px 30px rgba(0,0,0,.5), 0 0 20px ${color}55` }}>{text}</div>;
};
