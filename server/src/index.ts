import "reflect-metadata";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { createServer } from "http";
import { Server as SocketServer } from "socket.io";
import { config } from "./config";
import { ensureMinioBucket } from "./config/minio";
import { connectRedis } from "./config/redis";
import createTables from "./config/migrate";
import seedData from "./config/seed";
import { errorHandler, notFoundHandler } from "./middleware/error";
import authRoutes from "./routes/auth";
import cameraRoutes from "./routes/camera";
import captureRoutes from "./routes/capture";
import itemRoutes from "./routes/item";
import dashboardRoutes from "./routes/dashboard";

const app = express();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  cors: {
    origin: config.cors.origin,
    methods: ["GET", "POST"],
  },
});

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.cors.origin, credentials: true }));
app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/auth", authRoutes);
app.use("/api/cameras", cameraRoutes);
app.use("/api/captures", captureRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use(notFoundHandler);
app.use(errorHandler);

const cameraStatuses = new Map<string, { status: string; lastSeen: Date }>();

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("camera:join", (cameraId: string) => {
    socket.join(`camera:${cameraId}`);
    console.log(`Socket ${socket.id} joined camera:${cameraId}`);
  });

  socket.on("camera:leave", (cameraId: string) => {
    socket.leave(`camera:${cameraId}`);
  });

  socket.on("camera:status", (data: { cameraId: string; status: string }) => {
    cameraStatuses.set(data.cameraId, {
      status: data.status,
      lastSeen: new Date(),
    });
    io.emit("camera:status:update", data);
  });

  socket.on(
    "camera:heartbeat",
    (data: {
      cameraId: string;
      cpu: number;
      memory: number;
      latency: number;
    }) => {
      cameraStatuses.set(data.cameraId, {
        status: "online",
        lastSeen: new Date(),
      });
      io.emit("camera:heartbeat", data);
    },
  );

  socket.on("item:detected", (data: any) => {
    io.emit("item:new", data);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

export { io };

const startServer = async () => {
  try {
    await createTables();
    console.log("Database tables created");

    try {
      await seedData();
      console.log("Database seeded");
    } catch (e) {
      console.log("Seed data might already exist, skipping...");
    }

    try {
      await ensureMinioBucket();
      console.log(`MinIO bucket ready: ${config.minio.bucketName}`);
    } catch (e) {
      console.warn(
        "MinIO initialization failed, continuing without object storage...",
      );
    }

    try {
      await connectRedis();
      console.log("Redis connected");
    } catch (e) {
      console.warn("Redis connection failed, continuing without cache...");
    }

    httpServer.listen(config.port, () => {
      console.log(`Server running on http://localhost:${config.port}`);
      console.log(`Environment: ${config.nodeEnv}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
