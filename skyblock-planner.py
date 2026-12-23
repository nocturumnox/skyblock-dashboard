#!/usr/bin/env python3
"""skyblock-planner – desktop window for the SkyBlock progression planner (built like mbf: GTK3 + WebKit2GTK).

The planner logic and the screens live in this folder (src/ = local Node server, public/ = UI).
This window starts that server in the background, shows the UI in a WebKit2 view and stops
the server again when the window closes. A server that is already running is reused.

  skyblock-planner                    open the window (a second call brings the open window to the front)
  skyblock-planner --demo             open with the sample profile
  skyblock-planner --merkzettel       open it at the Merkzettel (the Preis-Wächter's notifications do this)
  skyblock-planner --snapshot F.png   render once without showing a window, save a PNG and quit (test)

Needs: python-gobject, gtk3, webkit2gtk-4.1 and Node.js 20+.
"""
import warnings; warnings.filterwarnings("ignore")
import json, os, shutil, signal, subprocess, sys, urllib.request
import gi
gi.require_version("Gtk", "3.0"); gi.require_version("Gdk", "3.0")
from gi.repository import Gtk, Gdk, GLib, Gio
try:
    gi.require_version("WebKit2", "4.1")
except ValueError:
    gi.require_version("WebKit2", "4.0")
from gi.repository import WebKit2

APP_DIR = os.path.dirname(os.path.realpath(__file__))
ICON = os.path.join(APP_DIR, "public", "icon.png")
XDG_CONFIG = os.environ.get("XDG_CONFIG_HOME", os.path.expanduser("~/.config"))
XDG_DATA = os.environ.get("XDG_DATA_HOME", os.path.expanduser("~/.local/share"))
XDG_CACHE = os.environ.get("XDG_CACHE_HOME", os.path.expanduser("~/.cache"))
CONFIG_FILE = os.path.join(os.environ.get("SBD_CONFIG_DIR", os.path.join(XDG_CONFIG, "skyblock-dashboard")), "config.json")
WEB_DATA = os.path.join(XDG_DATA, "skyblock-dashboard", "webview")    # keeps the shopping list (localStorage)
WEB_CACHE = os.path.join(XDG_CACHE, "skyblock-dashboard", "webview")
SERVER_LOG = os.path.join(XDG_CACHE, "skyblock-dashboard", "server.log")
DEMO = "--demo" in sys.argv
ZETTEL = "--merkzettel" in sys.argv
SNAPSHOT = sys.argv[sys.argv.index("--snapshot") + 1] if "--snapshot" in sys.argv else None
BG = "#0E1116"

CSS = f"""
window, .sbp-bg {{ background: {BG}; }}
.sbp-title {{ color: #E8ECF2; font-family: "Space Grotesk", "Inter", sans-serif; font-size: 20px; font-weight: 600; }}
.sbp-muted {{ color: #8A93A3; font-family: "Inter", sans-serif; }}
.sbp-error {{ color: #ff8a8a; font-family: "Inter", sans-serif; }}
"""


def port():
    if os.environ.get("SBD_PORT"):
        return int(os.environ["SBD_PORT"])
    try:
        with open(CONFIG_FILE) as f:
            return int(json.load(f).get("port") or 7420)
    except (OSError, ValueError, TypeError, AttributeError):
        return 7420


def german():
    """Same rule as src/config.js: the saved language, else the system's."""
    try:
        with open(CONFIG_FILE) as f:
            lang = json.load(f).get("lang")
    except (OSError, ValueError, AttributeError):
        lang = None
    if lang in ("de", "en"):
        return lang == "de"
    return (os.environ.get("LC_ALL") or os.environ.get("LC_MESSAGES") or os.environ.get("LANG") or "").lower().startswith("de")


def T(de, en):
    return de if german() else en


def find_node():
    """node from PATH, or the usual places a launcher started from rofi does not have in PATH."""
    n = shutil.which("node")
    if n:
        return n
    home = os.path.expanduser("~")
    cands = [os.path.join(home, p) for p in (".local/bin/node", ".volta/bin/node", ".asdf/shims/node",
                                             ".local/share/fnm/aliases/default/bin/node", ".local/share/mise/shims/node")]
    nvm = os.path.join(home, ".nvm", "versions", "node")
    if os.path.isdir(nvm):
        cands += [os.path.join(nvm, v, "bin", "node") for v in sorted(os.listdir(nvm), reverse=True)]
    cands += ["/usr/local/bin/node", "/usr/bin/node"]
    return next((c for c in cands if os.access(c, os.X_OK)), None)


def server_up(url):
    try:
        with urllib.request.urlopen(url + "/api/status", timeout=1) as r:
            return r.status == 200
    except Exception:
        return False


