import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../server.mjs';

function cookieHeader(res) {
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(';')[0] : '';
}

test('GC27 auth, CSRF, registration, and abstract persistence', async () => {
  const app = createApp({ dbPath: ':memory:', enableRateLimit: false });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Static serving and path traversal block
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const traversal = await fetch(`${base}/assets/%2e%2e/server.mjs`);
    assert.equal(traversal.status, 404);
    const directServer = await fetch(`${base}/server.mjs`);
    assert.equal(directServer.status, 404);

    // 2. Unauthenticated state
    const anonMe = await fetch(`${base}/api/auth/me`);
    assert.equal(anonMe.status, 200);
    assert.equal((await anonMe.json()).authenticated, false);

    // 3. Register User A (including Unicode characters in name/affiliation)
    const regA = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Dr. Zeynep Çağlar',
        email: 'Zeynep@Hacettepe.EDU.TR',
        affiliation: 'Hacettepe Üniversitesi',
        password: 'GreenChem2027!',
      }),
    });
    assert.equal(regA.status, 201);
    const cookieA = cookieHeader(regA);
    assert.ok(cookieA.startsWith('gc27_sid='));
    const dataA = await regA.json();
    assert.equal(dataA.authenticated, true);
    assert.equal(dataA.user.email, 'zeynep@hacettepe.edu.tr');
    assert.equal(dataA.user.fullName, 'Dr. Zeynep Çağlar');
    assert.equal(dataA.user.isHacettepe, true);
    assert.equal(dataA.user.hacettepeRole, 'staff');
    assert.equal(dataA.user.emailVerified, false);
    assert.match(dataA.verification.devPreviewCode, /^\d{6}$/);
    assert.ok(dataA.csrfToken);

    // Unverified user cannot claim Hacettepe Member category, enable 2FA, or submit abstracts
    const blockedBeforeVerify = await fetch(`${base}/api/registration`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ category: 'Hacettepe University Member' }),
    });
    assert.equal(blockedBeforeVerify.status, 403);

    assert.equal(dataA.user.twoFactorEnabled, true);

    const blocked2faToggleBeforeVerify = await fetch(`${base}/api/auth/2fa/toggle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(blocked2faToggleBeforeVerify.status, 400);

    const blockedAbstractBeforeVerify = await fetch(`${base}/api/abstracts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({
        track: '01 · Green Chemistry',
        presentationFormat: 'Oral Presentation',
        title: 'Blocked Unverified Abstract Title',
        authors: 'Z. Çağlar',
        affiliation: 'Hacettepe University',
        keywords: 'CO2',
        body: 'This study investigates recyclable deep eutectic solvent systems for mild catalytic carbon dioxide fixation into cyclic carbonates.',
      }),
    });
    assert.equal(blockedAbstractBeforeVerify.status, 403);

    // Bad OTP rejected, valid OTP verifies email & unlocks Hacettepe Member
    const wrongOtp = await fetch(`${base}/api/auth/verify-email/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(wrongOtp.status, 400);

    const okOtp = await fetch(`${base}/api/auth/verify-email/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ code: dataA.verification.devPreviewCode }),
    });
    assert.equal(okOtp.status, 200);
    const verifiedBody = await okOtp.json();
    assert.equal(verifiedBody.verified, true);
    assert.equal(verifiedBody.portal.user.emailVerified, true);

    const hacettepeMemberReg = await fetch(`${base}/api/registration`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ category: 'Hacettepe University Member', notes: 'Faculty' }),
    });
    assert.equal(hacettepeMemberReg.status, 200);
    assert.equal((await hacettepeMemberReg.json()).portal.registration.category, 'Hacettepe University Member');

    // Duplicate email rejected
    const dupA = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Duplicate',
        email: 'zeynep@hacettepe.edu.tr',
        affiliation: 'Test',
        password: 'GreenChem2027!',
      }),
    });
    assert.equal(dupA.status, 409);

    // 4. CSRF check on mutating route
    const noCsrf = await fetch(`${base}/api/registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ category: 'Academic / Faculty' }),
    });
    assert.equal(noCsrf.status, 403);

    // Registration upsert with CSRF
    const okReg = await fetch(`${base}/api/registration`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({ category: 'Academic / Faculty', notes: 'Dietary: Vegetarian' }),
    });
    assert.equal(okReg.status, 200);
    const regBody = await okReg.json();
    assert.equal(regBody.portal.registration.category, 'Academic / Faculty');

    // 5. Submit abstract
    const subAbs = await fetch(`${base}/api/abstracts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': dataA.csrfToken,
      },
      body: JSON.stringify({
        track: '01 · Green Chemistry',
        presentationFormat: 'Oral Presentation',
        title: 'Catalytic CO2 Conversion in Deep Eutectic Solvents',
        authors: 'Z. Çağlar, M. Yılmaz',
        affiliation: 'Hacettepe University',
        keywords: 'CO2, catalysis, eutectic solvents',
        body: 'This study investigates recyclable deep eutectic solvent systems for mild catalytic carbon dioxide fixation into cyclic carbonates with high atom economy and minimal solvent waste.',
      }),
    });
    assert.equal(subAbs.status, 201);
    const absBody = await subAbs.json();
    assert.match(absBody.referenceCode, /^GC27-[A-F0-9]{6}$/);
    assert.equal(absBody.portal.abstracts.length, 1);
    const absId = absBody.portal.abstracts[0].id;

    // 6. User B (external domain) also gets universal OTP verification, stays non-Hacettepe, and tests optional 2FA
    const regB = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Other Researcher',
        email: 'other@example.org',
        affiliation: 'METU',
        password: 'AnotherPassword99!',
      }),
    });
    const cookieB = cookieHeader(regB);
    const dataB = await regB.json();
    assert.equal(dataB.user.isHacettepe, false);
    assert.equal(dataB.user.hacettepeRole, 'external');
    assert.equal(dataB.user.emailVerified, false);
    assert.match(dataB.verification.devPreviewCode, /^\d{6}$/);

    // External unverified user blocked from abstract submission until OTP confirmation
    const extUnverifiedAbs = await fetch(`${base}/api/abstracts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken },
      body: JSON.stringify({
        track: '01 · Green Chemistry',
        presentationFormat: 'Poster Presentation',
        title: 'Unverified External Abstract',
        authors: 'O. Researcher',
        affiliation: 'METU',
        keywords: 'green',
        body: 'This study investigates mild catalytic depolymerization of biobased polyesters using benign solvents and heterogeneous catalytic support materials.',
      }),
    });
    assert.equal(extUnverifiedAbs.status, 403);

    // Verify User B email -> stays external (cannot claim Hacettepe category) but can enable 2FA
    const verifyB = await fetch(`${base}/api/auth/verify-email/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken },
      body: JSON.stringify({ code: dataB.verification.devPreviewCode }),
    });
    assert.equal(verifyB.status, 200);
    const verifyBBody = await verifyB.json();
    assert.equal(verifyBBody.portal.user.emailVerified, true);
    assert.equal(verifyBBody.portal.user.isHacettepe, false);

    // External email still blocked from Hacettepe Member category even after verifying email
    const extBlocked = await fetch(`${base}/api/registration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken },
      body: JSON.stringify({ category: 'Hacettepe University Member' }),
    });
    assert.equal(extBlocked.status, 403);

    // Mandatory 2FA cannot be disabled; every login requires 6-digit email challenge
    const disable2faAttempt = await fetch(`${base}/api/auth/2fa/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(disable2faAttempt.status, 400);

    await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieB, 'X-CSRF-Token': dataB.csrfToken },
    });

    const loginStep1B = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@example.org', password: 'AnotherPassword99!' }),
    });
    assert.equal(loginStep1B.status, 200);
    const challengeB = await loginStep1B.json();
    assert.equal(challengeB.requires2FA, true);
    assert.ok(challengeB.challengeToken);
    assert.match(challengeB.devPreviewCode, /^\d{6}$/);

    const bad2faB = await fetch(`${base}/api/auth/login/2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken: challengeB.challengeToken, code: '000000' }),
    });
    assert.equal(bad2faB.status, 400);

    const good2faB = await fetch(`${base}/api/auth/login/2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken: challengeB.challengeToken, code: challengeB.devPreviewCode }),
    });
    assert.equal(good2faB.status, 200);
    const cookieB2 = cookieHeader(good2faB);
    assert.ok(cookieB2.startsWith('gc27_sid='));
    const login2faDone = await good2faB.json();
    assert.equal(login2faDone.authenticated, true);
    assert.equal(login2faDone.user.twoFactorEnabled, true);

    // Spoofed domain rejected; student Hacettepe subdomain accepted
    const spoofReg = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'External User',
        email: 'user@fakehacettepe.edu.tr',
        affiliation: 'External Univ',
        password: 'Password2027!',
      }),
    });
    assert.equal(spoofReg.status, 201);
    assert.equal((await spoofReg.json()).user.isHacettepe, false);

    const studentReg = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ali Kaya',
        email: 'ali@ogrenci.hacettepe.edu.tr',
        affiliation: '',
        password: 'Password2027!',
      }),
    });
    assert.equal(studentReg.status, 201);
    const studentBody = await studentReg.json();
    assert.equal(studentBody.user.isHacettepe, true);
    assert.equal(studentBody.user.hacettepeRole, 'student');
    assert.equal(studentBody.user.affiliation, 'Hacettepe University');

    const delOther = await fetch(`${base}/api/abstracts/${absId}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB2, 'X-CSRF-Token': login2faDone.csrfToken },
    });
    assert.equal(delOther.status, 404);

    // 7. Logout + invalid login + valid re-login
    const outA = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieA, 'X-CSRF-Token': dataA.csrfToken },
    });
    assert.equal(outA.status, 200);

    const meAfterOut = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookieA } });
    assert.equal((await meAfterOut.json()).authenticated, false);

    const badLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'zeynep@hacettepe.edu.tr', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLoginStep1 = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'zeynep@hacettepe.edu.tr', password: 'GreenChem2027!' }),
    });
    assert.equal(goodLoginStep1.status, 200);
    const goodChallenge = await goodLoginStep1.json();
    assert.equal(goodChallenge.requires2FA, true);
    assert.match(goodChallenge.devPreviewCode, /^\d{6}$/);

    const goodLoginStep2 = await fetch(`${base}/api/auth/login/2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken: goodChallenge.challengeToken, code: goodChallenge.devPreviewCode }),
    });
    assert.equal(goodLoginStep2.status, 200);
    const loginBody = await goodLoginStep2.json();
    assert.equal(loginBody.authenticated, true);
    assert.equal(loginBody.abstracts.length, 1);
    assert.equal(loginBody.abstracts[0].title, 'Catalytic CO2 Conversion in Deep Eutectic Solvents');
  } finally {
    await app.close();
  }
});
