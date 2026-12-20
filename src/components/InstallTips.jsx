// How to put Cue on a device as an app — one line per kind of device.
//
// Shown to two different readers: in Get Cue, to the person holding Cue, who is
// talking someone else through it; on a shared set's landing screen, to the
// recipient themselves. So it names the device rather than saying "your", and
// stays generic about Apple's menus, which move between iOS versions. The video
// under them shows each device, step by step.
import { PlayCircle } from 'lucide-react';
import { INSTALL_VIDEO } from '../utils/videoLink.js';

const TIPS = [
  ['iPhone or iPad', 'open the link in Safari and tap Share (on a newer iPhone, it’s under the small lines beside the address), then Add to Home Screen. Not in the list? Tap View More.'],
  ['Mac', 'in Safari, click Share, then Add to Dock (or File → Add to Dock); in Chrome, the Install button at the right of the address bar.'],
  ['Android', 'in Chrome, open the ⋮ menu and choose Add to Home screen or Install app.'],
  ['Windows', 'in Chrome or Edge, the Install button at the right of the address bar, or Install Cue in the browser’s menu.'],
];

export default function InstallTips({ dark }) {
  const label = dark ? 'text-gray-200' : 'text-gray-800';
  const body  = dark ? 'text-gray-400' : 'text-gray-500';
  return (
    <>
    <ul className="flex flex-col gap-1.5">
      {TIPS.map(([device, how]) => (
        <li key={device} className={`text-xs leading-snug ${body}`}>
          <span className={`font-medium ${label}`}>{device}:</span> {how}
        </li>
      ))}
    </ul>
    <a
      href={INSTALL_VIDEO}
      target="_blank"
      rel="noopener noreferrer"
      className={`self-start inline-flex items-center gap-1.5 text-xs font-medium ${dark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-500'}`}
    >
      <PlayCircle size={14} className="shrink-0" /> Watch how, device by device (5 min)
    </a>
    </>
  );
}
