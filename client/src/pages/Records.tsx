import React, { useEffect, useState } from "react";
import {
  Table,
  Button,
  Space,
  Card,
  Row,
  Col,
  Select,
  DatePicker,
  Input,
  Tag,
  Image,
  Modal,
  message,
  Empty,
} from "antd";
import {
  DownloadOutlined,
  EyeOutlined,
  DeleteOutlined,
  ReloadOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { itemApi } from "../services/api";

interface ItemRecord {
  id: number;
  camera_id: number;
  camera_name: string;
  item_type_id: number;
  item_type_name: string;
  item_type_icon: string;
  item_type_color: string;
  item_name: string;
  location_desc: string;
  image_path: string;
  thumbnail_path: string;
  confidence: number;
  recognized_at: string;
}

interface ItemType {
  id: number;
  name: string;
  icon: string;
  color: string;
}

interface LatestLocationRecord {
  id: number;
  item_name: string;
  location_desc: string;
  confidence: number;
  recognized_at: string;
  camera_name: string;
  camera_location?: string;
  item_type_name: string;
  item_type_color: string;
  image_path?: string;
}

const Records: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<ItemRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [filters, setFilters] = useState({
    search: "",
    camera_id: undefined as number | undefined,
    item_type_id: undefined as number | undefined,
    start_date: undefined as string | undefined,
    end_date: undefined as string | undefined,
  });
  const [previewRecord, setPreviewRecord] = useState<ItemRecord | null>(null);
  const [latestLocationLoading, setLatestLocationLoading] = useState(false);
  const [latestLocation, setLatestLocation] =
    useState<LatestLocationRecord | null>(null);

  useEffect(() => {
    fetchItemTypes();
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [page, filters]);

  useEffect(() => {
    fetchLatestLocation();
  }, []);

  const fetchItemTypes = async () => {
    try {
      const res = await itemApi.getTypes();
      setItemTypes(res.data);
    } catch (error) {
      console.error("Failed to fetch item types:", error);
    }
  };

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await itemApi.getRecords({
        page,
        pageSize,
        ...filters,
      });
      setRecords(res.data.data);
      setTotal(res.data.total);
    } catch (error) {
      message.error("获取记录失败");
    } finally {
      setLoading(false);
    }
  };

  const fetchLatestLocation = async () => {
    setLatestLocationLoading(true);
    try {
      const res = await itemApi.getLatestLocation({
        item_type_name: "手机",
      });
      setLatestLocation(res.data);
    } catch (error) {
      message.error("获取手机最后位置失败");
    } finally {
      setLatestLocationLoading(false);
    }
  };

  const handleExport = async (format: "csv" | "xlsx") => {
    try {
      const res = await itemApi.exportRecords({
        ...filters,
        format,
      });
      const blob = new Blob([res.data], {
        type:
          format === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `item_records.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      message.success("导出成功");
    } catch (error) {
      message.error("导出失败");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await itemApi.deleteRecord(id);
      message.success("删除成功");
      fetchRecords();
      fetchLatestLocation();
    } catch (error) {
      message.error("删除失败");
    }
  };

  const columns: ColumnsType<ItemRecord> = [
    {
      title: "ID",
      dataIndex: "id",
      width: 80,
    },
    {
      title: "抓拍图",
      dataIndex: "thumbnail_path",
      width: 100,
      render: (path, record) =>
        path ? (
          <Image
            src={path}
            width={60}
            height={45}
            style={{ objectFit: "cover" }}
            preview={{ src: record.image_path || path }}
          />
        ) : (
          "-"
        ),
    },
    {
      title: "物品类型",
      dataIndex: "item_type_name",
      width: 120,
      render: (text, record) => (
        <Tag color={record.item_type_color}>{text}</Tag>
      ),
    },
    {
      title: "物品名称",
      dataIndex: "item_name",
      width: 150,
      render: (text) => text || "-",
    },
    {
      title: "摄像头",
      dataIndex: "camera_name",
      width: 150,
    },
    {
      title: "位置",
      dataIndex: "location_desc",
      width: 200,
      render: (text) => text || "-",
    },
    {
      title: "置信度",
      dataIndex: "confidence",
      width: 100,
      render: (val) => (
        <Tag color={val >= 0.8 ? "green" : val >= 0.6 ? "orange" : "red"}>
          {(val * 100).toFixed(1)}%
        </Tag>
      ),
    },
    {
      title: "识别时间",
      dataIndex: "recognized_at",
      width: 180,
      render: (text) => new Date(text).toLocaleString(),
    },
    {
      title: "操作",
      width: 150,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => setPreviewRecord(record)}
          >
            详情
          </Button>
          <Button
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record.id)}
          >
            删除
          </Button>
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
          识别记录
        </h2>
        <p style={{ fontSize: 14, color: "#9ca3af", margin: "4px 0 0 0" }}>
          查看和管理物品识别历史记录
        </p>
      </div>

      <Card
        bordered={false}
        style={{ borderRadius: 12 }}
        bodyStyle={{ padding: 24 }}
      >
        <Card
          size="small"
          loading={latestLocationLoading}
          style={{
            marginBottom: 16,
            borderRadius: 12,
            background: "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)",
            border: "1px solid #bbf7d0",
          }}
          bodyStyle={{ padding: 20 }}
        >
          {latestLocation ? (
            <Row gutter={[16, 16]} align="middle">
              <Col xs={24} md={16}>
                <Space direction="vertical" size={6}>
                  <Space size={8}>
                    <EnvironmentOutlined style={{ color: "#059669" }} />
                    <span style={{ fontSize: 16, fontWeight: 600 }}>
                      手机最后位置
                    </span>
                    <Tag color={latestLocation.item_type_color}>
                      {latestLocation.item_type_name}
                    </Tag>
                  </Space>
                  <div
                    style={{ fontSize: 24, fontWeight: 600, color: "#065f46" }}
                  >
                    {latestLocation.location_desc || "未填写"}
                  </div>
                  <div style={{ color: "#4b5563" }}>
                    来自 {latestLocation.camera_name}
                    {latestLocation.camera_location
                      ? ` · ${latestLocation.camera_location}`
                      : ""}
                  </div>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>
                    最近识别时间：
                    {new Date(latestLocation.recognized_at).toLocaleString()}
                    {" · "}
                    置信度 {(latestLocation.confidence * 100).toFixed(1)}%
                  </div>
                </Space>
              </Col>
              <Col xs={24} md={8} style={{ textAlign: "right" }}>
                <Button icon={<ReloadOutlined />} onClick={fetchLatestLocation}>
                  刷新最后位置
                </Button>
              </Col>
            </Row>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="还没有手机识别记录"
            />
          )}
        </Card>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={6}>
            <Input.Search
              placeholder="搜索物品名称/位置"
              allowClear
              onSearch={(val) => {
                setFilters((prev) => ({ ...prev, search: val }));
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={4}>
            <Select
              placeholder="物品类型"
              allowClear
              style={{ width: "100%" }}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, item_type_id: val }));
                setPage(1);
              }}
              options={itemTypes.map((t) => ({ label: t.name, value: t.id }))}
            />
          </Col>
          <Col xs={24} sm={6}>
            <DatePicker.RangePicker
              style={{ width: "100%" }}
              onChange={(dates) => {
                setFilters((prev) => ({
                  ...prev,
                  start_date: dates?.[0]?.format("YYYY-MM-DD"),
                  end_date: dates?.[1]?.format("YYYY-MM-DD"),
                }));
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={8} style={{ textAlign: "right" }}>
            <Space>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  fetchRecords();
                  fetchLatestLocation();
                }}
              >
                刷新
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => handleExport("csv")}
              >
                导出CSV
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => handleExport("xlsx")}
              >
                导出Excel
              </Button>
            </Space>
          </Col>
        </Row>

        <Table
          columns={columns}
          dataSource={records}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: setPage,
            showTotal: (t) => `共 ${t} 条`,
          }}
          scroll={{ x: 1300 }}
        />
      </Card>

      <Modal
        title="识别记录详情"
        open={!!previewRecord}
        onCancel={() => setPreviewRecord(null)}
        footer={null}
        width={800}
      >
        {previewRecord && (
          <Row gutter={16}>
            <Col span={12}>
              {previewRecord.image_path && (
                <Image
                  src={previewRecord.image_path}
                  style={{ width: "100%" }}
                />
              )}
            </Col>
            <Col span={12}>
              <p>
                <strong>ID：</strong>
                {previewRecord.id}
              </p>
              <p>
                <strong>物品类型：</strong>
                <Tag color={previewRecord.item_type_color}>
                  {previewRecord.item_type_name}
                </Tag>
              </p>
              <p>
                <strong>物品名称：</strong>
                {previewRecord.item_name || "-"}
              </p>
              <p>
                <strong>摄像头：</strong>
                {previewRecord.camera_name}
              </p>
              <p>
                <strong>位置：</strong>
                {previewRecord.location_desc || "-"}
              </p>
              <p>
                <strong>置信度：</strong>
                {(previewRecord.confidence * 100).toFixed(1)}%
              </p>
              <p>
                <strong>识别时间：</strong>
                {new Date(previewRecord.recognized_at).toLocaleString()}
              </p>
            </Col>
          </Row>
        )}
      </Modal>
    </div>
  );
};

export default Records;
