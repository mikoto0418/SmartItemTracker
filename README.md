# SmartItem Tracker Admin

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)
![React](https://img.shields.io/badge/React-18-61dafb)

> 基于 AI 视觉识别的智能物品追踪管理平台，通过摄像头节点实现物品位置实时追踪与历史记录管理。

SmartItem Tracker Admin 是一个企业级的物品追踪管理系统，支持多摄像头节点管理、AI 物品识别记录、数据可视化分析，适用于家庭、办公、仓储等场景的物品定位需求。

---

## 功能特性

- **摄像头节点管理** - 支持 RTSP/HLS 流接入，实时监控节点在线状态与健康指标
- **物品识别记录** - AI 视觉识别物品类型，记录出现位置与时间，支持图片预览
- **数据可视化看板** - ECharts 驱动的多维数据统计图表，直观展示识别趋势
- **用户权限管理** - 基于角色的访问控制，精细化摄像头访问权限配置
- **系统配置中心** - 物品类别、识别阈值、数据保留策略等参数灵活配置

---

## 技术栈

### 前端

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178c6?logo=typescript&logoColor=white)
![Ant Design](https://img.shields.io/badge/Ant%20Design-5-0170fe?logo=antdesign&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)

### 后端

![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-4-010101?logo=socketdotio&logoColor=white)

### 数据存储

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169e1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-dc382d?logo=redis&logoColor=white)
![MinIO](https://img.shields.io/badge/MinIO-c72e49?logo=minio&logoColor=white)

### 开发工具

![Docker](https://img.shields.io/badge/Docker-2496ed?logo=docker&logoColor=white)
![ESLint](https://img.shields.io/badge/ESLint-4b32c3?logo=eslint&logoColor=white)
![Prettier](https://img.shields.io/badge/Prettier-f7b93e?logo=prettier&logoColor=white)

---

## 前置要求

| 依赖           | 版本要求 | 说明              |
| -------------- | -------- | ----------------- |
| Node.js        | >= 20.0  | 推荐使用 LTS 版本 |
| Docker         | >= 24.0  | 用于一键部署      |
| Docker Compose | >= 2.0   | 容器编排          |

**本地开发可选依赖：**

- PostgreSQL 15+
- Redis 7+
- MinIO

---

## 安装与运行

### 方式一：Docker 一键部署（推荐）

```bash
# 克隆项目
git clone [your-repo-url]
cd SmartItemTrackerAdmin

# 启动所有服务
docker-compose up -d

# 查看运行状态
docker-compose ps
```

服务启动后：

- 前端访问：`http://localhost:80`
- 后端 API：`http://localhost:5000`
- MinIO 控制台：`http://localhost:9001`

### 方式二：本地开发

```bash
# 克隆项目
git clone [your-repo-url]
cd SmartItemTrackerAdmin

# 安装依赖
npm install
cd server && npm install
cd ../client && npm install
cd ..

# 配置环境变量
cp .env.example .env
# 编辑 .env 文件，配置数据库连接等信息

# 启动基础服务（PostgreSQL、Redis、MinIO）
docker-compose up -d postgres redis minio

# 启动开发服务器
npm run dev
```

### 默认账号

| 用户名 | 密码     | 角色   |
| ------ | -------- | ------ |
| admin  | admin123 | 管理员 |

---

## 环境变量配置

创建 `.env` 文件并配置以下变量：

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
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin

# JWT
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=7d
```

完整配置参见 `.env.example` 文件。

---

## 项目结构

```
SmartItemTrackerAdmin/
├── client/                      # 前端应用
│   ├── src/
│   │   ├── components/          # 公共组件
│   │   ├── pages/               # 页面组件
│   │   ├── services/            # API 服务封装
│   │   ├── store/               # 状态管理
│   │   └── utils/               # 工具函数
│   └── vite.config.ts           # Vite 配置
│
├── server/                      # 后端服务
│   ├── src/
│   │   ├── config/              # 配置文件
│   │   ├── controllers/         # 控制器
│   │   ├── middleware/          # 中间件
│   │   ├── routes/              # 路由定义
│   │   ├── services/            # 业务逻辑
│   │   └── types/               # TypeScript 类型
│   └── tsconfig.json
│
├── docker/                      # Docker 配置
│   ├── nginx/                   # Nginx 配置
│   ├── Dockerfile.client        # 前端镜像
│   └── Dockerfile.server        # 后端镜像
│
├── docs/                        # 项目文档
├── docker-compose.yml           # 容器编排配置
├── .env.example                 # 环境变量示例
└── package.json                 # 根配置
```

---

## 协作与贡献

我们欢迎所有形式的贡献！请阅读 [贡献指南](./docs/GIT-WORKFLOW.md) 了解详细流程。

### 分支策略

本项目采用 Git Flow 简化版工作流：

| 分支        | 用途         |
| ----------- | ------------ |
| `main`      | 生产环境代码 |
| `develop`   | 开发集成分支 |
| `feature/*` | 功能开发     |
| `hotfix/*`  | 紧急修复     |

### 提交规范

遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

```
feat(camera): add WebRTC preview support
fix(auth): resolve token refresh issue
docs: update API documentation
```

### Pull Request 流程

1. Fork 本仓库
2. 创建功能分支：`git checkout -b feature/your-feature`
3. 提交变更：`git commit -m "feat: your feature"`
4. 推送分支：`git push origin feature/your-feature`
5. 创建 Pull Request 到 `develop` 分支

---

## API 文档

启动服务后访问 Swagger 文档：

```
http://localhost:5000/api/docs
```

[可在此补充 API 端点说明]

---

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。

---

## 联系方式

- 项目维护者：[Your Name]
- 邮箱：[your-email@example.com]
- Issues：[GitHub Issues 链接]

---

## 致谢

感谢以下开源项目：

- [React](https://react.dev/) - 前端框架
- [Ant Design](https://ant.design/) - UI 组件库
- [ECharts](https://echarts.apache.org/) - 数据可视化
- [Express](https://expressjs.com/) - 后端框架
- [PostgreSQL](https://www.postgresql.org/) - 数据库
