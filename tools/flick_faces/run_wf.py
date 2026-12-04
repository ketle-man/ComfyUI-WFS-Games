"""ComfyUI(8189)へAPI形式のワークフローを投げ、完了まで待って出力画像を out_dir にコピーする。
usage: python run_wf.py workflow.json out_dir [key=value ...]
  key=value は "ノードID.入力名=値"(値はJSONとして解釈、失敗したら文字列)。
"""
import json, sys, time, urllib.request, urllib.parse, os, http.client

HOST = "127.0.0.1"; PORT = 8189

def req(method, path, body=None):
    c = http.client.HTTPConnection(HOST, PORT, timeout=600)
    c.request(method, path, body=json.dumps(body) if body is not None else None, headers={"Content-Type": "application/json"})
    r = c.getresponse(); data = r.read(); c.close()
    return r.status, data

wf = json.load(open(sys.argv[1], encoding="utf-8"))
out_dir = sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
for kv in sys.argv[3:]:
    k, v = kv.split("=", 1); nid, inp = k.split(".", 1)
    try: v = json.loads(v)
    except Exception: pass
    wf[nid]["inputs"][inp] = v
st, data = req("POST", "/prompt", {"prompt": wf})
if st != 200:
    print("ERROR", st, data.decode("utf-8", "replace")[:3000]); sys.exit(1)
pid = json.loads(data)["prompt_id"]
t0 = time.time()
while True:
    st, data = req("GET", f"/history/{pid}")
    h = json.loads(data)
    if pid in h:
        h = h[pid]
        if h.get("status", {}).get("status_str") == "error":
            print("EXEC ERROR", json.dumps(h["status"], ensure_ascii=False)[:3000]); sys.exit(1)
        if h.get("status", {}).get("completed"):
            break
    if time.time() - t0 > 1200: print("TIMEOUT"); sys.exit(1)
    time.sleep(2)
files = []
for node in h["outputs"].values():
    for im in node.get("images", []):
        q = urllib.parse.urlencode({"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]})
        st, data = req("GET", f"/view?{q}")
        p = os.path.join(out_dir, im["filename"]); open(p, "wb").write(data); files.append(p)
print(f"done {time.time()-t0:.1f}s"); print("\n".join(files))
