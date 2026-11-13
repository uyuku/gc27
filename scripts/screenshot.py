#!/usr/bin/env python3
"""
Render gc27.html at desktop and mobile widths into ../previews/.

Runs with Playwright if installed; otherwise automatically falls back to
Brave Browser / Google Chrome in headless mode.

Run:  python3 screenshot.py
"""
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HTML_FILE = ROOT / "gc27.html"
URL = HTML_FILE.as_uri()
OUT = ROOT / "previews"
OUT.mkdir(exist_ok=True)


def find_browser_executable():
    paths = [
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ]
    for p in paths:
        if os.path.exists(p):
            return p
    for cmd in ["google-chrome", "chromium", "brave"]:
        res = subprocess.run(["which", cmd], capture_output=True, text=True)
        if res.returncode == 0 and res.stdout.strip():
            return res.stdout.strip()
    return None


def run_with_cli(browser_bin):
    print(f"Using headless browser CLI: {browser_bin}")
    targets = [
        ("desktop-first-screen.png", 1440, 1000),
        ("mobile-first-screen.png", 390, 844),
    ]
    for filename, w, h in targets:
        out_path = OUT / filename
        cmd = [
            browser_bin,
            "--headless",
            "--disable-gpu",
            f"--screenshot={out_path}",
            f"--window-size={w},{h}",
            str(HTML_FILE),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if out_path.exists():
            print(f"Rendered {filename} ({w}x{h}, {out_path.stat().st_size} bytes)")
        else:
            print(f"Failed to render {filename}: {res.stderr}")


def run_with_playwright():
    import asyncio
    from playwright.async_api import async_playwright

    async def main():
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            for name, w, h in [("desktop", 1440, 1000), ("mobile", 390, 844)]:
                page = await browser.new_page(viewport={"width": w, "height": h})
                await page.goto(URL)
                await page.wait_for_timeout(1500)
                await page.screenshot(path=OUT / f"{name}-first-screen.png")
                await page.screenshot(path=OUT / f"{name}-full.png", full_page=True)
                await page.close()
            await browser.close()
        print("Playwright screenshots generated!")

    asyncio.run(main())


if __name__ == "__main__":
    try:
        import playwright
        run_with_playwright()
    except ImportError:
        browser = find_browser_executable()
        if browser:
            run_with_cli(browser)
        else:
            sys.exit("Neither playwright nor a chromium browser was found.")
