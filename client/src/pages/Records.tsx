import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Image,
  Input,
  Modal,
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
  DownloadOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  ReloadOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import DetectionBoxImage from "../components/DetectionBoxImage";
import { itemApi } from "../services/api";

interface ItemRecord {
  id: number;
  camera_id: number;
  camera_name: string;
  camera_location?: string;
  item_type_id: number;
  item_type_name: string;
  item_type_icon: string;
  item_type_color: string;
  item_name: string;
  location_desc: string;
  image_path?: string;
  thumbnail_path?: string;
  confidence: number;
  recognized_at: string;
  source_capture_id?: number | null;
  bbox_x?: number | null;
  bbox_y?: number | null;
  bbox_width?: number | null;
  bbox_height?: number | null;
}

interface ItemType {
  id: number;
  name: string;
  icon: string;
  color: string;
}

interface LatestLocationRecord {
  id: number;
  item_name?: string;
  location_desc?: string;
  confidence: number;
  recognized_at: string;
  camera_name: string;
  camera_location?: string;
  item_type_name: string;
  item_type_color: string;
  image_path?: string;
  bbox_x?: number | null;
  bbox_y?: number | null;
  bbox_width?: number | null;
  bbox_height?: number | null;
}

interface RedetectFieldChange {
  field: "item_type_name" | "item_name" | "location_desc" | "confidence";
  label: string;
  before: string;
  after: string;
}

interface RedetectSnapshot {
  id?: number;
  itemTypeId?: number;
  itemTypeName: string;
  itemName: string;
  locationDesc: string;
  confidence: number;
}

interface RedetectProposal extends RedetectSnapshot {
  ruleName: string;
  reason?: string;
}

interface RedetectPreviewData {
  matched: boolean;
  current: RedetectSnapshot;
  proposed?: RedetectProposal;
  changes?: RedetectFieldChange[];
  hasChanges?: boolean;
  reason?: string;
}

const formatConfidence = (value?: number) =>
  typeof value === "number" ? `${(value * 100).toFixed(1)}%` : "-";

const renderSnapshotCard = (
  title: string,
  snapshot: RedetectSnapshot,
  color?: string,
  highlightMap?: Record<string, boolean>,
) => (
  <Card
    size="small"
    title={title}
    style={{ height: "100%", borderRadius: 12 }}
    bodyStyle={{ padding: 16 }}
  >
    <Space direction="vertical" size={12} style={{ width: "100%" }}>
      <div>
        <Typography.Text type="secondary">物品类型</Typography.Text>
        <div style={{ marginTop: 4 }}>
          <Tag color={color || "blue"}>{snapshot.itemTypeName || "-"}</Tag>
        </div>
      </div>
      <div>
        <Typography.Text type="secondary">物品名称</Typography.Text>
        <div
          style={{
            marginTop: 4,
            color: highlightMap?.item_name ? "#2563eb" : undefined,
            fontWeight: highlightMap?.item_name ? 600 : undefined,
          }}
        >
          {snapshot.itemName || "-"}
        </div>
      </div>
      <div>
        <Typography.Text type="secondary">位置描述</Typography.Text>
        <div
          style={{
            marginTop: 4,
            color: highlightMap?.location_desc ? "#2563eb" : undefined,
            fontWeight: highlightMap?.location_desc ? 600 : undefined,
          }}
        >
          {snapshot.locationDesc || "-"}
        </div>
      </div>
      <div>
        <Typography.Text type="secondary">置信度</Typography.Text>
        <div
          style={{
            marginTop: 4,
            color: highlightMap?.confidence ? "#2563eb" : undefined,
            fontWeight: highlightMap?.confidence ? 600 : undefined,
          }}
        >
          {formatConfidence(snapshot.confidence)}
        </div>
      </div>
    </Space>
  </Card>
);

