"""dsh-resume 的写入桥：把 JSON 交给项目自己的校验与原子写入函数。

刻意不重写任何校验逻辑——直接 import 同目录的 server 模块，
所以「一份校验、一份写入路径」的原则保持不变。
"""
import json
import os
import sys

sys.path.insert(0, os.getcwd())

from server import serialize_resume_data, write_resume_source  # noqa: E402


def main() -> int:
    payload = json.load(sys.stdin)
    mode = payload.get("mode")
    data = payload.get("data")

    if mode == "check":
        serialized = serialize_resume_data(data)
        print(json.dumps({"ok": True, "serialized": serialized}, ensure_ascii=False))
        return 0

    if mode == "write":
        write_resume_source(data, payload["sourceFile"], payload["backupFile"])
        print(json.dumps({"ok": True}, ensure_ascii=False))
        return 0

    print(json.dumps({"ok": False, "error": "未知模式：" + str(mode)}, ensure_ascii=False))
    return 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001 - 桥必须把异常变成 JSON
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False))
        raise SystemExit(1)
