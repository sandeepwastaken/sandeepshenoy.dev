// One FFmpeg, one job at a time. Inputs are mounted, not copied, so a large
// video never has to fit in memory twice.
let core,
  lines = [];
addEventListener("message", async ({ data }) => {
  try {
    if (data.script) {
      importScripts(data.script);
      core = await createFFmpegCore({
        instantiateWasm(imports, ready) {
          WebAssembly.instantiate(data.module, imports).then(ready);
          return {};
        },
        mainScriptUrlOrBlob: data.script + "#" + btoa(JSON.stringify({ wasmURL: "", workerURL: "" })),
      });
      core.setLogger(({ message }) => {
        lines.push(message);
        if (lines.length > 400) lines.splice(0, 200);
        const at = message.match(/time=(\d+):(\d+):([\d.]+)/);
        if (at) postMessage({ time: at[1] * 3600 + at[2] * 60 + +at[3], frame: +(message.match(/frame=\s*(\d+)/)?.[1] || 0) });
      });
      return postMessage({ ready: true });
    }
    const { FS } = core;
    lines = [];
    const mounts = [];
    data.files.forEach((file, i) => {
      if (file.bytes) return FS.writeFile(file.name, file.bytes);
      const spot = "/in" + i;
      try {
        FS.mkdir(spot);
      } catch {}
      FS.mount(core.WORKERFS || FS.filesystems.WORKERFS, { blobs: [{ name: file.name, data: file.blob }] }, spot);
      mounts.push(spot);
    });
    const before = new Set(FS.readdir("/"));
    let code = 0;
    core.setTimeout(-1);
    for (const args of data.runs) {
      core.exec("-hide_banner", "-y", ...args);
      code = core.ret;
      core.reset();
      if (code) break;
    }
    const out = [];
    for (const name of FS.readdir("/")) {
      if (before.has(name) && !data.keep?.includes(name)) continue;
      if (FS.isDir(FS.stat("/" + name).mode)) continue;
      if (data.want.some((w) => (w.includes("%") ? name.startsWith(w.split("%")[0]) : name === w))) out.push({ name, data: FS.readFile("/" + name) });
      FS.unlink("/" + name);
    }
    for (const spot of mounts) FS.unmount(spot);
    for (const file of data.files) if (file.bytes) try { FS.unlink("/" + file.name); } catch {}
    out.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    postMessage({ done: true, code, out, log: lines }, out.map((o) => o.data.buffer));
  } catch (e) {
    postMessage({ done: true, code: -1, out: [], log: [...lines, String(e?.message || e)], broken: true });
  }
});
