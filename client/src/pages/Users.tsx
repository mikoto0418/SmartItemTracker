import React, { useEffect, useState } from "react";
import {
  Table,
  Button,
  Space,
  Modal,
  Form,
  Input,
  Select,
  Tag,
  message,
  Popconfirm,
  Card,
  Row,
  Col,
  Switch,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  KeyOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { authApi, dashboardApi, cameraApi } from "../services/api";

interface User {
  id: number;
  username: string;
  email: string;
  role: "admin" | "user";
  is_active: boolean;
  last_login: string;
  created_at: string;
}

interface Camera {
  id: number;
  name: string;
}

interface Permission {
  camera_id: number;
  camera_name: string;
  can_view: boolean;
  can_control: boolean;
}

const Users: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form] = Form.useForm();

  const [permModalVisible, setPermModalVisible] = useState(false);
  const [permUserId, setPermUserId] = useState<number | null>(null);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [permissions, setPermissions] = useState<Record<number, Permission>>(
    {},
  );

  useEffect(() => {
    fetchUsers();
  }, [page, search]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await authApi.getUsers({
        page,
        pageSize: 20,
        search: search || undefined,
      });
      setUsers(res.data.data);
      setTotal(res.data.total);
    } catch (error) {
      message.error("获取用户列表失败");
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingUser(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (record: User) => {
    setEditingUser(record);
    form.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await authApi.deleteUser(id);
      message.success("删除成功");
      fetchUsers();
    } catch (error: any) {
      message.error(error?.error || "删除失败");
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingUser) {
        await authApi.updateUser(editingUser.id, values);
        message.success("更新成功");
      } else {
        await authApi.createUser(values);
        message.success("创建成功");
      }
      setModalVisible(false);
      fetchUsers();
    } catch (error) {
      message.error("操作失败");
    }
  };

  const handlePermissions = async (userId: number) => {
    setPermUserId(userId);
    try {
      const [camRes, permRes] = await Promise.all([
        cameraApi.getCameras({ pageSize: 100 }),
        dashboardApi.getUserPermissions(userId),
      ]);
      setCameras(camRes.data.data);

      const permMap: Record<number, Permission> = {};
      permRes.data.forEach((p: Permission) => {
        permMap[p.camera_id] = p;
      });
      setPermissions(permMap);
      setPermModalVisible(true);
    } catch (error) {
      message.error("获取权限信息失败");
    }
  };

  const handlePermChange = (
    cameraId: number,
    field: "can_view" | "can_control",
    value: boolean,
  ) => {
    setPermissions((prev) => ({
      ...prev,
      [cameraId]: {
        ...prev[cameraId],
        camera_id: cameraId,
        [field]: value,
      },
    }));
  };

  const handleSavePermissions = async () => {
    if (!permUserId) return;
    try {
      const permList = Object.values(permissions)
        .filter((p) => p.can_view || p.can_control)
        .map((p) => ({
          camera_id: p.camera_id,
          can_view: p.can_view,
          can_control: p.can_control,
        }));
      await dashboardApi.updateUserPermissions(permUserId, permList);
      message.success("权限更新成功");
      setPermModalVisible(false);
    } catch (error) {
      message.error("权限更新失败");
    }
  };

  const columns: ColumnsType<User> = [
    { title: "ID", dataIndex: "id", width: 80 },
    { title: "用户名", dataIndex: "username" },
    { title: "邮箱", dataIndex: "email" },
    {
      title: "角色",
      dataIndex: "role",
      width: 100,
      render: (role: string) => (
        <Tag color={role === "admin" ? "red" : "blue"}>
          {role === "admin" ? "管理员" : "普通用户"}
        </Tag>
      ),
    },
    {
      title: "状态",
      dataIndex: "is_active",
      width: 80,
      render: (val: boolean) => (
        <Tag color={val ? "green" : "default"}>{val ? "启用" : "禁用"}</Tag>
      ),
    },
    {
      title: "最后登录",
      dataIndex: "last_login",
      width: 180,
      render: (text) => (text ? new Date(text).toLocaleString() : "-"),
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      width: 180,
      render: (text) => new Date(text).toLocaleString(),
    },
    {
      title: "操作",
      width: 250,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<KeyOutlined />}
            onClick={() => handlePermissions(record.id)}
          >
            权限
          </Button>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此用户？"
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
          用户管理
        </h2>
        <p style={{ fontSize: 14, color: "#9ca3af", margin: "4px 0 0 0" }}>
          管理系统用户与访问权限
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
              placeholder="搜索用户名/邮箱"
              allowClear
              onSearch={(val) => {
                setSearch(val);
                setPage(1);
              }}
            />
          </Col>
          <Col xs={24} sm={16} style={{ textAlign: "right" }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              添加用户
            </Button>
          </Col>
        </Row>

        <Table
          columns={columns}
          dataSource={users}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize: 20,
            total,
            onChange: setPage,
            showTotal: (t) => `共 ${t} 条`,
          }}
        />
      </Card>

      <Modal
        title={editingUser ? "编辑用户" : "添加用户"}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: "请输入用户名" }]}
          >
            <Input disabled={!!editingUser} />
          </Form.Item>
          <Form.Item
            name="email"
            label="邮箱"
            rules={[
              { required: true, type: "email", message: "请输入有效邮箱" },
            ]}
          >
            <Input />
          </Form.Item>
          {!editingUser && (
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, min: 6, message: "密码至少6位" }]}
            >
              <Input.Password />
            </Form.Item>
          )}
          <Form.Item name="role" label="角色" initialValue="user">
            <Select
              options={[
                { label: "管理员", value: "admin" },
                { label: "普通用户", value: "user" },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="摄像头访问权限"
        open={permModalVisible}
        onOk={handleSavePermissions}
        onCancel={() => setPermModalVisible(false)}
        width={600}
      >
        <Table
          dataSource={cameras}
          rowKey="id"
          pagination={false}
          columns={[
            { title: "摄像头", dataIndex: "name" },
            {
              title: "查看权限",
              width: 120,
              render: (_, camera) => (
                <Switch
                  checked={permissions[camera.id]?.can_view ?? false}
                  onChange={(val) =>
                    handlePermChange(camera.id, "can_view", val)
                  }
                />
              ),
            },
            {
              title: "控制权限",
              width: 120,
              render: (_, camera) => (
                <Switch
                  checked={permissions[camera.id]?.can_control ?? false}
                  onChange={(val) =>
                    handlePermChange(camera.id, "can_control", val)
                  }
                />
              ),
            },
          ]}
        />
      </Modal>
    </div>
  );
};

export default Users;
