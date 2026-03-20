import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import App from "./App";
import "./styles/index.css";

const theme = {
  token: {
    colorPrimary: "#2563eb",
    colorPrimaryBg: "#eff6ff",
    colorPrimaryBgHover: "#dbeafe",
    colorPrimaryBorder: "#93c5fd",
    colorPrimaryHover: "#3b82f6",
    colorPrimaryActive: "#1d4ed8",
    colorText: "#1a1a1a",
    colorTextSecondary: "#6b7280",
    colorTextTertiary: "#9ca3af",
    colorTextQuaternary: "#d1d5db",
    colorBgContainer: "#ffffff",
    colorBgElevated: "#ffffff",
    colorBgLayout: "#fafafa",
    colorBorder: "#f3f4f6",
    colorBorderSecondary: "#e5e7eb",
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 6,
    fontSize: 14,
    fontSizeLG: 16,
    fontSizeSM: 12,
    lineHeight: 1.6,
    controlHeight: 40,
    controlHeightLG: 48,
    controlHeightSM: 32,
  },
  components: {
    Layout: {
      headerBg: "#ffffff",
      siderBg: "#ffffff",
      bodyBg: "#fafafa",
      headerHeight: 64,
    },
    Menu: {
      itemBg: "transparent",
      itemSelectedBg: "#eff6ff",
      itemSelectedColor: "#2563eb",
      itemHoverBg: "#f3f4f6",
      itemColor: "#6b7280",
      itemActiveBg: "#eff6ff",
      subMenuItemBg: "transparent",
    },
    Card: {
      headerBg: "transparent",
      boxShadow: "none",
      boxShadowTertiary: "none",
    },
    Table: {
      headerBg: "#fafafa",
      headerColor: "#6b7280",
      rowHoverBg: "#f9fafb",
      borderColor: "#f3f4f6",
    },
    Button: {
      fontWeight: 500,
      primaryShadow: "none",
      defaultShadow: "none",
    },
    Input: {
      activeBorderColor: "#2563eb",
      hoverBorderColor: "#93c5fd",
    },
    Select: {
      optionSelectedBg: "#eff6ff",
    },
    Tag: {
      defaultBg: "#f3f4f6",
      defaultColor: "#6b7280",
    },
  },
};

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider locale={zhCN} theme={theme}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ConfigProvider>
  </React.StrictMode>,
);
