import time
from pyjab.jabdriver import JABDriver

DLL = r"D:\Live2D Cubism 5.3\app\jre\bin\WindowsAccessBridge-64.dll"
driver = JABDriver(hwnd=5313732, bridge_dll=DLL, timeout=10)
print("connected", flush=True)
items = driver.find_elements_by_name("生成面部变形器...")
print("menu_items", len(items), flush=True)
items[0].click()
print("clicked", flush=True)
time.sleep(300)
