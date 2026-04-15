# SmartItemTracker

基于 `React + Express + PostgreSQL` 的智能物品追踪后台原型。

当前仓库已经具备：

- 登录、看板、摄像头、截图记录、识别记录、用户、系统设置等后台页面
- 独立的“找东西”页面，可直接查看物品最后位置和最近记录
- 用户、摄像头、截图记录、识别记录、系统配置的基础 CRUD
- PostgreSQL、Redis、MinIO、Docker Compose 的工程化基础
- USB 摄像头实时预览与固定间隔自动截图
- 浏览器本地截图上传后端并单独保存为“截图记录”
- 截图记录直接转成“识别记录”，形成从拍图到找东西的最小闭环
- 可接独立 YOLO 检测服务，把截图自动转成识别记录

当前仓库还没有完整实现：

- 真正的 AI 目标检测模型接入
- 完整的 RTSP/HLS 网络摄像头播放与识别闭环
- 页面关闭后继续运行的后台常驻采集
- Swagger / OpenAPI 文档页面

所以这个项目当前更适合作为“可继续开发的后台原型”，还不是完整生产级智能找物系统。

---

## 1. 技术栈

### 前端

- React 18
- TypeScript
- Ant Design 5
- Vite 5
- Zustand
- ECharts

### 后端

- Node.js 20
- Express 4
- TypeScript
- Socket.IO

### 基础服务

- PostgreSQL 15
- Redis 7
- MinIO
- Docker Compose

---

## 2. 当前功能边界

### 已完成

- 账号登录与角色区分
- 摄像头基础管理
- 截图记录列表、删除、按摄像头筛选
- 截图记录转识别记录
- 识别记录列表、详情、导出
- 用户管理与摄像头权限配置
- 系统配置读取与更新
- 数据看板统计
- USB 摄像头实时预览
- 固定间隔自动截图
- 本地浏览器截图上传并保存到对象存储

### 进行中 / 未完成

- 网络摄像头真实视频流接入
- 真正的 AI 识别能力
- 图片生命周期清理
- 页面关闭后仍可持续采集
- 更完整的自动化测试体系

---

## 3. 前置要求

### 必需

- Node.js >= 20
- npm >= 10

### 推荐

- Docker Desktop / Docker Engine
- Docker Compose

### 本地开发常用依赖

- PostgreSQL 15+
- Redis 7+
- MinIO

说明：

- PostgreSQL 是后端启动的必需依赖
- Redis 当前已经做成可降级依赖，离线时服务仍可启动，但不会使用缓存
- MinIO 当前也已做成可降级依赖，离线时读取历史对象不会崩，但上传截图类接口会返回明确错误
- 如果要实际验证 USB 自动截图上传，建议启动 MinIO

---

## 4. 默认账号

服务首次启动并执行 seed 后，默认会创建：

| 用户名  | 密码       | 角色     |
| ------- | ---------- | -------- |
| `admin` | `admin123` | 管理员   |
| `user`  | `user123`  | 普通用户 |

---

## 5. 环境变量

根目录可放置 `.env` 文件，未配置时会使用开发默认值。

```env
# Server
PORT=5000
NODE_ENV=development

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=smart_item_tracker
DB_USER=postgres
DB_PASSWORD=postgres

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# MinIO
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET_NAME=item-tracker

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=7d

# CORS
CORS_ORIGIN=http://localhost:3000
```

完整示例见 [`.env.example`](./.env.example)。

---

## 6. 本地开发启动

### 方式 A：最常用的本地开发方式

先启动基础服务：

```bash
docker compose up -d postgres redis minio
```

再安装依赖：

```bash
npm ci
npm ci --prefix server
npm ci --prefix client
```

最后启动前后端开发服务：

```bash
npm run dev
```

启动后默认地址：

- 前端：`http://localhost:3000`
- 后端：`http://localhost:5000`
- 健康检查：`http://localhost:5000/api/health`
- MinIO Console：`http://localhost:9001`

### 方式 B：只启动后端

```bash
npm ci --prefix server
npm run dev --prefix server
```

---

## 7. Docker 运行

一键启动：

```bash
docker compose up -d
```

默认端口：

- 前端：`http://localhost`
- 后端：`http://localhost:5000`
- PostgreSQL：`5432`
- Redis：`6379`
- MinIO API：`9000`
- MinIO Console：`9001`

说明：

- `docker/Dockerfile.client` 当前使用的是 `serve -s dist -l 80`
- `docker/nginx/default.conf` 目前还没有接入当前运行链路

---

## 8. API 现状

当前仓库没有 Swagger 页面，也没有 `/api/docs` 路由。

现有主要接口前缀：

- `/api/auth`
- `/api/cameras`
- `/api/captures`
- `/api/items`
- `/api/dashboard`
- `/api/health`

其中本次新增：

- `POST /api/cameras/:id/captures`
- `GET /api/cameras/:id/captures`
- `GET /api/captures`
- `DELETE /api/captures/:id`
- `POST /api/captures/local-browser`
- `POST /api/captures/:id/recognize`
- `POST /api/captures/:id/detect`

---

## 9. 项目结构

```text
SmartItemTracker/
├─ client/                  # React 前端
│  ├─ src/components/
│  ├─ src/pages/
│  ├─ src/services/
│  └─ src/store/
├─ server/                  # Express 后端
│  ├─ src/config/
│  ├─ src/controllers/
│  ├─ src/middleware/
│  ├─ src/routes/
│  ├─ src/services/
│  └─ src/types/
├─ docker/                  # Docker 构建文件
├─ docs/                    # 文档
├─ docker-compose.yml
├─ .env.example
└─ package.json
```

---

## 10. 常用命令

```bash
# 根目录开发
npm run dev

# 构建前后端
npm run build

# 仅构建后端
npm run build --prefix server

# 仅构建前端
npm run build --prefix client

# 启动全部容器
docker compose up -d

# 关闭全部容器
docker compose down
```

---

## 11. 当前开发建议

现在推荐的开发顺序：

1. 先把 USB 自动截图功能稳定下来
2. 再做截图记录到识别结果的转换
3. 再补网络摄像头真实视频流接入
4. 最后再做真正的 AI 模型识别闭环

不要一开始就直接上模型，否则会被视频接入、存储、运行时稳定性问题反复卡住。
