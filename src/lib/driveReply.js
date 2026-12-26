// First thing imported in main.jsx, for what it does on the way in: take
// Google's reply off the address before Supabase can read it (drive.js, takeReply).
import { takeReply } from './drive.js';

try { takeReply(); } catch (err) { console.warn('[drive] reply not read', err); }
