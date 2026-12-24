import { handle } from './spot.js';
onmessage = e => postMessage(handle(e.data));
