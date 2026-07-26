import time
import threading
import win32gui
import pyautogui
from pyjab.jabdriver import JABDriver

DLL = r"D:\Live2D Cubism 5.3\app\jre\bin\WindowsAccessBridge-64.dll"
PARTS = [
    ("Eye_L", "PartEyeL"),
    ("Eye_R", "PartEyeR"),
    ("Brow_L", "PartBrowL"),
    ("Brow_R", "PartBrowR"),
    ("Mouth", "PartMouth"),
    ("Ear_L", "PartEarL"),
    ("Ear_R", "PartEarR"),
    ("Hair_Front", "PartHairFront"),
    ("Hair_Back", "PartHairBack"),
]


def find_cubism():
    found = []
    def cb(hwnd, _):
        if "Live2D Cubism Editor 5.3.03" in win32gui.GetWindowText(hwnd):
            found.append(hwnd)
    win32gui.EnumWindows(cb, None)
    if not found:
        raise RuntimeError("Cubism main window not found")
    return found[-1]


def find_create_dialog():
    found = []
    def cb(hwnd, _):
        if win32gui.IsWindowVisible(hwnd) and win32gui.GetWindowText(hwnd) == "创建新部件":
            found.append(hwnd)
    win32gui.EnumWindows(cb, None)
    return found[-1] if found else None


def wait_for(predicate, timeout=12):
    end = time.time() + timeout
    while time.time() < end:
        value = predicate()
        if value:
            return value
        time.sleep(0.1)
    raise TimeoutError("timed out waiting for Cubism dialog/state")


def create_part(driver, name, part_id):
    result = {"error": None}
    def open_dialog():
        try:
            driver.find_elements_by_name("新部件")[0].click()
        except Exception as exc:
            result["error"] = repr(exc)

    worker = threading.Thread(target=open_dialog, daemon=True)
    worker.start()
    dialog = wait_for(find_create_dialog)
    win32gui.SetForegroundWindow(dialog)
    time.sleep(0.2)

    # Default focus is the selected Name field.
    pyautogui.hotkey("ctrl", "a")
    pyautogui.write(name)
    pyautogui.press("tab")
    pyautogui.hotkey("ctrl", "a")
    pyautogui.write(part_id)
    pyautogui.press("tab")  # draw order 500
    pyautogui.press("tab")  # selected-object checkbox
    pyautogui.press("space")  # uncheck: never move the current selection
    pyautogui.press("enter")  # default OK

    wait_for(lambda: not win32gui.IsWindow(dialog))
    worker.join(timeout=5)
    if result["error"]:
        raise RuntimeError(result["error"])
    print(f"CREATED name={name} id={part_id}", flush=True)


def main():
    hwnd = find_cubism()
    driver = JABDriver(hwnd=hwnd, bridge_dll=DLL, timeout=8)
    for name, part_id in PARTS:
        create_part(driver, name, part_id)
    save = driver.find_elements_by_name("保存")
    if not save:
        raise RuntimeError("Save menu item not found")
    save[0].click()
    time.sleep(3)
    print(f"DONE count={len(PARTS)} hwnd={hwnd}", flush=True)


if __name__ == "__main__":
    main()
