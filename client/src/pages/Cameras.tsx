import React, { useEffect, useState } from "react";
import {
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import UsbAutoCapturePanel from "../components/UsbAutoCapturePanel";
import { cameraApi } from "../services/api";

const { Title } = Typography;

interface Camera {
  id: number;
  name: string;
  rtsp_url: string;
  hls_url?: string;
  location?: string;
  location_desc?: string;
  status: "online" | "offline" | "error";
  cpu_usage?: number;
  memory_usage?: number;
  is_enabled: boolean;
  created_at: string;
}

const Cameras: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCamera, setEditingCamera] = useState<Camera | null>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    void fetchCameras();
  }, [page, search, statusFilter]);

  const fetchCameras = async () => {
    setLoading(true);
    try {
      const res = await cameraApi.getCameras({
        page,
        pageSize,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setCameras(res.data.data);
      setTotal(res.data.total);
    } catch (error) {
      message.error("获取摄像头列表失败");
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingCamera(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (record: Camera) => {
    setEditingCamera(record);
    form.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await cameraApi.deleteCamera(id);
      message.success("删除成功");
      await fetchCameras();
    } catch (error: any) {
      message.error(error?.error || "删除失败");
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingCamera) {
        await cameraApi.updateCamera(editingCamera.id, values);
        message.success("更新成功");
      } else {
        await cameraApi.createCamera(values);
        message.success("新增成功");
      }
      setModalVisible(false);
      await fetchCameras();
    } catch (error: any) {
      if (!error?.errorFields) {
        message.error(error?.error || "保存失败");
      }
    }
  };

  const columns: ColumnsType<Camera> = [
    {
      title: "ID",
      dataIndex: "id",
      width: 80,
    },
    {
      title: "名称",
      dataIndex: "name",
      width: 180,
    },
    {
      title: "位置",
      dataIndex: "location",
      width: 160,
      render: (value) => value || "-",
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 120,
      render: (value: Camera["status"]) => {
        const colorMap = {
          online: "green",
          offline: "default",
          error: "red",
        };
        const textMap = {
          online: "在线",
          offline: "离线",
          error: "异常",
        };
        return <Tag color={colorMap[value]}>{textMap[value]}</Tag>;
      },
    },
    {
      title: "CPU",
      dataIndex: "cpu_usage",
      width: 100,
      render: (value) =>
        value !== null && value !== undefined ? `${value}%` : "-",
    },
    {
      title: "内存",
      dataIndex: "memory_usage",
      width: 100,
      render: (value) =>
        value !== null && value !== undefined ? `${value}%` : "-",
    },
    {
      title: "启用",
      dataIndex: "is_enabled",
      width: 100,
      render: (value: boolean) => (
        <Tag color={value ? "green" : "default"}>{value ? "是" : "否"}</Tag>
      ),
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      width: 180,
      render: (value) => new Date(value).toLocaleString(),
    },
    {
      title: "操作",
      width: 220,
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
            title="确定删除这个摄像头？"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: "#111827" }}>
          摄像头管理
        </Title>
      </div>

      <UsbAutoCapturePanel />

      <Card
        bordered={false}
        style={{ borderRadius: 14 }}
        bodyStyle={{ padding: 24 }}
      >
        <div style={{ marginBottom: 18 }}>
          <Title level={4} style={{ marginBottom: 4 }}>
            网络摄像头
          </Title>
        </div>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Input.Search
              placeholder="搜索摄像头名称或位置"
              allowClear
              onSearch={(value) => {
                setSearch(value);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={4}>
            <Select
              placeholder="状态筛选"
              allowClear
              style={{ width: "100%" }}
              onChange={(value) => {
                setStatusFilter(value || "");
                setPage(1);
              }}
              options={[
                { label: "在线", value: "online" },
                { label: "离线", value: "offline" },
                { label: "异常", value: "error" },
              ]}
            />
          </Col>
          <Col xs={24} sm={12} style={{ textAlign: "right" }}>
            <Space>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => void fetchCameras()}
              >
                刷新
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleAdd}
              >
                添加网络摄像头
              </Button>
            </Space>
          </Col>
        </Row>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={cameras}
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: setPage,
            showTotal: (value) => `共 ${value} 条`,
          }}
          scroll={{ x: 1200 }}
        />
      </Card>

      <Modal
        title={editingCamera ? "编辑摄像头" : "添加网络摄像头"}
        open={modalVisible}
        onOk={() => void handleSubmit()}
        onCancel={() => setModalVisible(false)}
        width={640}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="摄像头名称"
            rules={[{ required: true, message: "请输入摄像头名称" }]}
          >
            <Input placeholder="例如：客厅摄像头" />
          </Form.Item>

          <Form.Item
            name="rtsp_url"
            label="RTSP 地址"
            rules={[{ required: true, message: "请输入 RTSP 地址" }]}
          >
            <Input placeholder="rtsp://192.168.1.10:554/stream" />
          </Form.Item>

          <Form.Item name="hls_url" label="HLS 地址（可选）">
            <Input placeholder="http://192.168.1.10:8080/hls/index.m3u8" />
          </Form.Item>

          <Form.Item name="location" label="位置">
            <Input placeholder="例如：一楼客厅" />
          </Form.Item>

          <Form.Item name="location_desc" label="位置描述">
            <Input.TextArea rows={3} placeholder="补充摄像头安装位置" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Cameras;
