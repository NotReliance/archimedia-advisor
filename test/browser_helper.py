"""Shared Playwright browser launcher for test/browser_*.py.
Reads BROWSER from the environment: chromium (default), firefox, or webkit.
"""
import os, shutil

ENGINES = ("chromium", "firefox", "webkit")


def browser_name():
    name = (os.environ.get("BROWSER") or "chromium").strip().lower()
    if name not in ENGINES:
        raise ValueError(f"Unsupported BROWSER={name!r}; expected one of {', '.join(ENGINES)}")
    return name


def launch_browser(playwright, *, no_sandbox=False):
    name = browser_name()
    kw = {}
    if name == "chromium":
        chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
        if chrome:
            kw["executable_path"] = chrome
        if no_sandbox and chrome:
            kw["args"] = ["--no-sandbox"]
    return getattr(playwright, name).launch(**kw)
