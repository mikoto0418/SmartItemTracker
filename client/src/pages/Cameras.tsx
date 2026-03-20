import React, { useEffect, useState, useRef, useCallback } from "react";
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
  Tabs,
  Divider,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  ReloadOutlined,
  CameraOutlined,
  StopOutlined,
  MobileOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { cameraApi } from "../services/api";

interface Camera {
  id: number;
  name: string;
  rtsp_url: string;
  hls_url?: string;
  location?: string;
  location_desc?: string;
  status: "online" | "offline" | "error";
  last_heartbeat?: string;
  cpu_usage?: number;
  memory_usage?: number;
  network_latency?: number;
  is_enabled: boolean;
  created_at: string;
}

interface CameraDevice {
  deviceId: string;
  label: string;
}

const Cameras: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCamera, setEditingCamera] = useState<Camera | null>(null);
  const [form] = Form.useForm();

  // 本地摄像头相关状态
  const [localCameraVisible, setLocalCameraVisible] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>("");
  const [isCameraActive, setIsCameraActive] = useState(false);

  useEffect(() => {
    fetchCameras();
  }, [page, search, statusFilter]);

  // 获取可用摄像头列表
  const getDevices = useCallback(async () => {
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = allDevices
        .filter((d) => d.kind === "videoinput")
        .map((d) => ({
          deviceId: d.deviceId,
          label: d.label || `摄像头 ${d.deviceId.slice(0, 8)}`,
        }));
      setDevices(videoDevices);
      if (videoDevices.length > 0 && !selectedDevice) {
        setSelectedDevice(videoDevices[0].deviceId);
      }
    } catch (err) {
      message.error("获取摄像头列表失败");
    }
  }, [selectedDevice]);

  // 启动本地摄像头
  const startLocalCamera = useCallback(async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDevice
          ? { deviceId: { exact: selectedDevice } }
          : { facingMode: "environment" },
        audio: false,
      };

      const mediaStream =
        await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      setIsCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }

      message.success("摄像头已启动");
    } catch (err: any) {
      if (err.name === "NotAllowedError") {
        message.error("请允许浏览器访问摄像头权限");
      } else {
        message.error("启动摄像头失败: " + err.message);
      }
    }
  }, [selectedDevice]);

  // 停止本地摄像头
  const stopLocalCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
      setIsCameraActive(false);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      message.info("摄像头已停止");
    }
  }, [stream]);

  // 清理摄像头资源
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  // 打开本地摄像头面板
  const handleOpenLocalCamera = () => {
    setLocalCameraVisible(true);
    getDevices();
  };

  // 关闭本地摄像头面板
  const handleCloseLocalCamera = () => {
    stopLocalCamera();
    setLocalCameraVisible(false);
  };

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
      fetchCameras();
    } catch (error) {
      message.error("删除失败");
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
        message.success("添加成功");
      }
      setModalVisible(false);
      fetchCameras();
    } catch (error) {
      message.error("操作失败");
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
    },
    {
      title: "位置",
      dataIndex: "location",
      render: (text) => text || "-",
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 100,
      render: (status: string) => {
        const colorMap: Record<string, string> = {
          online: "green",
          offline: "default",
          error: "red",
        };
        const textMap: Record<string, string> = {
          online: "在线",
          offline: "离线",
          error: "异常",
        };
        return <Tag color={colorMap[status]}>{textMap[status]}</Tag>;
      },
    },
    {
      title: "CPU",
      dataIndex: "cpu_usage",
      width: 80,
      render: (val) => (val !== null ? `${val}%` : "-"),
    },
    {
      title: "内存",
      dataIndex: "memory_usage",
      width: 80,
      render: (val) => (val !== null ? `${val}%` : "-"),
    },
    {
      title: "启用",
      dataIndex: "is_enabled",
      width: 80,
      render: (val) => (
        <Tag color={val ? "green" : "default"}>{val ? "是" : "否"}</Tag>
      ),
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      width: 180,
      render: (text) => new Date(text).toLocaleString(),
    },
    {
      title: "操作",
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
  ];

  return (
    <div>
      {/* 页面标题 */}
      <div style={{ marginBottom: 24 }}>
        <h2
          style={{ fontSize: 20, fontWeight: 600, color: "#1a1a1a", margin: 0 }}
        >
          摄像头管理
        </h2>
        <p style={{ fontSize: 14, color: "#9ca3af", margin: "4px 0 0 0" }}>
          管理摄像头节点与实时预览
        </p>
      </div>

      <Card
        bordered={false}
        style={{ borderRadius: 12 }}
        bodyStyle={{ padding: 24 }}
      >
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Input.Search
              placeholder="搜索名称/位置"
              allowClear
              onSearch={(val) => {
                setSearch(val);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={4}>
            <Select
              placeholder="状态筛选"
              allowClear
              style={{ width: "100%" }}
              onChange={(val) => {
                setStatusFilter(val || "");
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
              <Button icon={<ReloadOutlined />} onClick={fetchCameras}>
                刷新
              </Button>
              <Button icon={<MobileOutlined />} onClick={handleOpenLocalCamera}>
                本地摄像头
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

      {/* 添加/编辑网络摄像头 */}
      <Modal
        title={editingCamera ? "编辑摄像头" : "添加网络摄像头"}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={600}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="摄像头名称"
            rules={[{ required: true, message: "请输入名称" }]}
          >
            <Input placeholder="例如：客厅摄像头" />
          </Form.Item>
          <Form.Item
            name="rtsp_url"
            label="RTSP地址"
            rules={[{ required: true, message: "请输入RTSP地址" }]}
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

      {/* 本地摄像头预览 */}
      <Modal
        title="本地摄像头预览"
        open={localCameraVisible}
        onCancel={handleCloseLocalCamera}
        footer={null}
        width={720}
      >
        <div style={{ marginBottom: 16 }}>
          <Space>
            <Select
              style={{ width: 300 }}
              placeholder="选择摄像头"
              value={selectedDevice}
              onChange={setSelectedDevice}
              options={devices.map((d) => ({
                label: d.label,
                value: d.deviceId,
              }))}
              disabled={isCameraActive}
            />
            <Button
              type={isCameraActive ? "default" : "primary"}
              icon={<CameraOutlined />}
              onClick={isCameraActive ? stopLocalCamera : startLocalCamera}
              danger={isCameraActive}
            >
              {isCameraActive ? "停止" : "启动"}
            </Button>
          </Space>
        </div>

        <div
          style={{
            position: "relative",
            width: "100%",
            backgroundColor: "#000",
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "100%",
              display: isCameraActive ? "block" : "none",
            }}
          />
          {!isCameraActive && (
            <div
              style={{
                width: "100%",
                height: 360,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#666",
              }}
            >
              点击"启动"按钮开启摄像头
            </div>
          )}
        </div>

        <Divider />
        <div style={{ color: "#999", fontSize: 12 }}>
          <p>提示：本地摄像头通过浏览器 WebRTC 接入，可用于实时预览和截图。</p>
          <p>手机摄像头：使用手机浏览器访问本页面，选择后置摄像头即可。</p>
        </div>
      </Modal>
    </div>
  );
};

export default Cameras;
