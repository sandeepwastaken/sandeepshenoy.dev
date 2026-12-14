"""Local static preview, with fresh HTML even after rapid edits."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(ROOT) or any(
            part.startswith(".") or part in {"private", "keys", "archive"}
            for part in path.relative_to(ROOT).parts
        ) or path.suffix.lower() == ".php":
            return self.send_error(404)
        self.mutable = path.is_dir() or path.suffix.lower() in {
            ".htm", ".html", ".js", ".mjs", ".css", ".json", ".webmanifest"
        }
        if self.mutable:
            # Modification dates are rounded to seconds by the HTTP server.
            del self.headers["If-Modified-Since"]
            del self.headers["If-None-Match"]
        return super().send_head()

    def end_headers(self):
        if getattr(self, "mutable", False):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(403)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8791), Preview).serve_forever()
