"""模板用的最小实现：活动稿字段解析、附件清单与派生准备。

真实项目的 sync.py 还会生成各公司 Markdown / HTML 并做字数校验；
插件只依赖契约函数，所以模板保留这些即可。
"""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MASTER = "活动稿.md"

FIELD_PATTERN = re.compile(r"<!-- field:([\w.-]+) -->\r?\n(.*?)<!-- /field -->", re.S)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def fields_from(text):
    """返回 `字段 id -> 文本` 的稳定字段表。"""
    return {match.group(1): match.group(2).strip() for match in FIELD_PATTERN.finditer(text)}


def attachment_inventory():
    """登记清单：id -> {name, path, exists}。路径相对 attachments/。"""
    manifest_path = ROOT / "attachments" / "manifest.json"
    if not manifest_path.exists():
        return {}
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    inventory = {}
    for item in manifest.get("items", []):
        relative = item.get("path", "")
        target = (ROOT / "attachments" / relative).resolve()
        inventory[item["id"]] = {
            "name": item.get("name") or Path(relative).name,
            "path": relative,
            "exists": target.is_file(),
        }
    return inventory


def prepare(master_override=None):
    """真实实现会生成公司稿；模板只回哈希与字段，不做投影。"""
    raw = master_override if master_override is not None else (ROOT / MASTER).read_bytes()
    text = raw.decode("utf-8-sig")
    fields = fields_from(text)
    fingerprint = digest(raw)
    return ({}, fingerprint, fingerprint, fields)