class PlannerWindow(Gtk.ApplicationWindow):
    def __init__(self, app):
        super().__init__(application=app, title="SkyBlock Planner")
        self.set_default_size(1500, 920)
        self.set_size_request(900, 600)
        self.set_wmclass("skyblock-planner", "skyblock-planner")
        if os.path.exists(ICON):
            self.set_icon_from_file(ICON)
        self.url = f"http://127.0.0.1:{port()}"
        self.server = None          # Popen when this window started the server
        self.tries = 0

        self.stack = Gtk.Stack(transition_type=Gtk.StackTransitionType.CROSSFADE, transition_duration=150)
        self.stack.get_style_context().add_class("sbp-bg")
        self.add(self.stack)

        # loading page (shown while the server starts)
        lp = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12, halign=Gtk.Align.CENTER, valign=Gtk.Align.CENTER)
        t = Gtk.Label(label="SkyBlock Planner"); t.get_style_context().add_class("sbp-title")
        self.spinner = Gtk.Spinner(); self.spinner.start()
        self.status = Gtk.Label(label=T("Startet …", "Starting…")); self.status.get_style_context().add_class("sbp-muted")
        self.status.set_line_wrap(True); self.status.set_justify(Gtk.Justification.CENTER); self.status.set_selectable(True)
        for w in (t, self.spinner, self.status):
            lp.pack_start(w, False, False, 0)
        self.stack.add_named(lp, "loading")

        # web view
        os.makedirs(WEB_DATA, exist_ok=True); os.makedirs(WEB_CACHE, exist_ok=True)
        dm = WebKit2.WebsiteDataManager(base_data_directory=WEB_DATA, base_cache_directory=WEB_CACHE)
        ctx = WebKit2.WebContext.new_with_website_data_manager(dm)
        self.web = WebKit2.WebView.new_with_context(ctx)
        s = self.web.get_settings()
        s.set_enable_developer_extras(True)
        s.set_enable_write_console_messages_to_stdout(True)
        bg = Gdk.RGBA(); bg.parse(BG); self.web.set_background_color(bg)
        self.web.connect("decide-policy", self.on_policy)
        self.web.connect("create", self.on_create)
        self.web.connect("load-changed", self.on_load)
        self.web.connect("load-failed", self.on_load_failed)
        self.stack.add_named(self.web, "web")

        self.connect("key-press-event", self.on_key)
        self.connect("destroy", lambda *_: self.stop_server())
        GLib.idle_add(self.start)

    # ---- server
    def start(self):
        if server_up(self.url):
            self.open_ui()
            return False
        node = find_node()
        if not node:
            self.fail(T("Node.js wurde nicht gefunden. Installiere Node.js 20 oder neuer (pacman -S nodejs) und öffne die App noch einmal.",
                        "Node.js was not found. Install Node.js 20 or newer (pacman -S nodejs) and open the app again."))
            return False
        os.makedirs(os.path.dirname(SERVER_LOG), exist_ok=True)
        log = open(SERVER_LOG, "ab")
        self.status.set_text(T("Der Planner startet … (beim ersten Mal werden Item-Daten geladen, etwa 30 s)",
                               "Starting the planner… (the first start downloads item data, about 30 s)"))
        self.server = subprocess.Popen([node, os.path.join(APP_DIR, "src", "server.js")], cwd=APP_DIR,
                                       stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                       start_new_session=True)
        GLib.timeout_add(250, self.wait_server)
        return False

    def wait_server(self):
        if server_up(self.url):
            self.open_ui()
            return False
        if self.server and self.server.poll() is not None:
            self.fail(T("Der Planner-Server wurde beendet", "The planner server stopped") + f" (exit {self.server.returncode}). Details: {SERVER_LOG}")
            return False
        self.tries += 1
        if self.tries > 480:      # 2 min
            self.fail(T(f"Der Planner-Server antwortet nicht auf {self.url}.", f"The planner server did not answer on {self.url}.") + f" Details: {SERVER_LOG}")
            return False
        return True

    def stop_server(self):
        if self.server and self.server.poll() is None:
            try:
                os.killpg(self.server.pid, signal.SIGTERM)
                self.server.wait(timeout=3)
            except Exception:
                try: os.killpg(self.server.pid, signal.SIGKILL)
                except Exception: pass
        self.server = None

    def fail(self, msg):
        self.spinner.stop(); self.spinner.hide()
        self.status.set_text(msg)
        self.status.get_style_context().add_class("sbp-error")

    def open_ui(self):
        self.web.load_uri(self.url + ("/?player=demo" if DEMO else "/") + ("#zettel" if ZETTEL else ""))

    # ---- web view
    def on_load(self, web, ev):
        if ev == WebKit2.LoadEvent.FINISHED:
            self.stack.set_visible_child_name("web")
            self.web.grab_focus()
            app = self.get_application()
            if app and app.on_loaded:
                app.on_loaded()

    def on_load_failed(self, web, ev, uri, err):
        if uri.startswith(self.url) and not err.matches(WebKit2.NetworkError.quark(), WebKit2.NetworkError.CANCELLED):
            self.fail(T("Konnte nicht geladen werden", "Could not load") + f" {uri}: {err.message}")
            self.stack.set_visible_child_name("loading")
        return False

    def is_local(self, uri):
        return uri.startswith(self.url) or uri.startswith("about:")

    def external(self, uri):
        try:
            Gio.AppInfo.launch_default_for_uri(uri, None)
        except GLib.Error:
            subprocess.Popen(["xdg-open", uri], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def on_policy(self, web, decision, kind):
        """Wiki and developer.hypixel.net links open in the normal browser, the planner stays in this window."""
        if kind in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            uri = decision.get_navigation_action().get_request().get_uri()
            if not self.is_local(uri):
                self.external(uri); decision.ignore(); return True
            if kind == WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION:
                decision.ignore(); self.web.load_uri(uri); return True
        return False

    def on_create(self, web, action):
        uri = action.get_request().get_uri()
        if uri and not self.is_local(uri):
            self.external(uri)
        return None

    def on_key(self, _w, ev):
        ctrl = ev.state & Gdk.ModifierType.CONTROL_MASK
        k = ev.keyval
        if ctrl and k in (Gdk.KEY_q, Gdk.KEY_w):
            self.close(); return True
        if (ctrl and k == Gdk.KEY_r) or k == Gdk.KEY_F5:
            self.web.reload() if self.web.get_uri() else self.open_ui(); return True
        if ctrl and k in (Gdk.KEY_plus, Gdk.KEY_equal, Gdk.KEY_KP_Add):
            self.web.set_zoom_level(min(2.0, self.web.get_zoom_level() + 0.1)); return True
        if ctrl and k in (Gdk.KEY_minus, Gdk.KEY_KP_Subtract):
            self.web.set_zoom_level(max(0.5, self.web.get_zoom_level() - 0.1)); return True
        if ctrl and k == Gdk.KEY_0:
            self.web.set_zoom_level(1.0); return True
        if k == Gdk.KEY_F12:
            self.web.get_inspector().show(); return True
        return False


class App(Gtk.Application):
    def __init__(self):
        super().__init__(application_id="de.noxx.skyblock_planner" + (".snapshot" if SNAPSHOT else ""),
                         flags=Gio.ApplicationFlags.HANDLES_COMMAND_LINE)
        self.win = None
        self.on_loaded = None

    def do_command_line(self, cl):
        if self.win is None:
            p = Gtk.CssProvider(); p.load_from_data(CSS.encode())
            Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), p,
                                                     Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION + 1)
            self.win = PlannerWindow(self)
            def bye(*_a):
                self.win.stop_server(); self.quit(); return False
            for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
                GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, sig, bye)
            if SNAPSHOT:
                self.snapshot()
                return 0
            self.win.show_all()
        elif "--demo" in cl.get_arguments():
            self.win.web.load_uri(self.win.url + "/?player=demo")
        elif "--merkzettel" in cl.get_arguments() and self.win.web.get_uri():
            self.win.web.load_uri(self.win.web.get_uri().split("#")[0] + "#zettel")
        self.win.present()
        return 0

    def snapshot(self):
        """Render the UI off screen, save a PNG, quit (for tests)."""
        w, h = int(os.environ.get("SNAP_W", 1440)), int(os.environ.get("SNAP_H", 900))
        win = self.win
        win.move(-10000, -10000); win.resize(w, h); win.show_all()
        import cairo  # noqa: F401  (python-cairo: lets PyGObject hand back the snapshot surface)
        def save(web, res):
            try:
                web.get_snapshot_finish(res).write_to_png(SNAPSHOT)
                print("snapshot", SNAPSHOT)
            except Exception as e:
                print("snapshot failed:", e, file=sys.stderr)
            finally:
                win.stop_server(); self.quit()
        def loaded():
            GLib.timeout_add(int(os.environ.get("SNAP_WAIT", 4000)),
                             lambda: win.web.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE,
                                                          None, save) and False)
        self.on_loaded = loaded
        GLib.timeout_add_seconds(150, lambda: (print("snapshot timed out", file=sys.stderr), win.stop_server(), self.quit()) and False)


if __name__ == "__main__":
    sys.exit(App().run(sys.argv))
