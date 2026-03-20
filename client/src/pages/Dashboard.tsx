import React, { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Spin, Empty } from 'antd'
import {
  VideoCameraOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import { dashboardApi } from '../services/api'

interface DashboardStats {
  todayRecognitions: number
  totalCameras: number
  onlineCameras: number
  activeAlerts: number
  recognitionTrend: { date: string; count: number }[]
  itemDistribution: { name: string; value: number }[]
  hourlyDistribution: { hour: number; count: number }[]
}

const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<DashboardStats | null>(null)

  useEffect(() => {
    fetchStats()
  }, [])

  const fetchStats = async () => {
    try {
      const res = await dashboardApi.getStats()
      setStats(res.data)
    } catch (error) {
      console.error('Failed to fetch stats:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    )
  }

  if (!stats) {
    return <Empty description="暂无数据" />
  }

  const trendOption = {
    title: { text: '近7天识别趋势' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: stats.recognitionTrend.map((d) => d.date),
    },
    yAxis: { type: 'value' },
    series: [
      {
        type: 'line',
        data: stats.recognitionTrend.map((d) => d.count),
        smooth: true,
        areaStyle: { opacity: 0.3 },
      },
    ],
  }

  const pieOption = {
    title: { text: '物品类型分布' },
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        data: stats.itemDistribution,
        label: {
          show: true,
          formatter: '{b}: {c} ({d}%)',
        },
      },
    ],
  }

  const hourlyOption = {
    title: { text: '24小时识别分布' },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i}:00`),
    },
    yAxis: { type: 'value' },
    series: [
      {
        type: 'bar',
        data: Array.from({ length: 24 }, (_, i) => {
          const found = stats.hourlyDistribution.find((d) => d.hour === i)
          return found ? found.count : 0
        }),
        itemStyle: {
          color: '#1890ff',
        },
      },
    ],
  }

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="今日识别次数"
              value={stats.todayRecognitions}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="摄像头总数"
              value={stats.totalCameras}
              prefix={<VideoCameraOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="在线摄像头"
              value={stats.onlineCameras}
              suffix={`/ ${stats.totalCameras}`}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: stats.onlineCameras === stats.totalCameras ? '#52c41a' : '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="待处理告警"
              value={stats.activeAlerts}
              prefix={<WarningOutlined />}
              valueStyle={{ color: stats.activeAlerts > 0 ? '#ff4d4f' : '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card>
            <ReactECharts option={trendOption} style={{ height: 300 }} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card>
            <ReactECharts option={pieOption} style={{ height: 300 }} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card>
            <ReactECharts option={hourlyOption} style={{ height: 250 }} />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

export default Dashboard