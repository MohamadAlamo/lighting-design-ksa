/**
 * Creates (or resets the password of) an admin user.
 *   npm --workspace server run admin:create -- you@example.com "Your Name" owner
 * You will be asked for the password; it is never passed on the command line.
 */
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createInterface } from 'node:readline/promises';
import { connectDb } from '../db.js';
import { AdminUserModel } from '../models.js';
import { ROLES, type Role } from '../schemas.js';

async function main() {
  const [email, name, role = 'owner'] = process.argv.slice(2);
  if (!email || !name || !ROLES.includes(role as Role)) {
    console.log('Usage: admin:create -- <email> "<name>" <owner|manager|operations>');
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const password = await rl.question('Password (min 10 characters): ');
  rl.close();
  if (password.length < 10) throw new Error('Password too short');

  await connectDb();
  const passwordHash = await bcrypt.hash(password, 12);
  await AdminUserModel.findOneAndUpdate(
    { email: email.toLowerCase() },
    { email: email.toLowerCase(), name, role, passwordHash, active: true },
    { upsert: true },
  );
  console.log(`Admin ready: ${email} (${role})`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  await mongoose.disconnect();
  process.exit(1);
});
