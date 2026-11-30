"""dsh-resume 的网申桥：复用项目自己的 sync / editor_server。

- read        : 返回活动稿 revision 与稳定字段
- write       : 调 commit_changes（字数限制、派生冲突、备份、回滚都在里面）
- attachments : 返回附件清单（含仅供服务端解析用的绝对路径）
- attachment  : 解析单个附件路径与 mime
"""
import json
import mimetypes
import os
import sys
from pathlib import Path

sys.path.insert(0, os.getcwd())

import sync  # noqa: E402
import editor_server  # noqa: E402

ROOT = Path(os.getcwd()).resolve()
MASTER = "活动稿.md"


def inventory():
    items = sync.attachment_inventory()
    output = []
    for key, item in items.items():
        relative = item.get("path")
        absolute = (ROOT / "attachments" / relative).resolve() if relative else None
        inside = bool(absolute) and str(absolute).startswith(str(ROOT) + os.sep)
        exists = bool(item.get("exists")) and inside and absolute.is_file()
        size = absolute.stat().st_size if exists else None
        mime = mimetypes.guess_type(absolute.name)[0] if exists else None
        output.append({
            "id": key,
            "name": item.get("name") or Path(relative or "").name,
            "exists": exists,
            "size": size,
            "mime": mime,
            "path": str(absolute) if exists else None,
        })
    output.sort(key=lambda row: row["id"])
    return output


def main() -> int:
    payload = json.load(sys.stdin)
    mode = payload.get("mode")

    if mode == "read":
        raw = (ROOT / MASTER).read_bytes()
        print(json.dumps({
            "ok": True,
            "revision": sync.digest(raw),
            "fields": sync.fields_from(raw.decode("utf-8-sig")),
        }, ensure_ascii=False))
        return 0

    if mode == "write":
        try:
            result = editor_server.commit_changes(
                payload.get("revision"), payload.get("changes"), root=ROOT
            )
        except editor_server.Conflict as error:
            print(json.dumps({"ok": False, "code": "CONFLICT", "error": str(error)}, ensure_ascii=False))
            return 0
        except ValueError as error:
            print(json.dumps({"ok": False, "code": "INVALID", "error": str(error)}, ensure_ascii=False))
            return 0
        print(json.dumps({"ok": True, "result": result}, ensure_ascii=False))
        return 0

    if mode == "attachments":
        print(json.dumps({"ok": True, "items": inventory()}, ensure_ascii=False))
        return 0

    if mode == "attachment":
        target = next((row for row in inventory() if row["id"] == payload.get("id")), None)
        print(json.dumps({"ok": bool(target and target["exists"]), "item": target}, ensure_ascii=False))
        return 0

    print(json.dumps({"ok": False, "error": "未知模式：" + str(mode)}, ensure_ascii=False))
    return 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False))
        raise SystemExit(1)
