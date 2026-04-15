import React, { useEffect, useState } from "react";
import {
  Card,
  Form,
  Input,
  InputNumber,
  Switch,
  Button,
  message,
  Divider,
  Table,
  Tag,
  Modal,
  Space,
  Row,
  Col,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { dashboardApi, itemApi } from "../services/api";
import AutoDetectRulesPanel from "../components/AutoDetectRulesPanel";

interface SystemConfig {
  key: string;
  value: string;
  value_type: string;
  description: string;
  category: string;
}

interface ItemType {
  id: number;
  name: string;
  icon: string;
  color: string;
  description: string;
  is_active: boolean;
}

const Settings: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [configs, setConfigs] = useState<SystemConfig[]>([]);
  const [itemTypes, setItemTypes] = useState<ItemType[]>([]);
  const [typeModalVisible, setTypeModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [typeForm] = Form.useForm();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [configRes, typeRes] = await Promise.all([
        dashboardApi.getConfigs(),
        itemApi.getTypes(),
      ]);
      setConfigs(configRes.data);
      setItemTypes(typeRes.data);
    } catch (error) {
      message.error("获取配置失败");
    } finally {
      setLoading(false);
    }
  };

  const handleConfigChange = async (key: string, value: any) => {
    try {
      await dashboardApi.updateConfig(key, value);
      message.success("配置已更新");
      fetchData();
    } catch (error) {
      message.error("更新失败");
    }
  };

  const handleAddItemType = async () => {
    try {
      const values = await typeForm.validateFields();
      await itemApi.createType(values);
      message.success("添加成功");
      setTypeModalVisible(false);
      typeForm.resetFields();
      fetchData();
    } catch (error) {
      message.error("添加失败");
    }
  };

  const groupedConfigs = configs.reduce(
    (acc, config) => {
      const category = config.category || "other";
      if (!acc[category]) acc[category] = [];
      acc[category].push(config);
      return acc;
    },
    {} as Record<string, SystemConfig[]>,
  );

  const categoryLabels: Record<string, string> = {
    recognition: "识别设置",
    data: "数据管理",
    notification: "通知设置",
    camera: "摄像头设置",
  };

  const renderConfigInput = (config: SystemConfig) => {
    const value =
      config.value_type === "boolean"
        ? config.value === "true"
        : config.value_type === "number"
          ? Number(config.value)
          : config.value;

    if (config.value_type === "boolean") {
      return (
        <Switch
          checked={value as boolean}
          onChange={(checked) => handleConfigChange(config.key, checked)}
        />
      );
    }
    if (config.value_type === "number") {
      return (
        <InputNumber
          value={value as number}
          onChange={(val) => handleConfigChange(config.key, val)}
          style={{ width: 200 }}
        />
      );
    }
    return (
      <Input
        value={value as string}
        onChange={(e) => handleConfigChange(config.key, e.target.value)}
        style={{ width: 300 }}
      />
    );
  };

  return (
    <div>
      {/* 页面标题 */}
      <div style={{ marginBottom: 24 }}>
        <h2
          style={{ fontSize: 20, fontWeight: 600, color: "#1a1a1a", margin: 0 }}
        >
          系统设置
        </h2>
        <p style={{ fontSize: 14, color: "#9ca3af", margin: "4px 0 0 0" }}>
          配置系统参数与物品类型
        </p>
      </div>

      {Object.entries(groupedConfigs).map(([category, items]) => (
        <Card
          key={category}
          title={categoryLabels[category] || category}
          bordered={false}
          style={{ marginBottom: 16, borderRadius: 12 }}
          headStyle={{
            padding: "16px 24px",
            borderBottom: "1px solid #f3f4f6",
          }}
          bodyStyle={{ padding: 24 }}
        >
          {items.map((config) => (
            <Row key={config.key} style={{ marginBottom: 16 }} align="middle">
              <Col span={8}>
                <div style={{ fontWeight: 500 }}>{config.description}</div>
                <div style={{ color: "#999", fontSize: 12 }}>{config.key}</div>
              </Col>
              <Col span={8}>{renderConfigInput(config)}</Col>
            </Row>
          ))}
        </Card>
      ))}

      <Card
        title="物品类型管理"
        bordered={false}
        style={{ borderRadius: 12 }}
        headStyle={{ padding: "16px 24px", borderBottom: "1px solid #f3f4f6" }}
        bodyStyle={{ padding: 24 }}
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setTypeModalVisible(true)}
          >
            添加类型
          </Button>
        }
      >
        <Table
          dataSource={itemTypes}
          rowKey="id"
          pagination={false}
          columns={[
            { title: "ID", dataIndex: "id", width: 80 },
            {
              title: "颜色",
              dataIndex: "color",
              width: 80,
              render: (color) => (
                <div
                  style={{
                    width: 24,
                    height: 24,
                    backgroundColor: color,
                    borderRadius: 4,
                  }}
                />
              ),
            },
            { title: "名称", dataIndex: "name" },
            { title: "图标", dataIndex: "icon" },
            { title: "描述", dataIndex: "description" },
            {
              title: "状态",
              dataIndex: "is_active",
              width: 100,
              render: (val) => (
                <Tag color={val ? "green" : "default"}>
                  {val ? "启用" : "禁用"}
                </Tag>
              ),
            },
          ]}
        />
      </Card>

      <AutoDetectRulesPanel itemTypes={itemTypes} />

      <Modal
        title="添加物品类型"
        open={typeModalVisible}
        onOk={handleAddItemType}
        onCancel={() => setTypeModalVisible(false)}
      >
        <Form form={typeForm} layout="vertical">
          <Form.Item
            name="name"
            label="类型名称"
            rules={[{ required: true, message: "请输入名称" }]}
          >
            <Input placeholder="例如：钥匙" />
          </Form.Item>
          <Form.Item name="icon" label="图标">
            <Input placeholder="例如：key" />
          </Form.Item>
          <Form.Item name="color" label="颜色">
            <Input type="color" style={{ width: 100 }} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Settings;
