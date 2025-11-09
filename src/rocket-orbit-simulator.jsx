import React, { useState, useEffect, useRef } from "react";

const G0 = 9.80665; // m/s²
const MU = 3.986004418e14; // Earth's gravitational parameter (m³/s²)
const R_EARTH = 6_371_000; // m

function tsiolkovskyDeltaV(isp, m0, mf) {
  if (m0 <= mf || isp <= 0) return 0;
  return isp * G0 * Math.log(m0 / mf);
}

function orbitalVelocityAtAltitude(altMeters) {
  const r = R_EARTH + altMeters;
  return Math.sqrt(MU / r);
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function colorForScore(score) {
  const r = Math.round(255 * (1 - score));
  const g = Math.round(200 * score + 55 * score);
  const b = Math.round(50 + 100 * score);
  return `rgb(${r}, ${g}, ${b})`;
}

export default function App() {
  const [dryMass, setDryMass] = useState(15000);
  const [propMass, setPropMass] = useState(80000);
  const [payloadMass, setPayloadMass] = useState(2000);
  const [isp, setIsp] = useState(310);
  const [altitudeKm, setAltitudeKm] = useState(200);
  const [gravityLoss, setGravityLoss] = useState(1500);
  const [dragLoss, setDragLoss] = useState(100);

  const m0 = dryMass + propMass + payloadMass;
  const mf = dryMass + payloadMass;
  const deltaV = tsiolkovskyDeltaV(isp, m0, mf);
  const orbitAltMeters = altitudeKm * 1000;
  const requiredOrbitVel = orbitalVelocityAtAltitude(orbitAltMeters);
  const requiredDeltaV = requiredOrbitVel + gravityLoss + dragLoss;
  const margin = deltaV - requiredDeltaV;
  const rawScore = 1 / (1 + Math.exp(-0.002 * (margin - 0)));
  const score = clamp(rawScore, 0, 1);

  // Outcome decision: success threshold (tunable). User asked success->land, failure->blast.
  const SUCCESS_THRESHOLD = 0.6;
  const outcome = score >= SUCCESS_THRESHOLD ? "success" : "failure";

  const [launching, setLaunching] = useState(false);
  const [time, setTime] = useState(0);
  const [ended, setEnded] = useState(false);
  const [landingProgress, setLandingProgress] = useState(0); // 0..1 after end for success
  const [explosionProgress, setExplosionProgress] = useState(0); // 0..1 after end for failure

  // Main ascent timer
  useEffect(() => {
    if (!launching) return;
    setEnded(false);
    setLandingProgress(0);
    setExplosionProgress(0);
    let raf;
    const start = performance.now();
    function tick(now) {
      const t = (now - start) / 1000;
      setTime(t);
      if (t < 8) raf = requestAnimationFrame(tick);
      else {
        // ascent finished
        setLaunching(false);
        setEnded(true);
      }
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [launching]);

  // After ascent ends, trigger landing or explosion animation
  useEffect(() => {
    if (!ended) return;
    let id;
    if (outcome === "success") {
      // animate landingProgress from 0 -> 1 in 3s
      const dur = 3000;
      const start = performance.now();
      function step(now) {
        const p = clamp((now - start) / dur, 0, 1);
        setLandingProgress(p);
        if (p < 1) id = requestAnimationFrame(step);
      }
      id = requestAnimationFrame(step);
      return () => cancelAnimationFrame(id);
    } else {
      // failure: quick explosion progress 0 -> 1 in 700ms
      const dur = 700;
      const start = performance.now();
      function step(now) {
        const p = clamp((now - start) / dur, 0, 1);
        setExplosionProgress(p);
        if (p < 1) id = requestAnimationFrame(step);
      }
      id = requestAnimationFrame(step);
      return () => cancelAnimationFrame(id);
    }
  }, [ended, outcome]);

  const progress = clamp(time / 8, 0, 1);
  const verdict = outcome === "success" ? "Orbit Reached — Landing sequence" : "Mission Failed — Explosion";
  const fmt = (n, d = 0) => (isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d }) : "—");

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-slate-900 to-blue-950 text-white p-6">
      <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h1 className="text-3xl font-extrabold text-blue-300"> Rocket Orbit Simulator</h1>
          <p className="text-sm text-slate-400">A visual model of a rocket’s journey to orbit now with success/failure end sequences.</p>

          <div className="bg-slate-800/50 p-4 rounded-2xl shadow space-y-3">
            <Slider label="Dry mass (kg)" value={dryMass} min={1000} max={200000} step={100} onChange={setDryMass} />
            <Slider label="Propellant mass (kg)" value={propMass} min={1000} max={800000} step={100} onChange={setPropMass} />
            <Slider label="Payload mass (kg)" value={payloadMass} min={0} max={50000} step={10} onChange={setPayloadMass} />
            <Slider label="Isp (s)" value={isp} min={50} max={450} step={1} onChange={setIsp} />
            <Slider label="Target altitude (km)" value={altitudeKm} min={100} max={2000} step={10} onChange={setAltitudeKm} />
          </div>

          <div className="bg-slate-800/50 p-4 rounded-2xl shadow space-y-3">
            <h2 className="font-semibold text-blue-300">Results</h2>
            <Stat label="Δv (m/s)" value={fmt(deltaV, 1)} />
            <Stat label="Req Δv (m/s)" value={fmt(requiredDeltaV, 1)} />
            <Stat label="Margin (m/s)" value={fmt(margin, 1)} />
            <div className="mt-2 p-3 rounded-lg" style={{ background: colorForScore(score) }}>
              <div className="text-xl font-bold text-center">{verdict}</div>
              <div className="text-center text-sm">Success Probability: {Math.round(score * 100)}%</div>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 rounded-lg text-white"
              onClick={() => { setLaunching(true); setTime(0); setEnded(false); setLandingProgress(0); setExplosionProgress(0); }}>
              Launch Simulation
            </button>
            <button
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-white"
              onClick={() => {
                setDryMass(15000); setPropMass(80000); setPayloadMass(2000); setIsp(310); setAltitudeKm(200); setGravityLoss(1500); setDragLoss(100);
                setLaunching(false); setTime(0); setEnded(false); setLandingProgress(0); setExplosionProgress(0);
              }}>
              Reset
            </button>
          </div>
        </div>

        <div className="relative bg-slate-900/70 rounded-2xl shadow overflow-hidden flex items-center justify-center">
          <RocketScene
            progress={progress}
            launching={launching}
            outcome={outcome}
            landingProgress={landingProgress}
            explosionProgress={explosionProgress}
          />
        </div>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange }) {
  return (
    <div>
      <label className="text-sm text-blue-300">{label}</label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-blue-400" />
      <div className="text-xs text-slate-400">{value}</div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-slate-700/40 rounded-lg p-2 flex justify-between text-sm">
      <span className="text-slate-300">{label}</span>
      <span className="font-medium text-blue-300">{value}</span>
    </div>
  );
}

