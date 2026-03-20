import React, { useRef, useState, useCallback } from "react";
import { Modal, Button, Space, Select, message, Card } from "antd";
import { CameraOutlined, StopOutlined } from "@ant-design/icons";

interface CameraDevice {
  deviceId: string;
  label: string;
}

interface LocalCameraProps {
  onStreamReady?: (stream: MediaStream) => void;
  onCapture?: (imageData: string) => void;
}

const LocalCamera: React.FC<LocalCameraProps> = ({
  onStreamReady,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>("");
  const [isActive, setIsActive] = useState(false);

  // 获取可用摄像头列表
  const getDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices
        .filter((d) => d.kind === "videoinput")
        .map((d) => ({
          deviceId: d.deviceId,
          label: d.label || `摄像头 ${d.deviceId.slice(0, 8)}`,
        }));
      setDevices(videoDevices);
      if (videoDevices.length > 0 && !selectedDevice) {
        setSelectedDevice(videoDevices[0].deviceId);
      }
    } catch (err) {
      message.error("获取摄像头列表失败");
    }
  }, [selectedDevice]);

  // 启动摄像头
  const startCamera = useCallback(async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDevice
          ? { deviceId: { exact: selectedDevice } }
          : { facingMode: "environment" },
        audio: false,
      };

      const mediaStream =
        await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      setIsActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }

      onStreamReady?.(mediaStream);
      message.success("摄像头已启动");
    } catch (err: any) {
      if (err.name === "NotAllowedError") {
        message.error("请允许浏览器访问摄像头权限");
      } else {
        message.error("启动摄像头失败: " + err.message);
      }
    }
  }, [selectedDevice, onStreamReady]);

  // 停止摄像头
  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
      setIsActive(false);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      message.info("摄像头已停止");
    }
  }, [stream]);

  // 截图
  const capture = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0);
      const imageData = canvas.toDataURL("image/jpeg", 0.8);
      onCapture?.(imageData);
      message.success("截图成功");
    }
  }, [onCapture]);

  // 初始化设备列表
  React.useEffect(() => {
    getDevices();
  }, [getDevices]);

  // 清理
  React.useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  return (
    <Card title="本地摄像头" size="small">
      <div style={{ marginBottom: 16 }}>
        <Space>
          <Select
            style={{ width: 300 }}
            placeholder="选择摄像头"
            value={selectedDevice}
            onChange={setSelectedDevice}
            options={devices.map((d) => ({
              label: d.label,
              value: d.deviceId,
            }))}
            disabled={isActive}
          />
          <Button
            type={isActive ? "default" : "primary"}
            icon={<CameraOutlined />}
            onClick={isActive ? stopCamera : startCamera}
            danger={isActive}
          >
            {isActive ? "停止" : "启动"}
          </Button>
          {isActive && <Button onClick={capture}>截图</Button>}
        </Space>
      </div>

      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 640,
          backgroundColor: "#000",
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: "100%", display: isActive ? "block" : "none" }}
        />
        {!isActive && (
          <div
            style={{
              width: "100%",
              height: 360,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#666",
            }}
          >
            点击"启动"按钮开启摄像头
          </div>
        )}
      </div>

      <canvas ref={canvasRef} style={{ display: "none" }} />
    </Card>
  );
};

export default LocalCamera;
