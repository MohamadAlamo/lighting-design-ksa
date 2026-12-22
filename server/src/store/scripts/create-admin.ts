/**
 * Creates (or resets the password of) an admin user.
 *   npm --workspace server run admin:create -- 05XXXXXXXX "Your Name" owner
 * You will be asked for the password; it is never passed on the command line.
 */
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createInterface } from 'node:readline/promises';
import { connectDb } from '../db.js';
import { AdminUserModel } from '../models.js';
import { ROLES, saPhone, type Role } from '../schemas.js';

async function main() {
  const [mobile, name, role = 'owner'] = process.argv.slice(2);
  const phone = saPhone.safeParse(mobile ?? '');
  if (!phone.success || !name || !ROLES.includes(role as Role)) {
    console.log('Usage: admin:create -- <mobile 05XXXXXXXX> "<name>" <owner|manager|operations>');
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const password = await rl.question('Password (min 10 characters): ');
  rl.close();
  if (password.length < 10) throw new Error('Password too short');

  await connectDb();
  const passwordHash = await bcrypt.hash(password, 12);
  await AdminUserModel.findOneAndUpdate(
    { phone: phone.data },
    { phone: phone.data, name, role, passwordHash, active: true },
    { upsert: true },
  );
  console.log(`Admin ready: ${phone.data} (${role})`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  await mongoose.disconnect();
  process.exit(1);
});
