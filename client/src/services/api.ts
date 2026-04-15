import axios from "axios";
import { useAuthStore } from "../store/auth";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = "/login";
    }
    return Promise.reject(error.response?.data || error);
  },
);

export default api;

export const authApi = {
  login: (data: { username: string; password: string }) =>
    api.post("/auth/login", data),
  getCurrentUser: () => api.get("/auth/me"),
  getUsers: (params?: any) => api.get("/auth/users", { params }),
  createUser: (data: any) => api.post("/auth/users", data),
  updateUser: (id: number, data: any) => api.put(`/auth/users/${id}`, data),
  deleteUser: (id: number) => api.delete(`/auth/users/${id}`),
};

export const cameraApi = {
  getCameras: (params?: any) => api.get("/cameras", { params }),
  getCamera: (id: number) => api.get(`/cameras/${id}`),
  createCamera: (data: any) => api.post("/cameras", data),
  updateCamera: (id: number, data: any) => api.put(`/cameras/${id}`, data),
  deleteCamera: (id: number) => api.delete(`/cameras/${id}`),
};

export const captureApi = {
  getCaptures: (params?: any) => api.get("/captures", { params }),
  getCameraCaptures: (cameraId: number, params?: any) =>
    api.get(`/cameras/${cameraId}/captures`, { params }),
  createCameraCapture: (cameraId: number, data: any) =>
    api.post(`/cameras/${cameraId}/captures`, data),
  createLocalBrowserCapture: (data: any) =>
    api.post("/captures/local-browser", data),
  detectCapturePreview: (id: number, data?: any) =>
    api.post(`/captures/${id}/detect-preview`, data),
  applyCaptureDetection: (id: number, data: any) =>
    api.post(`/captures/${id}/detect-apply`, data),
  cancelCaptureDetection: (id: number) =>
    api.post(`/captures/${id}/detect-cancel`),
  detectCapture: (id: number) => api.post(`/captures/${id}/detect`),
  convertCaptureToRecord: (id: number, data: any) =>
    api.post(`/captures/${id}/recognize`, data),
  deleteCapture: (id: number) => api.delete(`/captures/${id}`),
};

export const itemApi = {
  getRecords: (params?: any) => api.get("/items", { params }),
  getRecord: (id: number) => api.get(`/items/${id}`),
  previewRedetectRecord: (id: number) =>
    api.post(`/items/${id}/redetect-preview`),
  applyRedetectRecord: (id: number, data: any) =>
    api.post(`/items/${id}/redetect-apply`, data),
  createRecord: (data: any) => api.post("/items", data),
  detectLocalPhone: (data: any) => api.post("/items/local-detect", data),
  deleteRecord: (id: number) => api.delete(`/items/${id}`),
  getTypes: () => api.get("/items/types"),
  getAutoDetectRules: () => api.get("/items/auto-detect-rules"),
  createAutoDetectRule: (data: any) =>
    api.post("/items/auto-detect-rules", data),
  updateAutoDetectRule: (id: number, data: any) =>
    api.put(`/items/auto-detect-rules/${id}`, data),
  deleteAutoDetectRule: (id: number) =>
    api.delete(`/items/auto-detect-rules/${id}`),
  getLatestLocation: (params?: any) =>
    api.get("/items/latest-location", { params }),
  createType: (data: any) => api.post("/items/types", data),
  exportRecords: (params?: any) =>
    api.get("/items/export", { params, responseType: "blob" }),
};

export const dashboardApi = {
  getStats: () => api.get("/dashboard/stats"),
  getConfigs: (params?: any) => api.get("/dashboard/configs", { params }),
  updateConfig: (key: string, value: any) =>
    api.put(`/dashboard/configs/${key}`, { value }),
  getUserPermissions: (userId: number) =>
    api.get(`/dashboard/users/${userId}/permissions`),
  updateUserPermissions: (userId: number, permissions: any[]) =>
    api.put(`/dashboard/users/${userId}/permissions`, { permissions }),
};
