import React, { useEffect, useState } from 'react';

const IMAGES = [
  '01-exterior.png',
  '02-approach-entrance.png',
  '03-main-lobby.png',
  '04-reception-seating.png',
  '05-ground-floor-corridor.png',
  '06-office-server-room.png',
  '07-staircase.png',
  '08-first-floor-corridor.png',
];

const LABELS = [
  'Exterior',
  'Approaching entrance',
  'Main lobby',
  'Reception and seating',
  'Ground-floor corridor',
  'Office and server room',
  'Staircase',
  'First-floor corridor',
];

const ImageWalkthrough: React.FC = () => {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Record<number, boolean>>({});

  const clamp = (n: number) => Math.max(0, Math.min(IMAGES.length - 1, n));

  const prev = () => setIndex((i) => clamp(i - 1));
  const next = () => setIndex((i) => clamp(i + 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        prev();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const src = `/building-references/${IMAGES[index]}`;

  return (
    <div className="flex flex-col w-full h-full min-h-[400px] bg-gray-100 text-gray-900">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-200 text-xs font-mono">
        <span className="uppercase tracking-wider text-gray-800">Architectural Walkthrough</span>
        <span>{index + 1} / {IMAGES.length}</span>
        <span className="opacity-70">{LABELS[index]}</span>
      </div>
      <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-gray-200">
        {failed[index] ? (
          <div className="text-center text-red-700 p-6">
            <div className="font-bold mb-2">Image failed to load</div>
            <div className="text-xs opacity-70">{IMAGES[index]}</div>
          </div>
        ) : (
          <img
            src={src}
            alt={LABELS[index]}
            onLoad={() => console.log('loaded', IMAGES[index])}
            onError={() => setFailed((f) => ({ ...f, [index]: true }))}
            className="max-w-full max-h-full object-contain select-none"
            draggable={false}
          />
        )}
      </div>
      <div className="flex items-center justify-center gap-4 px-4 py-3 bg-black/40">
        <button
          onClick={prev}
          disabled={index === 0}
          className="px-4 py-2 rounded bg-slate-700 disabled:opacity-40 hover:bg-slate-600 transition"
        >
          Previous
        </button>
        <button
          onClick={next}
          disabled={index === IMAGES.length - 1}
          className="px-4 py-2 rounded bg-slate-700 disabled:opacity-40 hover:bg-slate-600 transition"
        >
          Next
        </button>
      </div>
    </div>
  );
};

export default ImageWalkthrough;