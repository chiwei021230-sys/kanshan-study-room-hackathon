"use strict";
const icons={
camera:'<rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',
upload:'<path d="M12 15V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
scan:'<path d="M4 9V6a2 2 0 0 1 2-2h3m6 0h3a2 2 0 0 1 2 2v3m0 6v3a2 2 0 0 1-2 2h-3m-6 0H6a2 2 0 0 1-2-2v-3m3-3h10"/>',
film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16m10-16v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',
playFill:'<path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none"/>',play:'<path d="m7 4 13 8-13 8z"/>',pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>',
pulse:'<path d="M2 12h4l3-7 5 14 3-7h5"/>',wave:'<path d="M3 14v-3m4 6V8m5 12V4m5 12V8m4 6v-3"/>',
person:'<circle cx="12" cy="5" r="2"/><path d="m5 12 7-3 7 3m-7-3v7m0 0-4 5m4-5 4 5"/>',
hand:'<path d="M7 13V7.5a1.5 1.5 0 0 1 3 0V12 5.5a1.5 1.5 0 0 1 3 0v6.2-5.1a1.5 1.5 0 0 1 3 0v6-3.4a1.5 1.5 0 0 1 3 0v6.2c0 3.3-2.7 5.6-6 5.6h-1c-2 0-3.6-.8-4.9-2.5l-3.5-5a1.5 1.5 0 0 1 2.3-1.9z"/>',
chair:'<path d="M6 15V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6H6m0 3h12a2 2 0 0 1 2 2v1H5m2 0v4m11-4v4"/>',
target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
cup:'<path d="M4 8h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zm12 1h2a3 3 0 0 1 0 6h-2M3 22h16M7 3v2m4-2v2"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',list:'<path d="M8 6h12M8 12h12M8 18h9"/><circle cx="4" cy="6" r=".5"/><circle cx="4" cy="12" r=".5"/><circle cx="4" cy="18" r=".5"/>',
sliders:'<path d="M4 5h10m4 0h2M4 12h3m4 0h9M4 19h9m4 0h3"/><circle cx="16" cy="5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="19" r="2"/>',
monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>',
book:'<path d="M3 5c3-1 6-.8 9 1.5C15 4.2 18 4 21 5v14c-3-1-6-.8-9 1.5C9 18.2 6 18 3 19zM12 7v13"/>',
shield:'<path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 4.5 1.7c-1 .9-2 1.3-2 2.8m0 3h.01"/>',down:'<path d="m6 9 6 6 6-6"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',arrow:'<path d="M7 17 17 7m-8 0h8v8"/>'};
function icon(name){return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+(icons[name]||"")+'</svg>';}
document.querySelectorAll("[data-icon]").forEach(el=>el.outerHTML=icon(el.dataset.icon));
