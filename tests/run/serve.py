import http.server,sys
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(s): s.send_header('Cache-Control','public, max-age=0, must-revalidate'); super().end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
