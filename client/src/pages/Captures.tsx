import React, { useEffect, useState } from "react";
import {
  Button,
  Card,
  Image,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  message,
} from "antd";
import { DeleteOutlined, ReloadOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { captureApi, cameraApi, itemApi } from "../services/api";
import CaptureDetectConfirmModal, {
  CaptureDetectProposal,
} from "../components/CaptureDetectConfirmModal";
import CapturePromptRetryModal from "../components/CapturePromptRetryModal";

interface CaptureRecord {
  id: number;
  camera_id: number;
  camera_name?: string;
  capture_mode: string;
  image_path?: string;
  thumbnail_path?: string;
  captured_at: string;
  created_at: string;
  item_record_id?: number | null;
  linked_item_name?: string;
  linked_item_type_name?: string;
  detect_status?: "pending" | "failed" | "recognized";
  detect_message?: string | null;
  manual_prompt_hint?: string | null;
}

interface CameraOption {
  id: number;
  name: string;
}

interface ItemType {
  id: number;
  name: string;
  color?: string;
}

const Captures: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<CaptureRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [cameraId, setCameraId] = useState<number | undefined>(undefined);
  const [cameraOptions, setCameraOptions] = useState<CameraOption[]>([]);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [retryVisible, setRetryVisible] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [activeCapture, setActiveCapture] = useState<CaptureRecord | null>(
    null,
  );
  const [confirming, setConfirming] = useState(false);
  const [confirmCapture, setConfirmCapture] = useState<CaptureRecord | null>(
    null,
  );
  const [confirmProposal, setConfirmProposal] =
    useState<CaptureDetectProposal | null>(null);

  useEffect(() => {
    void fetchCameraOptions();
    void fetchItemTypes();
  }, []);

  useEffect(() => {
    void fetchCaptures();
  }, [page, cameraId]);

  const fetchCameraOptions = async () => {
    try {
      const res = await cameraApi.getCameras({ page: 1, pageSize: 100 });
      setCameraOptions(res.data.data);
    } catch (error) {
      message.error("获取摄像头选项失败");
    }
  };

  const fetchItemTypes = async () => {
    try {
      const res = await itemApi.getTypes();
      setItemTypes(
        (res.data || []).map((item: any) => ({
          id: item.id,
          name: item.name,
          color: item.color,
        })),
      );
    } catch (error) {
      message.error("获取物品类型失败");
    }
  };

  const fetchCaptures = async () => {
    setLoading(true);
    try {
      const res = await captureApi.getCaptures({
        page,
        pageSize,
        camera_id: cameraId,
      });
      setRecords(res.data.data);
      setTotal(res.data.total);
    } catch (error) {
      message.error("获取截图记录失败");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await captureApi.deleteCapture(id);
      message.success("删除成功");
      await fetchCaptures();
    } catch (error: any) {
      message.error(error?.error || "删除失败");
    }
  };

  const handleOpenRetry = (record: CaptureRecord) => {
    setActiveCapture(record);
    setRetryVisible(true);
  };

  const handleRetry = async (promptHint?: string) => {
    if (!activeCapture) {
      return;
    }

    try {
      setRetrying(true);
      const res = await captureApi.detectCapturePreview(activeCapture.id, {
        prompt_hint: promptHint || undefined,
      });

      if (res.data?.matched && res.data?.proposed) {
        setRetryVisible(false);
        setConfirmCapture(activeCapture);
        setConfirmProposal(res.data.proposed);
      } else {
        message.info(res.data?.reason || "未识别到目标物品");
      }

      await fetchCaptures();
    } catch (error: any) {
      message.error(error?.error || "重新识别失败");
    } finally {
      setRetrying(false);
    }
  };

  const handleConfirmProposal = async (payload: CaptureDetectProposal) => {
    if (!confirmCapture) {
      return;
    }

    try {
      setConfirming(true);
      await captureApi.applyCaptureDetection(confirmCapture.id, payload);
      message.success("识别记录已生成");
      setConfirmCapture(null);
      setConfirmProposal(null);
      setActiveCapture(null);
      await fetchCaptures();
    } catch (error: any) {
      message.error(error?.error || "确认识别失败");
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelProposal = async () => {
    if (!confirmCapture) {
      return;
    }

    try {
      await captureApi.cancelCaptureDetection(confirmCapture.id);
      setConfirmCapture(null);
      setConfirmProposal(null);
      await fetchCaptures();
    } catch (error: any) {
      message.error(error?.error || "取消识别失败");
    }
  };

  const columns: ColumnsType<CaptureRecord> = [
    {
      title: "截图",
      dataIndex: "thumbnail_path",
      width: 120,
      render: (_, record) =>
        record.image_path ? (
          <Image
            src={record.thumbnail_path || record.image_path}
            alt="capture"
            width={72}
            height={72}
            style={{ objectFit: "cover", borderRadius: 8 }}
          />
        ) : (
          "-"
        ),
    },
    {
      title: "摄像头",
      dataIndex: "camera_name",
      width: 180,
      render: (value) => value || "-",
    },
    {
      title: "采集方式",
      dataIndex: "capture_mode",
      width: 120,
      render: (value) => value || "interval",
    },
    {
      title: "状态",
      width: 280,
      render: (_, record) => {
        if (record.item_record_id) {
          return (
            <Space direction="vertical" size={4}>
              <Tag color="green">已生成识别记录</Tag>
              <span style={{ color: "#6b7280", fontSize: 12 }}>
                {record.linked_item_type_name || "已关联"}
                {record.linked_item_name ? ` / ${record.linked_item_name}` : ""}
              </span>
            </Space>
          );
        }

        if (record.detect_status === "failed") {
          return (
            <Space direction="vertical" size={4}>
              <Tag color="orange">未识别</Tag>
              <span style={{ color: "#6b7280", fontSize: 12 }}>
                {record.detect_message || "可补充提示后重试"}
              </span>
            </Space>
          );
        }

        return <Tag color="blue">待自动识别</Tag>;
      },
    },
    {
      title: "截图时间",
      dataIndex: "captured_at",
      width: 180,
      render: (value) => new Date(value).toLocaleString(),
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
          {!record.item_record_id ? (
            <Button type="link" onClick={() => handleOpenRetry(record)}>
              补充提示
            </Button>
          ) : null}
          <Popconfirm
            title="确定删除这条截图记录？"
            onConfirm={() => void handleDelete(record.id)}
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
      <div style={{ marginBottom: 24 }}>
        <h2
          style={{ fontSize: 20, fontWeight: 600, color: "#1a1a1a", margin: 0 }}
        >
          截图记录
        </h2>
      </div>

      <Card
        bordered={false}
        style={{ borderRadius: 12 }}
        bodyStyle={{ padding: 24 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 16,
          }}
        >
          <Space>
            <Select
              allowClear
              placeholder="按摄像头筛选"
              style={{ width: 260 }}
              value={cameraId}
              onChange={(value) => {
                setCameraId(value);
                setPage(1);
              }}
              options={cameraOptions.map((camera) => ({
                label: camera.name,
                value: camera.id,
              }))}
            />
          </Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void fetchCaptures()}
          >
            刷新
          </Button>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={records}
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: setPage,
            showTotal: (value) => `共 ${value} 条`,
          }}
          scroll={{ x: 1100 }}
        />
      </Card>

      <CapturePromptRetryModal
        open={retryVisible}
        captureImage={
          activeCapture?.image_path || activeCapture?.thumbnail_path
        }
        initialPrompt={activeCapture?.manual_prompt_hint}
        loading={retrying}
        onSubmit={handleRetry}
        onCancel={() => {
          setRetryVisible(false);
          setActiveCapture(null);
        }}
      />

      <CaptureDetectConfirmModal
        open={!!confirmCapture}
        captureImage={
          confirmCapture?.image_path || confirmCapture?.thumbnail_path
        }
        proposal={confirmProposal}
        itemTypes={itemTypes}
        confirming={confirming}
        onConfirm={handleConfirmProposal}
        onCancel={handleCancelProposal}
      />
    </div>
  );
};

export default Captures;
