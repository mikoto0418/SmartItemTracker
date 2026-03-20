import React, { useState } from "react";
import {
  Button,
  Dropdown,
  Space,
  message,
  Divider,
  Tag,
  InputNumber,
} from "antd";
import {
  BugOutlined,
  UserOutlined,
  ReloadOutlined,
  DeleteOutlined,
  DatabaseOutlined,
  CameraOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../store/auth";
import { authApi, itemApi, cameraApi } from "../services/api";

const DevTools: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { user, setAuth, logout } = useAuthStore();

  const quickLogin = async (username: string, password: string) => {
    try {
      const res = await authApi.login({ username, password });
      setAuth(res.data.token, res.data.user);
      message.success(`已切换到 ${username}`);
      window.location.reload();
    } catch (error: any) {
      message.error("切换失败: " + error?.error);
    }
  };

  const generateCameras = async (count: number = 5) => {
    try {
      const locations = [
        "客厅",
        "卧室",
        "厨房",
        "书房",
        "阳台",
        "走廊",
        "车库",
        "花园",
      ];
      for (let i = 0; i < count; i++) {
        await cameraApi.createCamera({
          name: `测试摄像头-${i + 1}`,
          rtsp_url: `rtsp://192.168.1.${100 + i}:554/stream`,
          location: locations[i % locations.length],
        });
      }
      message.success(`已生成 ${count} 个摄像头`);
    } catch (error: any) {
      message.error("生成失败: " + error?.error);
    }
  };

  const generateRecords = async (count: number = 20) => {
    try {
      const itemTypes = await itemApi.getTypes();
      const types = itemTypes.data;
      if (!types.length) {
        message.error("请先创建物品类型");
        return;
      }

      // 获取摄像头列表
      const camerasRes = await cameraApi.getCameras({ pageSize: 100 });
      const cameras = camerasRes.data.data;
      if (!cameras.length) {
        message.error("请先创建摄像头");
        return;
      }

      const now = new Date();
      for (let i = 0; i < count; i++) {
        const type = types[Math.floor(Math.random() * types.length)];
        const camera = cameras[Math.floor(Math.random() * cameras.length)];
        const recognizedAt = new Date(
          now.getTime() - Math.random() * 7 * 24 * 60 * 60 * 1000,
        );

        await itemApi.createRecord({
          camera_id: camera.id,
          item_type_id: type.id,
          item_name: `${type.name}-${Math.random().toString(36).slice(2, 6)}`,
          location_desc: camera.location || "未知位置",
          confidence: (0.6 + Math.random() * 0.4).toFixed(2),
        });
      }
      message.success(`已生成 ${count} 条识别记录`);
    } catch (error: any) {
      message.error("生成失败: " + error?.error);
    }
  };

  const clearData = async () => {
    message.success("数据已清空（功能待实现）");
  };

  const [recordCount, setRecordCount] = useState(20);
  const [cameraCount, setCameraCount] = useState(5);

  const items = [
    {
      key: "header",
      label: (
        <div style={{ padding: "8px 0", borderBottom: "1px solid #f3f4f6" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <BugOutlined style={{ color: "#2563eb" }} />
            <span style={{ fontWeight: 600 }}>开发者工具</span>
            <Tag color="orange" style={{ marginLeft: "auto" }}>
              DEV
            </Tag>
          </div>
          <div style={{ fontSize: 12, color: "#9ca3af" }}>
            当前用户: <Tag>{user?.username}</Tag>
            <Tag color={user?.role === "admin" ? "red" : "blue"}>
              {user?.role}
            </Tag>
          </div>
        </div>
      ),
      disabled: true,
    },
    {
      key: "login-title",
      label: (
        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 8 }}>
          <UserOutlined style={{ marginRight: 4 }} />
          快速切换账号
        </div>
      ),
      disabled: true,
    },
    {
      key: "login-admin",
      label: (
        <Space>
          <Button size="small" onClick={() => quickLogin("admin", "admin123")}>
            admin (管理员)
          </Button>
        </Space>
      ),
      disabled: true,
    },
    {
      key: "login-user",
      label: (
        <Space>
          <Button size="small" onClick={() => quickLogin("user", "user123")}>
            user (普通用户)
          </Button>
        </Space>
      ),
      disabled: true,
    },
    { type: "divider" as const },
    {
      key: "data-title",
      label: (
        <div style={{ fontSize: 12, color: "#6b7280" }}>
          <DatabaseOutlined style={{ marginRight: 4 }} />
          生成测试数据
        </div>
      ),
      disabled: true,
    },
    {
      key: "gen-camera",
      label: (
        <Space>
          <CameraOutlined />
          <span>摄像头</span>
          <InputNumber
            size="small"
            min={1}
            max={20}
            value={cameraCount}
            onChange={(v) => setCameraCount(v || 5)}
            style={{ width: 60 }}
          />
          <Button
            size="small"
            type="primary"
            onClick={() => generateCameras(cameraCount)}
          >
            生成
          </Button>
        </Space>
      ),
      disabled: true,
    },
    {
      key: "gen-records",
      label: (
        <Space>
          <FileTextOutlined />
          <span>识别记录</span>
          <InputNumber
            size="small"
            min={1}
            max={100}
            value={recordCount}
            onChange={(v) => setRecordCount(v || 20)}
            style={{ width: 60 }}
          />
          <Button
            size="small"
            type="primary"
            onClick={() => generateRecords(recordCount)}
          >
            生成
          </Button>
        </Space>
      ),
      disabled: true,
    },
    { type: "divider" as const },
    {
      key: "actions",
      label: (
        <Space>
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={clearData}
          >
            清空数据
          </Button>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => window.location.reload()}
          >
            刷新页面
          </Button>
        </Space>
      ),
      disabled: true,
    },
  ];

  return (
    <div
      style={{
        position: "fixed",
        right: 16,
        bottom: 16,
        zIndex: 9999,
      }}
    >
      <Dropdown
        menu={{ items }}
        open={open}
        onOpenChange={setOpen}
        placement="topRight"
        trigger={["click"]}
        overlayStyle={{ width: 320 }}
      >
        <Button
          type="primary"
          shape="circle"
          size="large"
          icon={<BugOutlined />}
          style={{
            boxShadow: "0 4px 12px rgba(37, 99, 235, 0.4)",
          }}
        />
      </Dropdown>
    </div>
  );
};

export default DevTools;
