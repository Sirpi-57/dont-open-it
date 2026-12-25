import { solve } from './map.js';
onmessage = e => { try { postMessage(solve(e.data.things, e.data.keys, e.data.was, e.data.rounds)); } catch { postMessage(null); } };
