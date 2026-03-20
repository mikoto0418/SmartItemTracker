# Git 工作流实施指南

> SmartItemTrackerAdmin 项目 Git 协作规范

---

## 目录

- [一、初始化与首次提交](#一初始化与首次提交)
- [二、Gitignore 配置](#二gitignore-配置)
- [三、分支策略](#三分支策略)
- [四、提交规范](#四提交规范conventional-commits)
- [五、协作流程](#五协作流程)
- [六、自动化配置](#六自动化配置)
- [七、执行清单](#七执行清单)

---

## 一、初始化与首次提交

### 1.1 安全初始化

```bash
# 进入项目根目录
cd D:\desktop\SmartItemTrackerAdmin

# 初始化 Git 仓库（不会影响现有文件）
git init

# 配置用户信息（项目级别）
git config user.name "Your Name"
git config user.email "your.email@company.com"
```

### 1.2 首次提交流程

```bash
# 1. 先添加 .gitignore，避免误提交敏感文件
git add .gitignore
git commit -m "chore: init .gitignore"

# 2. 检查将要提交的文件
git status
git diff --cached

# 3. 添加所有项目文件
git add .

# 4. 再次确认无敏感信息
git status

# 5. 首次提交
git commit -m "chore: initial project setup"
```

### 1.3 安全检查清单

首次提交前，务必确认：

- [ ] `.env` 文件未被包含
- [ ] `node_modules/` 未被包含
- [ ] 无硬编码的密码、密钥
- [ ] 无大体积的二进制文件

---

## 二、Gitignore 配置

创建 `.gitignore` 文件：

```gitignore
# ============ 环境与依赖 ============
node_modules/
.pnp
.pnp.js

# ============ 构建产物 ============
dist/
build/
*.tgz

# ============ 环境变量（敏感信息）============
.env
.env.local
.env.*.local

# ============ IDE ============
.vscode/
.idea/
*.swp
*.swo
*~

# ============ 系统文件 ============
.DS_Store
Thumbs.db
desktop.ini

# ============ 日志 ============
logs/
*.log
npm-debug.log*

# ============ Docker ============
docker-compose.override.yml

# ============ 测试与覆盖率 ============
coverage/
.nyc_output/

# ============ 临时文件 ============
tmp/
temp/
*.tmp
*.temp
```

---

## 三、分支策略

采用 **Git Flow 简化版**，适合中小团队协作。

### 3.1 分支模型

| 分支 | 用途 | 生命周期 | 合并目标 |
|------|------|----------|----------|
| `main` | 生产环境代码，始终保持可部署 | 永久 | - |
| `develop` | 开发集成分支，包含最新开发成果 | 永久 | main（通过 release） |
| `feature/*` | 功能开发 | 临时 | develop |
| `release/*` | 发布准备，仅修复 bug | 临时 | main + develop |
| `hotfix/*` | 生产紧急修复 | 临时 | main + develop |

### 3.2 分支命名规范

```
feature/ISSUE-123-add-camera-preview
feature/user-authentication
bugfix/fix-login-error
release/v1.0.0
hotfix/critical-security-patch
```

### 3.3 分支操作命令

```bash
# 创建 develop 分支
git checkout main
git checkout -b develop
git push -u origin develop

# 创建功能分支
git checkout develop
git pull origin develop
git checkout -b feature/my-feature

# 创建发布分支
git checkout develop
git checkout -b release/v1.0.0

# 创建热修复分支
git checkout main
git checkout -b hotfix/critical-fix
```

---

## 四、提交规范（Conventional Commits）

### 4.1 格式

```
<type>(<scope>): <subject>

[optional body]

[optional footer(s)]
```

### 4.2 Type 类型

| Type | 说明 | 示例 |
|------|------|------|
| `feat` | 新功能 | `feat(camera): add real-time preview` |
| `fix` | Bug 修复 | `fix(auth): resolve token expiration issue` |
| `docs` | 文档更新 | `docs: update API documentation` |
| `style` | 代码格式（不影响逻辑） | `style: format controller files` |
| `refactor` | 重构（非新功能、非修复） | `refactor(db): optimize query performance` |
| `perf` | 性能优化 | `perf: add Redis cache for dashboard` |
| `test` | 测试相关 | `test: add unit tests for camera service` |
| `chore` | 构建/工具变更 | `chore: update dependencies` |
| `ci` | CI 配置变更 | `ci: add GitHub Actions workflow` |

### 4.3 Scope 范围

推荐使用的 scope：

- `camera` - 摄像头模块
- `record` - 识别记录模块
- `auth` - 认证授权
- `dashboard` - 数据看板
- `config` - 配置相关
- `db` - 数据库相关
- `api` - API 相关
- `ui` - 界面相关

### 4.4 提交示例

```bash
# 好的提交
git commit -m "feat(camera): add WebRTC real-time preview support"
git commit -m "fix(records): correct date filter timezone issue"
git commit -m "docs: add contributing guidelines"
git commit -m "refactor(api): extract common validation logic"
git commit -m "chore: update TypeScript to v5.3"

# 不好的提交
git commit -m "update code"
git commit -m "fix bug"
git commit -m "WIP"
git commit -m "changes"
```

### 4.5 Breaking Changes

当提交包含破坏性变更时：

```
feat(api): change response format

BREAKING CHANGE: API response now wraps data in `result` field
```

---

## 五、协作流程

### 5.1 功能开发流程

```
┌─────────────────────────────────────────────────────────────┐
│                      功能开发流程                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  develop ──┬──► feature/xxx ──┬──► PR ──► Code Review ──► │
│            │                  │                             │
│            │     merge        │                             │
│            ◄──────────────────┘                             │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**详细步骤**：

```bash
# 1. 同步最新代码
git checkout develop
git pull origin develop

# 2. 创建功能分支
git checkout -b feature/add-camera-preview

# 3. 开发并提交（可多次）
git add .
git commit -m "feat(camera): add preview component"
git commit -m "feat(camera): integrate WebRTC stream"

# 4. 保持与 develop 同步（开发周期较长时）
git fetch origin
git rebase origin/develop

# 5. 推送并创建 Pull Request
git push origin feature/add-camera-preview
# 在 GitHub/GitLab 创建 PR → develop

# 6. Code Review 通过后，合并到 develop
# 建议使用 Squash Merge 保持提交历史整洁
```

### 5.2 发布流程

```bash
# 1. 从 develop 创建 release 分支
git checkout develop
git checkout -b release/v1.0.0

# 2. 仅修复 bug，更新版本号
git commit -m "chore: bump version to 1.0.0"

# 3. 合并到 main 并打标签
git checkout main
git merge --no-ff release/v1.0.0
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin main --tags

# 4. 合并回 develop
git checkout develop
git merge --no-ff release/v1.0.0
git push origin develop

# 5. 删除 release 分支
git branch -d release/v1.0.0
git push origin --delete release/v1.0.0
```

### 5.3 热修复流程

```bash
# 1. 从 main 创建 hotfix 分支
git checkout main
git checkout -b hotfix/fix-critical-bug

# 2. 修复并提交
git commit -m "fix: resolve critical security issue"

# 3. 合并到 main 并打标签
git checkout main
git merge --no-ff hotfix/fix-critical-bug
git tag -a v1.0.1 -m "Hotfix v1.0.1"
git push origin main --tags

# 4. 合并到 develop
git checkout develop
git merge --no-ff hotfix/fix-critical-bug
git push origin develop

# 5. 删除 hotfix 分支
git branch -d hotfix/fix-critical-bug
```

### 5.4 Pull Request 规范

**PR 标题格式**：与提交信息格式一致

```
feat(camera): add WebRTC real-time preview
fix(auth): resolve token refresh issue
```

**PR 描述模板**：

```markdown
## 变更说明

简述本次变更的内容和目的。

## 变更类型

- [ ] 新功能 (feat)
- [ ] Bug 修复 (fix)
- [ ] 重构 (refactor)
- [ ] 文档更新 (docs)
- [ ] 其他 (chore/ci/style)

## 测试情况

- [ ] 本地功能验证通过
- [ ] 单元测试通过
- [ ] 无控制台报错

## 关联 Issue

Closes #123

## 截图（如涉及 UI 变更）

| 变更前 | 变更后 |
|--------|--------|
| ![before](url) | ![after](url) |

## 备注

其他需要说明的内容。
```

### 5.5 Code Review 要求

**Review 人员职责**：

- 检查逻辑正确性
- 检查安全性（注入、权限、敏感信息）
- 检查性能影响
- 检查代码可读性和可维护性
- 检查是否符合项目规范

**合并规则**：

- 至少 1 人 Approve 后方可合并
- 所有 CI 检查通过
- 禁止自我 Review 合并
- 建议使用 Squash Merge

---

## 六、自动化配置

### 6.1 安装依赖

```bash
npm install -D husky lint-staged @commitlint/cli @commitlint/config-conventional
```

### 6.2 配置 Husky

```bash
# 初始化 husky
npx husky init

# 创建 pre-commit hook
echo "npx lint-staged" > .husky/pre-commit

# 创建 commit-msg hook
echo "npx --no -- commitlint --edit \$1" > .husky/commit-msg
```

### 6.3 配置 commitlint

创建 `commitlint.config.js`：

```javascript
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'chore',
        'ci',
        'revert',
      ],
    ],
    'subject-max-length': [2, 'always', 100],
  },
};
```

### 6.4 配置 lint-staged

在 `package.json` 中添加：

```json
{
  "lint-staged": {
    "*.{ts,tsx}": [
      "eslint --fix",
      "prettier --write"
    ],
    "*.{json,md,yml,yaml}": [
      "prettier --write"
    ]
  }
}
```

### 6.5 CI/CD 配置（GitHub Actions）

创建 `.github/workflows/ci.yml`：

```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  lint-and-typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type check
        run: npm run typecheck

  build:
    runs-on: ubuntu-latest
    needs: lint-and-typecheck
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npm run build
```

---

## 七、执行清单

按以下顺序完成 Git 工作流初始化：

| 步骤 | 操作 | 命令/文件 |
|------|------|----------|
| 1 | 创建 `.gitignore` | 见第二章 |
| 2 | 初始化 Git | `git init` |
| 3 | 首次提交 | `git add . && git commit -m "chore: initial setup"` |
| 4 | 创建 develop 分支 | `git checkout -b develop` |
| 5 | 安装自动化工具 | `npm install -D husky lint-staged @commitlint/cli @commitlint/config-conventional` |
| 6 | 配置 husky | `npx husky init` + 配置 hooks |
| 7 | 创建远程仓库 | GitHub/GitLab 创建仓库 |
| 8 | 关联远程仓库 | `git remote add origin <url>` |
| 9 | 推送分支 | `git push -u origin main develop` |
| 10 | 创建 CI 配置 | 见 6.5 节 |
| 11 | 编写贡献文档 | 创建 `CONTRIBUTING.md` |

---

## 附录 A：常用 Git 命令速查

```bash
# 分支操作
git branch                          # 查看本地分支
git branch -a                       # 查看所有分支
git branch -d <branch>              # 删除本地分支
git push origin --delete <branch>   # 删除远程分支

# 暂存与恢复
git stash                           # 暂存当前修改
git stash pop                       # 恢复暂存
git stash list                      # 查看暂存列表

# 撤销操作
git reset --soft HEAD~1             # 撤销上次提交，保留修改
git reset --hard HEAD~1             # 撤销上次提交，丢弃修改
git checkout -- <file>              # 丢弃工作区修改

# 查看历史
git log --oneline -10               # 查看最近10条提交
git log --graph --oneline --all     # 查看分支图
```

---

## 附录 B：Git 别名配置

```bash
git config --global alias.co checkout
git config --global alias.br branch
git config --global alias.ci commit
git config --global alias.st status
git config --global alias.lg "log --oneline --graph --all"
```
