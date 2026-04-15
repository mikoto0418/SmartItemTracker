import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { EnvironmentOutlined, ReloadOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import DetectionBoxImage from "../components/DetectionBoxImage";
import { itemApi } from "../services/api";

const { Title, Text } = Typography;

interface ItemType {
  id: number;
  name: string;
  color?: string;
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
  item_type_color?: string;
  image_path?: string;
  bbox_x?: number | null;
  bbox_y?: number | null;
  bbox_width?: number | null;
  bbox_height?: number | null;
}

interface ItemRecord {
  id: number;
  camera_name: string;
  location_desc?: string;
  confidence: number;
  recognized_at: string;
  item_name?: string;
  image_path?: string;
  bbox_x?: number | null;
  bbox_y?: number | null;
  bbox_width?: number | null;
  bbox_height?: number | null;
}

const QUICK_ITEMS = ["手机", "钥匙", "眼镜", "遥控器"];

const Finder: React.FC = () => {
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<number | undefined>(
    undefined,
  );
  const [latestLocation, setLatestLocation] =
    useState<LatestLocationRecord | null>(null);
  const [recentRecords, setRecentRecords] = useState<ItemRecord[]>([]);

  const selectedType = useMemo(
    () => itemTypes.find((item) => item.id === selectedTypeId),
    [itemTypes, selectedTypeId],
  );

  const quickTypes = useMemo(() => {
    const matched = QUICK_ITEMS.map((name) =>
      itemTypes.find((item) => item.name === name),
    ).filter(Boolean) as ItemType[];

    return matched.length > 0 ? matched : itemTypes.slice(0, 4);
  }, [itemTypes]);

  const latestVisualRecord = useMemo(() => {
    if (latestLocation?.image_path) {
      return {
        image_path: latestLocation.image_path,
        bbox_x: latestLocation.bbox_x,
        bbox_y: latestLocation.bbox_y,
        bbox_width: latestLocation.bbox_width,
        bbox_height: latestLocation.bbox_height,
        item_name: latestLocation.item_name,
        confidence: latestLocation.confidence,
        item_type_name: latestLocation.item_type_name,
      };
    }

    const fallback = recentRecords.find((item) => item.image_path);
    if (!fallback) {
      return null;
    }

    return {
      image_path: fallback.image_path,
      bbox_x: fallback.bbox_x,
      bbox_y: fallback.bbox_y,
      bbox_width: fallback.bbox_width,
      bbox_height: fallback.bbox_height,
      item_name: fallback.item_name,
      confidence: fallback.confidence,
      item_type_name: selectedType?.name,
    };
  }, [latestLocation, recentRecords, selectedType?.name]);

  const fetchItemTypes = async () => {
    setLoadingTypes(true);
    try {
      const res = await itemApi.getTypes();
      const types = Array.isArray(res.data) ? res.data : [];
      setItemTypes(types);

      if (types.length === 0) {
        setSelectedTypeId(undefined);
        return;
      }

      const preferred = types.find((item) => item.name === "手机") || types[0];
      setSelectedTypeId((current) => current ?? preferred.id);
    } catch (error) {
      message.error("获取物品类型失败");
    } finally {
      setLoadingTypes(false);
    }
  };

  const fetchFinderData = async (type: ItemType) => {
    setLoadingData(true);
    try {
      const [latestRes, recordsRes] = await Promise.all([
        itemApi.getLatestLocation({ item_type_name: type.name }),
        itemApi.getRecords({ page: 1, pageSize: 6, item_type_id: type.id }),
      ]);

      setLatestLocation(latestRes.data || null);
      setRecentRecords(recordsRes.data?.data || []);
    } catch (error) {
      message.error("获取查找结果失败");
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    void fetchItemTypes();
  }, []);

  useEffect(() => {
    if (!selectedType) {
      setLatestLocation(null);
      setRecentRecords([]);
      return;
    }

    void fetchFinderData(selectedType);
  }, [selectedType]);

  const columns: ColumnsType<ItemRecord> = [
    {
      title: "时间",
      dataIndex: "recognized_at",
      width: 180,
      render: (value) => new Date(value).toLocaleString(),
    },
    {
      title: "位置",
      dataIndex: "location_desc",
      render: (value) => value || "-",
    },
    {
      title: "摄像头",
      dataIndex: "camera_name",
      width: 180,
    },
    {
      title: "置信度",
      dataIndex: "confidence",
      width: 120,
      render: (value) => `${(value * 100).toFixed(1)}%`,
    },
  ];

  const handleRefresh = () => {
    if (!selectedType) {
      return;
    }
    void fetchFinderData(selectedType);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: "#111827" }}>
          找东西
        </Title>
      </div>

      <Card
        bordered={false}
        style={{ borderRadius: 14 }}
        bodyStyle={{ padding: 24 }}
      >
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Space wrap size={[12, 12]}>
            {quickTypes.map((item) => (
              <Button
                key={item.id}
                type={selectedTypeId === item.id ? "primary" : "default"}
                onClick={() => setSelectedTypeId(item.id)}
              >
                {item.name}
              </Button>
            ))}
          </Space>

          <div style={{ maxWidth: 280 }}>
            <Select
              style={{ width: "100%" }}
              placeholder="选择物品"
              loading={loadingTypes}
              value={selectedTypeId}
              onChange={setSelectedTypeId}
              options={itemTypes.map((item) => ({
                label: item.name,
                value: item.id,
              }))}
            />
          </div>
        </Space>
      </Card>

      <Spin spinning={loadingData}>
        <Row gutter={[24, 24]}>
          <Col xs={24} xl={16}>
            <Card
              bordered={false}
              style={{ borderRadius: 14 }}
              bodyStyle={{ padding: 24 }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 20,
                }}
              >
                <Title level={4} style={{ margin: 0 }}>
                  最后位置
                </Title>
                <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
                  刷新
                </Button>
              </div>

              {selectedType ? (
                latestLocation ? (
                  <Space
                    direction="vertical"
                    size={14}
                    style={{ width: "100%" }}
                  >
                    <Space size={10}>
                      <EnvironmentOutlined style={{ color: "#059669" }} />
                      <Tag color={latestLocation.item_type_color || "blue"}>
                        {latestLocation.item_type_name}
                      </Tag>
                    </Space>

                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 600,
                        color: "#111827",
                      }}
                    >
                      {latestLocation.location_desc || "未填写位置"}
                    </div>

                    <Text type="secondary">
                      来自 {latestLocation.camera_name}
                      {latestLocation.camera_location
                        ? ` · ${latestLocation.camera_location}`
                        : ""}
                    </Text>

                    <Text type="secondary">
                      最近时间：
                      {new Date(latestLocation.recognized_at).toLocaleString()}
                    </Text>

                    <Text type="secondary">
                      置信度：{(latestLocation.confidence * 100).toFixed(1)}%
                    </Text>

                    <DetectionBoxImage
                      src={latestVisualRecord?.image_path}
                      bbox={{
                        x: latestVisualRecord?.bbox_x,
                        y: latestVisualRecord?.bbox_y,
                        width: latestVisualRecord?.bbox_width,
                        height: latestVisualRecord?.bbox_height,
                      }}
                      label={
                        latestVisualRecord?.item_name ||
                        latestVisualRecord?.item_type_name ||
                        latestLocation.item_type_name
                      }
                      confidence={latestVisualRecord?.confidence}
                      maxHeight={360}
                      emptyText="暂无图片"
                    />
                  </Space>
                ) : (
                  <Empty description={`还没有${selectedType.name}的记录`} />
                )
              ) : (
                <Empty description="先创建物品类型" />
              )}
            </Card>
          </Col>

          <Col xs={24} xl={8}>
            <Card
              bordered={false}
              style={{ borderRadius: 14 }}
              bodyStyle={{ padding: 24, minHeight: 240 }}
            >
              <Title level={4} style={{ marginTop: 0 }}>
                当前物品
              </Title>

              {selectedType ? (
                <Space direction="vertical" size={12}>
                  <Tag color={selectedType.color || "blue"}>
                    {selectedType.name}
                  </Tag>
                </Space>
              ) : (
                <Empty description="没有可选物品" />
              )}
            </Card>
          </Col>
        </Row>

        <Card
          bordered={false}
          style={{ borderRadius: 14, marginTop: 24 }}
          bodyStyle={{ padding: 24 }}
        >
          <Title level={4} style={{ marginTop: 0 }}>
            最近记录
          </Title>

          <Table
            rowKey="id"
            columns={columns}
            dataSource={recentRecords}
            pagination={false}
            locale={{
              emptyText: selectedType
                ? `还没有${selectedType.name}的记录`
                : "暂无记录",
            }}
          />
        </Card>
      </Spin>
    </div>
  );
};

export default Finder;
