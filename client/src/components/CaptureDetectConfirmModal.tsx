import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  Col,
  Image,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";

const { Text } = Typography;

export interface CaptureDetectProposal {
  ruleName?: string;
  itemTypeId: number;
  itemTypeName: string;
  itemName: string;
  locationDesc: string;
  confidence: number;
  reason?: string;
}

interface ItemTypeOption {
  id: number;
  name: string;
  color?: string;
}

interface CaptureDetectConfirmModalProps {
  open: boolean;
  captureImage?: string;
  proposal: CaptureDetectProposal | null;
  itemTypes: ItemTypeOption[];
  confirming?: boolean;
  onConfirm: (payload: CaptureDetectProposal) => Promise<void> | void;
  onCancel: () => Promise<void> | void;
}

const AUTO_CONFIRM_MS = 5000;
const FLOATING_WIDTH = 430;
const FLOATING_RIGHT = 24;
const FLOATING_BOTTOM = 24;
const VIEWPORT_PADDING = 8;

const formatConfidence = (value?: number) =>
  typeof value === "number" ? `${(value * 100).toFixed(1)}%` : "-";

const CaptureDetectConfirmModal: React.FC<CaptureDetectConfirmModalProps> = ({
  open,
  captureImage,
  proposal,
  itemTypes,
  confirming = false,
  onConfirm,
  onCancel,
}) => {
  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedItemTypeId, setSelectedItemTypeId] = useState<
    number | undefined
  >(undefined);
  const [remainingMs, setRemainingMs] = useState(AUTO_CONFIRM_MS);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const autoTriggeredRef = useRef(false);
  const floatingRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerX: number;
    pointerY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !proposal) {
      setDetailVisible(false);
      setSelectedItemTypeId(undefined);
      setRemainingMs(AUTO_CONFIRM_MS);
      setDragOffset({ x: 0, y: 0 });
      setDragging(false);
      autoTriggeredRef.current = false;
      return;
    }

    setDetailVisible(false);
    setSelectedItemTypeId(proposal.itemTypeId);
    setRemainingMs(AUTO_CONFIRM_MS);
    setDragOffset({ x: 0, y: 0 });
    setDragging(false);
    autoTriggeredRef.current = false;
  }, [open, proposal]);

  const selectedItemType = useMemo(
    () => itemTypes.find((item) => item.id === selectedItemTypeId),
    [itemTypes, selectedItemTypeId],
  );

  const finalPayload = useMemo(() => {
    if (!proposal) {
      return null;
    }

    return {
      ...proposal,
      itemTypeId: selectedItemType?.id || proposal.itemTypeId,
      itemTypeName: selectedItemType?.name || proposal.itemTypeName,
      itemName:
        selectedItemType && selectedItemType.id !== proposal.itemTypeId
          ? selectedItemType.name
          : proposal.itemName,
    };
  }, [proposal, selectedItemType]);

  useEffect(() => {
    if (!open || !proposal || detailVisible || confirming) {
      return;
    }

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const nextRemaining = Math.max(
        0,
        AUTO_CONFIRM_MS - (Date.now() - startedAt),
      );
      setRemainingMs(nextRemaining);

      if (nextRemaining === 0 && !autoTriggeredRef.current && finalPayload) {
        autoTriggeredRef.current = true;
        void onConfirm(finalPayload);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [confirming, detailVisible, finalPayload, onConfirm, open, proposal]);

  const progressPercent = Math.max(
    0,
    Math.min(100, (remainingMs / AUTO_CONFIRM_MS) * 100),
  );

  const handleDragStart = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!open || detailVisible) {
      return;
    }

    event.preventDefault();
    dragStateRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      offsetX: dragOffset.x,
      offsetY: dragOffset.y,
    };
    setDragging(true);
  };

  useEffect(() => {
    if (!dragging) {
      return;
    }

    const handlePointerMove = (event: MouseEvent) => {
      if (!dragStateRef.current) {
        return;
      }

      const dialogWidth = floatingRef.current?.offsetWidth || FLOATING_WIDTH;
      const dialogHeight = floatingRef.current?.offsetHeight || 260;
      const baseLeft = window.innerWidth - dialogWidth - FLOATING_RIGHT;
      const baseTop = window.innerHeight - dialogHeight - FLOATING_BOTTOM;
      const rawX =
        dragStateRef.current.offsetX +
        (event.clientX - dragStateRef.current.pointerX);
      const rawY =
        dragStateRef.current.offsetY +
        (event.clientY - dragStateRef.current.pointerY);

      const nextLeft = Math.min(
        Math.max(baseLeft + rawX, VIEWPORT_PADDING),
        Math.max(
          VIEWPORT_PADDING,
          window.innerWidth - dialogWidth - VIEWPORT_PADDING,
        ),
      );
      const nextTop = Math.min(
        Math.max(baseTop + rawY, VIEWPORT_PADDING),
        Math.max(
          VIEWPORT_PADDING,
          window.innerHeight - dialogHeight - VIEWPORT_PADDING,
        ),
      );

      setDragOffset({
        x: nextLeft - baseLeft,
        y: nextTop - baseTop,
      });
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
      setDragging(false);
      document.body.style.userSelect = "";
    };

    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      document.body.style.userSelect = "";
    };
  }, [dragging]);

  return (
    <>
      {open && !detailVisible && proposal ? (
        <div
          ref={floatingRef}
          style={{
            position: "fixed",
            right: FLOATING_RIGHT,
            bottom: FLOATING_BOTTOM,
            width: FLOATING_WIDTH,
            zIndex: 1100,
            transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              overflow: "hidden",
              borderRadius: 18,
              boxShadow: "0 18px 40px rgba(15, 23, 42, 0.16)",
              border: "1px solid rgba(226, 232, 240, 0.95)",
            }}
          >
            <div
              style={{
                height: 8,
                background: "#dbeafe",
                borderRadius: 999,
                overflow: "hidden",
                margin: "14px 16px 0",
              }}
            >
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: "100%",
                  borderRadius: 999,
                  background:
                    "linear-gradient(90deg, #2563eb 0%, #60a5fa 100%)",
                  transition: "width 100ms linear",
                }}
              />
            </div>

            <div style={{ padding: "16px 18px 18px" }}>
              <div
                onMouseDown={handleDragStart}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 16,
                  marginBottom: 14,
                  cursor: dragging ? "grabbing" : "grab",
                }}
              >
                <div>
                  <div
                    style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}
                  >
                    已识别到物品
                  </div>
                  <div style={{ marginTop: 6, color: "#6b7280", fontSize: 13 }}>
                    5 秒后自动确认入库
                  </div>
                </div>
                <div
                  style={{ color: "#2563eb", fontSize: 12, fontWeight: 700 }}
                >
                  {(remainingMs / 1000).toFixed(1)}s
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "84px 1fr",
                  gap: 12,
                  alignItems: "center",
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 14,
                    overflow: "hidden",
                    background: "#f3f4f6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {captureImage ? (
                    <Image
                      src={captureImage}
                      width={84}
                      height={84}
                      preview={false}
                      style={{ objectFit: "cover" }}
                    />
                  ) : (
                    <Text type="secondary">截图</Text>
                  )}
                </div>

                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <Tag color="green" style={{ margin: 0 }}>
                      {proposal.itemTypeName}
                    </Tag>
                    <span style={{ color: "#111827", fontWeight: 700 }}>
                      {proposal.itemName}
                    </span>
                  </div>
                  <div style={{ color: "#4b5563", fontSize: 13 }}>
                    {proposal.locationDesc || "-"}
                  </div>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>
                    置信度 {formatConfidence(proposal.confidence)}
                  </div>
                </div>
              </div>

              <div
                style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}
              >
                <Button onClick={() => void onCancel()}>取消</Button>
                <Button onClick={() => setDetailVisible(true)}>查看</Button>
                <Button
                  type="primary"
                  loading={confirming}
                  onClick={() => finalPayload && void onConfirm(finalPayload)}
                >
                  确定
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <Modal
        title="识别结果详情"
        open={open && detailVisible}
        onCancel={() => void onCancel()}
        onOk={() => finalPayload && void onConfirm(finalPayload)}
        okText="确认入库"
        cancelText="取消"
        confirmLoading={confirming}
        width={900}
      >
        {proposal ? (
          <Row gutter={16}>
            <Col span={12}>
              <Card size="small" style={{ borderRadius: 14 }}>
                <div
                  style={{
                    minHeight: 320,
                    borderRadius: 12,
                    overflow: "hidden",
                    background: "#f3f4f6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {captureImage ? (
                    <Image
                      src={captureImage}
                      preview={false}
                      style={{
                        width: "100%",
                        maxHeight: 420,
                        objectFit: "contain",
                      }}
                    />
                  ) : (
                    <Text type="secondary">暂无截图</Text>
                  )}
                </div>
              </Card>
            </Col>
            <Col span={12}>
              <Card size="small" style={{ borderRadius: 14 }}>
                <Space direction="vertical" size={16} style={{ width: "100%" }}>
                  <div>
                    <Text type="secondary">识别标签</Text>
                    <div style={{ marginTop: 8 }}>
                      <Select
                        style={{ width: "100%" }}
                        value={selectedItemTypeId}
                        onChange={setSelectedItemTypeId}
                        options={itemTypes.map((item) => ({
                          label: item.name,
                          value: item.id,
                        }))}
                      />
                    </div>
                  </div>
                  <div>
                    <Text type="secondary">物品名称</Text>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#111827",
                        fontWeight: 600,
                      }}
                    >
                      {finalPayload?.itemName || "-"}
                    </div>
                  </div>
                  <div>
                    <Text type="secondary">位置描述</Text>
                    <div style={{ marginTop: 8, color: "#111827" }}>
                      {proposal.locationDesc || "-"}
                    </div>
                  </div>
                  <div>
                    <Text type="secondary">置信度</Text>
                    <div style={{ marginTop: 8, color: "#111827" }}>
                      {formatConfidence(proposal.confidence)}
                    </div>
                  </div>
                  {proposal.reason ? (
                    <div>
                      <Text type="secondary">识别依据</Text>
                      <div style={{ marginTop: 8, color: "#4b5563" }}>
                        {proposal.reason}
                      </div>
                    </div>
                  ) : null}
                </Space>
              </Card>
            </Col>
          </Row>
        ) : null}
      </Modal>
    </>
  );
};

export default CaptureDetectConfirmModal;
