import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { bandsOn } from '../utils/pdfStops.js';
import { cleanStops, addStop, removeStop, moveStop, snapStop } from '../utils/pageStops.js';

// Setting a page's stops (pageStops.js), over that page in the editor: tap the
// music to put one above it, drag its number to move it, ✕ to take it away.
// `onChange` is given a function from the song's stops to the new ones.
export default function PdfStopLines({ page, stops, onChange }) {
  const boxRef = useRef(null);
  const [drag, setDrag] = useState(null);       // { i, at } while a finger is on one
  const list = cleanStops(stops)[page] || [];
  const placeOf = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return Math.min(0.999, Math.max(0.001, (e.clientY - r.top) / r.height));
  };
  const add = (e) => {
    const at = snapStop(bandsOn(boxRef.current.parentElement.querySelector('canvas[data-page]')), placeOf(e));
    onChange(s => addStop(s, page, at));
  };
  const drop = () => {
    if (drag?.moved) onChange(s => moveStop(s, page, drag.i, drag.at));
    setDrag(null);
  };
  return (
    <div ref={boxRef} className="absolute inset-0 z-20 cursor-pointer" onClick={add}>
      {list.map((f, i) => (
        <div key={i} className="absolute inset-x-0 h-0 border-t-2 border-dashed border-indigo-500" style={{ top: `${(drag?.i === i ? drag.at : f) * 100}%` }}>
          <div className="absolute left-0 -top-[1.125rem] flex items-center rounded-full bg-indigo-600 text-white text-xs font-medium shadow select-none" onClick={e => e.stopPropagation()}>
            <span
              title="Drag to move this stop"
              className="flex items-center justify-center h-9 min-w-9 pl-1 cursor-ns-resize tabular-nums"
              style={{ touchAction: 'none' }}
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ i, at: f, from: e.clientY }); }}
              onPointerMove={e => { if (drag && (drag.moved || Math.abs(e.clientY - drag.from) > 3)) setDrag({ ...drag, at: placeOf(e), moved: true }); }}
              onPointerUp={drop}
              onPointerCancel={() => setDrag(null)}
            >{i + 1}</span>
            <button type="button" aria-label={`Remove stop ${i + 1} on page ${page}`} title="Remove this stop" className="flex items-center justify-center h-9 w-9 rounded-full hover:bg-indigo-700" onClick={() => onChange(s => removeStop(s, page, i))}>
              <X size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
