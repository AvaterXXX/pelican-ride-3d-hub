"""本地预览。目录没有 index.html 时返回 404，不列出文件。"""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(404, "Directory listing is disabled")
        return None


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8773), Handler).serve_forever()
