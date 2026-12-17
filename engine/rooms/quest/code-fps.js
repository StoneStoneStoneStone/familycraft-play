// Measure frame cadence even when the board can reuse its last render.
export function createCodeFps(){
  const query = new URLSearchParams(location.search);
  if (!query.has('debug') || !query.has('fps')) return null;
  const readout = document.createElement('output');
  readout.className = 'cdFps';
  document.body.append(readout);
  const stats = window.__codeFps = {avg:0,min:0};
  const times = new Float64Array(2048), intervals = new Float64Array(times.length);
  let cursor = 0, count = 0, previous = 0, lastReport = -Infinity;
  return {
    sample(){
      if (document.hidden){ previous = 0; return; }
      const now = performance.now();
      if (previous && now > previous){
        times[cursor] = now;
        intervals[cursor] = now-previous;
        cursor = (cursor+1)%times.length;
        count = Math.min(count+1,times.length);
      }
      previous = now;
      if (now-lastReport < 250) return;
      lastReport = now;
      let frames = 0, total = 0, longest = 0;
      for (let j = 1; j <= count; j++){
        const i = (cursor-j+times.length)%times.length;
        if (times[i] < now-5000) break;
        const interval = intervals[i];
        total += interval;
        longest = Math.max(longest,interval);
        frames++;
      }
      stats.avg = frames ? 1000*frames/total : 0;
      stats.min = frames ? 1000/longest : 0;
      readout.textContent = `FPS ${stats.avg.toFixed(1)} · min ${stats.min.toFixed(1)}`;
    },
    destroy(){
      readout.remove();
      delete window.__codeFps;
    }
  };
}
