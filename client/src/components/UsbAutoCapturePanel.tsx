import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Image,
  Row,
  Select,
  Space,
  Statistic,
  Tag,
  Typography,
  message,
} from "antd";
import {
  CameraOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { captureApi, itemApi } from "../services/api";
import CaptureDetectConfirmModal, {
  CaptureDetectProposal,
} from "./CaptureDetectConfirmModal";
import CapturePromptRetryModal from "./CapturePromptRetryModal";

const { Text, Title } = Typography;

interface CameraDevice {
  deviceId: string;
  label: string;
}

interface ItemTypeOption {
  id: number;
  name: string;
  color?: string;
}

interface PendingConfirmItem {
  captureId: number;
  captureImage?: string;
  proposal: CaptureDetectProposal;
}

interface FailedCaptureContext {
  captureId: number;
  captureImage?: string;
  promptHint?: string | null;
  reason?: string;
}

interface UsbAutoCapturePanelProps {
  onCaptured?: () => void | Promise<void>;
}

const INTERVAL_OPTIONS = [
  { label: "5 秒", value: 5 },
  { label: "10 秒", value: 10 },
  { label: "30 秒", value: 30 },
  { label: "60 秒", value: 60 },
];

const panelCardStyle = {
  borderRadius: 14,
  border: "1px solid #eef2f7",
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.04)",
};

const infoCardStyle: React.CSSProperties = {
  borderRadius: 12,
  border: "1px solid #eef2f7",
  background: "#ffffff",
};

