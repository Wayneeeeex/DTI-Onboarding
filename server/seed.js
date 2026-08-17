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
      { id: 'phs-01', name: 'PREPARATION', order: 1, description: 'Pre-employment requirements & documentation' },
      { id: 'phs-02', name: 'INTRODUCTION', order: 2, description: 'General Orientation & Workplace Integration' },
      { id: 'phs-03', name: 'FIRST_MONTH', order: 3, description: 'Target Setting & Initial Performance Review' },
      { id: 'phs-04', name: 'DISCOVERY', order: 4, description: '3rd-6th Month Coaching & Reflective Practice' },
      { id: 'phs-05', name: 'ENGAGEMENT', order: 5, description: '1st Year Milestone Coaching & Integration' },
      { id: 'phs-06', name: 'COMPLETED', order: 6, description: 'Onboarding Successfully Completed' }
    ];

    for (const p of phases) {
      await connection.execute(
        `INSERT INTO \`Phase\` (id, name, \`order\`, description, isArchived)
         VALUES (?, ?, ?, ?, false)
         ON DUPLICATE KEY UPDATE name=?, \`order\`=?, description=?`,
        [p.id, p.name, p.order, p.description, p.name, p.order, p.description]
      );
    }

    // 3. Seed Modules
    const modules = [
      { id: 'mod-01', title: 'Welcome & Organizational Orientation', type: 'TEXT_CONTENT', order: 1 },
      { id: 'mod-02', title: 'Data Privacy Act & Information Security', type: 'TEXT_CONTENT', order: 2 },
      { id: 'mod-03', title: 'Civil Service Rules & Code of Ethics', type: 'TEXT_CONTENT', order: 3 }
    ];

    for (const m of modules) {
      await connection.execute(
        `INSERT INTO \`OnboardingModule\` (id, title, \`type\`, \`order\`, isArchived, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, false, NOW(), NOW())
         ON DUPLICATE KEY UPDATE title=?, \`type\`=?, \`order\`=?`,
        [m.id, m.title, m.type, m.order, m.title, m.type, m.order]
      );
    }

    // 4. Seed Requirements (with DOCUMENT_UPLOAD for Preparation phase!)
    const requirements = [
      { id: 'req-01', title: 'Pre-employment Documents (201 File, PSA, NBI, Diploma, Medical)', type: 'DOCUMENT_UPLOAD', phaseId: 'phs-01', moduleId: null, order: 1 },
      { id: 'req-02', title: 'Government IDs & Tax Forms (BIR Form 1902, PhilHealth, Pag-IBIG)', type: 'DOCUMENT_UPLOAD', phaseId: 'phs-01', moduleId: null, order: 2 },
      { id: 'req-03', title: 'Welcome & Orientation Module Completion', type: 'MODULE_COMPLETION', phaseId: 'phs-02', moduleId: 'mod-01', order: 1 },
      { id: 'req-04', title: 'Data Privacy Training Completion', type: 'MODULE_COMPLETION', phaseId: 'phs-02', moduleId: 'mod-02', order: 2 }
    ];

    for (const r of requirements) {
      await connection.execute(
        `INSERT INTO \`Requirement\` (id, title, \`type\`, phaseId, moduleId, \`order\`, isArchived)
         VALUES (?, ?, ?, ?, ?, ?, false)
         ON DUPLICATE KEY UPDATE title=?, \`type\`=?, phaseId=?, moduleId=?, \`order\`=?`,
        [r.id, r.title, r.type, r.phaseId, r.moduleId, r.order, r.title, r.type, r.phaseId, r.moduleId, r.order]
      );
    }

    // 5. Seed Phase Criteria
    const criteria = [
      { id: 'crit-01', phaseId: 'phs-01', type: 'REQUIREMENT_APPROVED', targetRef: 'req-01', minCount: 1 },
      { id: 'crit-02', phaseId: 'phs-02', type: 'MEETING_COMPLETED', targetRef: 'ORIENTATION', minCount: 1 },
      { id: 'crit-03', phaseId: 'phs-03', type: 'MEETING_COMPLETED', targetRef: 'TARGET_SETTING', minCount: 1 },
      { id: 'crit-04', phaseId: 'phs-04', type: 'MEETING_COMPLETED', targetRef: 'COACHING_3MO', minCount: 1 },
      { id: 'crit-05', phaseId: 'phs-04', type: 'JOURNAL_MIN_COUNT', targetRef: 'JOURNAL', minCount: 1 },
      { id: 'crit-06', phaseId: 'phs-05', type: 'MEETING_COMPLETED', targetRef: 'COACHING_1YR', minCount: 1 }
    ];

    for (const c of criteria) {
      await connection.execute(
        `INSERT INTO \`PhaseCriterion\` (id, phaseId, \`type\`, targetRef, minCount)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`type\`=?, targetRef=?, minCount=?`,
        [c.id, c.phaseId, c.type, c.targetRef, c.minCount, c.type, c.targetRef, c.minCount]
      );
    }

    // 6. Ensure default employee has an OnboardingRecord pointing to phase 1
    await connection.execute(
      `INSERT INTO \`OnboardingRecord\` (id, userId, phaseId, startDate, isArchived)
       VALUES ('rec-emp-01', 'usr-emp-01', 'phs-01', NOW(), false)
       ON DUPLICATE KEY UPDATE phaseId='phs-01'`
    );

    console.log('✅ MySQL Database seeded successfully with Users, Phases, Modules, Requirements, and Criteria!');
  } catch (err) {
    console.error('❌ Direct MySQL Seed Error:', err.message);
  } finally {
    await connection.end();
  }
}

seed();
