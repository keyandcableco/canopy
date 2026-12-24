#!/usr/bin/python3
"""Canopy: a small web server for this laptop only, the window it plays in, and the bit that makes the radio exact.

  /usr/bin/python3 serve.py [--open] [--intel]      then http://localhost:8794/

--open starts Chrome full screen on the NVIDIA card (through optirun, when it is there); --intel starts it on the Intel graphics instead. Closing the window stops the
server. From ~/sky-sticks/serve.py.

Linux gives every USB joystick a dead zone in the middle (12% each way on the Jumper T16 and the DJI) and the wrong full travel (the T16 gets there early, the DJI only
to 69%). fix_radios() takes that off, for radios only, whenever one is plugged in. It needs no root and ends when the radio is unplugged.
See ~/sky-sticks/docs/research/t16-joystick.md.
"""
import fcntl, functools, glob, http.server, json, os, re, shutil, signal, struct, subprocess, sys, threading, time

PORT = 8794
PROFILE = os.path.expanduser("~/.local/share/canopy/chrome")
HERE = os.path.dirname(os.path.abspath(__file__))
# the id, and how far its sticks really go from the middle when that is less than the range it claims (DJI: 660 of 1024)
RADIOS = {("1209", "4f54"): 0, ("0483", "5710"): 0, ("0483", "572b"): 0, ("2ca3", "1020"): 660, ("2ca3", "1021"): 660}
state = {}


def rd(p):
    with open(p) as f:
        return f.read().strip().lower()


def fix(js):
    d = f"/sys/class/input/{js}/device"
    ids = (rd(d + "/id/vendor"), rd(d + "/id/product"))
    if ids not in RADIOS:
        return None
    ev = os.path.basename(glob.glob(d + "/event*")[0])
    jf = os.open(f"/dev/input/{js}", os.O_RDONLY | os.O_NONBLOCK)
    ef = None
    try:
        ef = os.open(f"/dev/input/{ev}", os.O_RDWR | os.O_NONBLOCK)
        b = bytearray(1); fcntl.ioctl(jf, 0x80016A11, b); n = b[0]
        m = bytearray(64); fcntl.ioctl(jf, 0x80406A32, m)
        out = b""
        for a in m[:n]:
            i = bytearray(24); fcntl.ioctl(ef, 0x80184540 + a, i)
            val, lo, hi, _fuzz, _flat, res = struct.unpack("<6i", i)
            if hi - lo < 2:
                raise OSError(f"axis {a} has no range")
            fcntl.ioctl(ef, 0x401845C0 + a, struct.pack("<6i", val, lo, hi, 0, 0, res))
            c = (lo + hi + 1) // 2; far = RADIOS[ids]
            if far:
                lo, hi = c - far, c + far
            out += struct.pack("<8ihH", c, c, (1 << 29) // (c - lo), (1 << 29) // (hi - c), 0, 0, 0, 0, 0, 1)
        fcntl.ioctl(jf, 0x40246A21, out)
        return {"name": rd(d + "/name"), "id": ":".join(ids), "axes": n, "exact": True}
    finally:
        os.close(jf)
        if ef is not None:
            os.close(ef)


def fix_radios():
    seen = {}
    for p in glob.glob("/dev/input/js*"):
        js = os.path.basename(p)
        try:
            key = (js, os.stat(p).st_ctime)
            if key in state:
                seen[key] = state[key]; continue
            r = fix(js)
            seen[key] = r
            if r:
                print("radio ready:", r, flush=True)
        except (OSError, IndexError) as e:
            print("could not set up", js, e, flush=True)
            seen[(js, 0)] = {"name": js, "exact": False, "error": str(e)}
    state.clear(); state.update(seen)
    return [r for r in seen.values() if r]


def watch():
    while True:
        try:
            fix_radios()
        except Exception as e:                       # never take the game down over this
            print("radio watch:", e, flush=True)
        time.sleep(1.5)


class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"                    # one connection for all the small files
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                      ".webp": "image/webp", ".bin": "application/octet-stream", ".svg": "image/svg+xml"}

    def do_GET(self):
        if self.path == "/api/radio":
            b = json.dumps([r for r in list(state.values()) if r]).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b); return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *a):
        if a and str(a[1] if len(a) > 1 else "").startswith(("4", "5")):
            sys.stderr.write("%s\n" % (fmt % a))


