# -*- coding: utf-8 -*-
"""AI 麻将 · 本地版服务器。只用 Python 自带的库。

作用：
1. 把 web/ 里的牌桌网页发给浏览器；
2. 替网页去调用各家 AI（API、订阅命令行），网页本身不直接连外网；
3. 把对手名册和 API Key 存在 config.json；
4. 管理角色素材（立绘、表情差分、表情包），存在 web/assets/characters/。
"""
import base64
import copy
import hashlib
import json
import os
import re
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from contextlib import contextmanager
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
CFG_PATH = os.path.join(ROOT, "config.json")
CHAR_DIR = os.path.join(WEB, "assets", "characters")
PORT = 8766
LOCK = threading.Lock()

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

DEFAULT_CONFIG = {
    "proxy": "",
    "opponents": [
        {"id": "gpt-codex", "name": "GPT", "kind": "cli", "cli": "codex", "model": "", "args": "", "persona": "", "proxy": False},
        {"id": "claude-code", "name": "Claude", "kind": "cli", "cli": "claude", "model": "", "args": "", "persona": "", "proxy": False},
        {"id": "gemini-api", "name": "Gemini", "kind": "api", "platform": "gemini",
         "base": "https://generativelanguage.googleapis.com/v1beta/openai", "key": "", "model": "gemini-2.5-flash", "persona": "", "proxy": True},
        {"id": "deepseek", "name": "DeepSeek", "kind": "api", "platform": "deepseek",
         "base": "https://api.deepseek.com/v1", "key": "", "model": "deepseek-chat", "persona": "", "proxy": False},
        {"id": "gpt-manual", "name": "GPT网页版", "kind": "manual", "persona": ""},
    ],
    "table": {"seats": ["me", "gpt-codex", "claude-code", "gemini-api"], "god": False, "speed": 700, "tier": ""},
}


class AskError(Exception):
    pass


@contextmanager
def atomic_writer(path, mode, encoding=None):
    # 同目录写完再替换；写入或替换失败时保留原文件，清理可能含 Key 的临时文件。
    tmp = tempfile.NamedTemporaryFile(mode=mode, encoding=encoding, dir=os.path.dirname(path),
                                      prefix=os.path.basename(path) + ".", suffix=".tmp", delete=False)
    try:
        with tmp:
            yield tmp
        os.replace(tmp.name, path)
    finally:
        unlink_if_present(tmp.name)


# ---------- 角色素材 ----------
# 内置静态素材用 WebP，自定义上传可用 PNG，表情包可以用 GIF。
DEFAULT_CHARS = [
    ("gpt", "GPT", "自信、反应快，说话爱总结一二三，偶尔有点小骄傲"),
    ("claude", "Claude", "温和细心、讲礼貌，偶尔冷幽默，输了也会认真复盘"),
    ("gemini", "Gemini", "活泼好奇、点子多，爱用比喻"),
    ("deepseek", "DeepSeek", "冷静、精打细算，喜欢算牌"),
    ("qwen", "千问", "热情爽快、爱接梗，嘴上不饶人"),
    ("kimi", "Kimi", "慢热、看书多，说话慢条斯理，偶尔冒出一句金句"),
    ("doubao", "豆包", "元气满满、嗓门大，碰牌时特别兴奋"),
    ("glm", "智谱", "认真严谨，被点炮会嘴硬"),
    ("computer", "电脑", "一本正经，偶尔报一下计算结果"),
]
STICKER_IDS = ["hi", "smug", "laugh", "cry", "shock", "think", "hu", "sweat", "speechless", "taunt", "clap", "bye", "hu-victory"]
ACTION_IDS = ["draw", "discard", "peng", "gang", "hu", "zimo"]
SLOTS = {"portrait", "portrait-happy", "portrait-sad", "portrait-think", "portrait-shock", "portrait-fierce",
         "portrait-talk", "portrait-blink", "avatar"} | {"portrait-" + k for k in ACTION_IDS} | {"stickers/" + k for k in STICKER_IDS}
SAFE_ID = re.compile(r"^[a-z0-9_-]{1,32}$")


def ensure_chars():
    os.makedirs(CHAR_DIR, exist_ok=True)
    if os.listdir(CHAR_DIR) and any(os.path.isdir(os.path.join(CHAR_DIR, d)) for d in os.listdir(CHAR_DIR)):
        return
    for cid, title, persona in DEFAULT_CHARS:
        write_meta(cid, {"title": title, "persona": persona, "credit": ""})


