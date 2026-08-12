import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

async function seed() {
  console.log('🌱 Starting direct MySQL database seed...');

  const dbUrl = process.env.DATABASE_URL || 'mysql://root@localhost:3306/dti_onboarding';
  const connection = await mysql.createConnection(dbUrl);

  try {
    const passwordHash = await bcrypt.hash('devpassword123', 10);

    // 1. Seed Users
    const users = [
      { id: 'usr-admin-01', fullName: 'Dev Admin', email: 'admin@dev.local', employeeId: 'DEV-001', role: 'ADMIN' },
      { id: 'usr-sup-01', fullName: 'Senior Dev Supervisor', email: 'supervisor@dev.local', employeeId: 'DEV-M01', role: 'SUPERVISOR' },
      { id: 'usr-emp-01', fullName: 'Dev Employee', email: 'employee@dev.local', employeeId: 'DEV-002', role: 'EMPLOYEE', supervisorId: 'usr-sup-01' },
      { id: 'usr-dev-01', fullName: 'Developer Account', email: 'developer@dev.local', employeeId: 'DEV-000', role: 'DEVELOPER' }
    ];

    for (const u of users) {
      await connection.execute(
        `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, supervisorId, mustChangePassword, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, false, NOW())
         ON DUPLICATE KEY UPDATE fullName=?, role=?, supervisorId=?, updatedAt=NOW()`,
        [u.id, u.fullName, u.email, u.employeeId, passwordHash, u.role, u.supervisorId || null, u.fullName, u.role, u.supervisorId || null]
      );
    }

    // 2. Seed Phases
    const phases = [
      { id: 'phs-01', name: 'PREPARATION', order: 1, description: 'Pre-employment prep' },
      { id: 'phs-02', name: 'INTRODUCTION', order: 2, description: 'General Orientation' },
      { id: 'phs-03', name: 'FIRST_MONTH', order: 3, description: 'Target Setting' },
      { id: 'phs-04', name: 'DISCOVERY', order: 4, description: '3rd-6th Month Coaching' },
      { id: 'phs-05', name: 'ENGAGEMENT', order: 5, description: '1st Year Coaching' },
      { id: 'phs-06', name: 'COMPLETED', order: 6, description: 'Onboarding Done' }
    ];

    for (const p of phases) {
      await connection.execute(
        `INSERT INTO \`Phase\` (id, name, \`order\`, description, isArchived)
         VALUES (?, ?, ?, ?, false)
         ON DUPLICATE KEY UPDATE description=?`,
        [p.id, p.name, p.order, p.description, p.description]
      );
    }

    // 3. Seed Modules
    await connection.execute(
      `INSERT INTO \`OnboardingModule\` (id, title, \`type\`, \`order\`, isArchived, createdAt, updatedAt)
       VALUES ('mod-01', 'Welcome & Orientation', 'TEXT_CONTENT', 1, false, NOW(), NOW()),
              ('mod-02', 'Data Privacy Act Training', 'TEXT_CONTENT', 2, false, NOW(), NOW())
       ON DUPLICATE KEY UPDATE title=VALUES(title)`
    );

    console.log('✅ MySQL Database seeded successfully with Admin, Supervisor, Employee, Phases, and Modules!');
  } catch (err) {
    console.error('❌ Direct MySQL Seed Error:', err.message);
  } finally {
    await connection.end();
  }
}

seed();
