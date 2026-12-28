// Browsers slow the timers of a background tab to once a minute, but not those of a worker, so the sound comes on time.
setInterval(() => postMessage(null), 250);
