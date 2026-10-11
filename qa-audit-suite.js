import { query, queryOne, genId } from './server/utils/db.js';

const API_BASE = 'http://localhost:3000/api';

async function loginAs(email, password = 'devpassword123') {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (data.token) return data.token;
  if (data.requiresTwoFactor) {
    const vRes = await fetch(`${API_BASE}/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ twoFactorToken: data.twoFactorToken, code: data.devOtpCode })
    });
    const vData = await vRes.json();
    return vData.token;
  }
  throw new Error(`Login failed for ${email}: ${JSON.stringify(data)}`);
}

async function runQA() {
  console.log('====================================================');
  console.log('🚀 STARTING COMPREHENSIVE SYSTEM QA & AUDIT SUITE');
  console.log('====================================================\n');

  const results = [];
  function assert(testName, condition, details = '') {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      results.push({ name: testName, pass: true });
    } else {
      console.error(`❌ FAIL: ${testName} - ${details}`);
      results.push({ name: testName, pass: false, error: details });
    }
  }

  // 1. Health Checks
  console.log('\n--- 1. SYSTEM HEALTH CHECKS ---');
  try {
    const healthRes = await fetch(`${API_BASE}/health`);
    assert('GET /api/health returns 200', healthRes.status === 200);
    const heroHealthRes = await fetch(`${API_BASE}/heroai/health`);
    assert('GET /api/heroai/health returns valid status (200 or 503 degraded)', [200, 503].includes(heroHealthRes.status));
  } catch (err) {
    assert('Health endpoints reachable', false, err.message);
  }

  // 2. Authentication & 2FA
  console.log('\n--- 2. AUTHENTICATION & SESSIONS ---');
  let empToken, supToken, adminToken;
  try {
    empToken = await loginAs('employee@dev.local');
    assert('Login as Employee with 2FA OTP', !!empToken);
    supToken = await loginAs('supervisor@dev.local');
    assert('Login as Supervisor with 2FA OTP', !!supToken);
    adminToken = await loginAs('admin@dev.local');
    assert('Login as Admin with 2FA OTP', !!adminToken);

    // Check GET /api/auth/me
    const meRes = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    const meData = await meRes.json();
    assert('GET /api/auth/me returns user profile', meRes.status === 200 && meData.user?.email === 'employee@dev.local');
  } catch (err) {
    assert('Authentication flow', false, err.message);
  }

  // 3. Employee Modules & Progress
  console.log('\n--- 3. EMPLOYEE MODULES & PROGRESS ---');
  try {
    // Reset progress first for usr-emp-01 to ensure deterministic state
    await fetch(`${API_BASE}/modules/reset-progress`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${empToken}` }
    });

    const modsRes = await fetch(`${API_BASE}/modules`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    const modsData = await modsRes.json();
    assert('GET /api/modules returns modules array', modsRes.status === 200 && Array.isArray(modsData.modules));
    
    // Check initial status after reset
    const allNotStarted = modsData.modules.every(m => m.status === 'not-started');
    assert('All unstarted modules are NOT-STARTED (no artificial locking)', allNotStarted, JSON.stringify(modsData.modules.map(m => m.status)));

    // Test completing Module 1
    const comp1 = await fetch(`${API_BASE}/modules/mod-01/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ status: 'COMPLETED' })
    });
    assert('Complete mod-01 returns 200', comp1.status === 200);

    // Verify requirement link auto-approval for mod-01
    const sub01 = await queryOne(
      `SELECT rs.* FROM RequirementSubmission rs 
       JOIN Requirement r ON rs.requirementId = r.id 
       WHERE r.moduleId = 'mod-01' AND rs.userId = 'usr-emp-01'`
    );
    assert('mod-01 auto-approved corresponding RequirementSubmission', sub01 && sub01.status === 'APPROVED');

    // Test completing Module 2
    const comp2 = await fetch(`${API_BASE}/modules/mod-02/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ status: 'COMPLETED' })
    });
    assert('Complete mod-02 returns 200', comp2.status === 200);

    // Test completing Module 3
    const comp3 = await fetch(`${API_BASE}/modules/mod-03/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ status: 'COMPLETED' })
    });
    assert('Complete mod-03 returns 200', comp3.status === 200);

  } catch (err) {
    assert('Module progress tests', false, err.message);
  }

  // 4. Checklist & Phase Advancement
  console.log('\n--- 4. CHECKLIST & PHASE ADVANCEMENT ---');
  try {
    const chkRes = await fetch(`${API_BASE}/me/checklist`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    const chkData = await chkRes.json();
    assert('GET /api/me/checklist returns 200', chkRes.status === 200);
    assert('Checklist includes employee currentPhase', !!chkData.employee?.currentPhase);
    assert('Checklist includes phases list', Array.isArray(chkData.checklist));
  } catch (err) {
    assert('Checklist tests', false, err.message);
  }

  // 5. Meetings & Coaching Hub
  console.log('\n--- 5. MEETINGS & COACHING HUB ---');
  try {
    // Fetch employee meetings
    const empMeetingsRes = await fetch(`${API_BASE}/me/meetings`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    assert('GET /api/me/meetings returns 200', empMeetingsRes.status === 200);

    // Supervisor schedules a meeting with employee
    const schedRes = await fetch(`${API_BASE}/supervisor/meetings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supToken}` },
      body: JSON.stringify({
        employeeId: 'usr-emp-01',
        meetingType: 'ORIENTATION_1ON1',
        scheduledAt: new Date(Date.now() + 86400000 * 2).toISOString(),
        notes: 'QA Automated Test Meeting'
      })
    });
    const schedData = await schedRes.json();
    assert('Supervisor POST /api/supervisor/meetings returns 201', schedRes.status === 201 && !!schedData.meeting?.id);

    if (schedData.meeting?.id) {
      const meetId = schedData.meeting.id;
      // Supervisor completes the meeting
      const patchRes = await fetch(`${API_BASE}/supervisor/meetings/${meetId}/complete`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supToken}` }
      });
      assert('Supervisor PATCH /api/supervisor/meetings/:id/complete returns 200', patchRes.status === 200);

      // Clean up test meeting
      await query(`DELETE FROM Meeting WHERE id = ?`, [meetId]);
    }
  } catch (err) {
    assert('Meetings tests', false, err.message);
  }

  // 6. Supervisor Dashboard & Supervisees Tracker
  console.log('\n--- 6. SUPERVISOR DASHBOARD & TRACKER ---');
  try {
    const supvRes = await fetch(`${API_BASE}/supervisor/supervisees`, {
      headers: { Authorization: `Bearer ${supToken}` }
    });
    const supvData = await supvRes.json();
    assert('GET /api/supervisor/supervisees returns 200', supvRes.status === 200);
    assert('Supervisees list includes usr-emp-01', Array.isArray(supvData.supervisees) && supvData.supervisees.some(s => s.id === 'usr-emp-01'));

    const notifsRes = await fetch(`${API_BASE}/supervisor/notifications`, {
      headers: { Authorization: `Bearer ${supToken}` }
    });
    assert('GET /api/supervisor/notifications returns 200', notifsRes.status === 200);
  } catch (err) {
    assert('Supervisor tests', false, err.message);
  }

  // 7. Admin Features
  console.log('\n--- 7. ADMIN CONTROLS & MANAGEMENT ---');
  try {
    const admDashRes = await fetch(`${API_BASE}/admin/dashboard/metrics`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert('GET /api/admin/dashboard/metrics returns 200', admDashRes.status === 200);

    const admUsersRes = await fetch(`${API_BASE}/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert('GET /api/admin/users returns 200', admUsersRes.status === 200);

    const admPhasesRes = await fetch(`${API_BASE}/admin/phases`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert('GET /api/admin/phases returns 200', admPhasesRes.status === 200);

    const admHomeRes = await fetch(`${API_BASE}/admin/homepage-config`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert('GET /api/admin/homepage-config returns 200', admHomeRes.status === 200);
  } catch (err) {
    assert('Admin tests', false, err.message);
  }

  // 8. Quizzes & Assessments
  console.log('\n--- 8. QUIZZES & ASSESSMENTS ---');
  try {
    // Admin creates a quiz for mod-03
    const quizCreateRes = await fetch(`${API_BASE}/admin/modules/mod-03/quiz`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Ethics Assessment Quiz',
        questions: [
          { question: 'What is the primary core value of DTI?', options: ['Integrity', 'Laziness', 'Indifference'], answerIndex: 0 },
          { question: 'Are public officials required to file SALN annually?', options: ['Yes', 'No'], answerIndex: 0 }
        ]
      })
    });
    const quizCreateData = await quizCreateRes.json();
    assert('Admin PUT /api/admin/modules/:id/quiz returns 200', quizCreateRes.status === 200 && !!quizCreateData.quiz?.id);

    const quizId = quizCreateData.quiz?.id;
    if (quizId) {
      // Employee fetches the quiz
      const getQuizRes = await fetch(`${API_BASE}/me/quiz/${quizId}`, {
        headers: { Authorization: `Bearer ${empToken}` }
      });
      const getQuizData = await getQuizRes.json();
      assert('Employee GET /api/me/quiz/:id returns 200 with questions', getQuizRes.status === 200 && Array.isArray(getQuizData.quiz?.questions));

      // Employee submits quiz answers (100% correct)
      const subQuizRes = await fetch(`${API_BASE}/me/quiz/${quizId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
        body: JSON.stringify({
          answers: { 0: 0, 1: 0 }
        })
      });
      const subQuizData = await subQuizRes.json();
      assert('Employee POST /api/me/quiz/:id/submit calculates score and passes', subQuizRes.status === 201 && (subQuizData.submission?.passed === true || subQuizData.submission?.passed === 1));
    }
  } catch (err) {
    assert('Quiz workflow tests', false, err.message);
  }

  // 9. Reflective Journal & Calendar
  console.log('\n--- 9. REFLECTIVE JOURNAL & CALENDAR ---');
  try {
    const journalRes = await fetch(`${API_BASE}/me/journal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({
        content: 'Today was an inspiring onboarding session learning DTI core values.',
        phaseId: 'phs-01'
      })
    });
    assert('Employee POST /api/me/journal creates entry (201)', journalRes.status === 201);

    const getJRes = await fetch(`${API_BASE}/me/journal`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    const getJData = await getJRes.json();
    assert('Employee GET /api/me/journal returns entries list', getJRes.status === 200 && Array.isArray(getJData.journals));

    const eventsRes = await fetch(`${API_BASE}/me/calendar-events`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    const eventsData = await eventsRes.json();
    assert('Employee GET /api/me/calendar-events returns synchronized events', eventsRes.status === 200 && Array.isArray(eventsData.events));
  } catch (err) {
    assert('Journal & Calendar tests', false, err.message);
  }

  // 10. Training Requests & Admin Review
  console.log('\n--- 10. TRAINING REQUESTS & ADMIN REVIEW ---');
  try {
    const reqTrainRes = await fetch(`${API_BASE}/me/trainings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ title: 'Customer Experience & Public Service Excellence' })
    });
    const reqTrainData = await reqTrainRes.json();
    assert('Employee POST /api/me/trainings requests course (201)', reqTrainRes.status === 201 && !!reqTrainData.training?.id);

    const trainId = reqTrainData.training?.id;
    if (trainId) {
      const getTrainRes = await fetch(`${API_BASE}/me/trainings`, {
        headers: { Authorization: `Bearer ${empToken}` }
      });
      assert('Employee GET /api/me/trainings lists trainings', getTrainRes.status === 200);

      // Admin reviews training record
      const revTrainRes = await fetch(`${API_BASE}/admin/training-records/${trainId}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'APPROVED' })
      });
      assert('Admin PATCH /api/admin/training-records/:id/review approves training (200)', revTrainRes.status === 200);

      // Clean up training record
      await query(`DELETE FROM TrainingRecord WHERE id = ?`, [trainId]);
    }
  } catch (err) {
    assert('Training tests', false, err.message);
  }

  // 11. Dynamic Meeting Types & Learning Videos
  console.log('\n--- 11. DYNAMIC MEETING TYPES & LEARNING VIDEOS ---');
  try {
    // Admin creates dynamic meeting type
    const addTypeRes = await fetch(`${API_BASE}/admin/meeting-types`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ label: 'Quarterly OKR Alignment' })
    });
    const addTypeData = await addTypeRes.json();
    assert('Admin POST /api/admin/meeting-types creates custom type (201)', addTypeRes.status === 201 && !!addTypeData.meetingType?.id);

    if (addTypeData.meetingType?.id) {
      const typeId = addTypeData.meetingType.id;
      // Supervisor reads types
      const supTypesRes = await fetch(`${API_BASE}/supervisor/meeting-types`, {
        headers: { Authorization: `Bearer ${supToken}` }
      });
      const supTypesData = await supTypesRes.json();
      assert('Supervisor GET /api/supervisor/meeting-types includes new custom type', supTypesData.meetingTypes.some(t => t.id === typeId));

      // Admin deletes custom type
      const delTypeRes = await fetch(`${API_BASE}/admin/meeting-types/${typeId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert('Admin DELETE /api/admin/meeting-types/:id deletes custom type (200)', delTypeRes.status === 200);
    }

    // Admin creates supervisor learning video
    const addVidRes = await fetch(`${API_BASE}/admin/learning-videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Effective Mentorship in Public Service',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        durationMinutes: 12
      })
    });
    const addVidData = await addVidRes.json();
    assert('Admin POST /api/admin/learning-videos creates guide (201)', addVidRes.status === 201 && !!addVidData.video?.id);

    if (addVidData.video?.id) {
      const vidId = addVidData.video.id;
      const getVidRes = await fetch(`${API_BASE}/supervisor/learning-videos`, {
        headers: { Authorization: `Bearer ${supToken}` }
      });
      const getVidData = await getVidRes.json();
      assert('Supervisor GET /api/supervisor/learning-videos includes new video', getVidData.videos.some(v => v.id === vidId));

      const delVidRes = await fetch(`${API_BASE}/admin/learning-videos/${vidId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert('Admin DELETE /api/admin/learning-videos/:id deletes video (200)', delVidRes.status === 200);
    }
  } catch (err) {
    assert('Dynamic meeting types & videos tests', false, err.message);
  }

  // 12. User Settings & Email Notification Toggles
  console.log('\n--- 12. USER SETTINGS & NOTIFICATION TOGGLES ---');
  try {
    const getSetRes = await fetch(`${API_BASE}/users/me/settings`, {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    assert('GET /api/users/me/settings returns 200', getSetRes.status === 200);

    const patchSetRes = await fetch(`${API_BASE}/users/me/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ emailNotifications: true })
    });
    const patchSetData = await patchSetRes.json();
    assert('PATCH /api/users/me/settings updates preferences (200)', patchSetRes.status === 200 && patchSetData.settings?.emailNotifications === true);
  } catch (err) {
    assert('Settings tests', false, err.message);
  }

  console.log('\n====================================================');
  const failed = results.filter(r => !r.pass);
  console.log(`🏁 QA COMPLETED: ${results.length - failed.length}/${results.length} PASSED`);
  if (failed.length > 0) {
    console.error(`💥 ${failed.length} TESTS FAILED:`);
    failed.forEach(f => console.error(`  - ${f.name}: ${f.error}`));
  } else {
    console.log('🎉 ALL SYSTEM MODULES & PROCESSES PASSED WITH ZERO ERRORS!');
  }
  console.log('====================================================\n');
  process.exit(failed.length > 0 ? 1 : 0);
}

runQA().catch(err => {
  console.error('FATAL QA SUITE ERROR:', err);
  process.exit(1);
});
