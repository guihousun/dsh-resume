# dsh-resume

DeepSeek Harness（DSH）桌面版的**本地简历工作台**插件：在 DSH 里直接看和改你的简历，不用在编辑器、命令行和浏览器标签之间来回切。

四个页签：

| 页签 | 做什么 |
|---|---|
| **正式简历** | 内嵌你原来的 HTML 简历编辑器（输入法、撤销、拖拽重排全部保留）；保存变成「预览 → 确认 → 备份写回」；可校验、可导出 PDF 到临时目录 |
| **网申材料** | 先看**通用版**（共有履历），再按华为 / 快手 / 字节跳动… 切换公司版；字段显示中文名，按官方栏目分组 |
| **附件** | 按登记 ID 打开材料，显示在库/缺失；证件类默认折叠 |
| **投递进度** | 每条记录绑定公司，可直接新增 / 编辑 / 删除并落盘；支持从旧页面导入 JSON 和随时导出 |

> 这个插件是给「本地简历工作台」这种项目结构写的（见下方[项目结构](#项目结构)）。它不是通用简历生成器：它读写你已有的 Markdown / JSON 权威文件，绝不另建一套履历。

## 安装

### 方式一：让 DSH 自己装（推荐，桌面版）

把下面这句发给 DSH 的任意会话：

```text
帮我安装简历工作台插件，用 plugin_manager 执行：
install_bundle target = github:guihousun/dsh-resume
```

装完**重启 DSH 桌面版**。

### 方式二：命令行

```bash
# 桌面版 profile 由 Electron 独占，CLI 管不了它；用插件管理服务或下面的 profile 方式
dsh plugin --profile resume add github:guihousun/dsh-resume
dsh --profile resume --no-open
```

浏览器打开终端打印的带 token 的地址即可。

### 方式三：本地开发

```bash
git clone https://github.com/guihousun/dsh-resume.git
cd dsh-resume
npm test
# 然后在 DSH 里以 link: 安装这个目录
```

插件**不需要构建**：`lib/` 就是可直接运行的源码（ESM + 一个手写的模块加载器工厂）。

## 首次使用：设置工作台目录

第一次打开会看到「先设置简历工作台目录」的引导卡片。填你项目根目录（包含 `manuscript/resumes/` 的那一层），保存即可，不需要改任何 YAML。

也可以任选一种方式预先配置：

1. 环境变量 `DSH_RESUME_ROOT`
2. `~/.dsh/plugin-data/dsh-resume/config.json`：

```json
{ "workRoot": "D:\\我的项目\\简历工作台" }
```

3. 插件行配置 `workRoot`（profile 的 cordis 配置）

解析顺序：插件行配置 > `DSH_RESUME_ROOT` > `config.json`。

## 项目结构

插件读取这套既有工作台结构（缺哪个模块，那个页签就只显示提示，不影响其他页签）：

```text
<workRoot>/
├── manuscript/resumes/
│   ├── internship-html/          # 正式简历
│   │   ├── resume-data.js        #   ← 内容权威（window.resumeData = {...};）
│   │   ├── index.html
│   │   ├── script.js
│   │   ├── styles.css
│   │   ├── server.py             #   ← 写入校验与原子替换（复用）
│   │   ├── html_cv_cli.py        #   ← validate / export PDF（复用）
│   │   └── 备份/                  #   ← 插件备份写到 备份/dsh/<时间戳>.js
│   └── web-application/          # 网申材料
│       ├── 活动稿.md              #   ← 唯一活动正文（<!-- field:id --> 标记）
│       ├── sync.py               #   ← 字段解析、字数校验、公司稿生成（复用）
│       ├── editor_server.py      #   ← commit_changes（复用）
│       ├── companies/*.json      #   ← 公司字段映射（中文 label）
│       └── attachments/manifest.json
```

工作台不在此结构时，投递进度页签仍然可用（它只依赖插件自己的存储）。

## 写入协议

**正式简历**：编辑器点「写入正式内容源」不会直接落盘，而是发到插件做预览；面板列出「旧 → 新」差异，你点「确认写入」后：

1. 再验一次 `sha256(resume-data.js)` 仍是预览时的基线
2. 调项目自己的 `write_resume_source`：备份 → 临时文件 → 原子替换
3. 重放同一预览返回 `PREVIEW_USED`，基线条变返回 `SOURCE_CHANGED`

**网申**：转调项目的 `editor_server.commit_changes`，字数超限、派生稿被单独修改、正式源变更都由项目原有逻辑拒绝；插件不重写校验。

**进度**：同 id 且内容不同时，只有 `updatedAt` 更新的一方覆盖，更旧的不会让本地状态回退。

## 隐私与安全

- 状态快照只含计数、哈希、时间戳；`validate` 结果会剔除 `name` / `email` / `phone` / `id` 等字段
- 字段正文、差异预览只在浏览器 ↔ 本机服务端之间流转，**不经过模型**；插件不注册任何模型工具
- 附件只按登记 ID 取，路径在服务端解析一次就丢弃；证件类字段与附件默认折叠/遮挡
- 子进程固定 `PYTHONUTF8=1` + `PYTHONIOENCODING=utf-8`，命令用固定参数数组，不经 shell
- 路由只监听 DSH 自己的 origin：同源请求放行，非浏览器客户端仅放行 loopback Host，跨站一律 403
  - 说明：DSH 桌面是单用户进程，`peer.principal` 只有 `owner`，普通资源路由拿不到 peer，所以这里是**防御性边界**而不是多用户鉴权

## HTTP 端点

| 端点 | 方法 | 说明 |
|---|---|---|
| `/resume-workbench/ping` | GET | 探针，只证明路由已挂载 |
| `api/status` · `api/diagnostics` | GET | 快照与依赖诊断（Python、旧端口占用） |
| `api/config` · `api/config/set` | GET / POST | 读取 / 设置工作根 |
| `api/companies` | GET | 公司列表（来自 `companies/*.json`） |
| `api/cv/validate` · `api/wa/check` | GET | 转调项目 CLI（只读） |
| `api/cv/preview` · `api/cv/commit` | POST | 正式简历预览 / 一次性提交 |
| `api/cv/export` · `api/cv/download` | POST / GET | 导出 PDF 到临时目录并取回 |
| `api/wa/master` | GET | 活动稿 revision + 字段 + 中文标签 + 公司版本 |
| `api/wa/commit` | POST | 转调 `commit_changes` |
| `api/wa/attachments` · `api/wa/attachment` | GET | 登记清单 / 按 ID 取文件 |
| `api/tracker` · `api/tracker/export` | GET | 进度 / 导出 |
| `api/tracker/preview` · `api/tracker/commit` | POST | 旧数据合并预览 / 一次性导入 |
| `api/tracker/record` · `api/tracker/record/delete` | POST | 单条新增或更新 / 删除 |
| `/resume-workbench/cv/*` | GET | 同源托管编辑页（扩展名白名单、目录内、无目录浏览） |

## 兼容性

- 在 **DSH 桌面版 0.2.2-rc.5** 上开发与验证（`dsh` CLI 同名版本）
- 网申 / 正式简历的写入依赖工作台里的 Python 3.11+；投递进度不依赖 Python
- 装了 `dsh-better-sidebar` 时会额外注册成右侧栏页签（没装则跳过）

## 模板：`fixtures/project`

仓库自带一份**完整可运行的合成工作台**，就是上面那套结构的样例（全部虚构内容）：

```text
fixtures/project/manuscript/resumes/
├── internship-html/
│   ├── resume-data.js      # 内容源（window.resumeData）
│   ├── index.html          # 编辑页
│   ├── script.js           # 保存按钮 → POST /api/resume-data（被插件拦成预览）
│   ├── styles.css
│   └── server.py           # validate / serialize / write_resume_source
└── web-application/
    ├── 活动稿.md            # <!-- field:id --> 稳定字段标记
    ├── sync.py             # digest / fields_from / attachment_inventory / prepare
    ├── editor_server.py    # commit_changes（版本校验 + 写回）
    ├── companies/*.json    # 公司字段映射（中文 label）
    └── attachments/manifest.json
```

想快速体验：把 `fixtures/project` 复制到任意目录，在面板里把工作根指过去即可，
四个页签都能用，且不会碰任何真实材料。

想接自己的简历：按这个结构补齐文件即可。缺哪个模块，对应页签只显示提示，
其他页签照常工作；投递进度甚至不需要这套结构。

## 开发

```bash
npm test          # 21 项：路径逃逸、脱敏、鉴权、差异、写链路、合并规则
npm run check     # 语法检查
node test/ui-smoke.mjs "<带 token 的 DSH 地址>" smoke   # 四页签浏览器冒烟（需全局 playwright）
```

夹具在 `fixtures/project`，全部为虚构内容；测试不会碰真实材料。

## 已知限制

- 网申只能改**已有字段**；新增经历要在活动稿与公司映射里登记（与旧编辑器一致）
- 公司版里「自动生成」的字段只标只读，还不能预览拼接后的实际文字
- 旧进度页的记录存在浏览器 localStorage，需要手工导出一次 JSON 再导入
- 导出 PDF 依赖本机 `playwright-cli`

## License

MIT