def write_meta(cid, meta):
    d = os.path.join(CHAR_DIR, cid)
    os.makedirs(os.path.join(d, "stickers"), exist_ok=True)
    with atomic_writer(os.path.join(d, "meta.json"), "w", encoding="utf-8") as f:
        json.dump({"title": str(meta.get("title") or cid)[:30], "persona": str(meta.get("persona") or "")[:200],
                   "credit": str(meta.get("credit") or "")[:120]}, f, ensure_ascii=False, indent=2)


@lru_cache(maxsize=512)
def image_digest(path, mtime_ns, ctime_ns, size):
    # The stat values invalidate the cached hash when a picture is replaced.
    with open(path, "rb") as image:
        return hashlib.sha256(image.read()).hexdigest()


def char_image(stem, sticker, bundled_png):
    gif = stem + ".gif"
    if sticker and os.path.isfile(gif):
        return gif, "gif"
    png, webp = stem + ".png", stem + ".webp"
    has_webp = os.path.isfile(webp)
    if os.path.isfile(png):
        if has_webp and bundled_png:
            st = os.stat(png)
            if image_digest(png, st.st_mtime_ns, st.st_ctime_ns, st.st_size) == bundled_png:
                return webp, "webp"
        return png, "png"
    return (webp, "webp") if has_webp else (None, None)


def pose_mapping(value):
    return value if isinstance(value, dict) else {}


def list_chars():
    out = []
    if not os.path.isdir(CHAR_DIR):
        return out
    try:
        with open(os.path.join(WEB, "pose-layouts.json"), encoding="utf-8") as source:
            manifest = pose_mapping(json.load(source))
    except (OSError, ValueError):
        manifest = {}
    layouts = pose_mapping(manifest.get("actions", manifest))
    bundled = pose_mapping(manifest.get("bundledPng"))
    crop_top = manifest.get("portraitCropTop", 0)
    if type(crop_top) is not int or not 0 <= crop_top < 1536:
        crop_top = None
    for cid in sorted(os.listdir(CHAR_DIR)):
        d = os.path.join(CHAR_DIR, cid)
        if not os.path.isdir(d) or not SAFE_ID.match(cid):
            continue
        meta = {"title": cid, "persona": "", "credit": ""}
        try:
            with open(os.path.join(d, "meta.json"), "r", encoding="utf-8") as f:
                meta.update(json.load(f))
        except Exception:
            pass
        files, formats, animated, pose_layouts = {}, {}, [], {}
        character_layouts = pose_mapping(layouts.get(cid))
        legacy = pose_mapping(bundled.get(cid))
        for slot in SLOTS:
            try:
                path, ext = char_image(os.path.join(d, slot), slot.startswith("stickers/"), legacy.get(slot))
                if path is None:
                    continue
                st = os.stat(path)
            except OSError:
                continue
            files[slot] = st.st_mtime_ns // 1000
            formats[slot] = ext
            if ext == "gif":
                animated.append(slot)
            action = slot[len("portrait-"):] if slot.startswith("portrait-") else None
            entry = pose_mapping(character_layouts.get(action))
            layout = pose_mapping(entry.get("layout"))
            shared = ext == "webp"
            expected = entry.get("webpSha256" if shared else "sha256")
            if not expected or not layout or (shared and crop_top is None):
                continue
            try:
                digest = image_digest(path, st.st_mtime_ns, st.st_ctime_ns, st.st_size)
            except OSError:
                continue
            if digest == expected:
                pose_layouts[action] = dict(layout, cropTop=crop_top if shared else 0)
        out.append({"id": cid, "title": meta["title"], "persona": meta["persona"], "credit": meta["credit"],
                    "files": files, "formats": formats, "animated": animated, "poseLayouts": pose_layouts})
    return out


def char_path(cid, slot=None):
    if not SAFE_ID.match(cid or ""):
        raise AskError("角色编号不合法")
    d = os.path.join(CHAR_DIR, cid)
    if slot is None:
        return d
    if not isinstance(slot, str) or slot not in SLOTS:
        raise AskError("没有这个格子")
    return os.path.join(d, slot)


