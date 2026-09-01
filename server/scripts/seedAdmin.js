import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/userModel.js";

const requiredEnv = ["MONGODB_URI", "ADMIN_EMAIL", "ADMIN_PASSWORD"];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);

if (missingEnv.length) {
  console.error(`Missing required env variables: ${missingEnv.join(", ")}`);
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);

  const existingAdmin = await User.findOne({ email: process.env.ADMIN_EMAIL });

  if (existingAdmin) {
    existingAdmin.isAdmin = true;
    existingAdmin.systemRole = "admin";
    existingAdmin.isActive = true;
    await existingAdmin.save();
    console.log(`Admin already exists and was activated: ${existingAdmin.email}`);
  } else {
    const admin = await User.create({
      name: process.env.ADMIN_NAME || "Admin",
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      title: process.env.ADMIN_TITLE || "System Administrator",
      role: process.env.ADMIN_ROLE || "Admin",
      isAdmin: true,
      systemRole: "admin",
      // Пароль из окружения — временный, при первом входе его нужно заменить.
      mustChangePassword: true,
    });

    console.log(`Admin created: ${admin.email}`);
    console.log("Пароль временный: при первом входе система потребует смену.");
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