const UsbAutoCapturePanel: React.FC<UsbAutoCapturePanelProps> = ({
  onCaptured,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadLockRef = useRef(false);
  const failureCountRef = useRef(0);

  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(false);
  const [captureInterval, setCaptureInterval] = useState(10);
  const [lastCaptureTime, setLastCaptureTime] = useState("");
  const [lastUploadStatus, setLastUploadStatus] = useState<
    "idle" | "success" | "error"
  >("idle");
  const [lastUploadMessage, setLastUploadMessage] = useState("");
  const [lastCapturePreview, setLastCapturePreview] = useState("");
  const [itemTypes, setItemTypes] = useState<ItemTypeOption[]>([]);
  const [confirmQueue, setConfirmQueue] = useState<PendingConfirmItem[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [failedCaptureContext, setFailedCaptureContext] =
    useState<FailedCaptureContext | null>(null);
  const [retryVisible, setRetryVisible] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const activeConfirmItem = confirmQueue[0] || null;

  const previewStatusText = useMemo(
    () => (isCameraActive ? "预览中" : "未启动"),
    [isCameraActive],
  );

  const captureStatusText = useMemo(
    () => (autoCaptureEnabled ? "自动截图中" : "未启动"),
    [autoCaptureEnabled],
  );

  const triggerCapturedRefresh = useCallback(async () => {
    if (onCaptured) {
      await onCaptured();
    }
  }, [onCaptured]);

  const loadDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setLastUploadStatus("error");
      setLastUploadMessage("当前浏览器不支持读取摄像头列表");
      return;
    }

    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const cameraDevices = allDevices
        .filter((device) => device.kind === "videoinput")
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `USB 摄像头 ${index + 1}`,
        }));

      setDevices(cameraDevices);
      if (!selectedDevice && cameraDevices.length > 0) {
        setSelectedDevice(cameraDevices[0].deviceId);
      }
    } catch (error) {
      setLastUploadStatus("error");
      setLastUploadMessage("获取摄像头列表失败");
    }
  }, [selectedDevice]);

  const loadItemTypes = useCallback(async () => {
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
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setStream(null);
    setIsCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDevice ? { deviceId: { exact: selectedDevice } } : true,
        audio: false,
      };

      const mediaStream =
        await navigator.mediaDevices.getUserMedia(constraints);
      const deviceId = mediaStream
        .getVideoTracks()[0]
        ?.getSettings?.().deviceId;

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setIsCameraActive(true);

      if (deviceId) {
        setSelectedDevice(deviceId);
      }

      await loadDevices();
      message.success("摄像头已启动");
      return true;
    } catch (error: any) {
      const errorMessage =
        error?.name === "NotAllowedError"
          ? "请先允许浏览器访问摄像头"
          : error?.name === "NotFoundError"
            ? "没有检测到可用摄像头"
            : error?.message || "启动摄像头失败";

      setLastUploadStatus("error");
      setLastUploadMessage(errorMessage);
      message.error(errorMessage);
      return false;
    }
  }, [loadDevices, selectedDevice]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      return "";
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      return "";
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  }, []);

  const enqueueConfirm = useCallback((item: PendingConfirmItem) => {
    setConfirmQueue((current) => [...current, item]);
  }, []);

  const shiftConfirm = useCallback(() => {
    setConfirmQueue((current) => current.slice(1));
  }, []);

  const runDetectPreview = useCallback(
    async ({
      captureId,
      captureImage,
      promptHint,
    }: {
      captureId: number;
      captureImage?: string;
      promptHint?: string | null;
    }) => {
      const res = await captureApi.detectCapturePreview(captureId, {
        prompt_hint: promptHint || undefined,
      });

      if (res.data?.matched && res.data?.proposed) {
        setFailedCaptureContext(null);
        setLastUploadStatus("success");
        setLastUploadMessage("已生成识别候选，等待确认");
        enqueueConfirm({
          captureId,
          captureImage,
          proposal: res.data.proposed,
        });
        await triggerCapturedRefresh();
        return;
      }

      const failedReason = res.data?.reason || "未识别到目标物品";
      setFailedCaptureContext({
        captureId,
        captureImage,
        promptHint: promptHint || null,
        reason: failedReason,
      });
      setLastUploadStatus("error");
      setLastUploadMessage(failedReason);
      await triggerCapturedRefresh();
    },
    [enqueueConfirm, triggerCapturedRefresh],
  );

  const uploadCapture = useCallback(async () => {
    if (uploadLockRef.current) {
      return;
    }

    const imageData = captureFrame();
    if (!imageData) {
      setLastUploadStatus("error");
      setLastUploadMessage("当前画面还没准备好");
      return;
    }

    uploadLockRef.current = true;
    try {
      const res = await captureApi.createLocalBrowserCapture({
        image_path: imageData,
        capture_mode: "interval",
        captured_at: new Date().toISOString(),
      });

      const capture = res.data;
      failureCountRef.current = 0;
      setLastCaptureTime(new Date().toISOString());
      setLastCapturePreview(imageData);
      setLastUploadStatus("success");
      setLastUploadMessage("截图上传成功，正在自动识别");
      await triggerCapturedRefresh();

      await runDetectPreview({
        captureId: capture.id,
        captureImage: imageData,
      });
    } catch (error: any) {
      failureCountRef.current += 1;
      setLastUploadStatus("error");
      setLastUploadMessage(error?.error || "自动截图上传失败");

      if (failureCountRef.current >= 3) {
        setAutoCaptureEnabled(false);
        message.error("自动截图连续失败 3 次，已停止");
      }
    } finally {
      uploadLockRef.current = false;
    }
  }, [captureFrame, runDetectPreview, triggerCapturedRefresh]);

  const handleStartAutoCapture = useCallback(async () => {
    if (!isCameraActive) {
      const started = await startCamera();
      if (!started) {
        return;
      }
    }

    failureCountRef.current = 0;
    setAutoCaptureEnabled(true);
    setLastUploadStatus("idle");
    setLastUploadMessage("自动截图已启动");
  }, [isCameraActive, startCamera]);

  const handleConfirmProposal = useCallback(
    async (payload: CaptureDetectProposal) => {
      if (!activeConfirmItem) {
        return;
      }

      try {
        setConfirming(true);
        await captureApi.applyCaptureDetection(
          activeConfirmItem.captureId,
          payload,
        );
        setLastUploadStatus("success");
        setLastUploadMessage("识别结果已确认入库");
        setFailedCaptureContext(null);
        message.success("识别结果已确认");
        shiftConfirm();
        await triggerCapturedRefresh();
      } catch (error: any) {
        message.error(error?.error || "确认识别结果失败");
      } finally {
        setConfirming(false);
      }
    },
    [activeConfirmItem, shiftConfirm, triggerCapturedRefresh],
  );

  const handleCancelProposal = useCallback(async () => {
    if (!activeConfirmItem) {
      return;
    }

    try {
      await captureApi.cancelCaptureDetection(activeConfirmItem.captureId);
      setFailedCaptureContext({
        captureId: activeConfirmItem.captureId,
        captureImage: activeConfirmItem.captureImage,
        reason: "已取消自动确认，可补充提示后重试",
      });
      setLastUploadStatus("error");
      setLastUploadMessage("已取消自动确认，可补充提示后重试");
      shiftConfirm();
      await triggerCapturedRefresh();
    } catch (error: any) {
      message.error(error?.error || "取消识别结果失败");
    }
  }, [activeConfirmItem, shiftConfirm, triggerCapturedRefresh]);

  const handleRetryWithPrompt = useCallback(
    async (promptHint?: string) => {
      if (!failedCaptureContext) {
        return;
      }

      try {
        setRetrying(true);
        await runDetectPreview({
          captureId: failedCaptureContext.captureId,
          captureImage: failedCaptureContext.captureImage,
          promptHint: promptHint || null,
        });
        setRetryVisible(false);
      } catch (error: any) {
        message.error(error?.error || "补充提示后重新识别失败");
      } finally {
        setRetrying(false);
      }
    },
    [failedCaptureContext, runDetectPreview],
  );

  useEffect(() => {
    void loadDevices();
    void loadItemTypes();
  }, [loadDevices, loadItemTypes]);

  useEffect(() => {
    if (!autoCaptureEnabled || !isCameraActive) {
      return;
    }

    const timer = window.setInterval(() => {
      void uploadCapture();
    }, captureInterval * 1000);

    return () => window.clearInterval(timer);
  }, [autoCaptureEnabled, captureInterval, isCameraActive, uploadCapture]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream || !isCameraActive) {
      return;
    }

    video.srcObject = stream;
    void video.play().catch(() => undefined);
  }, [isCameraActive, stream]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <>
      <Card bordered={false} style={panelCardStyle} bodyStyle={{ padding: 24 }}>
        <div style={{ marginBottom: 20 }}>
          <Title level={4} style={{ margin: 0, color: "#111827" }}>
            USB 摄像头
          </Title>
        </div>

        <Row gutter={[20, 20]} align="stretch">
          <Col xs={24} xl={15}>
            <div
              style={{
                minHeight: 420,
                borderRadius: 18,
                overflow: "hidden",
                background:
                  "radial-gradient(circle at top, rgba(59,130,246,0.25), rgba(15,23,42,0.96) 46%)",
                border: "1px solid rgba(148, 163, 184, 0.22)",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isCameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{
                    width: "100%",
                    height: "100%",
                    minHeight: 420,
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    color: "#e5eefc",
                    padding: "0 24px",
                    maxWidth: 440,
                  }}
                >
                  <CameraOutlined style={{ fontSize: 42, marginBottom: 14 }} />
                  <Title
                    level={4}
                    style={{ color: "#ffffff", marginBottom: 0 }}
                  >
                    未启动预览
                  </Title>
                </div>
              )}

              <div
                style={{
                  position: "absolute",
                  left: 16,
                  top: 16,
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <Tag color={isCameraActive ? "green" : "default"}>
                  {previewStatusText}
                </Tag>
                <Tag color={autoCaptureEnabled ? "blue" : "default"}>
                  {captureStatusText}
                </Tag>
                <Tag color="processing">{captureInterval} 秒</Tag>
              </div>
            </div>
          </Col>

          <Col xs={24} xl={9}>
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              <Card size="small" title="设备与间隔" style={infoCardStyle}>
                <Space direction="vertical" size={12} style={{ width: "100%" }}>
                  <Select
                    style={{ width: "100%" }}
                    placeholder="选择 USB 摄像头"
                    value={selectedDevice || undefined}
                    onChange={setSelectedDevice}
                    options={devices.map((device) => ({
                      label: device.label,
                      value: device.deviceId,
                    }))}
                    disabled={isCameraActive}
                  />
                  <Select
                    style={{ width: "100%" }}
                    value={captureInterval}
                    onChange={setCaptureInterval}
                    options={INTERVAL_OPTIONS}
                  />
                  <Text type="secondary">
                    {devices.length > 0
                      ? `检测到 ${devices.length} 个摄像头`
                      : "未检测到摄像头"}
                  </Text>
                </Space>
              </Card>

              <Card size="small" title="采集控制" style={infoCardStyle}>
                <Space direction="vertical" size={10} style={{ width: "100%" }}>
                  <Button
                    type={isCameraActive ? "default" : "primary"}
                    icon={<CameraOutlined />}
                    onClick={
                      isCameraActive ? stopCamera : () => void startCamera()
                    }
                    block
                  >
                    {isCameraActive ? "停止预览" : "启动预览"}
                  </Button>
                  <Button
                    type={autoCaptureEnabled ? "default" : "primary"}
                    icon={
                      autoCaptureEnabled ? (
                        <PauseCircleOutlined />
                      ) : (
                        <PlayCircleOutlined />
                      )
                    }
                    onClick={
                      autoCaptureEnabled
                        ? () => {
                            setAutoCaptureEnabled(false);
                            setLastUploadMessage("自动截图已停止");
                          }
                        : () => void handleStartAutoCapture()
                    }
                    block
                  >
                    {autoCaptureEnabled ? "停止自动截图" : "开始自动截图"}
                  </Button>
                  <Button
                    icon={<StopOutlined />}
                    onClick={() => {
                      setAutoCaptureEnabled(false);
                      stopCamera();
                    }}
                    block
                  >
                    全部停止
                  </Button>
                </Space>
              </Card>

              <Card size="small" title="当前状态" style={infoCardStyle}>
                <Row gutter={[12, 12]}>
                  <Col span={12}>
                    <Statistic
                      title="预览状态"
                      value={previewStatusText}
                      valueStyle={{ fontSize: 18 }}
                    />
                  </Col>
                  <Col span={12}>
                    <Statistic
                      title="采集状态"
                      value={captureStatusText}
                      valueStyle={{ fontSize: 18 }}
                    />
                  </Col>
                  <Col span={24}>
                    <Text type="secondary">
                      {lastCaptureTime
                        ? `最近截图：${new Date(lastCaptureTime).toLocaleString()}`
                        : "还没有截图"}
                    </Text>
                  </Col>
                </Row>
              </Card>

              <Card size="small" title="最近结果" style={infoCardStyle}>
                <Space direction="vertical" size={12} style={{ width: "100%" }}>
                  {lastCapturePreview ? (
                    <Image
                      src={lastCapturePreview}
                      alt="最近截图预览"
                      width="100%"
                      style={{ borderRadius: 10, objectFit: "cover" }}
                    />
                  ) : (
                    <div
                      style={{
                        minHeight: 120,
                        borderRadius: 10,
                        background: "#f8fafc",
                        border: "1px dashed #cbd5e1",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#94a3b8",
                      }}
                    >
                      暂无最近截图
                    </div>
                  )}

                  {lastUploadMessage ? (
                    <Alert
                      type={
                        lastUploadStatus === "error" ? "warning" : "success"
                      }
                      showIcon
                      message={
                        lastUploadStatus === "error"
                          ? "自动识别状态"
                          : "自动识别结果"
                      }
                      description={lastUploadMessage}
                    />
                  ) : null}

                  {failedCaptureContext ? (
                    <Button onClick={() => setRetryVisible(true)} block>
                      补充提示并重新识别
                    </Button>
                  ) : null}
                </Space>
              </Card>
            </Space>
          </Col>
        </Row>

        <canvas ref={canvasRef} style={{ display: "none" }} />
      </Card>

      <CaptureDetectConfirmModal
        open={!!activeConfirmItem}
        captureImage={activeConfirmItem?.captureImage}
        proposal={activeConfirmItem?.proposal || null}
        itemTypes={itemTypes}
        confirming={confirming}
        onConfirm={handleConfirmProposal}
        onCancel={handleCancelProposal}
      />

      <CapturePromptRetryModal
        open={retryVisible}
        captureImage={failedCaptureContext?.captureImage}
        initialPrompt={failedCaptureContext?.promptHint}
        loading={retrying}
        onSubmit={handleRetryWithPrompt}
        onCancel={() => setRetryVisible(false)}
      />
    </>
  );
};

export default UsbAutoCapturePanel;
