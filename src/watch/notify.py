#!/usr/bin/env python3
"""Shows one desktop notification for the Preis-Wächter and waits for its buttons (python-gobject only, no libnotify needed).

Reads JSON from stdin: {title, lines: [], actions: [[id, label]], command, sound, wait}
Prints the id of the button that was pressed ("copy", "snooze", "open"), or nothing. "copy" puts `command` in the clipboard
and stays alive for a while, because an X11 clipboard is empty as soon as its owner quits.
"""
import html, json, os, shutil, subprocess, sys
import gi
from gi.repository import Gio, GLib

BUS = "org.freedesktop.Notifications"; PATH = "/org/freedesktop/Notifications"
ICON = os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "..", "public", "icon.png")
SOUND = "/usr/share/sounds/freedesktop/stereo/message.oga"


def copy(text):
    os.environ.setdefault("DISPLAY", ":0")
    for cmd in ((["wl-copy"] if os.environ.get("WAYLAND_DISPLAY") else None), ["xclip", "-selection", "clipboard"], ["xsel", "-ib"]):
        if cmd and shutil.which(cmd[0]):
            try:
                if subprocess.run(cmd, input=text.encode(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5).returncode == 0:
                    return
            except (OSError, subprocess.TimeoutExpired):
                pass
    gi.require_version("Gtk", "3.0"); gi.require_version("Gdk", "3.0")
    from gi.repository import Gtk, Gdk
    if not Gtk.init_check(None)[0]:
        return
    cb = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD); cb.set_text(text, -1); cb.store()
    cb.connect("owner-change", lambda *_: Gtk.main_quit() if cb.wait_for_text() != text else None)
    GLib.timeout_add_seconds(600, Gtk.main_quit); Gtk.main()


def main():
    n = json.load(sys.stdin); bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    call = lambda m, args, kind: bus.call_sync(BUS, PATH, BUS, m, args, GLib.VariantType(kind), Gio.DBusCallFlags.NONE, 10000, None).unpack()
    caps = call("GetCapabilities", None, "(as)")[0]; server = call("GetServerInformation", None, "(ssss)")[0]
    lines = list(n.get("lines", [])); actions = n.get("actions", []) if "actions" in caps else []
    # dunst has buttons only in a menu, others have none: then the command stands in the text.
    if n.get("command") and (not actions or server == "dunst"):
        lines.append(n["command"])
    body = "\n".join(html.escape(x, quote=False) if "body-markup" in caps else x for x in lines)
    flat = [x for a in actions for x in a]
    if actions and any(a[0] == "open" for a in actions):
        flat = ["default", next(a[1] for a in actions if a[0] == "open")] + flat
    hints = {"desktop-entry": GLib.Variant("s", "skyblock-planner"), "urgency": GLib.Variant("y", 1)}
    if n.get("sound"):
        hints["sound-name"] = GLib.Variant("s", "message")
        player = next((p for p in ("pw-play", "paplay") if shutil.which(p)), None)
        if "sound" not in caps and player and os.path.exists(SOUND):
            subprocess.Popen([player, SOUND], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    loop = GLib.MainLoop(); picked = []; mine = [None]

    def signal(_c, _s, _p, _i, name, args):
        a = args.unpack()
        if a[0] != mine[0]:
            return
        if name == "ActionInvoked":
            picked.append(a[1]); loop.quit()
        elif name == "NotificationClosed":
            GLib.timeout_add(200, loop.quit)     # some servers send the close first and the button right after it

    bus.signal_subscribe(BUS, BUS, None, PATH, None, Gio.DBusSignalFlags.NONE, signal)
    mine[0] = call("Notify", GLib.Variant("(susssasa{sv}i)", ("SkyBlock Planner", 0, os.path.realpath(ICON), n["title"], body, flat, hints, -1)), "(u)")[0]
    print("shown", flush=True)
    if not actions:
        return
    GLib.timeout_add_seconds(int(n.get("wait", 3600)), loop.quit); loop.run()
    if picked:
        print("open" if picked[0] == "default" else picked[0], flush=True)
        if picked[0] == "copy":
            copy(n.get("command", ""))


try:
    main()
except GLib.Error as e:
    sys.exit(f"notification failed: {e.message}")
