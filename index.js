// ======================= ENV MUST BE FIRST =======================
import dotenv from "dotenv";
dotenv.config();

// ======================= IMPORTS =======================
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import chalk from "chalk";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import compression from "compression";
import mongoSanitize from "express-mongo-sanitize";
import hpp from "hpp";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

// ======================= ROUTES =======================
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import departmentRoutes from "./routes/departments/department.routes.js";
import dashboardRoutes from "./routes/dashboard.js";
import adminProfileRoutes from "./routes/adminProfiles.js";
import companyRoutes from "./routes/companies.js";
import ticketRoutes from "./routes/tickets/index.js";
import timeTrackingRoutes from "./routes/timeTracking.js";

// ======================= DIR SETUP =======================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ======================= APP SETUP =======================
const app = express();
const PORT = process.env.PORT || 3001;

// ======================= CREATE UPLOADS DIR =======================
const uploadsDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log(chalk.blue("📁 Created uploads directory"));
}

// ======================= RATE LIMIT =======================
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});

// ======================= SECURITY =======================
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false,
  })
);

// ======================= CORS FIX =======================

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://ticketing.akshay.com",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);

// Handle preflight requests
app.options("*", cors());

// ======================= BODY PARSER =======================
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ======================= OTHER MIDDLEWARE =======================
app.use(cookieParser());
app.use(mongoSanitize());
app.use(hpp());
app.use(compression());
app.use(morgan("dev"));
app.use(limiter);

// ======================= STATIC FILES =======================
app.use(
  "/uploads",
  express.static(uploadsDir, {
    setHeaders: (res, filePath) => {
      const ext = path.extname(filePath).toLowerCase();

      const mimeTypes = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".pdf": "application/pdf",
        ".doc": "application/msword",
        ".docx":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      };

      if (mimeTypes[ext]) {
        res.setHeader("Content-Type", mimeTypes[ext]);
      }
    },
  })
);

// ======================= API TEST ROUTES =======================

// Health Check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
  });
});

// Debug
app.get("/api/debug", (req, res) => {
  res.status(200).json({
    message: "Server is working",
    uploadsExists: fs.existsSync(uploadsDir),
  });
});

// Keep alive
app.get("/ping", (req, res) => {
  res.status(200).send("pong");
});

// ======================= ROUTES =======================
app.use("/api/auth", authRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/users", userRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin-profiles", adminProfileRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/time-tracking", timeTrackingRoutes);

// ======================= 404 =======================
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ======================= ERROR HANDLER =======================
app.use((err, req, res, next) => {
  console.error(chalk.red("💥 Server Error:"), err);

  const statusCode = err.statusCode || 500;

  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

// ======================= START SERVER =======================
const startServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI environment variable is required");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    console.log(chalk.green("✓ MongoDB Connected"));

    app.listen(PORT, () => {
      console.log(chalk.green(`✓ Server running on port ${PORT}`));
    });
  } catch (err) {
    console.error(chalk.red("❌ Startup failed:"), err);
    process.exit(1);
  }
};

startServer();

// ======================= GRACEFUL SHUTDOWN =======================
process.on("SIGINT", async () => {
  console.log(chalk.yellow("\n🛑 Shutting down..."));
  await mongoose.connection.close();
  process.exit(0);
});

export default app;