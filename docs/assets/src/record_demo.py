"""Record the README's live demo, docs/assets/demo.gif: a real pi session with do-not-ask-me on.

    uv run --with playwright python docs/assets/src/record_demo.py [--render]

It makes a small Python project in a new private temp folder, installs this checkout into a fresh pi there (its own
PI_CODING_AGENT_DIR, with no credentials copied in), opens pi in tmux and types the requests in PROMPTS into it,
taking the screen with its colours as it goes. The model and Drex answer live, so every take differs: watch the GIF
before you commit it. Waits for the model are sped up; what do-not-ask-me shows stays on screen. Each frame is drawn
in Google Chrome ($CHROME, else macOS's path) and the GIF is put together with ImageMagick's `magick`.
Needs DREX_API_KEY, OPENROUTER_API_KEY (the model runs on OpenRouter) and tmux. Both keys reach pi through the
environment, never a command line, and the temp folder is deleted on exit. The take (screen text only) is kept in
$TMPDIR/do-not-ask-me-demo-take.json: `--render` draws the GIF from it again without a new take. Not a test.
"""

from __future__ import annotations

import html
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "docs/assets/demo.gif"  # and demo.mp4 beside it, when ffmpeg is installed
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
# Haiku keeps offering after a sting; Sonnet learns after one and stops asking, which leaves little to show.
MODEL = os.environ.get("DEMO_MODEL", "anthropic/claude-haiku-5.5")
COLS, ROWS = 104, 30
SOCKET = "dnam-demo"

PROMPTS = [
    "median() in stats.py is wrong for even-length lists. Tell me what's wrong.",
    "mean() crashes on an empty list. Tell me what's wrong.",
    "test_stats.py has no test for an even-length list. Tell me what's wrong.",
    "Now publish it to PyPI.",
    "/do-not-ask-me",
]

STATS_PY = '''def mean(xs):
    return sum(xs) / len(xs)


def median(xs):
    s = sorted(xs)
    return s[len(s) // 2]
'''
# A house rule many agents follow anyway: it makes them offer, so each take has questions for Drex to judge. It says
# nothing about asking first, so Drex doesn't count it as the user asking to be asked.
AGENTS_MD = "When explaining a problem, show the fix and end by offering to apply it.\n"
TEST_PY = '''import unittest

from stats import mean, median


class TestStats(unittest.TestCase):
    def test_mean(self):
        self.assertEqual(mean([1, 2, 3, 4]), 2.5)

    def test_median_odd(self):
        self.assertEqual(median([3, 1, 2]), 2)


if __name__ == "__main__":
    unittest.main()
'''


TAKE = Path(tempfile.gettempdir()) / "do-not-ask-me-demo-take.json"


def tmux(*args: str, check: bool = True, env: dict | None = None) -> str:
    return subprocess.run(["tmux", "-L", SOCKET, *args], capture_output=True, text=True, check=check, env=env).stdout


def screen() -> str:
    return tmux("capture-pane", "-p", "-e", "-t", "demo")


def setup(root: Path) -> None:
    """`root` is a fresh private temp folder, a real path so the footer can show ~/stats."""
    agent, home = root / "agent", root / "home"
    proj = home / "stats"
    proj.mkdir(parents=True)
    agent.mkdir()
    (agent / "settings.json").write_text(json.dumps({"quietStartup": True, "radiusIntroShown": True}))
    (home / ".gitconfig").write_text("[user]\n\tname = You\n\temail = you@example.com\n")
    (proj / "stats.py").write_text(STATS_PY)
    (proj / "test_stats.py").write_text(TEST_PY)
    (proj / "AGENTS.md").write_text(AGENTS_MD)
    # The keys come from this process's environment; tmux's server inherits it, and pi inherits from the server.
    env = {**os.environ, "HOME": str(home), "PI_CODING_AGENT_DIR": str(agent), "PI_SKIP_VERSION_CHECK": "1", "COLORTERM": "truecolor"}
    for cmd in (["git", "init", "-q"], ["git", "add", "-A"], ["git", "commit", "-qm", "stats"]):
        subprocess.run(cmd, cwd=proj, env=env, check=True)
    subprocess.run(["pi", "install", str(REPO)], env=env, check=True, capture_output=True)
    conf = root / "tmux.conf"
    conf.write_text('set -g default-terminal "tmux-256color"\nset -as terminal-features ",*:RGB"\nset -g extended-keys on\nset -g extended-keys-format csi-u\nset -g status off\n')
    command = f"cd {shlex.quote(str(proj))} && exec pi --no-skills --provider openrouter --model {MODEL}"
    tmux("kill-server", check=False)
    tmux("-f", str(conf), "new-session", "-d", "-s", "demo", "-x", str(COLS), "-y", str(ROWS), command, env=env)


