import { config } from "../config";

export interface DetectorBBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectorDetection {
  label: string;
  confidence: number;
  bbox: DetectorBBox;
}

export const detectImage = async ({
  imageUrl,
  targetLabels = [],
  confidence = 0.25,
}: {
  imageUrl: string;
  targetLabels?: string[];
  confidence?: number;
}) => {
  const response = await fetch(`${config.detector.baseUrl}/detect`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      image_url: imageUrl,
      target_labels: targetLabels,
      confidence,
    }),
    signal: AbortSignal.timeout(config.detector.timeoutMs),
  });

  const text = await response.text();
  let body: any = null;

  try {
    body = text ? JSON.parse(text) : null;
  } catch (error) {
    throw new Error(`Detector service returned invalid JSON: ${text}`);
  }

  if (!response.ok) {
    throw new Error(
      body?.detail || body?.error || "Detector service request failed",
    );
  }

  return (body?.data?.detections || []) as DetectorDetection[];
};
