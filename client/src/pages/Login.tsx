import React, { useState } from "react";
import { Form, Input, Button, message } from "antd";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/auth";
import { authApi } from "../services/api";

const Login: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  const onFinish = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      const res = await authApi.login(values);
      setAuth(res.data.token, res.data.user);
      message.success("登录成功");
      navigate("/");
    } catch (error: any) {
      message.error(error?.error || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        background: "#fafafa",
      }}
    >
      {/* 左侧品牌区域 */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "#ffffff",
          padding: 48,
        }}
      >
        <div style={{ maxWidth: 400, width: "100%" }}>
          {/* Logo */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginBottom: 48,
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: "#2563eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              S
            </div>
            <span style={{ fontSize: 20, fontWeight: 600, color: "#1a1a1a" }}>
              SmartTracker
            </span>
          </div>

          {/* 标题 */}
          <h1
            style={{
              fontSize: 28,
              fontWeight: 600,
              color: "#1a1a1a",
              margin: "0 0 8px 0",
            }}
          >
            欢迎回来
          </h1>
          <p style={{ fontSize: 15, color: "#6b7280", margin: "0 0 40px 0" }}>
            登录您的账户以继续
          </p>

          {/* 登录表单 */}
          <Form
            name="login"
            onFinish={onFinish}
            autoComplete="off"
            layout="vertical"
            size="large"
          >
            <Form.Item
              name="username"
              label={
                <span
                  style={{ fontSize: 14, fontWeight: 500, color: "#374151" }}
                >
                  用户名
                </span>
              }
              rules={[{ required: true, message: "请输入用户名" }]}
            >
              <Input placeholder="请输入用户名" style={{ borderRadius: 8 }} />
            </Form.Item>

            <Form.Item
              name="password"
              label={
                <span
                  style={{ fontSize: 14, fontWeight: 500, color: "#374151" }}
                >
                  密码
                </span>
              }
              rules={[{ required: true, message: "请输入密码" }]}
            >
              <Input.Password
                placeholder="请输入密码"
                style={{ borderRadius: 8 }}
              />
            </Form.Item>

            <Form.Item style={{ marginTop: 32 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
                block
                style={{
                  height: 48,
                  borderRadius: 8,
                  fontSize: 15,
                  fontWeight: 500,
                }}
              >
                登录
              </Button>
            </Form.Item>
          </Form>

          <div
            style={{
              textAlign: "center",
              color: "#9ca3af",
              fontSize: 13,
              marginTop: 24,
            }}
          >
            默认账号: admin / admin123
          </div>
        </div>
      </div>

      {/* 右侧装饰区域 */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
          padding: 48,
        }}
      >
        <div style={{ maxWidth: 360, textAlign: "center" }}>
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: 20,
              background: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 32px",
              color: "#fff",
              fontSize: 36,
              fontWeight: 600,
            }}
          >
            S
          </div>
          <h2
            style={{
              fontSize: 24,
              fontWeight: 600,
              color: "#1a1a1a",
              margin: "0 0 16px 0",
            }}
          >
            智能物品追踪系统
          </h2>
          <p
            style={{
              fontSize: 15,
              color: "#6b7280",
              lineHeight: 1.8,
              margin: 0,
            }}
          >
            基于 AI 视觉识别的智能物品追踪管理平台，
            <br />
            实现物品位置实时追踪与历史记录管理
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