const Records: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<ItemRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [filters, setFilters] = useState({
    search: "",
    item_type_id: undefined as number | undefined,
    start_date: undefined as string | undefined,
    end_date: undefined as string | undefined,
  });
  const [previewRecord, setPreviewRecord] = useState<ItemRecord | null>(null);
  const [latestLocationLoading, setLatestLocationLoading] = useState(false);
  const [latestLocation, setLatestLocation] =
    useState<LatestLocationRecord | null>(null);
  const [redetectingId, setRedetectingId] = useState<number | null>(null);
  const [applyingRedetect, setApplyingRedetect] = useState(false);
  const [redetectModalRecord, setRedetectModalRecord] =
    useState<ItemRecord | null>(null);
  const [redetectPreview, setRedetectPreview] =
    useState<RedetectPreviewData | null>(null);

  useEffect(() => {
    void fetchItemTypes();
  }, []);

  useEffect(() => {
    void fetchRecords();
  }, [page, filters]);

  useEffect(() => {
    void fetchLatestLocation();
  }, []);

  const fetchItemTypes = async () => {
    try {
      const res = await itemApi.getTypes();
      setItemTypes(res.data || []);
    } catch (error) {
      message.error("获取物品类型失败");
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
      message.error("获取识别记录失败");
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
      void fetchRecords();
      void fetchLatestLocation();
    } catch (error) {
      message.error("删除失败");
    }
  };

  const handlePreviewRedetect = async (record: ItemRecord) => {
    try {
      setRedetectingId(record.id);
      setRedetectModalRecord(record);
      setRedetectPreview(null);
      const res = await itemApi.previewRedetectRecord(record.id);
      setRedetectPreview(res.data);
    } catch (error: any) {
      setRedetectModalRecord(null);
      message.error(error?.error || "重新识别预览失败");
    } finally {
      setRedetectingId(null);
    }
  };

  const handleApplyRedetect = async () => {
    if (
      !redetectModalRecord ||
      !redetectPreview?.matched ||
      !redetectPreview.proposed
    ) {
      return;
    }

    try {
      setApplyingRedetect(true);
      await itemApi.applyRedetectRecord(
        redetectModalRecord.id,
        redetectPreview.proposed,
      );
      message.success("识别记录已更新");
      setRedetectModalRecord(null);
      setRedetectPreview(null);
      setPreviewRecord(null);
      await Promise.all([fetchRecords(), fetchLatestLocation()]);
    } catch (error: any) {
      message.error(error?.error || "应用重新识别结果失败");
    } finally {
      setApplyingRedetect(false);
    }
  };

  const changedFieldMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    (redetectPreview?.changes || []).forEach((item) => {
      map[item.field] = true;
    });
    if (
      redetectPreview?.current?.itemTypeName &&
      redetectPreview?.proposed?.itemTypeName &&
      redetectPreview.current.itemTypeName !==
        redetectPreview.proposed.itemTypeName
    ) {
      map.item_type_name = true;
    }
    return map;
  }, [redetectPreview]);

  const columns: ColumnsType<ItemRecord> = [
    {
      title: "ID",
      dataIndex: "id",
      width: 80,
    },
    {
      title: "截图",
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
      title: "来源",
      dataIndex: "source_capture_id",
      width: 120,
      render: (value) =>
        value ? <Tag color="blue">截图转识别</Tag> : <Tag>直接记录</Tag>,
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
      width: 160,
    },
    {
      title: "位置",
      dataIndex: "location_desc",
      width: 220,
      render: (text) => text || "-",
    },
    {
      title: "置信度",
      dataIndex: "confidence",
      width: 100,
      render: (value) => (
        <Tag color={value >= 0.8 ? "green" : value >= 0.6 ? "orange" : "red"}>
          {formatConfidence(value)}
        </Tag>
      ),
    },
    {
      title: "识别时间",
      dataIndex: "recognized_at",
      width: 180,
      render: (value) => new Date(value).toLocaleString(),
    },
    {
      title: "操作",
      width: 240,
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
            icon={<SyncOutlined />}
            loading={redetectingId === record.id}
            disabled={!record.image_path && !record.thumbnail_path}
            onClick={() => void handlePreviewRedetect(record)}
          >
            重新识别
          </Button>
          <Button
            type="link"
            danger
            icon={<DeleteOutlined />}
            onClick={() => void handleDelete(record.id)}
          >
            删除
          </Button>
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
          识别记录
        </h2>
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
              <Col xs={24} md={14}>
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
                    {latestLocation.location_desc || "未填写位置"}
                  </div>
                  <div style={{ color: "#4b5563" }}>
                    来自 {latestLocation.camera_name}
                    {latestLocation.camera_location
                      ? ` · ${latestLocation.camera_location}`
                      : ""}
                  </div>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>
                    最近识别时间：
                    {new Date(latestLocation.recognized_at).toLocaleString()} ·
                    置信度 {formatConfidence(latestLocation.confidence)}
                  </div>
                </Space>
              </Col>
              <Col xs={24} md={10}>
                <DetectionBoxImage
                  src={latestLocation.image_path}
                  bbox={{
                    x: latestLocation.bbox_x,
                    y: latestLocation.bbox_y,
                    width: latestLocation.bbox_width,
                    height: latestLocation.bbox_height,
                  }}
                  label={
                    latestLocation.item_name || latestLocation.item_type_name
                  }
                  confidence={latestLocation.confidence}
                  maxHeight={260}
                  emptyText="暂无图片"
                />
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
              placeholder="搜索物品名称或位置"
              allowClear
              onSearch={(value) => {
                setFilters((prev) => ({ ...prev, search: value }));
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={4}>
            <Select
              placeholder="物品类型"
              allowClear
              style={{ width: "100%" }}
              onChange={(value) => {
                setFilters((prev) => ({ ...prev, item_type_id: value }));
                setPage(1);
              }}
              options={itemTypes.map((item) => ({
                label: item.name,
                value: item.id,
              }))}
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
                  void fetchRecords();
                  void fetchLatestLocation();
                }}
              >
                刷新
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => void handleExport("csv")}
              >
                导出 CSV
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => void handleExport("xlsx")}
              >
                导出 Excel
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
            showTotal: (value) => `共 ${value} 条`,
          }}
          scroll={{ x: 1450 }}
        />
      </Card>

      <Modal
        title="识别记录详情"
        open={!!previewRecord}
        onCancel={() => setPreviewRecord(null)}
        footer={[
          previewRecord ? (
            <Button
              key="redetect"
              icon={<SyncOutlined />}
              onClick={() => void handlePreviewRedetect(previewRecord)}
              loading={redetectingId === previewRecord.id}
              disabled={
                !previewRecord.image_path && !previewRecord.thumbnail_path
              }
            >
              重新识别
            </Button>
          ) : null,
          <Button key="close" onClick={() => setPreviewRecord(null)}>
            关闭
          </Button>,
        ]}
        width={900}
      >
        {previewRecord ? (
          <Row gutter={16}>
            <Col span={12}>
              <DetectionBoxImage
                src={previewRecord.image_path}
                bbox={{
                  x: previewRecord.bbox_x,
                  y: previewRecord.bbox_y,
                  width: previewRecord.bbox_width,
                  height: previewRecord.bbox_height,
                }}
                label={previewRecord.item_name || previewRecord.item_type_name}
                confidence={previewRecord.confidence}
                maxHeight={480}
              />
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
                {formatConfidence(previewRecord.confidence)}
              </p>
              <p>
                <strong>来源：</strong>
                {previewRecord.source_capture_id ? "截图转识别" : "直接记录"}
              </p>
              <p>
                <strong>识别时间：</strong>
                {new Date(previewRecord.recognized_at).toLocaleString()}
              </p>
            </Col>
          </Row>
        ) : null}
      </Modal>

      <Modal
        title="重新识别确认"
        open={!!redetectModalRecord}
        onCancel={() => {
          if (!applyingRedetect) {
            setRedetectModalRecord(null);
            setRedetectPreview(null);
          }
        }}
        onOk={() => void handleApplyRedetect()}
        okText="确认覆盖"
        cancelText="取消"
        confirmLoading={applyingRedetect}
        okButtonProps={{
          disabled:
            !redetectPreview?.matched ||
            !redetectPreview?.proposed ||
            !redetectPreview?.hasChanges,
        }}
        width={980}
      >
        {redetectModalRecord ? (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <DetectionBoxImage
              src={
                redetectModalRecord.image_path ||
                redetectModalRecord.thumbnail_path
              }
              bbox={{
                x: redetectModalRecord.bbox_x,
                y: redetectModalRecord.bbox_y,
                width: redetectModalRecord.bbox_width,
                height: redetectModalRecord.bbox_height,
              }}
              label={
                redetectModalRecord.item_name ||
                redetectModalRecord.item_type_name
              }
              confidence={redetectModalRecord.confidence}
              maxHeight={320}
            />

            {!redetectPreview ? (
              <div
                style={{
                  padding: "24px 0",
                  textAlign: "center",
                  color: "#6b7280",
                }}
              >
                正在生成重新识别结果…
              </div>
            ) : !redetectPreview.matched || !redetectPreview.proposed ? (
              <Card size="small" style={{ borderRadius: 12 }}>
                <Space direction="vertical" size={8}>
                  <Typography.Text strong>未生成可覆盖的新结果</Typography.Text>
                  <Typography.Text type="secondary">
                    {redetectPreview.reason ||
                      "当前图片未识别到已配置的目标物品。"}
                  </Typography.Text>
                </Space>
              </Card>
            ) : (
              <>
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    {renderSnapshotCard(
                      "当前记录",
                      redetectPreview.current,
                      redetectModalRecord.item_type_color,
                    )}
                  </Col>
                  <Col xs={24} md={12}>
                    {renderSnapshotCard(
                      "重新识别结果",
                      redetectPreview.proposed,
                      redetectModalRecord.item_type_color,
                      changedFieldMap,
                    )}
                  </Col>
                </Row>

                <Card size="small" style={{ borderRadius: 12 }}>
                  <Space
                    direction="vertical"
                    size={12}
                    style={{ width: "100%" }}
                  >
                    <div>
                      <Typography.Text strong>Diff</Typography.Text>
                    </div>
                    {redetectPreview.hasChanges ? (
                      (redetectPreview.changes || []).map((change) => (
                        <div
                          key={change.field}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "120px 1fr 1fr",
                            gap: 12,
                            alignItems: "start",
                          }}
                        >
                          <Typography.Text type="secondary">
                            {change.label}
                          </Typography.Text>
                          <div style={{ color: "#6b7280" }}>
                            {change.before || "-"}
                          </div>
                          <div style={{ color: "#2563eb", fontWeight: 600 }}>
                            {change.after || "-"}
                          </div>
                        </div>
                      ))
                    ) : (
                      <Typography.Text type="secondary">
                        重新识别结果与当前记录一致，无需覆盖。
                      </Typography.Text>
                    )}
                    {redetectPreview.proposed.reason ? (
                      <div>
                        <Typography.Text type="secondary">
                          识别依据：
                        </Typography.Text>
                        <div style={{ marginTop: 4 }}>
                          {redetectPreview.proposed.reason}
                        </div>
                      </div>
                    ) : null}
                  </Space>
                </Card>
              </>
            )}
          </Space>
        ) : null}
      </Modal>
    </div>
  );
};

export default Records;
