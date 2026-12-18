<div align="center">

# isotope

A tree and scrolling tiler for Plasma 6. Same element, different nucleus.

A detached fork of [Polonium](https://github.com/zeroxoneafour/polonium) by Vaughan Milliman, itself a spiritual successor to [Bismuth](https://github.com/Bismuth-Forge/bismuth). Internal ids still say `polonium` for now.

![hot icon](res/logo.svg)

</div>

## features

- Works in Wayland Plasma 6.4 and up (6.7 recommended)
- Custom moddable tiling engine backend
- Edit tile sizes with the integrated KWin GUI
- Move and tile windows with your mouse and keyboard
- Set layouts independently of desktop and screen
- DBus integration to save layouts and configurations after logging out

## changes over upstream Polonium

- **Mouse follows focus** — the cursor warps to the newly focused window once the tiles settle (`MouseFollowsFocus`, off by default; delay and effect-ignore knobs in the config)
- **Fullscreen keeps your layout** — fullscreen windows keep their slot in the tree and return to it, instead of restructuring the whole layout on every round trip
- **Size memory** — windows you resize keep their size through retiles instead of snapping back to half-splits
- **Rotate Layout** — a `Polonium: Rotate Layout` shortcut (unbound by default)
- **Configurable tile gap** (`TileGap`) and default floating window size
- **Scrolling layout** — a niri-style strip of columns (the `Scrolling` engine); focus scrolls the strip, off-screen windows wait past the screen edge
- **Per-desktop engines** — `EngineForDesktops`, e.g. `1:half, web:pager` (number = desktop position, anything else its name)
- **Window rules** — `WindowRules` one-line JSON, per-app float and floating size, e.g. `[{"class": "vesktop", "float": true, "size": "1200x800"}]`
- **Rules file** — `~/.config/poloniumrulesrc` (INI, `#` comments), read via plasmashell scripting and reloaded live (~1–2 s). Headers must be nested as `[rules][vesktop]` — flat `[vesktop]` sections are invisible to the loader. The sub-section name is a class regex (anchored unless `RawRegex`); `match=caption` makes it a caption regex, and explicit `class=`/`caption=` keys override the name (use them for regexes containing `]`). Keys: `float=true|false`, `size=WxH`. First matching section wins, in alphabetical section order; when any file section matches it is the whole rule and `WindowRules` is not consulted. Rule changes apply to newly opened windows (a new `float=true` also untiles already-open ones); without plasmashell the file layer is inert and `WindowRules` still works. The file can also pin engines per desktop in a flat `[desktops]` section, e.g. `1=scrolling` or `web=pager` (number = desktop position, anything else its name, matched like `EngineForDesktops`); a file entry beats `EngineForDesktops`, edits apply live to the affected desktops (even over a dbus/dialog override), removing an entry falls back to the kwinrc engine, and invalid entries are skipped with a warning.
- **Scratchpad drawer** — `scratchpad=true` in a rules-file section marks floaters (password manager, scratch terminal) as drawer members: one unbound `Isotope: Toggle Scratchpad` shortcut shows and hides the set keep-above, launching a member or clicking its taskbar entry summons the drawer, and Plasma moving a member off all-desktops evicts it gracefully
- **Settings in the rules file** — a flat `[settings]` section with `tilegap=` and `floatingsize=WxH`; file values win over kwinrc (`TileGap`, `FloatingWindowWidth/Height`), apply live on save, and their rows are gone from the System Settings page

## x11

X11 is not supported. If you encounter an issue running the script on X11, make sure it is reproducible in Wayland before submitting a bug report.

## building/installing

Requires `npm` and `kpackagetool6`

Commands -

- Build/Install/Clean - `make`
- Build - `make build`
- Install/Reinstall - `make install`
- Clean build - `make clean`
- Clean build and target - `make cleanall`
- Build and install DBus service - `make dbus`

## getting logs

To get logs, do the following -

- Set log level to "Log" in settings
- Log out and log in again, and immediately reproduce the issue if possible after logging in
- Run the below command. An explanation is provided if you are wary about running it. It only works if all of the required executables are installed.
- `journalctl --since="$(journalctl -g "Polonium LOG: controller initialized" -n 1 --output=short-iso | cut -d ' ' -f1)" -g "[Pp]olonium" | wl-copy`
    1. Gets the timestamp of the first controller message
    2. Gets the journalctl log since that message
    3. Greps for Polonium-related output
    4. Copies the output into your clipboard
- If you don't have `wl-copy`, remove that part from the end of the command and run it, and manually copy the output

Depending on the issue, more precise logs may be needed. For these logs, set log level to "Debug" instead.

## license

This fork is licensed under the [GPL-3.0](license.txt). Its scrolling code is derived from [kiri](https://github.com/SeniorMatt/kiri) (GPL-3.0), itself a fork of [Karousel](https://github.com/peterfajdiga/karousel) by Peter Fajdiga (GPL-3.0). Original Polonium code is MIT-licensed, Copyright © 2023-2026 Vaughan Milliman — the original notice is kept in [license.mit.txt](license.mit.txt).

## name

Came from a comment on my old script, you can find the script and comment [here](https://store.kde.org/p/2003956)
