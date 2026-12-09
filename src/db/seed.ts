import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminActions,
  aiAnalysis,
  aiReports,
  anonymousOwnership,
  feedback,
  issueGroups,
  notifications,
  profiles,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeedIfEmpty().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(feedback);
  if (Number(value) > 0) return;

  const sampleProfiles = await db
    .insert(profiles)
    .values([
      {
        uid: 'seed-admin-coordinator',
        fullName: 'Dr. Meera Kulkarni',
        email: 'dean.support@scholarflow.edu',
        role: 'admin',
        department: 'General Administration',
        academicYear: 'Postgraduate / PhD',
      },
      {
        uid: 'seed-student-aarav',
        fullName: 'Aarav Nair',
        email: 'aarav.nair@scholarflow.edu',
        role: 'student',
        department: 'CSE',
        academicYear: 'Year 3 (Junior)',
      },
      {
        uid: 'seed-student-diya',
        fullName: 'Diya Deshmukh',
        email: 'diya.deshmukh@scholarflow.edu',
        role: 'student',
        department: 'ECE',
        academicYear: 'Year 2 (Sophomore)',
      },
      {
        uid: 'seed-student-rohan',
        fullName: 'Rohan Gowda',
        email: 'rohan.gowda@scholarflow.edu',
        role: 'student',
        department: 'Mechanical',
        academicYear: 'Year 4 (Senior)',
      },
      {
        uid: 'seed-student-ananya',
        fullName: 'Ananya Verma',
        email: 'ananya.verma@scholarflow.edu',
        role: 'student',
        department: 'Civil',
        academicYear: 'Year 1 (Freshman)',
      },
    ])
    .onConflictDoNothing()
    .returning();

  const allProfiles =
    sampleProfiles.length > 0 ? sampleProfiles : await db.select().from(profiles);

  const adminUser = allProfiles.find((p) => p.role === 'admin') ?? allProfiles[0];
  const studentA = allProfiles.find((p) => p.email === 'aarav.nair@scholarflow.edu') ?? allProfiles[0];
  const studentB = allProfiles.find((p) => p.email === 'diya.deshmukh@scholarflow.edu') ?? allProfiles[0];
  const studentC = allProfiles.find((p) => p.email === 'rohan.gowda@scholarflow.edu') ?? allProfiles[0];
  const studentD = allProfiles.find((p) => p.email === 'ananya.verma@scholarflow.edu') ?? allProfiles[0];

  const daysAgo = (days: number) => new Date(Date.now() - days * 86400000);

  const seedEntries = [
    {
      code: 'SF-8401CS',
      owner: studentA,
      title: 'Wi-Fi disconnects repeatedly in Block C classrooms',
      description:
        'During morning data structures lectures in Block C rooms 301-304, the campus Wi-Fi drops every 10 minutes. Students cannot load online lab sheets or submit attendance quizzes.',
      category: 'Internet / Wi-Fi',
      department: 'CSE',
      assignedDepartment: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'High',
      isAnonymous: false,
      status: 'Under Review',
      language: 'en',
      createdAt: daysAgo(1),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.94,
        detectedCategory: 'Internet / Wi-Fi',
        summary: 'Frequent Wi-Fi disconnections in Block C classrooms are disrupting quizzes and access to course material.',
        urgencyLevel: 'Elevated',
        requiresHumanReview: false,
        recommendation: 'Audit Block C access point capacity, rebalance DHCP leases, and upgrade dual-band routers before exam week.',
      },
    },
    {
      code: 'SF-8402CS',
      owner: studentA,
      title: 'Very slow internet speed in CSE Lab 2',
      description:
        'Downloading Docker images and accessing GitHub repositories takes over 15 minutes because Lab 2 internet bandwidth is heavily throttled during peak hours.',
      category: 'Internet / Wi-Fi',
      department: 'CSE',
      assignedDepartment: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'High',
      isAnonymous: false,
      status: 'In Progress',
      language: 'en',
      createdAt: daysAgo(2),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.91,
        detectedCategory: 'Internet / Wi-Fi',
        summary: 'Severe internet throttling in CSE Lab 2 slows down software downloads and practical coding assignments.',
        urgencyLevel: 'Elevated',
        requiresHumanReview: false,
        recommendation: 'Set up a local package/container mirror and allocate dedicated VLAN bandwidth for CSE programming labs.',
      },
    },
    {
      code: 'SF-8403CS',
      owner: studentA,
      title: 'Cannot open LMS study materials on classroom Wi-Fi',
      description:
        'Whenever 60 students connect to the classroom Wi-Fi at once in CSE Block, the LMS portal times out and PDFs fail to download.',
      category: 'Internet / Wi-Fi',
      department: 'CSE',
      assignedDepartment: 'CSE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'High',
      isAnonymous: true,
      status: 'Pending',
      language: 'en',
      createdAt: daysAgo(2),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.9,
        detectedCategory: 'Internet / Wi-Fi',
        summary: 'High concurrent load causes classroom Wi-Fi timeouts when accessing LMS study materials.',
        urgencyLevel: 'Elevated',
        requiresHumanReview: false,
        recommendation: 'Deploy high-density Wi-Fi 6 access points in high-capacity lecture halls and enable local LMS caching.',
      },
    },
    {
      code: 'SF-8404HS',
      owner: studentD,
      title: 'Broken streetlights and unsafe walkway near Girls Hostel Block B',
      description:
        'Three pathway streetlights between the central library and Hostel Block B have been completely out for five nights, making the walk back after 8 PM feel unsafe.',
      category: 'Hostel',
      department: 'General Administration',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Urgent',
      isAnonymous: true,
      status: 'Under Review',
      language: 'en',
      createdAt: daysAgo(1),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.97,
        detectedCategory: 'Hostel',
        summary: 'Non-functional streetlights along the library-to-hostel pathway create a critical evening student safety hazard.',
        urgencyLevel: 'Critical',
        requiresHumanReview: true,
        recommendation: 'Dispatch campus electrical maintenance immediately for same-day lamp replacement and increase night security patrols.',
      },
    },
    {
      code: 'SF-8405EC',
      owner: studentB,
      title: 'Digital oscilloscopes in ECE Signal Lab need calibration',
      description:
        'Four out of ten oscilloscopes in the ECE Signal Processing Lab show unstable waveforms and faulty probes, forcing groups of six students to share one bench.',
      category: 'Infrastructure',
      department: 'ECE',
      assignedDepartment: 'ECE',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'High',
      isAnonymous: false,
      status: 'In Progress',
      language: 'en',
      createdAt: daysAgo(3),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.89,
        detectedCategory: 'Infrastructure',
        summary: 'Uncalibrated oscilloscopes and faulty probes in the ECE Signal Lab are causing equipment bottlenecks.',
        urgencyLevel: 'Elevated',
        requiresHumanReview: false,
        recommendation: 'Schedule preventive calibration with the lab technician and order replacement BNC probe kits.',
      },
    },
    {
      code: 'SF-8406LB',
      owner: studentB,
      title: 'Extended midnight library hours during exams are very helpful',
      description:
        'Keeping the central library open until midnight with quiet study pods and reliable charging sockets significantly improved exam preparation this month.',
      category: 'Library',
      department: 'General Administration',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 2 (Sophomore)',
      priority: 'Low',
      isAnonymous: false,
      status: 'Resolved',
      language: 'en',
      createdAt: daysAgo(4),
      analysis: {
        sentiment: 'Positive',
        confidence: 0.96,
        detectedCategory: 'Library',
        summary: 'Students strongly appreciate extended midnight library hours and well-equipped quiet study pods during exam season.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Institutionalize extended library hours for all midterm and semester examination periods.',
      },
    },
    {
      code: 'SF-8407ME',
      owner: studentC,
      title: 'Classroom projectors in Mechanical Block 202 and 205 are dim',
      description:
        'CAD diagrams and thermodynamics charts are barely readable from the back rows because projector lamps in rooms 202 and 205 are faded.',
      category: 'Infrastructure',
      department: 'Mechanical',
      assignedDepartment: 'Mechanical',
      academicYear: 'Year 4 (Senior)',
      priority: 'Medium',
      isAnonymous: false,
      status: 'Resolved',
      language: 'en',
      createdAt: daysAgo(5),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.86,
        detectedCategory: 'Infrastructure',
        summary: 'Faded projector lamps in Mechanical classrooms impair visibility of CAD drawings from rear seating.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Replace aging projector bulbs and establish a semesterly lumen brightness inspection schedule.',
      },
    },
    {
      code: 'SF-8408AC',
      owner: studentA,
      title: 'Hands-on cloud workshop by CSE faculty was excellent',
      description:
        'The weekend distributed systems lab led by Prof. Rao gave clear real-world deployment examples and helpful one-on-one debugging.',
      category: 'Faculty',
      department: 'CSE',
      assignedDepartment: 'CSE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Low',
      isAnonymous: false,
      status: 'Resolved',
      language: 'en',
      createdAt: daysAgo(6),
      analysis: {
        sentiment: 'Positive',
        confidence: 0.98,
        detectedCategory: 'Faculty',
        summary: 'Students praised the practical distributed systems workshop for clear instruction and individual debugging support.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Replicate this hands-on workshop model across other core engineering electives.',
      },
    },
    {
      code: 'SF-8409TR',
      owner: studentC,
      title: 'Route 4 morning college bus frequently arrives 20 minutes late',
      description:
        'Students commuting from the South Junction stop miss the first 8:30 AM lecture at least twice a week due to Route 4 bus delays.',
      category: 'Transportation',
      department: 'General Administration',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 4 (Senior)',
      priority: 'Medium',
      isAnonymous: false,
      status: 'Pending',
      language: 'en',
      createdAt: daysAgo(4),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.88,
        detectedCategory: 'Transportation',
        summary: 'Recurring 20-minute delays on Bus Route 4 cause commuters to miss early morning lectures.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Adjust Route 4 departure 15 minutes earlier and publish live GPS bus arrival updates.',
      },
    },
    {
      code: 'SF-8410CN',
      owner: studentD,
      title: 'Long queues and limited healthy options at North Canteen',
      description:
        'Between 12:30 PM and 1:15 PM the single billing counter at North Canteen creates a 25-minute wait, leaving almost no time to eat before lab.',
      category: 'Canteen',
      department: 'General Administration',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Medium',
      isAnonymous: true,
      status: 'Pending',
      language: 'en',
      createdAt: daysAgo(3),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.85,
        detectedCategory: 'Canteen',
        summary: 'Peak lunch congestion at the single North Canteen counter causes 25-minute waits between classes.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Open an express UPI pre-order counter during 12:15–1:30 PM and expand fresh meal options.',
      },
    },
    {
      code: 'SF-8411KN',
      owner: studentC,
      title: 'ಕ್ಯಾಂಪಸ್ ಗ್ರಂಥಾಲಯದಲ್ಲಿ ಕನ್ನಡ ತಾಂತ್ರಿಕ ಪುಸ್ತಕಗಳ ಕೊರತೆ',
      description:
        'ಗ್ರಂಥಾಲಯದಲ್ಲಿ ಇಂಜಿನಿಯರಿಂಗ್ ಮೂಲಭೂತ ವಿಷಯಗಳ ಹೆಚ್ಚಿನ ರೆಫರೆನ್ಸ್ ಪುಸ್ತಕಗಳು ಮತ್ತು ಶಾಂತ ಓದುವ ಸ್ಥಳಾವಕಾಶ ಬೇಕಾಗಿದೆ.',
      category: 'Library',
      department: 'Civil',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Low',
      isAnonymous: false,
      status: 'Under Review',
      language: 'kn',
      createdAt: daysAgo(5),
      analysis: {
        sentiment: 'Neutral',
        confidence: 0.82,
        detectedCategory: 'Library',
        summary: 'Student requested additional engineering reference titles and quiet reading space in the campus library (submitted in Kannada).',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Add requested foundational engineering reference editions to the next library procurement cycle.',
      },
    },
    {
      code: 'SF-8412HI',
      owner: studentD,
      title: 'छात्रवृत्ति कार्यालय में दस्तावेज़ सत्यापन प्रक्रिया धीमी है',
      description:
        'छात्रवृत्ति फॉर्म के सत्यापन के लिए छात्रों को तीन दिन तक कतार में लगना पड़ता है। ऑनलाइन टोकन प्रणाली शुरू की जानी चाहिए।',
      category: 'Administration',
      department: 'Civil',
      assignedDepartment: 'General Administration',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Medium',
      isAnonymous: false,
      status: 'Pending',
      language: 'hi',
      createdAt: daysAgo(2),
      analysis: {
        sentiment: 'Negative',
        confidence: 0.87,
        detectedCategory: 'Administration',
        summary: 'Manual scholarship document verification causes multi-day queues; student suggests an online appointment token system (submitted in Hindi).',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Introduce online slot booking and digital document pre-checks for the scholarship desk.',
      },
    },
    {
      code: 'SF-8413SS',
      owner: studentB,
      title: 'Career counseling mock interviews boosted placement readiness',
      description:
        'The Student Support cell organized alumni mock interviews and resume reviews that directly helped final-year and pre-final students prepare.',
      category: 'Student Support',
      department: 'ECE',
      assignedDepartment: 'ECE',
      academicYear: 'Year 3 (Junior)',
      priority: 'Low',
      isAnonymous: false,
      status: 'Resolved',
      language: 'en',
      createdAt: daysAgo(7),
      analysis: {
        sentiment: 'Positive',
        confidence: 0.95,
        detectedCategory: 'Student Support',
        summary: 'Alumni-led mock interviews and resume reviews organized by Student Support were highly valued by students.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Expand alumni mock interview sessions to bi-monthly cohorts across all engineering branches.',
      },
    },
    {
      code: 'SF-8414EL',
      owner: studentC,
      title: 'Request for standardized internal assessment rubric timeline',
      description:
        'Publishing internal test rubrics and assignment deadlines at least two weeks in advance would help students balance lab submissions across courses.',
      category: 'Academics',
      department: 'Electrical',
      assignedDepartment: 'Electrical',
      academicYear: 'Year 3 (Junior)',
      priority: 'Medium',
      isAnonymous: false,
      status: 'Under Review',
      language: 'en',
      createdAt: daysAgo(6),
      analysis: {
        sentiment: 'Neutral',
        confidence: 0.84,
        detectedCategory: 'Academics',
        summary: 'Students request two-week advance publication of internal assessment rubrics to better balance lab workloads.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        recommendation: 'Adopt a department-wide calendar policy requiring rubric publication 14 days prior to assessments.',
      },
    },
  ];

  const insertedFeedback: Array<{ id: number; code: string; status: string; ownerId: number }> = [];

  for (const entry of seedEntries) {
    const [row] = await db
      .insert(feedback)
      .values({
        feedbackCode: entry.code,
        userId: entry.isAnonymous ? null : entry.owner.id,
        title: entry.title,
        description: entry.description,
        category: entry.category,
        department: entry.department,
        assignedDepartment: entry.assignedDepartment,
        academicYear: entry.academicYear,
        priority: entry.priority,
        isAnonymous: entry.isAnonymous,
        status: entry.status,
        language: entry.language,
        createdAt: entry.createdAt,
        updatedAt: entry.createdAt,
      })
      .returning();

    if (entry.isAnonymous) {
      await db.insert(anonymousOwnership).values({
        feedbackId: row.id,
        profileId: entry.owner.id,
      });
    }

    await db.insert(aiAnalysis).values({
      feedbackId: row.id,
      sentiment: entry.analysis.sentiment,
      sentimentConfidence: entry.analysis.confidence,
      detectedCategory: entry.analysis.detectedCategory,
      summary: entry.analysis.summary,
      urgencyLevel: entry.analysis.urgencyLevel,
      requiresHumanReview: entry.analysis.requiresHumanReview,
      aiRecommendation: entry.analysis.recommendation,
      createdAt: entry.createdAt,
    });

    insertedFeedback.push({ id: row.id, code: row.feedbackCode, status: row.status, ownerId: entry.owner.id });
  }

  // Seed sample admin actions on resolved / in-progress items
  const resolvedItem = insertedFeedback.find((f) => f.code === 'SF-8407ME');
  const inProgressItem = insertedFeedback.find((f) => f.code === 'SF-8402CS');
  const urgentItem = insertedFeedback.find((f) => f.code === 'SF-8404HS');

  if (resolvedItem) {
    await db.insert(adminActions).values({
      feedbackId: resolvedItem.id,
      adminId: adminUser.id,
      action: 'Status Updated to Resolved',
      remarks: 'Replaced projector bulbs in Mechanical rooms 202 and 205; brightness verified.',
      previousStatus: 'In Progress',
      newStatus: 'Resolved',
      createdAt: daysAgo(2),
    });
  }

  if (inProgressItem) {
    await db.insert(adminActions).values({
      feedbackId: inProgressItem.id,
      adminId: adminUser.id,
      action: 'Assigned to Network Engineering',
      remarks: 'IT infrastructure team scheduled VLAN bandwidth expansion and access point upgrade.',
      previousStatus: 'Pending',
      newStatus: 'In Progress',
      createdAt: daysAgo(1),
    });
  }

  // Seed initial issue clusters
  await db.insert(issueGroups).values([
    {
      issueTitle: 'Classroom & Lab Wi-Fi Connectivity Instability',
      issueDescription:
        'Multiple CSE students report repeated Wi-Fi drops in Block C classrooms and throttled speeds in Lab 2, disrupting LMS access and online assessments.',
      category: 'Internet / Wi-Fi',
      department: 'CSE',
      reportCount: 3,
      priority: 'High',
      status: 'In Progress',
      aiRecommendation:
        'Conduct a Block C RF survey, deploy high-density Wi-Fi 6 access points, and provision dedicated lab bandwidth.',
      language: 'en',
    },
    {
      issueTitle: 'Evening Campus Walkway Lighting & Hostel Safety',
      issueDescription:
        'Broken pathway streetlights between the Central Library and Girls Hostel Block B create an urgent safety concern after 8 PM.',
      category: 'Hostel',
      department: 'General Administration',
      reportCount: 1,
      priority: 'Urgent',
      status: 'Open',
      aiRecommendation:
        'Dispatch same-day electrical repair for all dark lamps and assign evening campus patrol coverage.',
      language: 'en',
    },
    {
      issueTitle: 'Laboratory Instrumentation Maintenance',
      issueDescription:
        'Uncalibrated oscilloscopes and aging classroom projectors reduce instructional clarity in ECE and Mechanical departments.',
      category: 'Infrastructure',
      department: 'ECE',
      reportCount: 2,
      priority: 'High',
      status: 'In Progress',
      aiRecommendation:
        'Institute a pre-semester calibration audit for ECE lab benches and replace worn probe sets.',
      language: 'en',
    },
  ]);

  // Seed initial executive summary report
  await db.insert(aiReports).values({
    reportType: 'executive',
    language: 'en',
    departmentFilter: 'All',
    executiveSummary:
      'Across 14 active campus submissions, student satisfaction is strong around extended exam-week library hours, practical faculty workshops, and placement mock interviews. However, three recurring operational bottlenecks require prompt intervention: unstable classroom and lab Wi-Fi in the CSE block, evening pathway lighting near Girls Hostel Block B (flagged Urgent for human review), and lab oscilloscope calibration in ECE.',
    departmentSummariesJson: JSON.stringify([
      {
        department: 'CSE',
        summary:
          'High appreciation for hands-on cloud faculty workshops, offset by repeated Wi-Fi disconnections in Block C classrooms and throttled Lab 2 internet.',
        topIssues: ['Block C Wi-Fi disconnects', 'Lab 2 bandwidth throttling', 'LMS portal timeouts'],
        recommendedAction: 'Upgrade Block C access points and provision local package mirroring in Lab 2.',
        feedbackCount: 4,
      },
      {
        department: 'ECE',
        summary:
          'Strong positive feedback for career mock interviews, alongside an operational request to calibrate digital oscilloscopes in the Signal Processing Lab.',
        topIssues: ['Oscilloscope calibration & probe replacement'],
        recommendedAction: 'Complete technician calibration and stock spare BNC probe kits.',
        feedbackCount: 2,
      },
      {
        department: 'General Administration',
        summary:
          'Extended midnight library hours earned high praise, while hostel walkway lighting requires immediate safety remediation and Bus Route 4 / North Canteen need peak-hour scheduling improvements.',
        topIssues: ['Hostel Block B broken streetlights', 'Bus Route 4 delays', 'North Canteen lunch queues'],
        recommendedAction: 'Prioritize same-day streetlight repairs and introduce express lunch counters.',
        feedbackCount: 4,
      },
      {
        department: 'Mechanical',
        summary: 'Classroom projector brightness concerns in rooms 202 and 205 have already been resolved via bulb replacements.',
        topIssues: ['Projector lamp maintenance (Resolved)'],
        recommendedAction: 'Maintain periodic classroom AV brightness checks.',
        feedbackCount: 1,
      },
      {
        department: 'Civil',
        summary:
          'Multilingual feedback in Kannada and Hindi highlights demand for additional library engineering references and faster digital scholarship document verification.',
        topIssues: ['Scholarship office queue delays', 'Engineering reference books'],
        recommendedAction: 'Launch online slot booking for scholarship verification.',
        feedbackCount: 2,
      },
    ]),
    topIssuesJson: JSON.stringify([
      {
        title: 'Classroom & Lab Wi-Fi Connectivity Instability',
        category: 'Internet / Wi-Fi',
        department: 'CSE',
        reportCount: 3,
        priority: 'High',
        recommendation: 'Audit Block C access points and upgrade to high-density Wi-Fi 6 routers.',
      },
      {
        title: 'Broken Streetlights Near Girls Hostel Block B',
        category: 'Hostel',
        department: 'General Administration',
        reportCount: 1,
        priority: 'Urgent',
        recommendation: 'Same-day electrical replacement and temporary evening security escort.',
      },
      {
        title: 'ECE Signal Lab Oscilloscope Calibration',
        category: 'Infrastructure',
        department: 'ECE',
        reportCount: 2,
        priority: 'High',
        recommendation: 'Calibrate all 10 benches and replace faulty probes.',
      },
    ]),
    recommendationsJson: JSON.stringify([
      'Dispatch immediate electrical maintenance to restore streetlights on the Girls Hostel Block B walkway.',
      'Conduct a network load test in CSE Block C classrooms and install high-density Wi-Fi 6 access points.',
      'Calibrate ECE Signal Lab oscilloscopes and replace damaged probes ahead of practical exams.',
      'Introduce online appointment tokens at the Scholarship Office to eliminate multi-day queues.',
      'Institutionalize midnight library hours during exam periods and expand alumni mock interview cohorts.',
    ]),
    improvementTrends:
      'Resolution rate currently stands at 29% (4 resolved, 5 under review/in progress). Academic workshops and library hours drive 100% of positive sentiment, while infrastructure & Wi-Fi account for 60% of negative sentiment.',
    unresolvedProblemsJson: JSON.stringify([
      'Broken streetlights near Girls Hostel Block B (Urgent — flagged for immediate review)',
      'Recurring CSE Block C Wi-Fi disconnections (3 related reports)',
      'Scholarship office multi-day document verification queues',
      'Bus Route 4 morning 20-minute arrival delays',
    ]),
    feedbackCount: 14,
  });

  // Seed admin notifications
  await db.insert(notifications).values([
    {
      recipientRole: 'admin',
      feedbackId: urgentItem?.id ?? null,
      type: 'urgent_alert',
      title: 'Urgent Safety Report Flagged for Human Review',
      message:
        'Anonymous report SF-8404HS reports broken streetlights near Girls Hostel Block B. Immediate inspection recommended.',
      isRead: false,
    },
    {
      recipientRole: 'admin',
      feedbackId: inProgressItem?.id ?? null,
      type: 'repeated_issue',
      title: 'Recurring Issue Detected: CSE Wi-Fi Instability',
      message: '3 separate student reports cite Wi-Fi drops and slow LMS loading in CSE Block C and Lab 2.',
      isRead: false,
    },
    {
      recipientRole: 'admin',
      feedbackId: null,
      type: 'pending_attention',
      title: 'Pending Issues Requiring Review',
      message: '4 newly submitted reports across Transportation, Canteen, and Administration await triage.',
      isRead: false,
    },
  ]);
}
