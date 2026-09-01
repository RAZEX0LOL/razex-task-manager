import 'dotenv/config';

import mongoose from 'mongoose';

import User from '../models/userModel.js';

const required = [
  'MONGODB_URI',
  'ADMIN_NAME',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'ADMIN_TITLE',
  'ADMIN_ROLE',
];
const missing = required.filter((name) => !process.env[name]);

if (missing.length > 0) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
}
if (process.env.ADMIN_PASSWORD.length < 12) {
  throw new Error('ADMIN_PASSWORD must contain at least 12 characters');
}

await mongoose.connect(process.env.MONGODB_URI);

try {
  const existingAdmin = await User.findOne({ email: process.env.ADMIN_EMAIL.toLowerCase() });
  if (existingAdmin) {
    existingAdmin.name = process.env.ADMIN_NAME;
    existingAdmin.title = process.env.ADMIN_TITLE;
    existingAdmin.role = process.env.ADMIN_ROLE;
    existingAdmin.isAdmin = true;
    existingAdmin.isActive = true;
    existingAdmin.password = process.env.ADMIN_PASSWORD;
    await existingAdmin.save();
    console.log('Administrator updated.');
  } else {
    await User.create({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL.toLowerCase(),
      password: process.env.ADMIN_PASSWORD,
      title: process.env.ADMIN_TITLE,
      role: process.env.ADMIN_ROLE,
      isAdmin: true,
    });
    console.log('Administrator created.');
  }
} finally {
  await mongoose.disconnect();
}