def card():
    """What to put before a command to run it, window and all, on the NVIDIA card; [] when there is none. Builds tools/card-window.c (which says why) the first time."""
    src = os.path.join(HERE, "tools", "card-window.c")
    lib = os.path.expanduser("~/.local/share/canopy/lib")
    so = os.path.join(lib, "libGL.so.1")
    if not shutil.which("optirun"):
        return []
    try:
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
            os.makedirs(lib, exist_ok=True)
            subprocess.run(["gcc", "-shared", "-fPIC", "-O2", "-o", so + ".new", src, "-Wl,-soname,libGL.so.1", "-l:libX11.so.6"], check=True)
            os.replace(so + ".new", so)
    except (OSError, subprocess.CalledProcessError) as e:
        print("no NVIDIA window, so on the Intel graphics:", e, flush=True)
        return []
    # optirun sets the library path for its bridge; ours has to come before that, so it is added inside
    return ["optirun", "sh", "-c", 'LD_LIBRARY_PATH="$0:$LD_LIBRARY_PATH" exec "$@"', lib]


def screen():
    """Where the fastest screen starts, as "x,y": a 4K TV on this laptop runs at 30 Hz, its own panel at 60. The main screen wins a tie; None when it can't tell."""
    try:
        out = subprocess.run(["xrandr", "--query"], capture_output=True, text=True, timeout=5, check=True).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    best, at, main_ = (0, 0), None, 0
    for line in out.splitlines():
        m = re.match(r"\S+ connected( primary)? \d+x\d+\+(\d+)\+(\d+)", line)
        if re.match(r"\S", line):
            at, main_ = (f"{m[2]},{m[3]}", 1 if m[1] else 0) if m else (None, 0)
        hz = re.search(r"([\d.]+)\*", line)
        if at and hz and (round(float(hz[1])), main_) > best[:2]:
            best = (round(float(hz[1])), main_, at)
    return best[2] if len(best) > 2 else None


def browser(url, intel=False):
    """The command for the game's own window. Its own Chrome profile: full screen and sound from the start (a radio's stick doesn't count as the click a page needs before
    it may make a sound), no extensions slowing it down, and the settings kept apart from everyday browsing."""
    os.makedirs(PROFILE, exist_ok=True)
    cmd = ["google-chrome", f"--user-data-dir={PROFILE}", "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", f"--app={url}", "--start-fullscreen"]
    at = screen()
    if at:
        cmd.append(f"--window-position={at}")
    nvidia = [] if intel else card()                 # the GTX sits behind the Intel chip: optirun starts a program on it
    if nvidia:
        cmd = nvidia + [cmd[0], "--use-angle=gl", "--ignore-gpu-blocklist"] + cmd[1:]
    return cmd


def playing():
    """Is a Chrome with the game's profile open? It keeps a link "SingletonLock" -> "host-pid" while it runs."""
    try:
        pid = int(os.readlink(os.path.join(PROFILE, "SingletonLock")).rsplit("-", 1)[1])
        os.kill(pid, 0)
        return True
    except (OSError, ValueError, IndexError):
        return False


def main(port=PORT, show=False, intel=False):
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    http.server.ThreadingHTTPServer.daemon_threads = True
    url = f"http://localhost:{port}/"
    try:
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=HERE))
    except OSError:
        srv = None                                   # already running: just open the page
    win = None

    def start(intel):
        nonlocal win
        cmd = browser(url, intel)
        win = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        return cmd[0] == "optirun"

    def tend():                                      # until the game's window is shut; then stop serving too
        t0 = time.time()
        if start(intel) and win.wait() and time.time() - t0 < 15 and not playing():
            print(f"the NVIDIA card would not start (optirun: {win.returncode}), so on the Intel graphics", flush=True)
            start(True)
        win.wait()
        while playing():                             # Chrome only passed the page to a window that was already open: wait for that one
            time.sleep(1)
        if srv:
            srv.shutdown()

    if not srv:
        if show:
            start(intel)
        return
    signal.signal(signal.SIGTERM, lambda *_: sys.exit())
    threading.Thread(target=watch, daemon=True).start()
    if show:
        threading.Thread(target=tend, daemon=True).start()
    print("Canopy on", url, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:                                         # stopped from outside: take the window along
        if win and win.poll() is None:
            os.killpg(win.pid, signal.SIGTERM)


if __name__ == "__main__":
    if "--card" in sys.argv:                         # for tools/shoot.mjs --window
        print(json.dumps(card())); sys.exit()
    main(show="--open" in sys.argv, intel="--intel" in sys.argv)
