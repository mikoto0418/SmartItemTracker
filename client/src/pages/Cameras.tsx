import React, { useEffect, useState } from 'react'
import {
  Table,
  Button,
  Space,
  Modal,
  Form,
  Input,
  Tag,
  message,
  Popconfirm,
  Card,
  Row,
  Col,
  Select,
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { cameraApi } from '../services/api'

interface Camera {
  id: number
  name: string
  rtsp_url: string
  hls_url?: string
  location?: string
  location_desc?: string
  status: 'online' | 'offline' | 'error'
  last_heartbeat?: string
  cpu_usage?: number
  memory_usage?: number
  network_latency?: number
  is_enabled: boolean
  created_at: string
}

const Cameras: React.FC = () => {
  const [loading, setLoading] = useState(false)
  const [cameras, setCameras] = useState<Camera[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [modalVisible, setModalVisible] = useState(false)
  const [editingCamera, setEditingCamera] = useState<Camera | null>(null)
  const [form] = Form.useForm()

  useEffect(() => {
    fetchCameras()
  }, [page, search, statusFilter])

  const fetchCameras = async () => {
    setLoading(true)
    try {
      const res = await cameraApi.getCameras({
        page,
        pageSize,
        search: search || undefined,
        status: statusFilter || undefined,
      })
      setCameras(res.data.data)
      setTotal(res.data.total)
    } catch (error) {
      message.error('获取摄像头列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleAdd = () => {
    setEditingCamera(null)
    form.resetFields()
    setModalVisible(true)
  }

  const handleEdit = (record: Camera) => {
    setEditingCamera(record)
    form.setFieldsValue(record)
    setModalVisible(true)
  }

  const handleDelete = async (id: number) => {
    try {
      await cameraApi.deleteCamera(id)
      message.success('删除成功')
      fetchCameras()
    } catch (error) {
      message.error('删除失败')
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      if (editingCamera) {
        await cameraApi.updateCamera(editingCamera.id, values)
        message.success('更新成功')
      } else {
        await cameraApi.createCamera(values)
        message.success('添加成功')
      }
      setModalVisible(false)
      fetchCameras()
    } catch (error) {
      message.error('操作失败')
    }
  }

  const columns: ColumnsType<Camera> = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 80,
    },
    {
      title: '名称',
      dataIndex: 'name',
    },
    {
      title: '位置',
      dataIndex: 'location',
      render: (text) => text || '-',
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (status: string) => {
        const colorMap: Record<string, string> = {
          online: 'green',
          offline: 'default',
          error: 'red',
        }
        const textMap: Record<string, string> = {
          online: '在线',
          offline: '离线',
          error: '异常',
        }
        return <Tag color={colorMap[status]}>{textMap[status]}</Tag>
      },
    },
    {
      title: 'CPU',
      dataIndex: 'cpu_usage',
      width: 80,
      render: (val) => (val !== null ? `${val}%` : '-'),
    },
    {
      title: '内存',
      dataIndex: 'memory_usage',
      width: 80,
      render: (val) => (val !== null ? `${val}%` : '-'),
    },
    {
      title: '启用',
      dataIndex: 'is_enabled',
      width: 80,
      render: (val) => (
        <Tag color={val ? 'green' : 'default'}>{val ? '是' : '否'}</Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 180,
      render: (text) => new Date(text).toLocaleString(),
    },
    {
      title: '操作',
      width: 200,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => handleEdit(record)}
          >
            查看
          </Button>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此摄像头？"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Card>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Input.Search
              placeholder="搜索名称/位置"
              allowClear
              onSearch={(val) => {
                setSearch(val)
                setPage(1)
              }}
            />
          </Col>
          <Col xs={24} sm={4}>
            <Select
              placeholder="状态筛选"
              allowClear
              style={{ width: '100%' }}
              onChange={(val) => {
                setStatusFilter(val || '')
                setPage(1)
              }}
              options={[
                { label: '在线', value: 'online' },
                { label: '离线', value: 'offline' },
                { label: '异常', value: 'error' },
              ]}
            />
          </Col>
          <Col xs={24} sm={12} style={{ textAlign: 'right' }}>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={fetchCameras}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
                添加摄像头
              </Button>
            </Space>
          </Col>
        </Row>

        <Table
          columns={columns}
          dataSource={cameras}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: setPage,
            showTotal: (t) => `共 ${t} 条`,
          }}
          scroll={{ x: 1200 }}
        />
      </Card>

      <Modal
        title={editingCamera ? '编辑摄像头' : '添加摄像头'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="摄像头名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="例如：客厅摄像头" />
          </Form.Item>
          <Form.Item
            name="rtsp_url"
            label="RTSP地址"
            rules={[{ required: true, message: '请输入RTSP地址' }]}
          >
            <Input placeholder="rtsp://192.168.1.100:554/stream" />
          </Form.Item>
          <Form.Item name="hls_url" label="HLS地址（可选）">
            <Input placeholder="http://192.168.1.100:8080/hls/stream.m3u8" />
          </Form.Item>
          <Form.Item name="location" label="位置">
            <Input placeholder="例如：一楼客厅" />
          </Form.Item>
          <Form.Item name="location_desc" label="位置描述">
            <Input.TextArea placeholder="详细描述摄像头位置" rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default Cameras