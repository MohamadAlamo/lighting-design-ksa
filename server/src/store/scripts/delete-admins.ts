/** Deletes ALL admin accounts. Only run from "Reset Admin.command", which asks for confirmation first. */
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { AdminUserModel } from '../models.js';

await connectDb();
const r = await AdminUserModel.deleteMany({});
console.log(`Deleted ${r.deletedCount} admin account(s).`);
await mongoose.disconnect();
