import React, { useEffect } from "react";
import { Form, Image, Input, Modal, Space, Typography } from "antd";

const { Text } = Typography;

interface CapturePromptRetryModalProps {
  open: boolean;
  captureImage?: string;
  initialPrompt?: string | null;
  loading?: boolean;
  onSubmit: (promptHint?: string) => Promise<void> | void;
  onCancel: () => void;
}

const CapturePromptRetryModal: React.FC<CapturePromptRetryModalProps> = ({
  open,
  captureImage,
  initialPrompt,
  loading = false,
  onSubmit,
  onCancel,
}) => {
  const [form] = Form.useForm();

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        prompt_hint: initialPrompt || "",
      });
    } else {
      form.resetFields();
    }
  }, [form, initialPrompt, open]);

  return (
    <Modal
      title="补充提示后重新识别"
      open={open}
      onCancel={onCancel}
      onOk={() => {
        void form
          .validateFields()
          .then((values) => onSubmit(values.prompt_hint));
      }}
      okText="重新识别"
      cancelText="取消"
      confirmLoading={loading}
      width={760}
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Text type="secondary">
          这里的补充提示只作用于当前这张截图，不会写入全局自动识别规则。
        </Text>

        {captureImage ? (
          <div
            style={{
              borderRadius: 14,
              overflow: "hidden",
              background: "#f3f4f6",
              display: "flex",
              justifyContent: "center",
              padding: 12,
            }}
          >
            <Image
              src={captureImage}
              preview={false}
              style={{ width: "100%", maxHeight: 280, objectFit: "contain" }}
            />
          </div>
        ) : null}

        <Form form={form} layout="vertical">
          <Form.Item name="prompt_hint" label="补充提示">
            <Input.TextArea
              rows={4}
              placeholder="例如：只看桌面上的钥匙；忽略人物身上的配件；目标在画面右下角"
            />
          </Form.Item>
        </Form>
      </Space>
    </Modal>
  );
};

export default CapturePromptRetryModal;
