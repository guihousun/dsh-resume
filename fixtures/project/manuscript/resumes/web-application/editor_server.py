"""模板用的最小实现：活动稿批量提交（版本校验 + 结构校验 + 写回）。

真实项目还会检查字数上限、派生文件冲突并回滚；
插件调用的是同一个 `commit_changes(revision, changes)` 契约。
"""
import re
from pathlib import Path

import sync

ROOT = Path(__file__).resolve().parent
MASTER = "活动稿.md"


class Conflict(ValueError):
    """版本不一致：调用方应先刷新再保存。"""


def update_fields(old, changes):
    """按稳定字段 id 替换内容；字段集合必须保持完全一致。"""
    original_ids = set(sync.fields_from(old))
    pattern = re.compile(r"<!-- field:([\w.-]+) -->\r?\n(.*?)<!-- /field -->", re.S)

    def replace(match):
        key = match.group(1)
        if key not in changes:
            return match.group(0)
        return f"<!-- field:{key} -->\n{changes[key]}\n<!-- /field -->"

    new = pattern.sub(replace, old)
    if set(sync.fields_from(new)) != original_ids:
        raise ValueError("字段结构校验失败，原文件未修改。")
    return new


def commit_changes(revision, changes, root=ROOT, prepare=None):
    root = Path(root)
    prepare = prepare or sync.prepare
    master = root / MASTER
    original = master.read_bytes()
    if revision != sync.digest(original):
        raise Conflict("活动稿已被其他窗口或程序修改。请先刷新并核对差异。")

    candidate = update_fields(original.decode("utf-8-sig"), changes or {}).encode("utf-8")
    _, fingerprint, _, _ = prepare(master_override=candidate)
    master.write_bytes(candidate)
    return {
        "ok": True,
        "revision": fingerprint,
        "fields": sync.fields_from(candidate.decode("utf-8-sig")),
        "backup": None,
        "updated": [MASTER],
    }