def save_image(cid, slot, data_url):
    fp = char_path(cid, slot or "")
    m = re.fullmatch(r"data:image/(png|gif);base64,(.+)", data_url or "")
    if not m or (m.group(1) == "gif" and not slot.startswith("stickers/")):
        raise AskError("请上传 PNG 图片，表情包也可以用 GIF 动图")
    ext = m.group(1)
    try:
        raw = base64.b64decode(m.group(2), validate=True)
    except ValueError:
        raise AskError("图片读不出来") from None
    if len(raw) > 12 * 1024 * 1024:
        raise AskError("图片太大了（超过 12MB）")
    prefixes = (b"GIF87a", b"GIF89a") if ext == "gif" else (b"\x89PNG\r\n\x1a\n",)
    if not raw.startswith(prefixes):
        raise AskError("图片格式不对")
    with LOCK:
        if not os.path.isdir(char_path(cid)):
            write_meta(cid, {"title": cid})
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        with atomic_writer(fp + "." + ext, "wb") as f:
            f.write(raw)
        if slot.startswith("stickers/"):
            unlink_if_present(fp + (".gif" if ext == "png" else ".png"))
        unlink_if_present(fp + ".webp")


def unlink_if_present(path):
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def valid_config(cfg):
    return (isinstance(cfg, dict) and isinstance(cfg.get("table"), dict)
            and isinstance(cfg.get("opponents"), list)
            and all(isinstance(o, dict) and isinstance(o.get("id"), str) and o["id"] for o in cfg["opponents"]))


def read_config_unlocked():
    try:
        with open(CFG_PATH, encoding="utf-8-sig") as f:
            cfg = json.load(f)
    except FileNotFoundError:
        return None
    except OSError:
        raise AskError("读不到 config.json，请检查文件权限后刷新页面。") from None
    except ValueError:
        cfg = None
    if isinstance(cfg, dict):
        for k, v in DEFAULT_CONFIG.items():
            if k not in cfg:
                cfg[k] = copy.deepcopy(v)
    if not valid_config(cfg):
        raise AskError("config.json 格式有误，原文件已保留。请先备份并修复文件，再刷新页面。")
    return cfg


def save_config_unlocked(cfg):
    try:
        with atomic_writer(CFG_PATH, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
    except OSError:
        raise AskError("保存不了 config.json，请检查游戏文件夹的写入权限和磁盘空间。") from None


def load_config():
    with LOCK:
        cfg = read_config_unlocked()
        if cfg is None:
            save_config_unlocked(DEFAULT_CONFIG)
            return copy.deepcopy(DEFAULT_CONFIG)
        return cfg


def save_config(cfg):
    with LOCK:
        # 开局或调音量也会自动保存；不要用默认设置覆盖读不出来的名册。
        read_config_unlocked()
        save_config_unlocked(cfg)


# ---------- 调 API ----------
def http_json(url, body=None, headers=None, proxy="", timeout=120):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    h = {"Content-Type": "application/json", "User-Agent": "ai-mahjong-local/1.0"}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h, method="POST" if data is not None else "GET")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy} if proxy else {}))
    try:
        with opener.open(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:300]
        raise AskError(f"HTTP {e.code}：{body}")
    except urllib.error.URLError as e:
        raise AskError(f"连不上 {url}（{e.reason}）。国外模型要先开代理，并在「对手名册」顶部填代理地址、勾上「走代理」。")
    except socket.timeout:
        raise AskError("等太久没回应（超时）。")


def opp_proxy(opp, cfg):
    return (cfg.get("proxy") or "").strip() if opp.get("proxy") else ""


def ask_api(opp, prompt, cfg):
    base = (opp.get("base") or "").rstrip("/")
    if not base:
        raise AskError("没填接口地址。")
    model = (opp.get("model") or "").strip()
    if not model:
        raise AskError("没填模型名。可以点「获取模型列表」选一个。")
    key = (opp.get("key") or "").strip()
    proxy = opp_proxy(opp, cfg)
    if opp.get("platform") == "anthropic":
        if not key:
            raise AskError("没填 API Key。")
        j = http_json(base + "/messages",
                      {"model": model, "max_tokens": 1024, "messages": [{"role": "user", "content": prompt}]},
                      {"x-api-key": key, "anthropic-version": "2023-06-01"}, proxy)
        return "".join(b.get("text", "") for b in j.get("content", []) if b.get("type") == "text")
    if not key and opp.get("platform") not in ("ollama", "custom"):
        raise AskError("没填 API Key。")
    headers = {"Authorization": "Bearer " + key} if key else {}
    j = http_json(base + "/chat/completions",
                  {"model": model, "messages": [{"role": "user", "content": prompt}]}, headers, proxy)
    try:
        return j["choices"][0]["message"].get("content") or ""
    except Exception:
        raise AskError("接口返回的格式看不懂：" + json.dumps(j, ensure_ascii=False)[:200])