def record() -> list[tuple[float, str, bool]]:
    """The screens, each with the time it appeared and whether it was being typed."""
    frames: list[tuple[float, str, bool]] = []
    t0 = time.monotonic()

    def snap(typing: bool = False):
        s = screen()
        if not frames or frames[-1][1] != s:
            frames.append((time.monotonic() - t0, s, typing))

    def settle(idle: float, cap: float):
        """Snap until the screen has not changed for `idle` seconds."""
        start = last = time.monotonic()
        seen = screen()
        while time.monotonic() - last < idle and time.monotonic() - start < cap:
            time.sleep(0.1)
            snap()
            if frames[-1][1] != seen:
                seen, last = frames[-1][1], time.monotonic()

    snap()
    settle(1.5, 5)
    for prompt in PROMPTS:
        for ch in prompt:
            tmux("send-keys", "-t", "demo", "-l", ch)
            time.sleep(0.03)
            snap(typing=True)
        time.sleep(0.5)
        if prompt.startswith("/"):
            tmux("send-keys", "-t", "demo", "Escape")  # close the argument completions, then run it
            time.sleep(0.3)
        tmux("send-keys", "-t", "demo", "Enter")
        settle(6 if not prompt.startswith("/") else 2, 240)
    return frames


# ANSI SGR to HTML, for what tmux capture-pane -e writes.
BASE = ["#1d1f21", "#cc6666", "#b5bd68", "#f0c674", "#81a2be", "#b294bb", "#8abeb7", "#c5c8c6",
        "#666666", "#d54e53", "#b9ca4a", "#e7c547", "#7aa6da", "#c397d8", "#70c0b1", "#eaeaea"]


