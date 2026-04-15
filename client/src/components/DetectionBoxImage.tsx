import React, { useEffect, useMemo, useRef, useState } from "react";

interface DetectionBox {
  x?: number | null;
  y?: number | null;
  width?: number | null;
  height?: number | null;
}

interface DetectionBoxImageProps {
  src?: string | null;
  alt?: string;
  bbox?: DetectionBox | null;
  label?: string;
  confidence?: number;
  maxHeight?: number;
  emptyText?: string;
}

const DetectionBoxImage: React.FC<DetectionBoxImageProps> = ({
  src,
  alt = "detection-image",
  bbox,
  label,
  confidence,
  maxHeight = 420,
  emptyText = "暂无图片",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [renderSize, setRenderSize] = useState({ width: 0, height: 0 });

  const hasBox = useMemo(() => {
    return Boolean(
      bbox &&
      bbox.x !== undefined &&
      bbox.y !== undefined &&
      bbox.width &&
      bbox.height &&
      bbox.width > 0 &&
      bbox.height > 0,
    );
  }, [bbox]);

  useEffect(() => {
    const target = imageRef.current;
    if (!target) {
      return;
    }

    const updateSize = () => {
      const rect = target.getBoundingClientRect();
      setRenderSize({
        width: rect.width,
        height: rect.height,
      });
    };

    updateSize();

    const observer = new ResizeObserver(() => updateSize());
    observer.observe(target);

    return () => observer.disconnect();
  }, [src]);

  const scaleX =
    naturalSize.width > 0 ? renderSize.width / naturalSize.width : 1;
  const scaleY =
    naturalSize.height > 0 ? renderSize.height / naturalSize.height : 1;

  const overlayStyle =
    hasBox && bbox
      ? {
          left: `${(bbox.x || 0) * scaleX}px`,
          top: `${(bbox.y || 0) * scaleY}px`,
          width: `${(bbox.width || 0) * scaleX}px`,
          height: `${(bbox.height || 0) * scaleY}px`,
        }
      : undefined;

  if (!src) {
    return (
      <div
        style={{
          minHeight: 180,
          borderRadius: 12,
          border: "1px dashed #d1d5db",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#9ca3af",
          background: "#f9fafb",
        }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        borderRadius: 12,
        overflow: "hidden",
        background: "#0f172a",
      }}
    >
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        style={{
          display: "block",
          width: "100%",
          height: "auto",
          maxHeight,
          objectFit: "contain",
        }}
        onLoad={(event) => {
          const target = event.currentTarget;
          setNaturalSize({
            width: target.naturalWidth,
            height: target.naturalHeight,
          });
          const rect = target.getBoundingClientRect();
          setRenderSize({
            width: rect.width,
            height: rect.height,
          });
        }}
      />

      {hasBox && overlayStyle ? (
        <>
          <div
            data-testid="detection-box"
            style={{
              position: "absolute",
              border: "3px solid #22c55e",
              boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.12)",
              borderRadius: 8,
              pointerEvents: "none",
              ...overlayStyle,
            }}
          />
          <div
            style={{
              position: "absolute",
              left: overlayStyle.left,
              top: `calc(${overlayStyle.top} - 34px)`,
              maxWidth: 220,
              background: "#16a34a",
              color: "#ffffff",
              borderRadius: 999,
              padding: "6px 10px",
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {label || "检测目标"}
            {typeof confidence === "number"
              ? ` ${(confidence * 100).toFixed(1)}%`
              : ""}
          </div>
        </>
      ) : null}
    </div>
  );
};

export default DetectionBoxImage;
