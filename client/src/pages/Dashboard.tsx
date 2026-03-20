import React, { useEffect, useState } from "react";
import { Row, Col, Card, Spin, Empty } from "antd";
import ReactECharts from "echarts-for-react";
import { dashboardApi } from "../services/api";

interface DashboardStats {
  todayRecognitions: number;
  totalCameras: number;
  onlineCameras: number;
  activeAlerts: number;
  recognitionTrend: { date: string; count: number }[];
  itemDistribution: { name: string; value: number }[];
  hourlyDistribution: { hour: number; count: number }[];
}

const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const res = await dashboardApi.getStats();
      setStats(res.data);
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: 100 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!stats) {
    return <Empty description="暂无数据" />;
  }

  const statCards = [
    {
      title: "今日识别",
      value: stats.todayRecognitions,
      suffix: "次",
      color: "#2563eb",
      bgColor: "#eff6ff",
    },
    {
      title: "摄像头总数",
      value: stats.totalCameras,
      suffix: "个",
      color: "#059669",
      bgColor: "#ecfdf5",
    },
    {
      title: "在线状态",
      value: stats.onlineCameras,
      suffix: `/${stats.totalCameras}`,
      color: stats.onlineCameras === stats.totalCameras ? "#059669" : "#d97706",
      bgColor:
        stats.onlineCameras === stats.totalCameras ? "#ecfdf5" : "#fffbeb",
    },
    {
      title: "待处理告警",
      value: stats.activeAlerts,
      suffix: "条",
      color: stats.activeAlerts > 0 ? "#dc2626" : "#059669",
      bgColor: stats.activeAlerts > 0 ? "#fef2f2" : "#ecfdf5",
    },
  ];

  const trendOption = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#fff",
      borderColor: "#f3f4f6",
      borderWidth: 1,
      textStyle: { color: "#1a1a1a" },
    },
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: {
      type: "category",
      data: stats.recognitionTrend.map((d) => d.date),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "#9ca3af" },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: "#f3f4f6" } },
      axisLabel: { color: "#9ca3af" },
    },
    series: [
      {
        type: "line",
        data: stats.recognitionTrend.map((d) => d.count),
        smooth: true,
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { color: "#2563eb", width: 2 },
        itemStyle: { color: "#2563eb" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(37, 99, 235, 0.15)" },
              { offset: 1, color: "rgba(37, 99, 235, 0.02)" },
            ],
          },
        },
      },
    ],
  };

  const pieOption = {
    tooltip: {
      trigger: "item",
      backgroundColor: "#fff",
      borderColor: "#f3f4f6",
      borderWidth: 1,
      textStyle: { color: "#1a1a1a" },
    },
    series: [
      {
        type: "pie",
        radius: ["50%", "75%"],
        center: ["50%", "50%"],
        data: stats.itemDistribution,
        label: { show: false },
        emphasis: {
          label: { show: true, fontSize: 14, fontWeight: 500 },
        },
        itemStyle: {
          borderRadius: 4,
          borderColor: "#fff",
          borderWidth: 2,
        },
        color: [
          "#2563eb",
          "#3b82f6",
          "#60a5fa",
          "#93c5fd",
          "#bfdbfe",
          "#dbeafe",
        ],
      },
    ],
  };

  const hourlyOption = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#fff",
      borderColor: "#f3f4f6",
      borderWidth: 1,
      textStyle: { color: "#1a1a1a" },
    },
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: {
      type: "category",
      data: Array.from({ length: 24 }, (_, i) => `${i}`),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "#9ca3af" },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: "#f3f4f6" } },
      axisLabel: { color: "#9ca3af" },
    },
    series: [
      {
        type: "bar",
        data: Array.from({ length: 24 }, (_, i) => {
          const found = stats.hourlyDistribution.find((d) => d.hour === i);
          return found ? found.count : 0;
        }),
        barWidth: 12,
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: "#bfdbfe",
        },
        emphasis: {
          itemStyle: { color: "#2563eb" },
        },
      },
    ],
  };

  return (
    <div>
      {/* 页面标题 */}
      <div style={{ marginBottom: 24 }}>
        <h2
          style={{ fontSize: 20, fontWeight: 600, color: "#1a1a1a", margin: 0 }}
        >
          数据看板
        </h2>
        <p style={{ fontSize: 14, color: "#9ca3af", margin: "4px 0 0 0" }}>
          实时监控系统运行状态
        </p>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]}>
        {statCards.map((item, index) => (
          <Col xs={24} sm={12} lg={6} key={index}>
            <Card
              bordered={false}
              style={{ background: "#fff", borderRadius: 12 }}
              bodyStyle={{ padding: 24 }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div
                    style={{ fontSize: 13, color: "#6b7280", marginBottom: 8 }}
                  >
                    {item.title}
                  </div>
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 600,
                      color: item.color,
                      lineHeight: 1,
                    }}
                  >
                    {item.value}
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 400,
                        marginLeft: 4,
                        color: "#9ca3af",
                      }}
                    >
                      {item.suffix}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: item.bgColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 4,
                      background: item.color,
                    }}
                  />
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* 图表区域 */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card
            title="识别趋势"
            bordered={false}
            style={{ borderRadius: 12 }}
            headStyle={{
              padding: "16px 24px",
              borderBottom: "1px solid #f3f4f6",
            }}
            bodyStyle={{ padding: "16px 12px" }}
          >
            <ReactECharts option={trendOption} style={{ height: 280 }} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            title="物品分布"
            bordered={false}
            style={{ borderRadius: 12 }}
            headStyle={{
              padding: "16px 24px",
              borderBottom: "1px solid #f3f4f6",
            }}
            bodyStyle={{ padding: "16px 12px" }}
          >
            <ReactECharts option={pieOption} style={{ height: 280 }} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card
            title="24小时分布"
            bordered={false}
            style={{ borderRadius: 12 }}
            headStyle={{
              padding: "16px 24px",
              borderBottom: "1px solid #f3f4f6",
            }}
            bodyStyle={{ padding: "16px 12px" }}
          >
            <ReactECharts option={hourlyOption} style={{ height: 220 }} />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Dashboard;
