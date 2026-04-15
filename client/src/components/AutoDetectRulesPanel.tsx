import React, { useEffect, useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { itemApi } from "../services/api";

interface ItemTypeOption {
  id: number;
  name: string;
}

interface AutoDetectRule {
  id: number;
  item_type_id: number;
  item_type_name: string;
  item_type_color?: string;
  display_name: string;
  prompt_hint?: string;
  exclude_hint?: string;
  enabled: boolean;
  confidence_threshold: string | number;
  sort_order: number;
}

const AutoDetectRulesPanel: React.FC<{
  itemTypes: ItemTypeOption[];
}> = ({ itemTypes }) => {
  const [showAdvancedMapping, setShowAdvancedMapping] = useState(false);
  const [rules, setRules] = useState<AutoDetectRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingRule, setEditingRule] = useState<AutoDetectRule | null>(null);
  const [form] = Form.useForm();

  const fetchRules = async () => {
    setLoading(true);
    try {
      const res = await itemApi.getAutoDetectRules();
      setRules(res.data || []);
    } catch (error: any) {
      message.error(error?.error || "获取自动识别规则失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRules();
  }, []);

  const openCreateModal = () => {
    setEditingRule(null);
    setShowAdvancedMapping(false);
    form.resetFields();
    form.setFieldsValue({
      enabled: true,
      confidence_threshold: 0.7,
      sort_order:
        rules.length > 0
          ? Math.max(...rules.map((item) => item.sort_order || 0)) + 10
          : 10,
    });
    setModalVisible(true);
  };

  const openEditModal = (rule: AutoDetectRule) => {
    setEditingRule(rule);
    setShowAdvancedMapping(rule.item_type_name !== rule.display_name);
    form.setFieldsValue({
      item_type_id: rule.item_type_id,
      display_name: rule.display_name,
      prompt_hint: rule.prompt_hint,
      exclude_hint: rule.exclude_hint,
      enabled: rule.enabled,
      confidence_threshold: Number(rule.confidence_threshold),
      sort_order: rule.sort_order,
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        display_name: values.display_name,
        prompt_hint: values.prompt_hint,
        exclude_hint: editingRule?.exclude_hint,
        enabled: values.enabled,
        confidence_threshold: values.confidence_threshold,
        sort_order: values.sort_order,
        ...(showAdvancedMapping && values.item_type_id
          ? { item_type_id: values.item_type_id }
          : {}),
      };

      if (editingRule) {
        await itemApi.updateAutoDetectRule(editingRule.id, payload);
        message.success("规则已更新");
      } else {
        await itemApi.createAutoDetectRule(payload);
        message.success("规则已创建");
      }

      setModalVisible(false);
      setEditingRule(null);
      form.resetFields();
      await fetchRules();
    } catch (error: any) {
      if (!error?.errorFields) {
        message.error(error?.error || "保存规则失败");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ruleId: number) => {
    try {
      await itemApi.deleteAutoDetectRule(ruleId);
      message.success("规则已删除");
      await fetchRules();
    } catch (error: any) {
      message.error(error?.error || "删除规则失败");
    }
  };

  const columns: ColumnsType<AutoDetectRule> = [
    {
      title: "规则名称",
      dataIndex: "display_name",
      width: 180,
    },
    {
      title: "归属类别",
      dataIndex: "item_type_name",
      width: 140,
      render: (value, record) => (
        <Tag color={record.item_type_color || "blue"}>{value}</Tag>
      ),
    },
    {
      title: "启用",
      dataIndex: "enabled",
      width: 100,
      render: (value) => (
        <Tag color={value ? "green" : "default"}>{value ? "启用" : "禁用"}</Tag>
      ),
    },
    {
      title: "阈值",
      dataIndex: "confidence_threshold",
      width: 100,
      render: (value) => Number(value).toFixed(2),
    },
    {
      title: "顺序",
      dataIndex: "sort_order",
      width: 100,
    },
    {
      title: "识别要求",
      dataIndex: "prompt_hint",
      ellipsis: true,
      render: (value) => value || "-",
    },
    {
      title: "操作",
      width: 160,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除这条自动识别规则？"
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
    <Card
      title="自动识别规则"
      bordered={false}
      style={{ marginTop: 16, borderRadius: 12 }}
      headStyle={{ padding: "16px 24px", borderBottom: "1px solid #f3f4f6" }}
      bodyStyle={{ padding: 24 }}
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={openCreateModal}
        >
          添加规则
        </Button>
      }
    >
      <Table
        rowKey="id"
        dataSource={rules}
        loading={loading}
        pagination={false}
        columns={columns}
        scroll={{ x: 980 }}
      />

      <Modal
        title={editingRule ? "编辑自动识别规则" : "添加自动识别规则"}
        open={modalVisible}
        onOk={() => void handleSave()}
        onCancel={() => {
          setModalVisible(false);
          setEditingRule(null);
          setShowAdvancedMapping(false);
          form.resetFields();
        }}
        confirmLoading={saving}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="display_name"
            label="规则名称"
            rules={[{ required: true, message: "请输入规则名称" }]}
          >
            <Input placeholder="例如：未佩戴的眼镜" />
          </Form.Item>

          <Form.Item label="高级映射" style={{ marginBottom: 8 }}>
            <Space direction="vertical" size={4} style={{ width: "100%" }}>
              <Switch
                checked={showAdvancedMapping}
                onChange={setShowAdvancedMapping}
              />
              <Typography.Text type="secondary">
                默认会按规则名称自动绑定或创建同名物品类型
              </Typography.Text>
            </Space>
          </Form.Item>

          {showAdvancedMapping ? (
            <Form.Item
              name="item_type_id"
              label="归属类别（高级）"
              rules={[{ required: true, message: "请选择归属类别" }]}
            >
              <Select
                placeholder="选择归属类别"
                options={itemTypes.map((item) => ({
                  label: item.name,
                  value: item.id,
                }))}
              />
            </Form.Item>
          ) : null}

          <Form.Item name="prompt_hint" label="特殊要求（可选）">
            <Input.TextArea
              rows={3}
              placeholder="例如：未佩戴的眼镜、桌面上的钥匙、黑色双肩包"
            />
          </Form.Item>
          <Typography.Text
            type="secondary"
            style={{ display: "block", marginBottom: 16 }}
          >
            这里只填写这个规则额外需要强调的特殊要求；系统已经内置基础稳定性判断。
          </Typography.Text>

          <Form.Item
            name="confidence_threshold"
            label="置信度阈值"
            rules={[{ required: true, message: "请填写置信度阈值" }]}
          >
            <InputNumber
              min={0}
              max={1}
              step={0.05}
              style={{ width: "100%" }}
            />
          </Form.Item>

          <Form.Item name="sort_order" label="规则顺序">
            <InputNumber step={10} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};

export default AutoDetectRulesPanel;
