import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";
import { clinicRouter } from "./routes/clinic.routes";
import { clinicReviewRouter } from "./routes/clinic-review.routes";
import { appointmentRouter } from "./routes/appointment.routes";
import { inquiryRouter } from "./routes/inquiry.routes";
import { accessRouter } from "./routes/access.routes";
import { boardingRouter } from "./routes/boarding.routes";
import { shopRouter } from "./routes/shop.routes";
import { timeOffRouter } from "./routes/timeoff.routes";
import { errorHandler } from "./middleware/errorHandler";
import { seedClinicData, migrateInquiryThreads } from "./models/clinic.models";

const app = express();
// Boarding listings and reviews carry photos as data URLs (resized in the
// browser, max ~1 MB each), so the 100 kb default body limit is too small.
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || "10mb";
app.use(helmet()); app.use(cors()); app.use(morgan("dev")); app.use(express.json({ limit: JSON_BODY_LIMIT }));

async function connectMongoWithFallback() {
  const localUri = "mongodb://root:rootpassword@localhost:27017/companion_ai?authSource=admin";
  const dockerUri = "mongodb://root:rootpassword@mongodb:27017/companion_ai?authSource=admin";

  const candidates = [process.env.MONGODB_URI, process.env.MONGO_URI, localUri, dockerUri]
    .filter((uri): uri is string => Boolean(uri))
    .filter((uri, index, list) => list.indexOf(uri) === index);

  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    for (const uri of candidates) {
      try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
        console.log(`[clinic-service] MongoDB connected (${uri.includes("@mongodb:") ? "docker" : "local/env"})`);
        await seedClinicData();
        // Backfill only; a failure here must not stop the service booting.
        await migrateInquiryThreads().catch((err) =>
          console.warn("[clinic-service] inquiry thread migration failed", err)
        );
        return;
      } catch (err) {
        lastError = err;
        console.warn(`[clinic-service] MongoDB connection failed for URI: ${uri}`);
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  console.error("[clinic-service] MongoDB error", lastError);
}

connectMongoWithFallback();

app.get("/health", (_req, res) => res.json({ status: "ok", service: "clinic-service" }));
// Reviews first: "/reviews/..." must not be taken for a clinic id.
app.use("/api/clinics",      timeOffRouter);
app.use("/api/clinics",      clinicReviewRouter);
app.use("/api/clinics",      clinicRouter);
app.use("/api/appointments", appointmentRouter);
app.use("/api/inquiries",    inquiryRouter);
app.use("/api/access-grants", accessRouter);
app.use("/api/boarding",     boardingRouter);
app.use("/api/shop",         shopRouter);
app.use(errorHandler);

export default app;
