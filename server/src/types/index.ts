export interface User {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  role: "admin" | "user";
  avatar_url?: string;
  is_active: boolean;
  last_login?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface Camera {
  id: number;
  name: string;
  rtsp_url: string;
  hls_url?: string;
  location?: string;
  location_desc?: string;
  status: "online" | "offline" | "error";
  last_heartbeat?: Date;
  cpu_usage?: number;
  memory_usage?: number;
  network_latency?: number;
  is_enabled: boolean;
  created_by?: number;
  created_at: Date;
  updated_at: Date;
}

export interface ItemType {
  id: number;
  name: string;
  icon?: string;
  color?: string;
  description?: string;
  is_active: boolean;
  created_at: Date;
}

export interface ItemRecord {
  id: number;
  camera_id: number;
  item_type_id: number;
  source_capture_id?: number | null;
  item_name?: string;
  location_desc?: string;
  image_path?: string;
  thumbnail_path?: string;
  confidence: number;
  bbox_x?: number;
  bbox_y?: number;
  bbox_width?: number;
  bbox_height?: number;
  is_verified: boolean;
  recognized_at: Date;
  created_at: Date;
}

export interface UserCameraPermission {
  user_id: number;
  camera_id: number;
  can_view: boolean;
  can_control: boolean;
  granted_at: Date;
}

export interface SystemConfig {
  key: string;
  value: string;
  value_type: "string" | "number" | "boolean" | "json";
  description?: string;
  category?: string;
  updated_by?: number;
  updated_at: Date;
}

export interface Alert {
  id: number;
  type: string;
  severity: "info" | "warning" | "error" | "critical";
  title: string;
  message?: string;
  camera_id?: number;
  item_record_id?: number;
  is_read: boolean;
  read_by?: number;
  created_at: Date;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface DashboardStats {
  todayRecognitions: number;
  totalCameras: number;
  onlineCameras: number;
  activeAlerts: number;
  recognitionTrend: { date: string; count: number }[];
  itemDistribution: { name: string; value: number }[];
  hourlyDistribution: { hour: number; count: number }[];
}

export interface CameraCapture {
  id: number;
  camera_id: number;
  item_record_id?: number | null;
  capture_mode: string;
  image_path: string;
  thumbnail_path?: string | null;
  captured_at: Date;
  created_at: Date;
  detect_status: "pending" | "failed" | "recognized";
  detect_message?: string | null;
  manual_prompt_hint?: string | null;
}