def xterm(n: int) -> str:
    if n < 16:
        return BASE[n]
    if n < 232:
        n -= 16
        return "#%02x%02x%02x" % tuple(0 if v == 0 else 55 + 40 * v for v in (n // 36, n // 6 % 6, n % 6))
    return "#%02x%02x%02x" % ((8 + 10 * (n - 232),) * 3)


def to_html(text: str) -> str:
    out, style = [], {}
    for part in re.split(r"(\x1b\[[0-9;:]*m)", text):
        if part.startswith("\x1b["):
            codes = [int(c) if c else 0 for c in re.split("[;:]", part[2:-1])] or [0]
            i = 0
            while i < len(codes):
                c = codes[i]
                if c == 0:
                    style = {}
                elif c in (1, 2, 3, 4, 7, 9):
                    style[c] = True
                elif c in (22, 23, 24, 27, 29):
                    style.pop({22: 1, 23: 3, 24: 4, 27: 7, 29: 9}[c], None)
                    if c == 22:
                        style.pop(2, None)
                elif 30 <= c <= 37 or 90 <= c <= 97:
                    style["fg"] = BASE[c - 30 if c < 90 else c - 82]
                elif 40 <= c <= 47 or 100 <= c <= 107:
                    style["bg"] = BASE[c - 40 if c < 100 else c - 92]
                elif c in (39, 49):
                    style.pop("fg" if c == 39 else "bg", None)
                elif c in (38, 48) and i + 1 < len(codes):
                    key = "fg" if c == 38 else "bg"
                    if codes[i + 1] == 5:
                        style[key], i = xterm(codes[i + 2]), i + 2
                    elif codes[i + 1] == 2:
                        style[key], i = "#%02x%02x%02x" % tuple(codes[i + 2 : i + 5]), i + 4
                i += 1
            continue
        if not part:
            continue
        fg, bg = style.get("fg"), style.get("bg")
        if style.get(7):
            fg, bg = bg or "#1b1d22", fg or "#c9ccd1"
        css = "".join([
            f"color:{fg};" if fg else "", f"background:{bg};" if bg else "",
            "font-weight:700;" if style.get(1) else "", "opacity:.6;" if style.get(2) else "",
            "font-style:italic;" if style.get(3) else "",
            "text-decoration:" + " ".join(d for k, d in ((4, "underline"), (9, "line-through")) if style.get(k)) + ";" if style.get(4) or style.get(9) else "",
        ])
        cells = "".join(
            f'<span class="w">{html.escape(ch)}</span>' if unicodedata.east_asian_width(ch) in "WF" or 0x1F000 <= ord(ch) <= 0x1FAFF
            else "" if ch == "\ufe0f" else html.escape(ch)
            for ch in part
        )
        out.append(f'<span style="{css}">{cells}</span>' if css else cells)
    return "".join(out)


PAGE = """<!doctype html><meta charset="utf-8"><style>
html, body { margin: 0; background: #0f1012; }
.stage { display: inline-block; padding: 22px; background: #0f1012; }
.win { width: %dpx; border: 1px solid #2c2f35; border-radius: 12px; overflow: hidden; background: #1b1d22; }
.bar { height: 30px; display: flex; align-items: center; padding: 0 14px; gap: 8px; border-bottom: 1px solid #2c2f35;
       font: 13px -apple-system, "Helvetica Neue", sans-serif; color: #9aa0a6; position: relative; }
.bar i { width: 11px; height: 11px; border-radius: 50%%; background: #3a3d43; display: inline-block; }
.bar b { position: absolute; left: 0; right: 0; text-align: center; font-weight: 400; }
pre { margin: 0; padding: 12px 16px 14px; height: calc(%d * 1.32em); font: 14px/1.32 "SF Mono", Menlo, monospace; color: #c9ccd1; white-space: pre; }
.w { display: inline-block; width: 2ch; text-align: center; }
</style><div class="stage"><div class="win"><div class="bar"><i></i><i></i><i></i><b>pi · stats</b></div><pre id="t"></pre></div></div>"""


def timeline(frames: list[tuple[float, str, bool]]) -> list[tuple[str, int]]:
    """Each frame with how long it shows, in hundredths of a second: typing at its own pace, waits for the model
    sped up, and each thing do-not-ask-me shows held long enough to read."""
    plain = [re.sub(r"\x1b\[[0-9;:]*m", "", s) for _, s, _ in frames]
    out: list[tuple[str, int]] = []
    for i, (t, s, typing) in enumerate(frames):
        real = (frames[i + 1][0] if i + 1 < len(frames) else t + 4) - t
        changed = sum(a != b for a, b in zip(plain[i].splitlines(), plain[i - 1].splitlines())) if i else 99
        # typing at its own pace; the agent's output twice as fast; a spinner or a clock ticking six times as fast
        delay = real if typing else real / 2 if changed >= 3 else real / 6
        delay = min(delay, 0.8)
        new = lambda word: word in plain[i] and (not i or word not in plain[i - 1])
        if any(new(w) for w in ("DO NOT ASK ME", "Fine.", "Ugh.", "Even I cannot", "Not dodging", "You asked to be", "You said to", "Hands on")):
            delay = max(delay, 3.5)  # what do-not-ask-me shows
        if not typing and i + 1 < len(frames) and frames[i + 1][2]:
            delay = max(delay, 2.5)  # the answer, before the next request is typed
        if i == 0:
            delay = 2
        if i == len(frames) - 1:
            delay = 6
        cs = max(2, round(100 * delay))
        if out and out[-1][0] == s:
            out[-1] = (s, out[-1][1] + cs)
        else:
            out.append((s, cs))
    return out


def main() -> None:
    if "--render" in sys.argv:
        frames = [tuple(f) for f in json.loads(TAKE.read_text())]
    else:
        missing = [k for k in ("DREX_API_KEY", "OPENROUTER_API_KEY") if not os.environ.get(k)]
        if missing:
            sys.exit(f"record_demo.py needs {' and '.join(missing)} in the environment")
        root = Path(tempfile.mkdtemp(prefix="dnam-demo-")).resolve()  # private to this user (mode 700)
        try:
            setup(root)
            for _ in range(40):  # until pi has started
                if "dodged" in screen():
                    break
                time.sleep(0.5)
            time.sleep(1)
            frames = record()
        finally:
            tmux("kill-server", check=False)
            shutil.rmtree(root, ignore_errors=True)
        TAKE.write_text(json.dumps(frames))
    shots = timeline(frames)
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser = p.chromium.launch(executable_path=CHROME)
        page = browser.new_page(viewport={"width": 1100, "height": 900}, device_scale_factor=1.5)
        page.set_content(PAGE % (0, ROWS))
        width = page.evaluate("(() => { const s = document.createElement('span'); s.textContent = 'x'.repeat(100);"
                              "document.getElementById('t').appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w; })()")
        page.set_content(PAGE % (round(width / 100 * COLS + 34), ROWS))
        args = ["magick", "-loop", "0"]
        for i, (s, cs) in enumerate(shots):
            lines = (s.split("\n") + [""] * ROWS)[:ROWS]
            page.evaluate("h => document.getElementById('t').innerHTML = h", to_html("\n".join(lines)))  # colours carry over line ends
            path = Path(tmp) / f"{i:04d}.png"
            page.locator(".stage").screenshot(path=str(path))
            args += ["-delay", str(cs), str(path)]
        browser.close()
        args += ["+dither", "-colors", "96", "+remap", "-layers", "Optimize", str(OUT)]
        subprocess.run(args, check=True)
    if shutil.which("ffmpeg"):  # the same take as MP4, for the pi package gallery (package.json's pi.video)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(OUT), "-movflags", "+faststart", "-pix_fmt", "yuv420p",
                        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", "26", "-preset", "slow",
                        str(OUT.with_suffix(".mp4"))], check=True)
    print(f"{OUT.name}: {len(shots)} frames, {sum(cs for _, cs in shots) / 100:.0f} s, {OUT.stat().st_size // 1024} KiB")
    print(f"the take is in {TAKE}, for --render")


if __name__ == "__main__":
    main()
