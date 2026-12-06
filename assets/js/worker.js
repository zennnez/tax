/* Web Worker: runs one shard of the fuzzy matching. Author: Sudeep Kumar · github.com/zennnez/tax */
importScripts('data.js', 'core.js');

self.onmessage = function (e) {
  const m = e.data;
  try {
    const { P1, P2, jobs, opts, shard, shards } = m;
    let pending = 0;
    const results = jobs.map((job) =>
      TaxCore.matchJob(P1, P2, job, opts, shard, shards, () => {
        if (++pending >= 10) { self.postMessage({ type: 'progress', n: pending }); pending = 0; }
      })
    );
    if (pending) self.postMessage({ type: 'progress', n: pending });
    self.postMessage({ type: 'done', results });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