function RocketScene({ progress, launching, outcome, landingProgress, explosionProgress }) {
  // Base positions
  const baseY = 260; // ground baseline
  const ascentY = baseY - progress * 220; // 40..260 -> moves up

  // If landing sequence active, move rocket down from high point to ground
  const landingY = landingProgress > 0 ? 40 + landingProgress * (baseY - 40) : ascentY;

  // Explosion grows with explosionProgress
  const explosionScale = 0.5 + explosionProgress * 3.0;
  const explosionOpacity = 1 - explosionProgress * 0.6;

  // Rocket rotation for flair
  const rotation = launching ? -10 + progress * 30 : 0;

  return (
    <svg viewBox="0 0 200 300" className="w-full h-[420px] bg-transparent">
      <defs>
        <linearGradient id="space" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#020617" />
          <stop offset="100%" stopColor="#071029" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="200" height="300" fill="url(#space)" />

      {/* Stars — subtle twinkle using tiny circles */}
      {[...Array(30)].map((_, i) => (
        <circle key={i} cx={20 + (i * 37) % 180} cy={10 + (i * 53) % 260} r={Math.random() * 1.2 + 0.3} fill="white" opacity={0.7} />
      ))}

      {/* Sun / planet glint */}
      <circle cx="170" cy="35" r="16" fill="#facc15" opacity="0.9" />

      {/* Earth / horizon at bottom */}
      <ellipse cx="100" cy="310" rx="140" ry="40" fill="#0ea5e9" opacity="0.9" />

      {/* Trajectory path (dashed) */}
      <path d={`M 20 ${baseY} Q 100 40 180 ${baseY}`} stroke="#94a3b8" strokeWidth="1" fill="none" strokeDasharray="4 6" opacity="0.6" />

      {/* Rocket group */}
      <g transform={`translate(100, ${outcome === "success" && landingProgress > 0 ? landingY : ascentY}) rotate(${rotation})`}>
        {/* If exploded, hide base rocket as explosion will show */}
        {explosionProgress < 0.95 && (
          <g>
            <rect x="-8" y="-22" width="16" height="44" rx="3" fill="#e6e7ea" stroke="#cbd5e1" />
            <polygon points="0,-36 -9,-22 9,-22" fill="#cbd5e1" />
            {/* windows */}
            <circle cx="0" cy="-2" r="4" fill="#0f172a" />

            {/* parachute for landing */}
            {landingProgress > 0 && (
              <g transform={`translate(0, ${-40 + landingProgress * 10})`}>
                <path d="M -30 -18 Q 0 -50 30 -18 Z" fill="#ef4444" opacity={0.95} />
                <line x1="-14" y1="-10" x2="-4" y2="-2" stroke="#ffffff" strokeWidth="1" />
                <line x1="14" y1="-10" x2="4" y2="-2" stroke="#ffffff" strokeWidth="1" />
              </g>
            )}

            {/* engine flame while launching and not landed yet */}
            {launching && explosionProgress < 0.2 && (
              <g>
                <ellipse cx="0" cy="28" rx={6 + Math.sin(progress * 10) * 2} ry={10 + Math.cos(progress * 7) * 3} fill="orange" opacity="0.9" />
                <ellipse cx="0" cy="34" rx={4 + Math.sin(progress * 8) * 2} ry={6 + Math.cos(progress * 9) * 2} fill="#ffb703" opacity="0.7" />
              </g>
            )}
          </g>
        )}

        {/* If mission succeeded and landed fully, show little dust puff on ground */}
        {outcome === "success" && landingProgress >= 1 && (
          <g transform="translate(0, 24)">
            <ellipse rx="18" ry="6" fill="#ffffff" opacity="0.08" />
            <ellipse rx="8" ry="2" fill="#ffffff" opacity="0.12" />
          </g>
        )}
      </g>

      {/* Explosion visual when failure */}
      {outcome === "failure" && explosionProgress > 0 && (
        <g transform={`translate(100, ${ascentY}) scale(${explosionScale})`} opacity={explosionOpacity}>
          <circle r="6" fill="#ffb703" />
          <circle r="14" fill="#fb7185" opacity="0.9" />
          <circle r="26" fill="#f97316" opacity="0.6" />
          <g>
            {[...Array(8)].map((_, i) => (
              <rect key={i} x={-2} y={-40 - i * 4} width={4} height={12} rx={2} transform={`rotate(${i * 45})`} fill="#ffd580" opacity={0.8 - i * 0.08} />
            ))}
          </g>
        </g>
      )}

      {/* HUD text */}
      <text x="8" y="18" fontSize="10" fill="#93c5fd">Δv simulator</text>
      <text x="8" y="30" fontSize="10" fill="#94a3b8">{outcome === "success" ? "Success path" : "Failure path"}</text>
    </svg>
  );
}

