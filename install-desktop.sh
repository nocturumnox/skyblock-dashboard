#!/usr/bin/env bash
# Installs SkyBlock Planner like mbf: launcher in ~/.local/bin and an entry for rofi (drun) and other app menus.
set -euo pipefail
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
BIN="$HOME/.local/bin"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICONS="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/256x256/apps"

missing=()
python3 -c 'import gi; gi.require_version("Gtk", "3.0"); from gi.repository import Gtk' 2>/dev/null || missing+=(python-gobject gtk3)
python3 -c 'import gi; gi.require_version("WebKit2", "4.1"); from gi.repository import WebKit2' 2>/dev/null \
  || python3 -c 'import gi; gi.require_version("WebKit2", "4.0"); from gi.repository import WebKit2' 2>/dev/null || missing+=(webkit2gtk-4.1)
command -v node >/dev/null || missing+=(nodejs)
if [ ${#missing[@]} -gt 0 ]; then
  echo "Missing packages: ${missing[*]}"
  echo "On Arch: sudo pacman -S --needed ${missing[*]}"
  exit 1
fi

chmod +x "$DIR/skyblock-planner.py" "$DIR/bin/skyblock-dashboard"
mkdir -p "$BIN" "$APPS" "$ICONS"
cat > "$BIN/skyblock-planner" <<LAUNCH
#!/usr/bin/env bash
exec python3 "$DIR/skyblock-planner.py" "\$@"
LAUNCH
chmod +x "$BIN/skyblock-planner"
cp "$DIR/public/icon.png" "$ICONS/skyblock-planner.png"
rm -f "$APPS/skyblock-dashboard.desktop"     # older entry (Electron version)
cat > "$APPS/skyblock-planner.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=SkyBlock Planner
GenericName=SkyBlock progression planner
Comment=Hypixel SkyBlock progression planner
Exec=$BIN/skyblock-planner
Icon=skyblock-planner
Terminal=false
Categories=Game;Utility;
Keywords=hypixel;skyblock;minecraft;planner;
StartupWMClass=skyblock-planner
DESK
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" || true
[ -d "$DIR/node_modules/electron" ] && echo "Note: the old Electron files in $DIR/node_modules are no longer used, you can delete that folder."
echo "Installed. Open rofi (Alt+D) and type SkyBlock Planner, or run: skyblock-planner"
