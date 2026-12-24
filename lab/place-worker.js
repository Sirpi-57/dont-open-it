import * as Place from './place.js';
onmessage = ({ data: m }) => { postMessage(Place.handle(m)); };
