/** Prints the admin accounts (mobile, name, role, status). Passwords are stored as hashes and cannot be shown. */
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { AdminUserModel } from '../models.js';

await connectDb();
const users = await AdminUserModel.find().sort({ createdAt: 1 }).lean();
console.log(users.length ? '' : 'No admin accounts yet — use Create Admin.command.');
for (const u of users) console.log(`• ${u.phone ?? '—'}  —  ${u.name}  (${u.role}${u.active ? '' : ', disabled'})`);
await mongoose.disconnect();
