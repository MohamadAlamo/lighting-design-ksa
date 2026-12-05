/**
 * Deletes every overtime entry (all workers, all months). For wiping test data before going live:
 * workers, managers and the working-hours settings are kept.
 */
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { OvertimeModel } from '../models.js';

await connectDb();
const r = await OvertimeModel.deleteMany({});
console.log(`Deleted ${r.deletedCount} overtime entr${r.deletedCount === 1 ? 'y' : 'ies'}.`);
await mongoose.disconnect();
