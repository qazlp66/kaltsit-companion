#!/usr/bin/env python3
"""Get the foreground window title and process name on Windows.
Uses only ctypes (no external deps). Outputs JSON on the last line."""
import json, sys, ctypes
from ctypes import wintypes

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32

def get_active_window():
    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return None
    # Window title
    length = user32.GetWindowTextLengthW(hwnd)
    buf = ctypes.create_unicode_buffer(length + 1)
    user32.GetWindowTextW(hwnd, buf, length + 1)
    title = buf.value or ""
    # Process ID
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    pid_val = pid.value
    # Process name
    proc_name = ""
    try:
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        PROCESS_VM_READ = 0x0010
        h = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, False, pid_val)
        if h:
            buf2 = ctypes.create_unicode_buffer(260)
            size = wintypes.DWORD(260)
            if kernel32.QueryFullProcessImageNameW(h, 0, buf2, ctypes.byref(size)):
                proc_name = buf2.value.rsplit("\\", 1)[-1]
            kernel32.CloseHandle(h)
    except Exception:
        pass
    return {"title": title, "process": proc_name, "pid": pid_val}

result = get_active_window()
if result is None:
    result = {"title": "", "process": "", "pid": 0}
print(json.dumps(result, ensure_ascii=False))