def list_models(opp, cfg):
    base = (opp.get("base") or "").rstrip("/")
    key = (opp.get("key") or "").strip()
    proxy = opp_proxy(opp, cfg)
    if opp.get("platform") == "anthropic":
        j = http_json(base + "/models", None, {"x-api-key": key, "anthropic-version": "2023-06-01"}, proxy, 30)
    else:
        j = http_json(base + "/models", None, {"Authorization": "Bearer " + key} if key else {}, proxy, 30)
    items = j.get("data") or j.get("models") or []
    ids = []
    for it in items:
        if isinstance(it, dict):
            mid = it.get("id") or it.get("name") or ""
            ids.append(mid.replace("models/", ""))
        elif isinstance(it, str):
            ids.append(it)
    return sorted(set(i for i in ids if i))


# ---------- 用订阅的命令行工具（Codex / Claude Code / Gemini CLI）----------
CLI_INSTALL = {
    "codex": "npm install -g @openai/codex  然后运行一次 codex，用 ChatGPT 账号登录",
    "claude": "npm install -g @anthropic-ai/claude-code  然后运行一次 claude，用 Claude 账号登录",
    "gemini": "npm install -g @google/gemini-cli  然后运行一次 gemini，用 Google 账号登录",
}


def cli_status():
    return {name: shutil.which(name) for name in ("codex", "claude", "gemini")}


