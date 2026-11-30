"""模板用的最小实现：与真实工作台保持同一契约。

真实项目里的 server.py 通常还会起本地 HTTP 服务、做更多结构校验；
插件只依赖下面三个函数，所以模板保留这三个即可跑通
「预览 → 提交 → 备份 → 原子替换」的完整链路。
"""
import json
import os
import shutil
import tempfile
from pathlib import Path

SOURCE_FILE = Path(__file__).resolve().parent / "resume-data.js"
BACKUP_FILE = SOURCE_FILE.with_name("resume-data.backup.js")

REQUIRED_SECTIONS = (
    "education",
    "highlights",
    "industryExperience",
    "researchExperience",
    "publications",
    "honors",
    "skills",
    "software",
)


def validate_resume_data(resume_data):
    """写入前拒绝结构错误的数据。"""
    if not isinstance(resume_data, dict):
        raise ValueError("简历内容必须是对象")
    if not isinstance(resume_data.get("basics"), dict):
        raise ValueError("缺少 basics 个人资料")
    missing = [section for section in REQUIRED_SECTIONS if not isinstance(resume_data.get(section), list)]
    if missing:
        raise ValueError("缺少或无效的内容区块：" + ", ".join(missing))
    try:
        json.dumps(resume_data, ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as error:
        raise ValueError("简历内容无法转换为 JSON") from error


def serialize_resume_data(resume_data):
    """返回页面实际消费的 JavaScript 赋值语句。"""
    validate_resume_data(resume_data)
    return "window.resumeData = " + json.dumps(
        resume_data, ensure_ascii=False, indent=2, allow_nan=False
    ) + ";\n"


def write_resume_source(resume_data, source_file=SOURCE_FILE, backup_file=BACKUP_FILE):
    """先备份、再临时文件、最后原子替换。"""
    source_file = Path(source_file)
    backup_file = Path(backup_file)
    content = serialize_resume_data(resume_data)
    if not source_file.is_file():
        raise ValueError("找不到正式内容源文件")

    backup_file.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source_file, backup_file)
    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{source_file.stem}.", suffix=".tmp", dir=source_file.parent
    )
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
        os.replace(temporary_name, source_file)
    except Exception:
        try:
            os.unlink(temporary_name)
        except FileNotFoundError:
            pass
        raise
