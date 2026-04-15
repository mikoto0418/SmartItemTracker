import React, { useState } from "react";
import { Avatar, Button, Dropdown, Layout, Menu } from "antd";
import {
  DashboardOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PictureOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/auth";

const { Header, Sider, Content } = Layout;

const menuItems = [
  { key: "/", icon: <DashboardOutlined />, label: "数据看板" },
  { key: "/finder", icon: <EnvironmentOutlined />, label: "找东西" },
  { key: "/cameras", icon: <VideoCameraOutlined />, label: "摄像头管理" },
  { key: "/captures", icon: <PictureOutlined />, label: "截图记录" },
  { key: "/records", icon: <FileTextOutlined />, label: "识别记录" },
  { key: "/users", icon: <TeamOutlined />, label: "用户管理" },
  { key: "/settings", icon: <SettingOutlined />, label: "系统设置" },
];

const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const userMenuItems = [
    {
      key: "user",
      icon: <UserOutlined />,
      label: user?.username,
      disabled: true,
    },
    { type: "divider" as const },
    {
      key: "logout",
      icon: <LogoutOutlined />,
      label: "退出登录",
      onClick: handleLogout,
    },
  ];

  return (
    <Layout style={{ height: "100vh", background: "#fafafa" }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={220}
        style={{
          overflow: "auto",
          height: "100vh",
          position: "fixed",
          left: 0,
          top: 0,
          bottom: 0,
          background: "#ffffff",
          borderRight: "1px solid #f3f4f6",
        }}
      >
        <div
          style={{
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "flex-start",
            padding: collapsed ? 0 : "0 24px",
            borderBottom: "1px solid #f3f4f6",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              S
            </div>
            {!collapsed && (
              <span style={{ fontSize: 15, fontWeight: 600, color: "#1a1a1a" }}>
                SmartTracker
              </span>
            )}
          </div>
        </div>

        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: "none", padding: "8px 12px" }}
        />
      </Sider>

      <Layout
        style={{
          marginLeft: collapsed ? 80 : 220,
          transition: "margin-left 0.2s ease",
          background: "#fafafa",
        }}
      >
        <Header
          style={{
            padding: "0 32px",
            background: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "sticky",
            top: 0,
            zIndex: 100,
            borderBottom: "1px solid #f3f4f6",
          }}
        >
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            style={{ color: "#6b7280" }}
          />

          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <Avatar
              size={32}
              style={{
                background: "#eff6ff",
                color: "#2563eb",
                cursor: "pointer",
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              {user?.username?.charAt(0).toUpperCase()}
            </Avatar>
          </Dropdown>
        </Header>

        <Content
          style={{
            margin: 24,
            padding: 0,
            minHeight: 280,
            background: "transparent",
            overflow: "auto",
          }}
        >
          {children}
        </Content>
      </Layout>
    </Layout>
  );
};

export default AppLayout;