def ask_cli(opp, prompt, cfg):
    tool = opp.get("cli") or "codex"
    exe = shutil.which(tool)
    if not exe:
        raise AskError(f"电脑上没找到 {tool} 命令。安装方法：{CLI_INSTALL.get(tool, '')}")
    model = (opp.get("model") or "").strip()
    extra = shlex.split(opp.get("args") or "", posix=(os.name != "nt"))
    work = tempfile.mkdtemp(prefix="ai-mahjong-")
    out_file = os.path.join(work, "answer.txt")
    if tool == "codex":
        # -o 用相对路径（相对于 cwd=work），避免中文用户名的临时目录出现在命令行里
        args = [exe, "exec", "--skip-git-repo-check", "-o", "answer.txt"] + (["-m", model] if model else []) + extra + ["-"]
    elif tool == "claude":
        args = [exe, "-p", "--output-format", "text"] + (["--model", model] if model else []) + extra
    else:
        args = [exe, "-p", "Answer exactly as instructed above."] + (["-m", model] if model else []) + extra
    env = os.environ.copy()
    proxy = opp_proxy(opp, cfg)
    if proxy:
        for k in ("HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"):
            env[k] = proxy
    try:
        r = subprocess.run(args, input=prompt, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", cwd=work, env=env, timeout=300)
        text = ""
        if os.path.exists(out_file):
            with open(out_file, "r", encoding="utf-8", errors="replace") as f:
                text = f.read()
        if not text.strip():
            text = r.stdout or ""
        if not text.strip():
            tail = (r.stderr or "").strip()[-300:]
            raise AskError(f"{tool} 没有给出回答（退出码 {r.returncode}）。{tail or '可能还没登录：在黑窗口外单独运行一次 ' + tool + ' 登录。'}")
        return text
    except subprocess.TimeoutExpired:
        raise AskError(f"{tool} 想了 5 分钟还没回，放弃这一手。")
    finally:
        shutil.rmtree(work, ignore_errors=True)


def ask(opp, prompt, cfg):
    kind = opp.get("kind")
    if kind == "api":
        return ask_api(opp, prompt, cfg)
    if kind == "cli":
        return ask_cli(opp, prompt, cfg)
    raise AskError("这个对手不需要服务器帮忙（手动转述在网页里完成）。")


# ---------- 网页服务 ----------
TYPES = {".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
         ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
         ".svg": "image/svg+xml", ".ico": "image/x-icon"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send_json(self, obj, code=200):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n).decode("utf-8") or "{}")

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/api/config":
            try:
                return self.send_json(load_config())
            except AskError as e:
                return self.send_json({"ok": False, "error": str(e)}, 500)
        if path == "/api/cli":
            return self.send_json(cli_status())
        if path == "/api/chars":
            return self.send_json({"chars": list_chars(), "stickers": STICKER_IDS})
        if path == "/":
            path = "/index.html"
        full = os.path.normpath(os.path.join(WEB, path.lstrip("/")))
        if not full.startswith(WEB) or not os.path.isfile(full):
            self.send_response(404)
            self.end_headers()
            return
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", TYPES.get(os.path.splitext(full)[1], "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        versioned_image = path.startswith("/assets/characters/") and re.fullmatch(r"v=[0-9]+", query)
        self.send_header("Cache-Control", "private, max-age=31536000, immutable" if versioned_image else "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = self.path.split("?")[0]
        try:
            body = self.read_json()
        except Exception:
            return self.send_json({"ok": False, "error": "请求格式不对"}, 400)
        if not isinstance(body, dict):
            return self.send_json({"ok": False, "error": "请求格式不对"}, 400)
        if path == "/api/config":
            if not valid_config(body):
                return self.send_json({"ok": False, "error": "配置格式不对，未保存。"}, 400)
            try:
                save_config(body)
            except AskError as e:
                return self.send_json({"ok": False, "error": str(e)}, 500)
            return self.send_json({"ok": True})
        if path.startswith("/api/char/"):
            try:
                cid = body.get("id") or ""
                if path == "/api/char/meta":
                    char_path(cid)
                    with LOCK:
                        write_meta(cid, body)
                elif path == "/api/char/upload":
                    save_image(cid, body.get("slot"), body.get("data"))
                elif path == "/api/char/remove":
                    slot = body.get("slot") or ""
                    fp = char_path(cid, slot)
                    with LOCK:
                        unlink_if_present(fp + ".png")
                        unlink_if_present(fp + ".webp")
                        if slot.startswith("stickers/"):
                            unlink_if_present(fp + ".gif")
                elif path == "/api/char/delete":
                    d = char_path(cid)
                    with LOCK:
                        if os.path.isdir(d):
                            shutil.rmtree(d)
                else:
                    raise AskError("没有这个接口")
                return self.send_json({"ok": True, "chars": list_chars()})
            except AskError as e:
                return self.send_json({"ok": False, "error": str(e)})
            except OSError:
                return self.send_json({"ok": False, "error": "角色素材操作失败，请检查文件权限和磁盘空间。"}, 500)
        try:
            cfg = load_config()
        except AskError as e:
            return self.send_json({"ok": False, "error": str(e)}, 500)
        opp = body.get("opp") or {}
        if path == "/api/ask":
            t0 = time.time()
            try:
                text = ask(opp, body.get("prompt") or "", cfg)
                ms = int((time.time() - t0) * 1000)
                print(f"  {opp.get('name', '?')} 回复了（{ms / 1000:.1f} 秒）")
                return self.send_json({"ok": True, "text": text, "ms": ms})
            except AskError as e:
                print(f"  {opp.get('name', '?')} 出错：{e}")
                return self.send_json({"ok": False, "error": str(e)})
            except Exception as e:
                print(f"  {opp.get('name', '?')} 出错：{e!r}")
                return self.send_json({"ok": False, "error": f"出错了：{e!r}"})
        if path == "/api/models":
            try:
                return self.send_json({"ok": True, "models": list_models(opp, cfg)})
            except AskError as e:
                return self.send_json({"ok": False, "error": str(e)})
            except Exception as e:
                return self.send_json({"ok": False, "error": f"出错了：{e!r}"})
        self.send_json({"ok": False, "error": "没有这个接口"}, 404)


def main():
    try:
        load_config()
    except AskError as e:
        print(e)
    ensure_chars()
    port = PORT
    server = None
    for p in range(PORT, PORT + 20):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", p), Handler)
            port = p
            break
        except OSError:
            continue
    if server is None:
        print("端口都被占用了，关掉别的程序再试。")
        return
    url = f"http://127.0.0.1:{port}/"
    print("=" * 46)
    print("  AI 麻将 · 本地版 已启动")
    print(f"  牌桌地址：{url}")
    print("  这个黑窗口别关，关了牌桌就停了。")
    print("=" * 46)
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
